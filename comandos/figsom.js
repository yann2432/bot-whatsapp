// Figurinhas com som (recurso novo do WhatsApp).
// No protocolo, é uma figurinha comum (stickerMessage) carregando um audioMessage,
// dentro de um envelope "audioStickerMessage" para apps antigos ignorarem.
//
// Jeitos de usar:
//   • vídeo com som + legenda !figsom  -> figurinha animada com o som do vídeo (1 passo)
//   • imagem/figurinha + !figsom, depois um áudio (ou o contrário)          (2 passos)
import { prepareWAMessageMedia, generateWAMessageFromContent } from 'baileys';
import * as U from '../lib/utils.js';
import * as FF from '../lib/ffmpeg.js';

let sharp = null;
try { sharp = (await import('sharp')).default; } catch {}

const MAX_SEG = 10;
const ESPERA_MS = 2 * 60e3;
const TITULO = '🔊 FIGURINHA COM ÁUDIO';

// pedidos esperando a segunda parte (imagem ou áudio), por pessoa
const pendentes = new Map();
const chave = (c) => `${c.de}|${c.autor}`;

function guardar(c, dados) {
  const k = chave(c);
  clearTimeout(pendentes.get(k)?.timer);
  const p = { ...pendentes.get(k), ...dados };
  p.timer = setTimeout(() => pendentes.delete(k), ESPERA_MS);
  pendentes.set(k, p);
  return p;
}

// mensagem do próprio pedido ou a respondida
const midia = (c, tipo) => U.midiaDe(c, tipo);
const conteudo = (c, alvo, tipo) => (alvo === c.msg ? c.m[tipo] : alvo.message[tipo]);

async function imagemParaWebp(buf) {
  return sharp(buf, { autoOrient: true })
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 80 })
    .toBuffer();
}

// imagem ou figurinha -> { webp, animada }
async function prepararImagem(c) {
  const img = midia(c, 'imageMessage');
  if (img) return { webp: await imagemParaWebp(await c.baixar(img)), animada: false };
  const fig = midia(c, 'stickerMessage');
  if (fig) return { webp: await c.baixar(fig), animada: !!conteudo(c, fig, 'stickerMessage')?.isAnimated };
  return null;
}

async function prepararAudio(c, alvo) {
  const am = conteudo(c, alvo, 'audioMessage');
  const buf = await c.baixar(alvo);
  const seg = Number(am?.seconds) || MAX_SEG;
  try {
    return { audio: await FF.paraOpus(buf, MAX_SEG), seconds: Math.max(1, Math.min(seg, MAX_SEG)) };
  } catch (e) {
    // sem ffmpeg: aceita só áudio de voz curto, que já vem no formato certo
    if (!/opus/i.test(am?.mimetype || '')) throw new Error('não consegui converter esse áudio. Tente gravar um *áudio de voz* (segurando o microfone).');
    if (seg > MAX_SEG) throw new Error(`o áudio tem ${seg}s. O máximo é *${MAX_SEG} segundos*.`);
    return { audio: buf, seconds: Math.max(1, seg) };
  }
}

// vídeo com som -> figurinha animada + áudio (tudo de uma vez)
async function prepararVideo(c, alvo) {
  const vm = conteudo(c, alvo, 'videoMessage');
  const buf = await c.baixar(alvo);
  if (vm?.gifPlayback) throw new Error('GIFs não têm som. Mande um *vídeo com áudio*, ou use um GIF + um áudio separado.');
  let webp;
  let animada = true;
  try {
    webp = await FF.paraFigurinhaAnimada(buf, MAX_SEG);
    if (webp.length > 1024 * 1024) throw new Error('grande demais');
  } catch {
    // se a animação ficar pesada demais, usa o primeiro quadro (figurinha parada)
    webp = await imagemParaWebp(await FF.primeiroQuadro(buf));
    animada = false;
  }
  const audio = await FF.paraOpus(buf, MAX_SEG);
  const seconds = Math.max(1, Math.min(Number(vm?.seconds) || MAX_SEG, MAX_SEG));
  return { webp, animada, audio: { audio, seconds } };
}

async function enviarFigSom(c, { webp, animada }, { audio, seconds }) {
  const opcoes = { upload: c.sock.waUploadToServer };
  const fig = await prepareWAMessageMedia({ sticker: webp }, opcoes);
  const aud = await prepareWAMessageMedia({ audio, mimetype: 'audio/ogg; codecs=opus', ptt: true, seconds }, opcoes);
  if (animada) fig.stickerMessage.isAnimated = true;
  fig.stickerMessage.audioMessage = aud.audioMessage;
  const msg = generateWAMessageFromContent(
    c.de,
    { audioStickerMessage: { message: { stickerMessage: fig.stickerMessage } } },
    { userJid: c.sock.user.id, quoted: c.msg }
  );
  await c.sock.relayMessage(c.de, msg.message, { messageId: msg.key.id });
}

async function tentarConcluir(c, p) {
  if (!p.imagem || !p.audio) return false;
  pendentes.delete(chave(c));
  clearTimeout(p.timer);
  await c.reagir('⏳');
  await enviarFigSom(c, p.imagem, p.audio);
  await c.reagir('✅');
  return true;
}

