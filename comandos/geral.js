import * as U from '../lib/utils.js';
import { estado } from '../lib/estado.js';
import config from '../lib/config.js';

export default {
  comandos: [
    {
      nomes: ['menu', 'help', 'ajuda', 'comandos'],
      cat: 'geral',
      uso: '[categoria]',
      desc: 'lista de comandos (com imagem)',
      run: async (c) => {
        const texto = c.textoMenu(c.args[0]);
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
          `🤖 *${config.nomeBot}*\n\n` +
          `⏱️ Online há: ${U.formatarTempo(Date.now() - estado.inicio)}\n` +
          `📚 Comandos: ${c.comandos.length}\n` +
          `👥 Grupos: ${grupos}\n` +
          `🙋 Usuários registrados: ${Object.keys(c.db.dados.usuarios).length}\n` +
          `🧠 Memória: ${(process.memoryUsage().rss / 1024 / 1024).toFixed(1)} MB\n` +
          `🟢 Node: ${process.version}\n` +
          `📦 Baileys: 7 (multi-device)\n` +
          `🔣 Prefixo: ${c.p}`
        );
      },
    },
    {
      nomes: ['dono', 'criador'],
      cat: 'geral',
      desc: 'contato do dono',
      run: (c) => {
        const n = [...String(config.dono || '').split(','), ...(c.db.config.donos || [])].map(U.soNumero).find((x) => x.length >= 10 && x.length <= 13 && !/^550+$/.test(x));
        return c.responder(n ? `👑 Dono do bot: wa.me/${n}` : '👑 O dono do bot ainda não foi configurado.');
      },
    },
    {
      nomes: ['hora', 'data'],
      cat: 'geral',
      desc: 'data e hora (Brasília)',
      run: (c) =>
        c.responder(`🕒 ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'full', timeStyle: 'medium' })}`),
    },
  ],
};
