import fs from 'fs';
import path from 'path';
import pino from 'pino';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  Browsers,
  jidNormalizedUser,
} from 'baileys';

import QRCode from 'qrcode';
import { randomInt } from 'crypto';

import config from './lib/config.js';
import * as db from './lib/db.js';
import { estado, RAIZ, PASTA_IMAGENS } from './lib/estado.js';
import * as U from './lib/utils.js';
import { painel, iniciarPainel, iniciarConsole } from './lib/painel.js';
import * as MENU from './lib/menu.js';

import geral from './comandos/geral.js';
import ia from './comandos/ia.js';
import downloads from './comandos/downloads.js';
import utilidades from './comandos/utilidades.js';
import imagens from './comandos/imagens.js';
import figsom from './comandos/figsom.js';
import audio from './comandos/audio.js';
import diversao from './comandos/diversao.js';
import jogos from './comandos/jogos.js';
import economia from './comandos/economia.js';
import grupo from './comandos/grupo.js';
import dono from './comandos/dono.js';

const logger = pino({ level: 'silent' });
const PASTA_SESSAO = path.join(RAIZ, 'sessao');
fs.mkdirSync(PASTA_IMAGENS, { recursive: true });

// ---------------- registro de comandos ----------------
// (ia fica por último: jogos e outras etapas têm prioridade nas mensagens sem prefixo)
const MODULOS = [geral, downloads, utilidades, imagens, figsom, audio, diversao, jogos, economia, grupo, dono, ia];
const comandos = new Map();
const listaCmds = [];
for (const mod of MODULOS) {
  for (const cmd of mod.comandos || []) {
    listaCmds.push(cmd);
    for (const n of cmd.nomes) comandos.set(n, cmd);
  }
}
const ganchos = MODULOS.map((m) => m.aoMensagem).filter(Boolean);

const prefixo = () => db.config.prefixo || config.prefixo;
// donos: os do config.js + quem usou !virardono
const donos = () => [...String(config.dono || '').split(','), ...(db.config.donos || [])].map(U.soNumero).filter((n) => n.length >= 8 && !/^550+$/.test(n));
// código para virar dono pelo WhatsApp (só vale enquanto não há dono)
const codigoDono = String(randomInt(100000, 1000000));

