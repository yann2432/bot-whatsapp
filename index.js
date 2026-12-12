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

import config from './lib/config.js';
import * as db from './lib/db.js';
import { estado, RAIZ, PASTA_IMAGENS } from './lib/estado.js';
import * as U from './lib/utils.js';

import geral from './comandos/geral.js';
import utilidades from './comandos/utilidades.js';
import imagens from './comandos/imagens.js';
import figsom from './comandos/figsom.js';
import diversao from './comandos/diversao.js';
import jogos from './comandos/jogos.js';
import economia from './comandos/economia.js';
import grupo from './comandos/grupo.js';
import dono from './comandos/dono.js';

const logger = pino({ level: 'silent' });
const PASTA_SESSAO = path.join(RAIZ, 'sessao');
fs.mkdirSync(PASTA_IMAGENS, { recursive: true });

// ---------------- registro de comandos ----------------
const MODULOS = [geral, utilidades, imagens, figsom, diversao, jogos, economia, grupo, dono];
const comandos = new Map();
const listaCmds = [];
for (const mod of MODULOS) {
  for (const cmd of mod.comandos || []) {
    listaCmds.push(cmd);
    for (const n of cmd.nomes) comandos.set(n, cmd);
  }
}
const ganchos = MODULOS.map((m) => m.aoMensagem).filter(Boolean);

const CATEGORIAS = {
  geral: '📌 GERAL',
  utilidades: '🧰 UTILIDADES',
  imagens: '🖼️ IMAGENS',
  diversao: '🎉 DIVERSÃO',
  jogos: '🎮 JOGOS',
  economia: '💰 ECONOMIA',
  grupo: '👥 GRUPO (admins)',
  dono: '👑 DONO',
};

const prefixo = () => db.config.prefixo || config.prefixo;
const donos = String(config.dono).split(',').map(U.soNumero).filter(Boolean);

function textoMenu(nome, filtro) {
  const p = prefixo();
  const f = filtro ? U.normalizar(filtro).toLowerCase() : '';
  let txt = `╭━━━〔 *${config.nomeBot}* 〕━━━\n┃ Olá, ${nome || 'usuário'}! Prefixo: *${p}*\n┃ Comandos: ${listaCmds.length}\n`;
  if (!f) txt += `┃ Dica: ${p}menu jogos — mostra só uma categoria\n`;
  let achou = false;
  for (const [cat, titulo] of Object.entries(CATEGORIAS)) {
    if (f && !cat.startsWith(f) && !U.normalizar(titulo).toLowerCase().includes(f)) continue;
    const cmds = listaCmds.filter((x) => x.cat === cat);
    if (!cmds.length) continue;
    achou = true;
    txt += `┃\n┃ *${titulo}*\n`;
    for (const x of cmds) txt += `┃ ${p}${x.nomes[0]}${x.uso ? ' ' + x.uso : ''} — ${x.desc}\n`;
  }
  if (!achou) txt += `┃\n┃ Categoria não encontrada.\n┃ Use: ${Object.keys(CATEGORIAS).join(', ')}\n`;
  return txt + '╰━━━━━━━━━━━━━━━━━━━';
}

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

  // Conexão: código de pareamento (padrão) ou QR code
  const numero = U.soNumero(config.numeroBot);
  const numeroValido = numero.length >= 10 && !/^550+$/.test(numero);
  const usarQR = String(config.metodoConexao).toLowerCase() === 'qr' || !numeroValido;

  if (!sock.authState.creds.registered && usarQR && !numeroValido && String(config.metodoConexao).toLowerCase() !== 'qr') {
    console.log('\n[aviso] "numeroBot" não configurado no config.js — vou mostrar um QR code para escanear.');
    console.log('        (para conectar por código, coloque o número do bot no config.js e reinicie)\n');
  }

  if (!sock.authState.creds.registered && !usarQR) {
    setTimeout(async () => {
      try {
        const codigo = await sock.requestPairingCode(numero);
        const fmt = codigo?.match(/.{1,4}/g)?.join('-') || codigo;
        console.log('\n==============================================');
        console.log(`  CÓDIGO DE PAREAMENTO: ${fmt}`);
        console.log('  WhatsApp > Aparelhos conectados > Conectar');
        console.log('  > Conectar com número de telefone');
        console.log('==============================================\n');
      } catch (e) {
        console.log('[ERRO] Não foi possível gerar o código:', e.message);
      }
    }, 4000);
  }

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr && usarQR) {
      try {
        const desenho = await QRCode.toString(qr, { type: 'terminal', small: true });
        await QRCode.toFile(path.join(RAIZ, 'qr.png'), qr, { width: 512, margin: 2 });
        console.log('\n==============================================');
        console.log('  ESCANEIE O QR CODE ABAIXO');
        console.log('  WhatsApp > Aparelhos conectados > Conectar um aparelho');
        console.log('==============================================');
        console.log(desenho);
        console.log('  (QR desfigurado? Baixe o arquivo qr.png em Files e abra no PC.)');
        console.log('  O QR muda a cada ~20 segundos.\n');
      } catch (e) {
        console.log('[ERRO] Não consegui gerar o QR code:', e.message);
      }
    }
    if (connection === 'open') {
      fs.rmSync(path.join(RAIZ, 'qr.png'), { force: true });
      console.log(`[OK] ${config.nomeBot} conectado como ${U.soNumero(sock.user?.id)} — ${listaCmds.length} comandos carregados`);
    } else if (connection === 'close') {
      const codigo = lastDisconnect?.error?.output?.statusCode;
      if (codigo === DisconnectReason.loggedOut) {
        console.log('[!] Sessão desconectada pelo celular. Apague a pasta "sessao" e reinicie para parear de novo.');
        db.gravarAgora();
        process.exit(0);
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
      if (!g.boasvindas || !['add', 'remove'].includes(action)) return;
      const meta = await metadadosGrupo(sock, id);
      for (const p of participants) {
        const jid = typeof p === 'string' ? p : p.id;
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
  const ehDono = fromMe || numerosAutor.some((n) => donos.includes(n));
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

  // ---- moderação automática ----
  if (ehGrupo && !fromMe && !ehDono) {
    if (g.mutados.includes(autor) && (await botEhAdmin())) {
      await sock.sendMessage(de, { delete: msg.key });
      return;
    }
    if (g.antilink && /chat\.whatsapp\.com\//i.test(texto) && !(await ehAdmin(autor)) && (await botEhAdmin())) {
      await sock.sendMessage(de, { delete: msg.key });
      await sock.sendMessage(de, { text: `🚫 Links de grupo não são permitidos. ${U.tag(autor)} removido.`, mentions: [autor] });
      await sock.groupParticipantsUpdate(de, [autor], 'remove');
      return;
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
    textoMenu: (f) => textoMenu(nome, f),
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

  if (cmd.dono && !ehDono) return responder('❌ Só o dono do bot pode usar este comando.');
  if ((cmd.grupo || cmd.admin || cmd.botAdmin) && !ehGrupo) return responder('❌ Este comando só funciona em grupos.');
  if (cmd.admin && !ehDono && !(await ehAdmin(autor))) return responder('❌ Só administradores podem usar este comando.');
  if (cmd.botAdmin && !(await botEhAdmin())) return responder('❌ Preciso ser administrador do grupo para isso.');
  if (cmd.cat === 'jogos' && ehGrupo && !g.jogos) return responder('🎮 Os jogos estão desativados neste grupo.');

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

iniciar().catch((e) => {
  console.error('[fatal]', e);
  process.exit(1);
});
