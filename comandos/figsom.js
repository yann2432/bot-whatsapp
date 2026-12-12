// Figurinhas com som (recurso novo do WhatsApp, nov/2026).
// No protocolo, é uma figurinha comum (stickerMessage) carregando um audioMessage,
// dentro de um envelope "audioStickerMessage" para apps antigos ignorarem.
import { spawn, spawnSync } from 'child_process';
import { prepareWAMessageMedia, generateWAMessageFromContent } from 'baileys';
import * as U from '../lib/utils.js';

let sharp = null;
try { sharp = (await import('sharp')).default; } catch {}

const MAX_SEG = 10;
const ESPERA_MS = 2 * 60e3;

// ffmpeg é opcional: com ele, qualquer áudio (mp3, m4a…) é convertido e cortado em 10s
const temFfmpeg = (() => {
  try { return spawnSync('ffmpeg', ['-version'], { timeout: 5000 }).status === 0; } catch { return false; }
})();

function paraOpus(buf) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-t', String(MAX_SEG), '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '64k', '-f', 'ogg', 'pipe:1']);
    const saida = [];
    p.stdout.on('data', (d) => saida.push(d));
    p.on('error', reject);
    p.on('close', (cod) => (cod === 0 ? resolve(Buffer.concat(saida)) : reject(new Error('não consegui converter o áudio'))));
    p.stdin.on('error', () => {});
    p.stdin.end(buf);
  });
}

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

// Acha a mensagem de áudio (a própria ou a respondida)
function audioDe(c) {
  return U.midiaDe(c, 'audioMessage');
}

async function prepararImagem(c) {
  const alvo = U.midiaDe(c, 'imageMessage');
  if (alvo) {
    const buf = await c.baixar(alvo);
    return sharp(buf, { autoOrient: true })
      .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 80 })
      .toBuffer();
  }
  const fig = U.midiaDe(c, 'stickerMessage');
  if (fig) return c.baixar(fig); // figurinha já está em webp
  return null;
}

async function prepararAudio(c, alvo) {
  const am = alvo.message.audioMessage;
  let buf = await c.baixar(alvo);
  let seg = Number(am.seconds) || 0;
  if (temFfmpeg) {
    buf = await paraOpus(buf);
    seg = Math.min(seg || MAX_SEG, MAX_SEG);
  } else {
    if (!/opus/i.test(am.mimetype || '')) {
      throw new Error('Esse áudio não está no formato de áudio de voz. Grave um *áudio de voz* (segurando o microfone) ou peça ao dono para instalar o ffmpeg no servidor.');
    }
    if (seg > MAX_SEG) throw new Error(`Áudio muito longo (${seg}s). O máximo é ${MAX_SEG} segundos.`);
  }
  return { audio: buf, seconds: Math.max(1, seg) };
}

async function enviarFigSom(c, webp, { audio, seconds }) {
  const opcoes = { upload: c.sock.waUploadToServer };
  const fig = await prepareWAMessageMedia({ sticker: webp }, opcoes);
  const aud = await prepareWAMessageMedia({ audio, mimetype: 'audio/ogg; codecs=opus', ptt: true, seconds }, opcoes);
  fig.stickerMessage.audioMessage = aud.audioMessage;
  const msg = generateWAMessageFromContent(
    c.de,
    { audioStickerMessage: { message: { stickerMessage: fig.stickerMessage } } },
    { userJid: c.sock.user.id }
  );
  await c.sock.relayMessage(c.de, msg.message, { messageId: msg.key.id });
}

async function tentarConcluir(c, p) {
  if (!p.webp || !p.audio) return false;
  pendentes.delete(chave(c));
  clearTimeout(p.timer);
  await c.reagir('⏳');
  await enviarFigSom(c, p.webp, p.audio);
  await c.reagir('✅');
  return true;
}

async function falha(c, e) {
  pendentes.delete(chave(c));
  await c.responder(`❌ ${e.message}`);
}

export default {
  // recebe a imagem/áudio que faltava, mandados sem comando
  aoMensagem: async (c) => {
    const p = pendentes.get(chave(c));
    if (!p) return false;
    try {
      if (!p.audio && c.m.audioMessage) {
        guardar(c, { audio: await prepararAudio(c, c.msg) });
        return tentarConcluir(c, pendentes.get(chave(c)));
      }
      if (!p.webp && (c.m.imageMessage || c.m.stickerMessage)) {
        guardar(c, { webp: await prepararImagem(c) });
        return tentarConcluir(c, pendentes.get(chave(c)));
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
      desc: `figurinha com áudio (imagem + áudio de até ${MAX_SEG}s)`,
      run: async (c) => {
        if (!sharp) return c.responder('❌ Indisponível: a biblioteca de imagens (sharp) não instalou no servidor.');
        try {
          const webp = await prepararImagem(c);
          const alvoAudio = audioDe(c);
          const audio = alvoAudio ? await prepararAudio(c, alvoAudio) : null;
          const p = guardar(c, { ...(webp ? { webp } : {}), ...(audio ? { audio } : {}) });
          if (await tentarConcluir(c, p)) return;
          if (p.webp) return c.responder(`🎙️ Imagem recebida! Agora mande o *áudio* (de voz, até ${MAX_SEG}s) que vai tocar na figurinha.\n_(você tem 2 minutos)_`);
          if (p.audio) return c.responder('🖼️ Áudio recebido! Agora mande a *imagem* (ou uma figurinha) da figurinha.\n_(você tem 2 minutos)_');
          pendentes.delete(chave(c));
          return c.responder(
            `🔊 *FIGURINHA COM ÁUDIO*\n\n` +
            `1️⃣ Mande uma imagem com a legenda *${c.p}figsom* (ou responda uma imagem/figurinha com ${c.p}figsom)\n` +
            `2️⃣ Depois mande um *áudio de voz* de até ${MAX_SEG}s\n\n` +
            `Também funciona ao contrário: responda um áudio com ${c.p}figsom e depois mande a imagem.\n` +
            `Para ouvir, toque na figurinha. 🔈`
          );
        } catch (e) {
          return falha(c, e);
        }
      },
    },
    {
      nomes: ['pegaraudio', 'audiodafig', 'extrairaudio'],
      cat: 'imagens',
      desc: 'tira o áudio de uma figurinha com som (responda a figurinha)',
      run: async (c) => {
        const q = c.ctx?.quotedMessage && U.desembrulhar(c.ctx.quotedMessage);
        const am = q?.stickerMessage?.audioMessage;
        if (!am) return c.responder(`❌ Responda uma *figurinha com áudio* com ${c.p}pegaraudio`);
        const buf = await c.baixar({ key: { remoteJid: c.de, id: c.ctx.stanzaId, participant: c.ctx.participant }, message: { audioMessage: am } });
        await c.sock.sendMessage(c.de, { audio: buf, mimetype: am.mimetype || 'audio/ogg; codecs=opus', ptt: true }, { quoted: c.msg });
      },
    },
  ],
};