async function falha(c, e) {
  pendentes.delete(chave(c));
  await c.reagir('❌');
  console.error('[figsom]', e.message);
  await c.responder(U.caixa(TITULO, [`❌ Não deu certo: ${e.message}`], `💡 Digite ${c.p}figsom para ver como usar`));
}

const ajuda = (c) =>
  U.caixa(
    TITULO,
    [
      '🎬 *Jeito rápido (vídeo com som)*',
      `Mande um vídeo com a legenda *${c.p}figsom*`,
      `ou responda um vídeo com *${c.p}figsom*.`,
      'Vira uma figurinha animada com o som do vídeo.',
      '',
      '🖼️ *Imagem + áudio*',
      `1️⃣ Mande uma imagem com a legenda *${c.p}figsom*`,
      `2️⃣ Depois mande um áudio de até *${MAX_SEG}s*`,
      '_(também funciona ao contrário: áudio primeiro)_',
      '',
      `⏱️ O som é cortado em *${MAX_SEG} segundos*.`,
      '🔈 Para ouvir, toque na figurinha.',
    ],
    `💡 ${c.p}pegaraudio tira o som de uma figurinha`
  );

export default {
  // recebe a imagem/áudio que faltava, mandados sem comando
  aoMensagem: async (c) => {
    const p = pendentes.get(chave(c));
    if (!p) return false;
    try {
      if (!p.audio && (c.m.audioMessage || c.m.videoMessage)) {
        await c.reagir('⏳');
        const audio = c.m.audioMessage ? await prepararAudio(c, c.msg) : { audio: await FF.paraOpus(await c.baixar(c.msg), MAX_SEG), seconds: Math.min(Number(c.m.videoMessage.seconds) || MAX_SEG, MAX_SEG) };
        return await tentarConcluir(c, guardar(c, { audio }));
      }
      if (!p.imagem && (c.m.imageMessage || c.m.stickerMessage)) {
        await c.reagir('⏳');
        return await tentarConcluir(c, guardar(c, { imagem: await prepararImagem(c) }));
      }
    } catch (e) {
      await falha(c, e);
      return true;
    }
    return false;
  },

  comandos: [
    {
      nomes: ['figsom', 'figaudio', 'stickeraudio', 'sa'],
      cat: 'imagens',
      uso: '(vídeo, ou imagem + áudio)',
      desc: `figurinha com som (até ${MAX_SEG}s)`,
      run: async (c) => {
        if (!sharp) return c.responder(U.caixa(TITULO, ['❌ Indisponível: a biblioteca de imagens (sharp) não instalou no servidor.']));
        try {
          // 1) vídeo com som: faz tudo de uma vez
          const video = midia(c, 'videoMessage');
          if (video) {
            await c.reagir('⏳');
            const r = await prepararVideo(c, video);
            pendentes.delete(chave(c));
            await enviarFigSom(c, r, r.audio);
            return c.reagir('✅');
          }

          // 2) imagem + áudio (em qualquer ordem)
          const imagem = await prepararImagem(c);
          const alvoAudio = midia(c, 'audioMessage');
          const audio = alvoAudio ? await prepararAudio(c, alvoAudio) : null;
          const p = guardar(c, { ...(imagem ? { imagem } : {}), ...(audio ? { audio } : {}) });
          if (await tentarConcluir(c, p)) return;

          if (p.imagem) {
            return c.responder(U.caixa(TITULO, ['✅ Imagem recebida!', '', `🎙️ Agora mande o *áudio* (até ${MAX_SEG}s)`, 'que vai tocar na figurinha.'], '⏳ Você tem 2 minutos'));
          }
          if (p.audio) {
            return c.responder(U.caixa(TITULO, ['✅ Áudio recebido!', '', '🖼️ Agora mande a *imagem* (ou uma figurinha)', 'que vai virar a figurinha.'], '⏳ Você tem 2 minutos'));
          }
          pendentes.delete(chave(c));
          return c.responder(ajuda(c));
        } catch (e) {
          return falha(c, e);
        }
      },
    },
    {
      nomes: ['pegaraudio', 'audiodafig', 'extrairaudio'],
      cat: 'imagens',
      uso: '(responda a figurinha)',
      desc: 'tira o som de uma figurinha com áudio',
      run: async (c) => {
        const q = c.ctx?.quotedMessage && U.desembrulhar(c.ctx.quotedMessage);
        const am = q?.stickerMessage?.audioMessage;
        if (!am) return c.responder(U.caixa(TITULO, [`❌ Responda uma *figurinha com som* com *${c.p}pegaraudio*`]));
        const buf = await c.baixar({ key: { remoteJid: c.de, id: c.ctx.stanzaId, participant: c.ctx.participant }, message: { audioMessage: am } });
        await c.sock.sendMessage(c.de, { audio: buf, mimetype: am.mimetype || 'audio/ogg; codecs=opus', ptt: true }, { quoted: c.msg });
      },
    },
  ],
};
