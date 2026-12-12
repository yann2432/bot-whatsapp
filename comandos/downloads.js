// Downloads de músicas e vídeos (YouTube, TikTok, Instagram, Facebook, X/Twitter, Kwai, Pinterest…)
import config from '../lib/config.js';
import * as Y from '../lib/ytdlp.js';
import * as U from '../lib/utils.js';

const LIMITE = () => Number(config.limiteDownloadMB) || 90;
const MAX_SIMULTANEOS = 2;
let emAndamento = 0;
const ocupados = new Set();

const MIME_AUDIO = { m4a: 'audio/mp4', mp4: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg; codecs=opus', opus: 'audio/ogg; codecs=opus', webm: 'audio/webm', aac: 'audio/aac' };
const FORMATO_AUDIO = 'bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio[ext=mp3]/bestaudio/best[ext=mp4]';

const ehLink = (t) => /^https?:\/\/\S+$/i.test(t);
const fmtDur = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '—');
const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
const fmtMB = (b) => `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
const titulo = (v) => (v.title || v.description || 'Sem título').replace(/\s+/g, ' ').slice(0, 120);

// 1 download por pessoa e no máximo 2 ao mesmo tempo no bot
async function comFila(c, tarefa) {
  if (ocupados.has(c.autor)) return c.responder(U.caixa('📥 DOWNLOADS', ['⏳ Calma! Seu download anterior', 'ainda não terminou.']));
  if (emAndamento >= MAX_SIMULTANEOS) return c.responder(U.caixa('📥 DOWNLOADS', ['⏳ Já tem downloads rodando.', 'Tente de novo em alguns segundos.']));
  ocupados.add(c.autor);
  emAndamento++;
  try {
    await c.reagir('⏳');
    if (!Y.ytdlpPronto()) await c.responder('📦 _Preparando o baixador pela primeira vez, só um instante…_');
    await tarefa();
    await c.reagir('✅');
  } catch (e) {
    await c.reagir('❌');
    console.error('[downloads]', e.message);
    await c.responder(U.caixa('📥 DOWNLOADS', [`❌ Não consegui baixar:`, `_${e.message}_`], '💡 Confira o link e tente de novo'));
  } finally {
    ocupados.delete(c.autor);
    emAndamento--;
  }
}

function cartao(v, tipo) {
  return U.caixa(tipo === 'audio' ? '🎵 MÚSICA' : '🎬 VÍDEO', [
    `📌 *${titulo(v)}*`,
    '',
    `👤 ${v.uploader || v.channel || '—'}`,
    `⏱️ ${fmtDur(v.duration)}   👁️ ${fmtNum(v.view_count)}`,
    `🔗 ${v.webpage_url || v.original_url || ''}`,
  ], tipo === 'audio' ? '⏳ Baixando o áudio…' : '⏳ Baixando o vídeo…');
}

const ajuda = (c, exemplo, soLink) =>
  U.caixa('📥 DOWNLOADS', [`Use: *${c.p}${c.cmd}* ${soLink ? '<link>' : '<nome ou link>'}`, '', `Ex.: ${c.p}${c.cmd} ${exemplo}`]);

async function baixarAudio(c) {
  const busca = c.resto.trim();
  if (!busca) return c.responder(ajuda(c, 'Evidências Chitãozinho e Xororó'));
  await comFila(c, async () => {
    const v = await Y.informacoes(busca);
    if (v.is_live) throw new Error('não dá para baixar transmissões ao vivo.');
    if (v.duration > 30 * 60) throw new Error('o áudio tem mais de 30 minutos.');
    const url = v.webpage_url || v.original_url || busca;
    if (v.thumbnail) await c.sock.sendMessage(c.de, { image: { url: v.thumbnail }, caption: cartao(v, 'audio') }, { quoted: c.msg }).catch(() => c.responder(cartao(v, 'audio')));
    else await c.responder(cartao(v, 'audio'));
    const { buffer, ext } = await Y.baixar(url, FORMATO_AUDIO, LIMITE());
    const nome = `${titulo(v).replace(/[\\/:*?"<>|]/g, '').slice(0, 80)}.${ext}`;
    if (MIME_AUDIO[ext] && ext !== 'webm') {
      await c.sock.sendMessage(c.de, { audio: buffer, mimetype: MIME_AUDIO[ext], fileName: nome }, { quoted: c.msg });
    } else {
      await c.sock.sendMessage(c.de, { document: buffer, mimetype: MIME_AUDIO[ext] || 'application/octet-stream', fileName: nome }, { quoted: c.msg });
    }
  });
}

