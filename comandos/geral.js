import * as U from '../lib/utils.js';
import { estado } from '../lib/estado.js';
import config from '../lib/config.js';
import { ATALHOS } from '../lib/menu.js';

export default {
  comandos: [
    {
      nomes: ['menu', 'help', 'ajuda', 'comandos', ...ATALHOS],
      cat: 'geral',
      uso: '[nome do menu]',
      desc: 'menu principal com todos os menus',
      run: async (c) => {
        // "!menujogos" = "!menu jogos"
        const pedido = c.cmd.startsWith('menu') && c.cmd !== 'menu' ? c.cmd : c.args[0];
        const r = await c.menu(pedido);
        if (r.negado) return c.responder(r.negado);
        const texto = r.texto;
        const imagem = c.imagemMenu();
        if (imagem) {
          try {
            return await c.sock.sendMessage(c.de, { image: imagem, caption: texto }, { quoted: c.msg });
          } catch (e) {
            console.error('[menu] falha ao enviar imagem:', e.message);
          }
        }
        return c.responder(texto);
      },
    },
    {
      nomes: ['ping'],
      cat: 'geral',
      desc: 'velocidade do bot',
      run: async (c) => {
        const t = Date.now();
        const enviada = await c.responder('🏓 Pong!');
        await c.sock.sendMessage(c.de, { text: `🏓 Pong! ⚡ ${Date.now() - t} ms`, edit: enviada.key });
      },
    },
    {
      nomes: ['info', 'bot'],
      cat: 'geral',
      desc: 'informações do bot',
      run: async (c) => {
        let grupos = '?';
        try { grupos = Object.keys(await c.sock.groupFetchAllParticipating()).length; } catch {}
        await c.responder(
          U.caixa(`🤖 ${config.nomeBot.toUpperCase()}`, [
            `⏱️ Online há: *${U.formatarTempo(Date.now() - estado.inicio)}*`,
            `📚 Comandos: *${c.comandos.length}*`,
            `👥 Grupos: *${grupos}*`,
            `🙋 Usuários: *${Object.keys(c.db.dados.usuarios).length}*`,
            '',
            `🧠 Memória: ${(process.memoryUsage().rss / 1024 / 1024).toFixed(1)} MB`,
            `🟢 Node: ${process.version}`,
            `📦 Baileys 7 (multi-device)`,
            `⌨️ Prefixo: *「 ${c.p} 」*`,
          ], `💡 ${c.p}menu para ver os comandos`)
        );
      },
    },
    {
      nomes: ['dono', 'criador'],
      cat: 'geral',
      desc: 'contato do dono',
      run: (c) => {
        const n = [...String(config.dono || '').split(','), ...(c.db.config.donos || [])].map(U.soNumero).find((x) => x.length >= 10 && x.length <= 13 && !/^550+$/.test(x));
        return c.responder(U.caixa('👑 DONO DO BOT', n ? [`📱 wa.me/${n}`, '', '_Chame só se for importante!_ 😉'] : ['O dono ainda não foi configurado.']));
      },
    },
    {
      nomes: ['hora', 'data'],
      cat: 'geral',
      desc: 'data e hora (Brasília)',
      run: (c) => {
        const d = new Date();
        const o = { timeZone: 'America/Sao_Paulo' };
        return c.responder(U.caixa('🕒 AGORA', [`📅 ${d.toLocaleDateString('pt-BR', { ...o, dateStyle: 'full' })}`, `⏰ *${d.toLocaleTimeString('pt-BR', o)}*`], '🇧🇷 Horário de Brasília'));
      },
    },
  ],
};
