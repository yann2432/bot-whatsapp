// Figurinhas com som (recurso novo do WhatsApp).
// No protocolo, é uma figurinha comum (stickerMessage) carregando um audioMessage,
// dentro de um envelope "audioStickerMessage" para apps antigos ignorarem.
//
// Jeitos de usar:
//   • vídeo com som + legenda !figsom  -> figurinha animada com o som do vídeo (1 passo)
//   • imagem/figurinha + !figsom, depois um áudio (ou o contrário)          (2 passos)
import { createCipheriv, createHash, createHmac } from 'crypto';
import { prepareWAMessageMedia, generateWAMessageFromContent, getMediaKeys } from 'baileys';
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

// imagem parada (jpg/png/figurinha) -> PNG 512x512 com fundo transparente
async function imagemParaPng(buf) {
  return sharp(buf, { autoOrient: true })
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

// imagem ou figurinha -> { png } (parada) ou { webp } (figurinha já animada)
async function prepararImagem(c) {
  const img = midia(c, 'imageMessage');
  if (img) return { png: await imagemParaPng(await c.baixar(img)) };
  const fig = midia(c, 'stickerMessage');
  if (!fig) return null;
  const buf = await c.baixar(fig);
  if (conteudo(c, fig, 'stickerMessage')?.isAnimated) return { webp: buf };
  return { png: await imagemParaPng(buf) };
}

// áudio (ou vídeo) mandado/respondido -> { audio, seconds, duracao }
async function prepararAudio(c, alvo) {
  return FF.audioDaFigurinha(await c.baixar(alvo), MAX_SEG);
}

// vídeo com som -> animação + áudio, com a mesma duração
async function prepararVideo(c, alvo) {
  const vm = conteudo(c, alvo, 'videoMessage');
  if (vm?.gifPlayback) throw new Error('GIF não tem som. Mande um *vídeo com áudio*, ou um GIF com *' + c.p + 'figsom* e depois um áudio.');
  const buf = await c.baixar(alvo);
  const audio = await FF.audioDaFigurinha(buf, MAX_SEG);
  const webp = await FF.paraFigurinhaAnimada(buf, Math.min(MAX_SEG, Math.max(1, audio.duracao)));
  return { imagem: { webp }, audio };
}

// streamingSidecar: o WhatsApp usa para tocar o áudio da figurinha.
// HMAC de cada bloco de 64 KB do áudio cifrado (mesma chave do upload).
async function criarSidecar(audio, mediaKey) {
  const { iv, cipherKey, macKey } = await getMediaKeys(Buffer.from(mediaKey), 'audio');
  const cifra = createCipheriv('aes-256-cbc', cipherKey, iv);
  const cifrado = Buffer.concat([cifra.update(audio), cifra.final()]);
  const partes = [];
  for (let ini = 0; ini < cifrado.length; ini += 65536) {
    const anterior = ini === 0 ? iv : cifrado.subarray(ini - 16, ini);
    partes.push(createHmac('sha256', macKey).update(anterior).update(cifrado.subarray(ini, ini + 65536)).digest().subarray(0, 10));
  }
  return Buffer.concat(partes);
}

// Monta e envia: Message.audioStickerMessage(134) -> message(1) -> stickerMessage(26) -> audioMessage(26)
async function enviarFigSom(c, imagem, { audio, seconds, duracao }) {
  // figurinha com som precisa ser animada e com a duração do áudio
  const webp = imagem.webp || (await FF.paraFigurinhaAnimada(imagem.png, Math.max(1, Math.min(MAX_SEG, duracao)), { imagemParada: true }));
  if (webp.length > FF.MAX_FIGURINHA) throw new Error('a animação ficou pesada demais. Tente um vídeo mais curto ou mais simples.');

  const opcoes = { upload: c.sock.waUploadToServer, mediaUploadTimeoutMs: 60000 };
  const [vis, aud, onda] = await Promise.all([
    prepareWAMessageMedia({ sticker: webp, isAnimated: true, width: 512, height: 512 }, opcoes),
    prepareWAMessageMedia({ audio, mimetype: 'audio/ogg; codecs=opus', seconds }, opcoes),
    FF.formaDeOnda(audio),
  ]);
  const am = aud.audioMessage;
  am.mimetype = 'audio/ogg; codecs=opus';
  am.seconds = seconds;
  am.ptt = false;
  am.streamingSidecar = await criarSidecar(audio, am.mediaKey);
  if (onda) am.waveform = onda;

  const st = vis.stickerMessage;
  st.isAnimated = true;
  st.width = 512;
  st.height = 512;
  st.premium = 0;
  st.audioMessage = am;

  const msg = generateWAMessageFromContent(c.de, { audioStickerMessage: { message: { stickerMessage: st } } }, { userJid: c.sock.user.id });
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
        return await tentarConcluir(c, guardar(c, { audio: await prepararAudio(c, c.msg) }));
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
            await enviarFigSom(c, r.imagem, r.audio);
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
