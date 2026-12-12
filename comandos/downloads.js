// Downloads de músicas e vídeos (YouTube, TikTok, Instagram, Facebook, X/Twitter, Kwai, Pinterest…)
import config from '../lib/config.js';
import * as Y from '../lib/ytdlp.js';

const LIMITE = () => Number(config.limiteDownloadMB) || 90;
const MAX_SIMULTANEOS = 2;
let emAndamento = 0;
const ocupados = new Set();

const MIME_AUDIO = { m4a: 'audio/mp4', mp4: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg; codecs=opus', opus: 'audio/ogg; codecs=opus', webm: 'audio/webm', aac: 'audio/aac' };
const FORMATO_AUDIO = 'bestaudio[ext=m4a]/bestaudio[acodec^=mp4a]/bestaudio[ext=mp3]/bestaudio/best[ext=mp4]';
const FORMATO_VIDEO = 'best[ext=mp4][height<=720][vcodec^=avc1]/best[ext=mp4][height<=720]/best[ext=mp4]/best[height<=720]/best';

const ehLink = (t) => /^https?:\/\/\S+$/i.test(t);
const fmtDur = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '—');
const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));

// Garante 1 download por pessoa e no máximo 2 ao mesmo tempo no bot
async function comFila(c, tarefa) {
  if (ocupados.has(c.autor)) return c.responder('⏳ Espere seu download anterior terminar.');
  if (emAndamento >= MAX_SIMULTANEOS) return c.responder('⏳ Já tem downloads em andamento. Tente de novo em alguns segundos.');
  ocupados.add(c.autor);
  emAndamento++;
  try {
    await c.reagir('⏳');
    if (!Y.ytdlpPronto()) await c.responder('📦 Preparando o baixador pela primeira vez, só um instante…');
    await tarefa();
    await c.reagir('✅');
  } catch (e) {
    await c.reagir('❌');
    await c.responder(`❌ Não consegui baixar: ${e.message}`);
  } finally {
    ocupados.delete(c.autor);
    emAndamento--;
  }
}

function cartao(v, tipo) {
  return (
    `${tipo === 'audio' ? '🎵' : '🎬'} *${v.title || 'Sem título'}*\n\n` +
    `👤 ${v.uploader || v.channel || '—'}\n` +
    `⏱️ ${fmtDur(v.duration)}  ·  👁️ ${fmtNum(v.view_count)}\n` +
    `🔗 ${v.webpage_url || v.original_url || ''}\n\n` +
    `_Baixando ${tipo === 'audio' ? 'o áudio' : 'o vídeo'}…_`
  );
}

async function baixarAudio(c) {
  const busca = c.resto.trim();
  if (!busca) return c.responder(`Use: ${c.p}${c.cmd} <nome da música ou link>\nEx.: ${c.p}${c.cmd} Evidências Chitãozinho e Xororó`);
  await comFila(c, async () => {
    const v = await Y.informacoes(busca);
    if (v.is_live) throw new Error('não dá para baixar transmissões ao vivo.');
    if (v.duration > 30 * 60) throw new Error('o áudio tem mais de 30 minutos.');
    const url = v.webpage_url || v.original_url || busca;
    if (v.thumbnail) await c.sock.sendMessage(c.de, { image: { url: v.thumbnail }, caption: cartao(v, 'audio') }, { quoted: c.msg }).catch(() => c.responder(cartao(v, 'audio')));
    else await c.responder(cartao(v, 'audio'));
    const { buffer, ext } = await Y.baixar(url, FORMATO_AUDIO, LIMITE());
    const nome = `${(v.title || 'audio').replace(/[\\/:*?"<>|]/g, '').slice(0, 80)}.${ext}`;
    if (MIME_AUDIO[ext] && ext !== 'webm') {
      await c.sock.sendMessage(c.de, { audio: buffer, mimetype: MIME_AUDIO[ext], fileName: nome }, { quoted: c.msg });
    } else {
      await c.sock.sendMessage(c.de, { document: buffer, mimetype: MIME_AUDIO[ext] || 'application/octet-stream', fileName: nome }, { quoted: c.msg });
    }
  });
}