// Imagem do menu: definida com !setmenu, ou a do config.js
function imagemMenu() {
  const origem = db.config.imagemMenu || config.imagemMenu;
  if (!origem) return null;
  if (/^https?:\/\//i.test(origem)) return { url: origem };
  const arq = path.isAbsolute(origem) ? origem : path.join(RAIZ, origem);
  return fs.existsSync(arq) ? fs.readFileSync(arq) : null;
}

// ---------------- cache de dados dos grupos ----------------
const cacheGrupos = new Map();
const TTL_GRUPO = 5 * 60e3;
async function metadadosGrupo(sock, jid) {
  const c = cacheGrupos.get(jid);
  if (c && Date.now() - c.em < TTL_GRUPO) return c.meta;
  const meta = await sock.groupMetadata(jid);
  cacheGrupos.set(jid, { meta, em: Date.now() });
  return meta;
}

// ---------------- conexão ----------------
let numeroPedido = ''; // número digitado no console/página (reaproveitado se a conexão cair)

async function iniciar() {
  const { state, saveCreds } = await useMultiFileAuthState(PASTA_SESSAO);
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));

  const sock = makeWASocket({
    ...(version ? { version } : {}),
    logger,
    auth: state,
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    cachedGroupMetadata: async (jid) => cacheGrupos.get(jid)?.meta,
  });
  estado.sock = sock;

  sock.ev.on('creds.update', saveCreds);

  // ---- Conexão fácil: QR code + código de pareamento (console ou página) ----
  painel.conectado = false;
  painel.qr = null;
  painel.codigo = null;
  let pedindo = false;
  let qrsMostrados = 0;

  painel.pedirCodigo = async (num) => {
    const n = U.soNumero(num);
    if (n.length < 10 || n.length > 15 || /^550+$/.test(n)) throw new Error('Número inválido. Use DDI + DDD + número, só dígitos. Ex.: 5511999998888');
    if (sock.authState.creds.registered || painel.conectado) throw new Error('O bot já está conectado.');
    if (pedindo) throw new Error('Já estou gerando um código, espere alguns segundos.');
    pedindo = true;
    try {
      const codigo = await sock.requestPairingCode(n);
      const fmt = codigo?.match(/.{1,4}/g)?.join('-') || codigo;
      numeroPedido = n;
      painel.codigo = fmt;
      console.log('\n╔════════════════════════════════════════════╗');
      console.log(`║   CÓDIGO DE PAREAMENTO:  ${fmt.padEnd(18)}║`);
      console.log('╠════════════════════════════════════════════╣');
      console.log('║ No celular do bot: WhatsApp > Aparelhos    ║');
      console.log('║ conectados > Conectar um aparelho >        ║');
      console.log('║ "Conectar com número de telefone"          ║');
      console.log('╚════════════════════════════════════════════╝\n');
      return fmt;
    } finally {
      pedindo = false;
    }
  };

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      painel.qr = qr;
      // número já conhecido (config.js ou digitado antes de uma reconexão): pede o código sozinho
      const numeroAuto = numeroPedido || U.soNumero(config.numeroBot);
      if (!painel.codigo && numeroAuto.length >= 10 && !/^550+$/.test(numeroAuto)) {
        painel.pedirCodigo(numeroAuto).catch((e) => console.log('[ERRO] Não foi possível gerar o código:', e.message));
      } else if (!painel.codigo && qrsMostrados < 6) {
        qrsMostrados++;
        try {
          const desenho = await QRCode.toString(qr, { type: 'terminal', small: true });
          await QRCode.toFile(path.join(RAIZ, 'qr.png'), qr, { width: 512, margin: 2 });
          console.log('\n════════════ CONECTAR O BOT ════════════');
          console.log(' OPÇÃO 1 · ESCANEIE O QR CODE ABAIXO');
          console.log(' (WhatsApp > Aparelhos conectados > Conectar um aparelho)');
          console.log(desenho);
          console.log(' OPÇÃO 2 · CÓDIGO: digite aqui no console o número do bot');
          console.log(' com DDI e DDD (ex.: 5511999998888) e aperte Enter.');
          if (painel.link) console.log(` OPÇÃO 3 · Página com QR e código: ${painel.link}`);
          console.log('════════════════════════════════════════\n');
        } catch (e) {
          console.log('[ERRO] Não consegui gerar o QR code:', e.message);
        }
      }
    }
    if (connection === 'open') {
      fs.rmSync(path.join(RAIZ, 'qr.png'), { force: true });
      painel.conectado = true;
      painel.qr = null;
      painel.codigo = null;
      painel.numero = U.soNumero(sock.user?.id);
      numeroPedido = '';
      console.log(`\n[OK] ${config.nomeBot} conectado como ${painel.numero} — ${listaCmds.length} comandos carregados`);
      console.log(`\n👑 O número conectado (${painel.numero}) já é DONO do bot automaticamente.`);
      console.log(donos().length ? `   Outros donos: ${donos().join(', ')}` : '   Ainda não há outro dono.');
      console.log(`   Para virar dono pelo SEU WhatsApp, mande para o bot:  ${prefixo()}virardono ${codigoDono}`);
      console.log(`   (ou, pelo número do bot, use ${prefixo()}addono <número>)\n`);
    } else if (connection === 'close') {
      painel.conectado = false;
      const codigo = lastDisconnect?.error?.output?.statusCode;
      if (codigo === DisconnectReason.loggedOut) {
        console.log('[!] O bot foi desconectado pelo celular. Apagando a sessão antiga para você conectar de novo...');
        fs.rmSync(PASTA_SESSAO, { recursive: true, force: true });
        setTimeout(() => iniciar().catch(console.error), 3000);
      } else {
        console.log(`[!] Conexão caiu (código ${codigo ?? '?'}). Reconectando...`);
        setTimeout(() => iniciar().catch(console.error), 3000);
      }
    }
  });

  sock.ev.on('groups.update', (lista) => { for (const g of lista) cacheGrupos.delete(g.id); });

  // Boas-vindas / saída (com imagem)
  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    cacheGrupos.delete(id);
    try {
      const g = db.grupo(id);
      if (!['add', 'remove'].includes(action)) return;
      const meta = await metadadosGrupo(sock, id);
      for (const p of participants) {
        const jid = typeof p === 'string' ? p : p.id;
        // anti-fake: remove quem entra com número de fora do Brasil (+55)
        if (action === 'add' && g.antifake) {
          const tel = [p?.phoneNumber, jid].find((j) => j && String(j).endsWith('@s.whatsapp.net'));
          const n = U.soNumero(tel || '');
          const botIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map((j) => jidNormalizedUser(j));
          const botAdmin = meta.participants.some((x) => x.admin && [x.id, x.lid, x.phoneNumber].filter(Boolean).some((v) => botIds.includes(jidNormalizedUser(v))));
          if (n && !n.startsWith('55') && botAdmin) {
            await sock.sendMessage(id, { text: `🚫 Número estrangeiro (+${n.slice(0, 3)}…) não é permitido aqui. Removido pelo anti-fake.` });
            await sock.groupParticipantsUpdate(id, [jid], 'remove');
            continue;
          }
        }
        if (!g.boasvindas) continue;
        if (action === 'add') {
          const modelo = g.msgBoasvindas || `👋 Bem-vindo(a) @user ao grupo *@grupo*!\nDigite ${prefixo()}menu para ver os comandos.`;
          const texto = modelo.replace(/@user/gi, U.tag(jid)).replace(/@grupo/gi, meta.subject);
          // imagem: a definida com !setbv, senão a foto de perfil da pessoa
          const arqBv = path.join(PASTA_IMAGENS, `bv-${U.soNumero(id)}.jpg`);
          let imagem = fs.existsSync(arqBv) ? fs.readFileSync(arqBv) : null;
          if (!imagem) {
            const url = await sock.profilePictureUrl(jid, 'image').catch(() => null);
            if (url) imagem = { url };
          }
          const conteudo = imagem ? { image: imagem, caption: texto, mentions: [jid] } : { text: texto, mentions: [jid] };
          await sock.sendMessage(id, conteudo);
        } else {
          await sock.sendMessage(id, { text: `👋 ${U.tag(jid)} saiu do grupo. Até mais!`, mentions: [jid] });
        }
      }
    } catch (e) {
      console.error('[boasvindas]', e.message);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      try {
        await tratarMensagem(sock, msg);
      } catch (e) {
        console.error('[erro]', e);
      }
    }
  });
}

