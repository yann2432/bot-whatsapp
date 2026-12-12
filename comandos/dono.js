import fs from 'fs';
import path from 'path';
import * as U from '../lib/utils.js';
import { estado, PASTA_IMAGENS } from '../lib/estado.js';
import config from '../lib/config.js';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

const T = '👑 DONO';

// número do alvo: @marcado, mensagem respondida ou número digitado
function numeroAlvo(c) {
  const digitado = U.soNumero(c.resto);
  if (digitado.length >= 10 && digitado.length <= 15) return digitado;
  return c.alvo ? U.soNumero(c.alvo) : '';
}

export default {
  comandos: [
    {
      nomes: ['addono', 'adddono', 'novodono'],
      cat: 'dono',
      uso: '<número ou @pessoa>',
      dono: true,
      desc: 'adiciona outro dono ao bot',
      run: async (c) => {
        const n = numeroAlvo(c);
        if (!n) return c.responder(U.caixa(T, [`Use: *${c.p}addono 5511999999999*`, `ou marque a pessoa: *${c.p}addono @pessoa*`]));
        const lista = new Set(c.db.config.donos || []);
        if (lista.has(n)) return c.responder(U.caixa(T, [`O número *${n}* já é dono. ✅`]));
        lista.add(n);
        c.db.config.donos = [...lista];
        c.db.salvar();
        console.log(`[dono] ${n} foi adicionado como dono.`);
        await c.responder(U.caixa(T, ['✅ Novo dono adicionado!', '', `📱 ${n}`, `👥 Total de donos: *${lista.size}* (+ o número do bot)`]));
      },
    },
    {
      nomes: ['rmdono', 'tirardono', 'deldono'],
      cat: 'dono',
      uso: '<número ou @pessoa>',
      dono: true,
      desc: 'tira alguém da lista de donos',
      run: async (c) => {
        const n = numeroAlvo(c);
        if (!n) return c.responder(U.caixa(T, [`Use: *${c.p}rmdono 5511999999999*`]));
        const antes = (c.db.config.donos || []).length;
        c.db.config.donos = (c.db.config.donos || []).filter((x) => x !== n);
        c.db.salvar();
        const tirou = c.db.config.donos.length < antes;
        await c.responder(U.caixa(T, [tirou ? `🗑️ *${n}* não é mais dono.` : `❓ *${n}* não estava na lista de donos.`, ...(tirou ? [] : ['', '_Donos do config.js só saem editando o arquivo._'])]));
      },
    },
    {
      nomes: ['donos', 'listadonos'],
      cat: 'dono',
      dono: true,
      desc: 'lista todos os donos do bot',
      run: async (c) => {
        const bot = U.soNumero(c.botIds[0]);
        const extras = [...String(config.dono || '').split(','), ...(c.db.config.donos || [])].map(U.soNumero).filter(Boolean);
        await c.responder(U.caixa(T, ['🤖 Número do bot (dono automático):', `   📱 ${bot}`, '', `👥 Outros donos (${extras.length}):`, ...(extras.length ? extras.map((n) => `   📱 ${n}`) : ['   _nenhum ainda_'])], `💡 ${c.p}addono <número> para adicionar`));
      },
    },
    {
      nomes: ['setmenu', 'imagemmenu'],
      cat: 'dono',
      dono: true,
      desc: 'troca a imagem do menu (envie/responda imagem)',
      run: async (c) => {
        if (/^(reset|padrao|padrão)$/i.test(c.args[0] || '')) {
          delete c.db.config.imagemMenu;
          c.db.salvar();
          return c.responder('✅ Imagem do menu voltou para a padrão.');
        }
        if (/^https?:\/\//i.test(c.args[0] || '')) {
          c.db.config.imagemMenu = c.args[0];
          c.db.salvar();
          return c.responder('✅ Imagem do menu definida pelo link.');
        }
        const alvo = U.midiaDe(c, 'imageMessage');
        if (!alvo) return c.responder(`Use: mande uma imagem com ${c.p}setmenu na legenda, responda uma imagem, ou ${c.p}setmenu https://link.da/imagem.jpg\n${c.p}setmenu reset — volta a padrão`);
        const arq = path.join(PASTA_IMAGENS, 'menu-personalizado.jpg');
        fs.writeFileSync(arq, await c.baixar(alvo));
        c.db.config.imagemMenu = './imagens/menu-personalizado.jpg';
        c.db.salvar();
        await c.responder('✅ Imagem do menu atualizada! Teste com ' + c.p + 'menu');
      },
    },
    {
      nomes: ['setfotobot', 'fotobot'],
      cat: 'dono',
      dono: true,
      desc: 'muda a foto de perfil do bot',
      run: async (c) => {
        const alvo = U.midiaDe(c, 'imageMessage');
        if (!alvo) return c.responder(`❌ Envie/responda uma imagem com ${c.p}setfotobot`);
        await c.sock.updateProfilePicture(c.botIds[0], await c.baixar(alvo));
        await c.responder('✅ Foto do bot atualizada.');
      },
    },
    {
      nomes: ['setprefixo', 'prefixo'],
      cat: 'dono',
      uso: '<símbolo>',
      dono: true,
      desc: 'muda o prefixo dos comandos',
      run: async (c) => {
        const novo = c.args[0];
        if (!novo || novo.length > 3) return c.responder(`Use: ${c.p}setprefixo #`);
        c.db.config.prefixo = novo;
        c.db.salvar();
        await c.responder(`✅ Prefixo alterado para *${novo}*. Ex.: ${novo}menu`);
      },
    },
    {
      nomes: ['bc', 'transmitir'],
      cat: 'dono',
      uso: '<texto>',
      dono: true,
      desc: 'manda aviso para todos os grupos',
      run: async (c) => {
        if (!c.resto) return c.responder(`Use: ${c.p}bc sua mensagem`);
        const grupos = Object.keys(await c.sock.groupFetchAllParticipating());
        await c.responder(`📤 Enviando para ${grupos.length} grupos…`);
        let ok = 0;
        for (const g of grupos) {
          try {
            await c.sock.sendMessage(g, { text: `📢 *AVISO*\n\n${c.resto}` });
            ok++;
          } catch {}
          await pausa(2000); // evita bloqueio por spam
        }
        await c.responder(`✅ Aviso enviado para ${ok}/${grupos.length} grupos.`);
      },
    },
    {
      nomes: ['entrar', 'join'],
      cat: 'dono',
      uso: '<link>',
      dono: true,
      desc: 'bot entra num grupo pelo link',
      run: async (c) => {
        const codigo = /chat\.whatsapp\.com\/([\w-]+)/i.exec(c.resto)?.[1];
        if (!codigo) return c.responder(`Use: ${c.p}entrar https://chat.whatsapp.com/xxxx`);
        await c.sock.groupAcceptInvite(codigo);
        await c.responder('✅ Entrei no grupo!');
      },
    },
    {
      nomes: ['sair', 'leave'],
      cat: 'dono',
      dono: true,
      grupo: true,
      desc: 'bot sai do grupo',
      run: async (c) => {
        await c.responder('👋 Saindo do grupo. Tchau!');
        await c.sock.groupLeave(c.de);
      },
    },
    {
      nomes: ['bloquear', 'block'],
      cat: 'dono',
      uso: '@pessoa',
      dono: true,
      desc: 'bloqueia alguém no bot',
      run: async (c) => {
        if (!c.alvo) return c.responder(`Use: ${c.p}bloquear @pessoa`);
        await c.sock.updateBlockStatus(c.alvo, 'block');
        await c.sock.sendMessage(c.de, { text: `🚫 ${U.tag(c.alvo)} bloqueado.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['desbloquear', 'unblock'],
      cat: 'dono',
      uso: '@pessoa',
      dono: true,
      desc: 'desbloqueia alguém',
      run: async (c) => {
        if (!c.alvo) return c.responder(`Use: ${c.p}desbloquear @pessoa`);
        await c.sock.updateBlockStatus(c.alvo, 'unblock');
        await c.sock.sendMessage(c.de, { text: `✅ ${U.tag(c.alvo)} desbloqueado.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['addmoedas', 'darmoedas'],
      cat: 'dono',
      uso: '@pessoa <valor>',
      dono: true,
      desc: 'dá (ou tira, com -) moedas',
      run: async (c) => {
        const valor = parseInt(c.args.find((a) => /^-?\d+$/.test(a)), 10);
        if (!c.alvo || !Number.isFinite(valor)) return c.responder(`Use: ${c.p}addmoedas @pessoa 500`);
        const u = c.db.usuario(c.alvo);
        u.moedas = Math.max(0, u.moedas + valor);
        c.db.salvar();
        await c.sock.sendMessage(c.de, { text: `✅ ${U.tag(c.alvo)} agora tem ${U.fmtMoedas(u.moedas)}.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['reconectar', 'reiniciar'],
      cat: 'dono',
      dono: true,
      desc: 'reconecta o bot ao WhatsApp',
      run: async (c) => {
        await c.responder('🔄 Reconectando…');
        c.db.gravarAgora();
        estado.sock?.end(new Error('reconexão pedida pelo dono'));
      },
    },
  ],
};