async function baixarVideo(c, { exigirLink = false, comoDocumento = false } = {}) {
  const busca = c.resto.trim();
  if (!busca || (exigirLink && !ehLink(busca))) {
    return c.responder(`Use: ${c.p}${c.cmd} <link>${exigirLink ? '' : ' (ou nome do vídeo)'}\nEx.: ${c.p}${c.cmd} https://...`);
  }
  await comFila(c, async () => {
    const v = await Y.informacoes(busca);
    if (v.is_live) throw new Error('não dá para baixar transmissões ao vivo.');
    const url = v.webpage_url || v.original_url || busca;
    const { buffer, ext } = await Y.baixar(url, FORMATO_VIDEO, LIMITE());
    const legenda = `🎬 *${(v.title || v.description || 'Vídeo').slice(0, 200)}*\n👤 ${v.uploader || v.channel || '—'}  ·  ⏱️ ${fmtDur(v.duration)}`;
    if (comoDocumento || ext !== 'mp4' || buffer.length > 64 * 1024 * 1024) {
      await c.sock.sendMessage(c.de, { document: buffer, mimetype: ext === 'mp4' ? 'video/mp4' : 'application/octet-stream', fileName: `video.${ext}`, caption: legenda }, { quoted: c.msg });
    } else {
      await c.sock.sendMessage(c.de, { video: buffer, mimetype: 'video/mp4', caption: legenda }, { quoted: c.msg });
    }
  });
}

export default {
  comandos: [
    {
      nomes: ['play', 'tocar', 'musica', 'ytmp3', 'audio'],
      cat: 'downloads',
      uso: '<nome ou link>',
      desc: 'baixa música do YouTube (ou de um link)',
      run: baixarAudio,
    },
    {
      nomes: ['video', 'playvideo', 'ytmp4', 'yt'],
      cat: 'downloads',
      uso: '<nome ou link>',
      desc: 'baixa vídeo do YouTube (ou de um link)',
      run: (c) => baixarVideo(c),
    },
    {
      nomes: ['tiktok', 'tk', 'tt'],
      cat: 'downloads',
      uso: '<link>',
      desc: 'baixa vídeo do TikTok',
      run: (c) => baixarVideo(c, { exigirLink: true }),
    },
    {
      nomes: ['insta', 'instagram', 'ig', 'reels'],
      cat: 'downloads',
      uso: '<link>',
      desc: 'baixa vídeo/reels do Instagram',
      run: (c) => baixarVideo(c, { exigirLink: true }),
    },
    {
      nomes: ['face', 'facebook', 'fb'],
      cat: 'downloads',
      uso: '<link>',
      desc: 'baixa vídeo do Facebook',
      run: (c) => baixarVideo(c, { exigirLink: true }),
    },
    {
      nomes: ['twitter', 'x', 'tw'],
      cat: 'downloads',
      uso: '<link>',
      desc: 'baixa vídeo do X/Twitter',
      run: (c) => baixarVideo(c, { exigirLink: true }),
    },
    {
      nomes: ['baixar', 'download', 'dl'],
      cat: 'downloads',
      uso: '<link>',
      desc: 'baixa vídeo de quase qualquer site (Kwai, Pinterest…)',
      run: (c) => baixarVideo(c, { exigirLink: true }),
    },
    {
      nomes: ['videodoc', 'viddoc'],
      cat: 'downloads',
      uso: '<nome ou link>',
      desc: 'baixa o vídeo e envia como arquivo (qualidade original)',
      run: (c) => baixarVideo(c, { comoDocumento: true }),
    },
    {
      nomes: ['pesquisayt', 'ytsearch', 'buscayt'],
      cat: 'downloads',
      uso: '<pesquisa>',
      desc: 'mostra o primeiro resultado do YouTube',
      run: async (c) => {
        if (!c.resto) return c.responder(`Use: ${c.p}pesquisayt <o que procurar>`);
        await comFila(c, async () => {
          const v = await Y.informacoes(c.resto);
          const txt = cartao(v, 'video').replace(/\n\n_Baixando.*$/s, `\n\n🎵 ${c.p}play ${v.webpage_url}\n🎬 ${c.p}video ${v.webpage_url}`);
          if (v.thumbnail) await c.sock.sendMessage(c.de, { image: { url: v.thumbnail }, caption: txt }, { quoted: c.msg });
          else await c.responder(txt);
        });
      },
    },
  ],
};