// ---------------- tratamento de mensagens ----------------
const cooldown = new Map();

// anti-flood: mais de 8 mensagens em 10 segundos
const historicoFlood = new Map();
function floodou(grupoJid, jid) {
  const chave = `${grupoJid}|${jid}`;
  const agora = Date.now();
  const lista = (historicoFlood.get(chave) || []).filter((t) => agora - t < 10e3);
  lista.push(agora);
  historicoFlood.set(chave, lista);
  return lista.length > 8;
}
setInterval(() => {
  const agora = Date.now();
  for (const [k, l] of historicoFlood) if (!l.some((t) => agora - t < 10e3)) historicoFlood.delete(k);
}, 60e3).unref();

// anti-palavrão: lista comum + palavras extras do grupo (!palavroes add)
const PALAVROES = [
  'porra', 'caralho', 'puta', 'puto', 'putaria', 'merda', 'buceta', 'boceta', 'cu', 'cuzao', 'foda', 'foder', 'fodase', 'fdp',
  'vsf', 'vtnc', 'tnc', 'pqp', 'arrombado', 'arrombada', 'viado', 'desgracado', 'desgracada', 'otario', 'otaria', 'babaca',
  'piranha', 'vagabunda', 'vagabundo', 'corno', 'cacete', 'pau no cu', 'filho da puta', 'vai se foder', 'vai tomar no cu',
];
function temPalavrao(texto, extras = []) {
  const t = ` ${U.normalizar(texto).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ')} `;
  return [...PALAVROES, ...extras].some((p) => p && t.includes(` ${U.normalizar(p).toLowerCase()} `));
}