async function baixarVideo(c, { exigirLink = false, comoDocumento = false, exemplo = 'https://...' } = {}) {
  const busca = c.resto.trim();
  if (!busca || (exigirLink && !ehLink(busca))) return c.responder(ajuda(c, exemplo, exigirLink));
  await comFila(c, async () => {
    const v = await Y.informacoes(busca);
    if (v.is_live) throw new Error('não dá para baixar transmissões ao vivo.');
    if (v.duration > 20 * 60 && !comoDocumento) throw new Error(`o vídeo tem mais de 20 minutos. Use *${c.p}videodoc* para vídeos longos.`);
    const url = v.webpage_url || v.original_url || busca;
    if (!ehLink(busca)) await c.responder(cartao(v, 'video')); // pesquisa: mostra o que achou
    const { buffer } = await Y.baixarVideo(url, LIMITE());
    const legenda = `🎬 *${titulo(v)}*\n👤 ${v.uploader || v.channel || '—'}  •  ⏱️ ${fmtDur(v.duration)}  •  📦 ${fmtMB(buffer.length)}`;
    if (comoDocumento || buffer.length > 60 * 1024 * 1024) {
      const nome = `${titulo(v).replace(/[\\/:*?"<>|]/g, '').slice(0, 80) || 'video'}.mp4`;
      await c.sock.sendMessage(c.de, { document: buffer, mimetype: 'video/mp4', fileName: nome, caption: legenda }, { quoted: c.msg });
    } else {
      await c.sock.sendMessage(c.de, { video: buffer, mimetype: 'video/mp4', caption: legenda }, { quoted: c.msg });
    }
  });
}

export default {
  comandos: [
    { nomes: ['play', 'tocar', 'musica', 'ytmp3', 'audio'], cat: 'downloads', uso: '<nome ou link>', desc: 'música do YouTube', run: baixarAudio },
    { nomes: ['video', 'playvideo', 'ytmp4', 'yt'], cat: 'downloads', uso: '<nome ou link>', desc: 'vídeo do YouTube', run: (c) => baixarVideo(c, { exemplo: 'gol do Neymar' }) },
    { nomes: ['tiktok', 'tk', 'tt'], cat: 'downloads', uso: '<link>', desc: 'vídeo do TikTok', run: (c) => baixarVideo(c, { exigirLink: true, exemplo: 'https://vm.tiktok.com/...' }) },
    { nomes: ['insta', 'instagram', 'ig', 'reels'], cat: 'downloads', uso: '<link>', desc: 'reels/vídeo do Instagram', run: (c) => baixarVideo(c, { exigirLink: true, exemplo: 'https://www.instagram.com/reel/...' }) },
    { nomes: ['face', 'facebook', 'fb'], cat: 'downloads', uso: '<link>', desc: 'vídeo do Facebook', run: (c) => baixarVideo(c, { exigirLink: true, exemplo: 'https://fb.watch/...' }) },
    { nomes: ['twitter', 'x', 'tw'], cat: 'downloads', uso: '<link>', desc: 'vídeo do X/Twitter', run: (c) => baixarVideo(c, { exigirLink: true, exemplo: 'https://x.com/.../status/...' }) },
    { nomes: ['baixar', 'download', 'dl'], cat: 'downloads', uso: '<link>', desc: 'vídeo de quase qualquer site', run: (c) => baixarVideo(c, { exigirLink: true }) },
    { nomes: ['videodoc', 'viddoc'], cat: 'downloads', uso: '<nome ou link>', desc: 'vídeo como arquivo (longos)', run: (c) => baixarVideo(c, { comoDocumento: true, exemplo: 'documentário' }) },
    {
      nomes: ['pesquisayt', 'ytsearch', 'buscayt'],
      cat: 'downloads',
      uso: '<pesquisa>',
      desc: 'procura no YouTube',
      run: async (c) => {
        if (!c.resto) return c.responder(ajuda(c, 'receita de bolo'));
        await comFila(c, async () => {
          const v = await Y.informacoes(c.resto);
          const txt = U.caixa('🔎 YOUTUBE', [
            `📌 *${titulo(v)}*`,
            '',
            `👤 ${v.uploader || v.channel || '—'}`,
            `⏱️ ${fmtDur(v.duration)}   👁️ ${fmtNum(v.view_count)}`,
            `🔗 ${v.webpage_url}`,
            '',
            `🎵 ${c.p}play ${v.webpage_url}`,
            `🎬 ${c.p}video ${v.webpage_url}`,
          ]);
          if (v.thumbnail) await c.sock.sendMessage(c.de, { image: { url: v.thumbnail }, caption: txt }, { quoted: c.msg });
          else await c.responder(txt);
        });
      },
    },
  ],
};