async function tratarMensagem(sock, msg) {
  if (!msg.message || msg.key.remoteJid === 'status@broadcast') return;
  const m = U.desembrulhar(msg.message);
  if (!m || m.protocolMessage || m.reactionMessage) return;

  const de = msg.key.remoteJid;
  const ehGrupo = de.endsWith('@g.us');
  const fromMe = !!msg.key.fromMe;
  const botIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map((j) => jidNormalizedUser(j));
  const autor = fromMe ? botIds[0] : jidNormalizedUser(ehGrupo ? msg.key.participant || '' : de);
  if (!autor) return;

  const texto = U.textoDe(m).trim();
  const ctx = U.contextoDe(m);
  const nome = msg.pushName || '';
  // No WhatsApp novo o autor pode vir como LID; o número real fica em *Alt
  const numerosAutor = [autor, msg.key.participantAlt, msg.key.remoteJidAlt].filter(Boolean).map(U.soNumero);
  const listaDonos = donos();
  const ehDono = fromMe || numerosAutor.some((n) => listaDonos.includes(n));
  const p = prefixo();
  const g = ehGrupo ? db.grupo(de) : null;
  const u = db.usuario(autor);
  if (nome && !fromMe) u.nome = nome;

  const carregarMeta = () => metadadosGrupo(sock, de);
  const mesmoUsuario = (x, jid) => {
    const n = U.soNumero(jid);
    return [x.id, x.lid, x.phoneNumber].filter(Boolean).some((v) => v === jid || U.soNumero(v) === n);
  };
  const ehAdmin = async (jid) => {
    if (!ehGrupo) return false;
    const md = await carregarMeta();
    return md.participants.some((x) => x.admin && mesmoUsuario(x, jid));
  };
  const botEhAdmin = async () => {
    if (!ehGrupo) return false;
    const md = await carregarMeta();
    return md.participants.some((x) => x.admin && [x.id, x.lid, x.phoneNumber].filter(Boolean).some((v) => botIds.includes(jidNormalizedUser(v))));
  };
  const responder = (t, extra = {}) => sock.sendMessage(de, { text: t, ...extra }, { quoted: msg });
  const reagir = (e) => sock.sendMessage(de, { react: { text: e, key: msg.key } }).catch(() => {});
  const alvo = ctx?.mentionedJid?.[0] || ctx?.participant || null;

  // ---- atividade no grupo (para !inativos e !ativos) ----
  if (ehGrupo && !fromMe) {
    g.atividade[autor] = Date.now();
    g.contagem[autor] = (g.contagem[autor] || 0) + 1;
  }

  // ---- moderação automática ----
  if (ehGrupo && !fromMe && !ehDono) {
    if (g.mutados.includes(autor) && (await botEhAdmin())) {
      await sock.sendMessage(de, { delete: msg.key });
      return;
    }
    const precisaModerar = g.antilink || g.antipalavrao || g.antiflood;
    if (precisaModerar && !(await ehAdmin(autor)) && (await botEhAdmin())) {
      if (g.antilink && /chat\.whatsapp\.com\//i.test(texto)) {
        await sock.sendMessage(de, { delete: msg.key });
        await sock.sendMessage(de, { text: `🚫 Links de grupo não são permitidos. ${U.tag(autor)} removido.`, mentions: [autor] });
        await sock.groupParticipantsUpdate(de, [autor], 'remove');
        return;
      }
      if (g.antiflood && floodou(de, autor)) {
        await sock.sendMessage(de, { text: `🌊 ${U.tag(autor)} removido por flood (muitas mensagens seguidas).`, mentions: [autor] });
        await sock.groupParticipantsUpdate(de, [autor], 'remove');
        return;
      }
      if (g.antipalavrao && texto && temPalavrao(texto, g.palavroes)) {
        await sock.sendMessage(de, { delete: msg.key });
        const adv = (g.advertencias[autor] || 0) + 1;
        if (adv >= 3) {
          delete g.advertencias[autor];
          await sock.sendMessage(de, { text: `🤬 ${U.tag(autor)} chegou a 3 advertências por palavrão e foi removido.`, mentions: [autor] });
          await sock.groupParticipantsUpdate(de, [autor], 'remove');
        } else {
          g.advertencias[autor] = adv;
          await sock.sendMessage(de, { text: `🤬 ${U.tag(autor)}, palavrão não é permitido aqui! Advertência *${adv}/3*.`, mentions: [autor] });
        }
        db.salvar();
        return;
      }
    }
  }

  // ---- AFK, XP e nível ----
  if (!fromMe) {
    if (u.afk) {
      const t = U.formatarTempo(Date.now() - u.afk.desde);
      u.afk = null;
      await responder(`👋 Bem-vindo(a) de volta, ${nome || 'você'}! Ficou AFK por ${t}.`);
    }
    const citados = new Set([...(ctx?.mentionedJid || []), ...(ctx?.participant ? [ctx.participant] : [])]);
    for (const j of citados) {
      const ua = db.dados.usuarios[j];
      if (ua?.afk) {
        await responder(`💤 ${ua.nome || U.tag(j)} está AFK há ${U.formatarTempo(Date.now() - ua.afk.desde)}.\n📝 Motivo: ${ua.afk.motivo}`);
      }
    }

    u.msgs++;
    u.xp += U.aleatorio(1, 3);
    if (u.xp >= u.nivel * 100) {
      u.xp -= u.nivel * 100;
      u.nivel++;
      const bonus = u.nivel * 50;
      u.moedas += bonus;
      if (ehGrupo && g.nivelup) {
        await sock.sendMessage(de, { text: `🎉 ${U.tag(autor)} subiu para o *nível ${u.nivel}*! (+${U.fmtMoedas(bonus)})`, mentions: [autor] });
      }
    }
    db.salvar();
  }

  const c = {
    sock, msg, m, de, ehGrupo, autor, nome, texto, ctx, alvo, ehDono, fromMe, p, g, u, db, botIds,
    responder, reagir, carregarMeta, ehAdmin, botEhAdmin, mesmoUsuario,
    args: [], resto: '', cmd: '',
    comandos: listaCmds,
    // menu: só mostra o que a pessoa pode usar (adm vê o de adm, dono vê o de dono)
    menu: async (f) => {
      const quem = { dono: ehDono, adm: ehDono || (ehGrupo && (await ehAdmin(autor))) };
      const info = { nomeBot: config.nomeBot, nome, u, p, online: U.formatarTempo(Date.now() - estado.inicio) };
      if (!f) return { texto: MENU.menuPrincipal(info, quem, listaCmds) };
      return MENU.menuDe(f, info, quem, listaCmds) || { negado: U.caixa('❓ MENU', [`Não achei o menu *${f}*.`, '', `Digite *${p}menu* para ver todos.`]) };
    },
    imagemMenu,
    limparCacheGrupo: () => cacheGrupos.delete(de),
    baixar: (wm) => downloadMediaMessage(wm, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage }),
  };

  // Mensagens sem prefixo: respostas de jogos e etapas de comandos (ex.: áudio da figurinha)
  if (!texto.startsWith(p)) {
    if (fromMe) return;
    for (const gancho of ganchos) {
      if (await gancho(c)) return;
    }
    return;
  }

  const [bruto, ...args] = texto.slice(p.length).trim().split(/\s+/);
  const nomeCmd = (bruto || '').toLowerCase();

  // !virardono CÓDIGO — o código só aparece no console da host (prova que é o dono de verdade)
  if (nomeCmd === 'virardono') {
    if (ehDono) return responder(U.caixa('👑 DONO', ['Você já é dono do bot! 😎', '', `Digite *${p}menudono* para ver seus comandos.`]));
    if (args[0] !== codigoDono) return responder(U.caixa('👑 DONO', ['❌ Código errado.', '', 'O código certo aparece no *console da host*.']));
    const numeros = numerosAutor.filter((n, i, a) => a.indexOf(n) === i);
    db.config.donos = [...new Set([...(db.config.donos || []), ...numeros])];
    db.salvar();
    console.log(`[dono] ${nome || numeros[0]} agora é dono do bot.`);
    return responder(U.caixa('👑 DONO', [`Pronto, *${nome || 'você'}*!`, 'Agora você é *DONO* do bot. 🎉', '', `Digite *${p}menudono* para ver seus comandos.`]));
  }

  const cmd = comandos.get(nomeCmd);
  if (!cmd) return;
  c.args = args;
  c.resto = args.join(' ');
  c.cmd = nomeCmd;

  if (ehGrupo && g.soadmin && !ehDono && !(await ehAdmin(autor))) return;

  // anti-flood: 1 comando a cada 2,5s por pessoa
  if (!ehDono) {
    const ult = cooldown.get(autor) || 0;
    if (Date.now() - ult < 2500) return;
    cooldown.set(autor, Date.now());
  }

  const aviso = (titulo, ...linhas) => responder(U.caixa(titulo, linhas));
  if (cmd.dono && !ehDono) return aviso('🔒 ACESSO RESTRITO', 'Esse comando é só para o *dono* do bot.');
  if ((cmd.grupo || cmd.admin || cmd.botAdmin) && !ehGrupo) return aviso('👥 SÓ EM GRUPOS', 'Esse comando só funciona *dentro de grupos*.');
  if (cmd.admin && !ehDono && !(await ehAdmin(autor))) return aviso('🔒 ACESSO RESTRITO', 'Esse comando é só para *administradores*.');
  if (cmd.botAdmin && !(await botEhAdmin())) return aviso('🤖 PRECISO DE ADM', 'Me deixe *administrador* do grupo', 'para eu conseguir fazer isso.');
  if (cmd.cat === 'jogos' && ehGrupo && !g.jogos) return aviso('🎮 JOGOS', 'Os jogos estão *desativados* neste grupo.', '', `Um adm pode ligar com *${p}jogos on*`);

  console.log(`[cmd] ${nomeCmd} — ${nome || U.soNumero(autor)} ${ehGrupo ? '(grupo)' : '(privado)'}`);
  try {
    await cmd.run(c);
  } catch (e) {
    console.error(`[erro em ${nomeCmd}]`, e);
    await responder('⚠️ Deu erro ao executar esse comando. Tente novamente.').catch(() => {});
  }
}

process.on('uncaughtException', (e) => console.error('[uncaught]', e));
process.on('unhandledRejection', (e) => console.error('[unhandled]', e));

console.log(`\n🤖 Ligando ${config.nomeBot}... (${listaCmds.length} comandos)`);
iniciarPainel(config);
iniciarConsole();
iniciar().catch((e) => {
  console.error('[fatal]', e);
  process.exit(1);
});
