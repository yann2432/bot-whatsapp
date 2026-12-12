// Áudio & vídeo: efeitos de voz, efeitos de vídeo, voz do Google, transcrição, conversões.
// Ideias inspiradas no bot dyno (MIT), reescritas do zero para este bot.
let sharp = null;
try { sharp = (await import('sharp')).default; } catch {}
import config from '../lib/config.js';
import * as FF from '../lib/ffmpeg.js';
import * as U from '../lib/utils.js';

const T_AUDIO = '🎧 EFEITOS DE ÁUDIO';
const T_VIDEO = '🎬 EFEITOS DE VÍDEO';
const MAX_AUDIO_SEG = 300; // corta áudios muito longos (5 min)
const MAX_VIDEO_SEG = 60;

// áudio ou vídeo mandado/respondido
const alvoAudio = (c) => U.midiaDe(c, 'audioMessage') || U.midiaDe(c, 'videoMessage');
const alvoVideo = (c) => U.midiaDe(c, 'videoMessage');

async function trabalhar(c, titulo, tarefa) {
  await c.reagir('⏳');
  try {
    await tarefa();
    await c.reagir('✅');
  } catch (e) {
    await c.reagir('❌');
    console.error(`[audio] ${c.cmd}:`, e.message);
    const msg = /does not contain any stream|matches no streams|Output file.*does not contain|arquivo vazio/i.test(e.message)
      ? 'esse arquivo não tem som.'
      : e.message.length < 160 ? e.message : 'não consegui processar esse arquivo.';
    await c.responder(U.caixa(titulo, ['❌ Não deu certo:', `_${msg}_`]));
  }
}

// ---------- efeitos de voz (todos começam normalizando para 44.1 kHz) ----------
const EFEITOS_AUDIO = [
  { nomes: ['grave', 'vozgrossa'], desc: 'voz grossa', filtro: 'asetrate=44100*0.75,aresample=44100,atempo=1.3333' },
  { nomes: ['vozfina', 'vozmenino', 'fina'], desc: 'voz fininha', filtro: 'asetrate=44100*1.3,aresample=44100,atempo=0.7692' },
  { nomes: ['esquilo', 'chipmunk'], desc: 'voz de esquilo (rápida e aguda)', filtro: 'asetrate=44100*1.6,aresample=44100' },
  { nomes: ['monstro', 'demonio'], desc: 'voz de monstro', filtro: 'asetrate=44100*0.6,aresample=44100,atempo=1.6667,aecho=0.8:0.6:40:0.3' },
  { nomes: ['robo', 'robot'], desc: 'voz de robô', filtro: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75" },
  { nomes: ['radio', 'telefone'], desc: 'som de rádio/telefone', filtro: 'highpass=f=300,lowpass=f=3400,volume=1.6' },
  { nomes: ['eco', 'echo'], desc: 'eco', filtro: 'aecho=0.8:0.88:60|120:0.4|0.25' },
  { nomes: ['bass', 'grave2'], desc: 'grave reforçado', filtro: 'bass=g=12:f=110:w=0.6,alimiter=limit=0.95' },
  { nomes: ['estourar', 'estourado', 'earrape'], desc: 'áudio estourado 💥', filtro: 'equalizer=f=90:width_type=o:width=2:g=25,volume=4,alimiter=limit=0.98' },
  { nomes: ['lento', 'audiolento', 'slow'], desc: 'áudio mais lento', filtro: 'atempo=0.75' },
  { nomes: ['rapido', 'audiorapido', 'fast'], desc: 'áudio mais rápido', filtro: 'atempo=1.5' },
  { nomes: ['reverso', 'audiocontrario', 'reverse'], desc: 'áudio de trás pra frente', filtro: 'areverse' },
  { nomes: ['nightcore'], desc: 'nightcore (agudo e acelerado)', filtro: 'asetrate=44100*1.25,aresample=44100' },
  { nomes: ['slowed', 'vaporwave'], desc: 'slowed + reverb', filtro: 'asetrate=44100*0.85,aresample=44100,aecho=0.8:0.9:90|180:0.35|0.2' },
  { nomes: ['8d', 'audio8d'], desc: 'áudio 8D (use fone 🎧)', filtro: 'apulsator=hz=0.09', estereo: true },
];

function comandoEfeitoAudio(ef) {
  return {
    nomes: ef.nomes,
    cat: 'audio',
    uso: '(responda um áudio)',
    desc: ef.desc,
    run: async (c) => {
      const alvo = alvoAudio(c);
      if (!alvo) return c.responder(U.caixa(T_AUDIO, ['🎙️ Responda um *áudio* (ou vídeo)', `com *${c.p}${c.cmd}*`, '', `✨ Efeito: _${ef.desc}_`]));
      await trabalhar(c, T_AUDIO, async () => {
        const buf = await c.baixar(alvo);
        const saida = await FF.converter(
          buf,
          ['-t', String(MAX_AUDIO_SEG), '-vn', '-af', `aresample=44100,${ef.filtro}`, '-ac', ef.estereo ? '2' : '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', ef.estereo ? '96k' : '64k', '-f', 'ogg'],
          'ogg', 'bin', [], 180000
        );
        await c.sock.sendMessage(c.de, { audio: saida, mimetype: 'audio/ogg; codecs=opus', ptt: !ef.estereo }, { quoted: c.msg });
      });
    },
  };
}

// ---------- efeitos de vídeo ----------
const EFEITOS_VIDEO = [
  { nomes: ['videolento', 'slowvid'], desc: 'vídeo em câmera lenta', vf: 'setpts=2.0*PTS', af: 'atempo=0.5' },
  { nomes: ['videorapido', 'fastvid'], desc: 'vídeo acelerado', vf: 'setpts=0.5*PTS', af: 'atempo=2.0' },
  { nomes: ['videoreverso', 'videocontrario', 'reversevid'], desc: 'vídeo de trás pra frente', vf: 'reverse', af: 'areverse', maxSeg: 20 },
];

function comandoEfeitoVideo(ef) {
  return {
    nomes: ef.nomes,
    cat: 'audio',
    uso: '(responda um vídeo)',
    desc: ef.desc,
    run: async (c) => {
      const alvo = alvoVideo(c);
      if (!alvo) return c.responder(U.caixa(T_VIDEO, ['🎬 Responda um *vídeo*', `com *${c.p}${c.cmd}*`, '', `✨ Efeito: _${ef.desc}_`]));
      await trabalhar(c, T_VIDEO, async () => {
        const buf = await c.baixar(alvo);
        const seg = ef.maxSeg || MAX_VIDEO_SEG;
        const saida = await FF.converter(
          buf,
          ['-t', String(seg), '-vf', `${ef.vf},scale=-2:min(720\\,trunc(ih/2)*2)`, '-af', ef.af, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'],
          'mp4', 'mp4', [], 300000
        );
        await c.sock.sendMessage(c.de, { video: saida, mimetype: 'video/mp4', caption: `🎬 _${ef.desc}_` }, { quoted: c.msg });
      });
    },
  };
}

// ---------- voz do Google (texto -> áudio) ----------
const IDIOMAS = ['pt', 'en', 'es', 'fr', 'it', 'de', 'ja', 'ko', 'ru', 'zh', 'ar', 'hi', 'tr', 'nl', 'pl'];

function pedacos(texto, max = 180) {
  const partes = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/)) {
    if ((atual + ' ' + palavra).trim().length > max) {
      if (atual) partes.push(atual);
      atual = palavra.slice(0, max);
    } else atual = (atual + ' ' + palavra).trim();
  }
  if (atual) partes.push(atual);
  return partes;
}

async function vozGoogle(texto, idioma) {
  const tl = idioma === 'pt' ? 'pt-BR' : idioma;
  const mp3s = [];
  for (const parte of pedacos(texto)) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(parte)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`o serviço de voz não respondeu (HTTP ${r.status}).`);
    mp3s.push(Buffer.from(await r.arrayBuffer()));
  }
  return Buffer.concat(mp3s);
}

// ---------- transcrição (Groq Whisper, chave grátis em console.groq.com) ----------
const chaveGroq = () => config.chaveGroq || process.env.GROQ_API_KEY || '';

async function transcrever(buf) {
  const mp3 = await FF.converter(buf, ['-t', '600', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '48k', '-f', 'mp3'], 'mp3', 'bin', [], 180000);
  const form = new FormData();
  form.append('file', new Blob([mp3], { type: 'audio/mpeg' }), 'audio.mp3');
  form.append('model', 'whisper-large-v3-turbo');
  form.append('language', 'pt');
  const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chaveGroq()}` },
    body: form,
    signal: AbortSignal.timeout(120000),
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('a chave da Groq (chaveGroq) está errada.');
  if (!r.ok) throw new Error(j.error?.message?.slice(0, 150) || `o serviço de transcrição falhou (HTTP ${r.status}).`);
  return (j.text || '').trim();
}

export default {
  comandos: [
    ...EFEITOS_AUDIO.map(comandoEfeitoAudio),
    ...EFEITOS_VIDEO.map(comandoEfeitoVideo),
    {
      nomes: ['falar', 'tts', 'gtts', 'voz'],
      cat: 'audio',
      uso: '[idioma] <texto>',
      desc: 'transforma texto em áudio',
      run: async (c) => {
        let idioma = 'pt';
        let texto = c.resto;
        if (IDIOMAS.includes((c.args[0] || '').toLowerCase()) && c.args.length > 1) {
          idioma = c.args[0].toLowerCase();
          texto = c.args.slice(1).join(' ');
        }
        if (!texto && c.ctx?.quotedMessage) texto = U.textoDe(U.desembrulhar(c.ctx.quotedMessage));
        if (!texto) return c.responder(U.caixa('🗣️ FALAR', [`Use: *${c.p}falar* <texto>`, `ou: *${c.p}falar en* hello world`, '', `🌍 Idiomas: ${IDIOMAS.join(', ')}`]));
        if (texto.length > 600) return c.responder(U.caixa('🗣️ FALAR', ['❌ Texto grande demais.', 'O máximo é *600 letras*.']));
        await trabalhar(c, '🗣️ FALAR', async () => {
          const mp3 = await vozGoogle(texto, idioma);
          const ogg = await FF.converter(mp3, ['-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k', '-f', 'ogg'], 'ogg', 'mp3');
          await c.sock.sendMessage(c.de, { audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: c.msg });
        });
      },
    },
    {
      nomes: ['transcrever', 'transcrição', 'transcricao', 'paratexto'],
      cat: 'audio',
      uso: '(responda um áudio)',
      desc: 'transforma áudio em texto',
      run: async (c) => {
        const alvo = alvoAudio(c);
        if (!alvo) return c.responder(U.caixa('📝 TRANSCREVER', ['🎙️ Responda um *áudio* (ou vídeo)', `com *${c.p}transcrever*`]));
        if (!chaveGroq()) {
          return c.responder(U.caixa('📝 TRANSCREVER', [
            '⚙️ Falta configurar a transcrição.',
            '',
            '1️⃣ Crie uma chave *grátis* em',
            '    console.groq.com/keys',
            '2️⃣ Coloque no config.js:',
            "    chaveGroq: 'gsk_...'",
            '3️⃣ Reinicie o bot',
          ], '💡 Só o dono precisa fazer isso uma vez'));
        }
        await trabalhar(c, '📝 TRANSCREVER', async () => {
          const texto = await transcrever(await c.baixar(alvo));
          await c.responder(U.caixa('📝 TRANSCRIÇÃO', texto ? texto.match(/.{1,60}(\s|$)/g).map((l) => l.trim()) : ['_(não consegui ouvir nada)_']));
        });
      },
    },
    {
      nomes: ['tomp3', 'mp3', 'extrairsom', 'somdovideo'],
      cat: 'audio',
      uso: '(responda um vídeo)',
      desc: 'tira o som de um vídeo (mp3)',
      run: async (c) => {
        const alvo = alvoVideo(c) || U.midiaDe(c, 'audioMessage');
        if (!alvo) return c.responder(U.caixa('🎵 PARA MP3', ['🎬 Responda um *vídeo* com', `*${c.p}tomp3* para pegar só o som.`]));
        await trabalhar(c, '🎵 PARA MP3', async () => {
          const mp3 = await FF.converter(await c.baixar(alvo), ['-vn', '-c:a', 'libmp3lame', '-b:a', '160k', '-f', 'mp3'], 'mp3', 'bin', [], 180000);
          await c.sock.sendMessage(c.de, { audio: mp3, mimetype: 'audio/mpeg' }, { quoted: c.msg });
        });
      },
    },
    {
      nomes: ['paravoz', 'tovoice', 'ptt'],
      cat: 'audio',
      uso: '(responda um áudio)',
      desc: 'transforma música/áudio em áudio de voz',
      run: async (c) => {
        const alvo = alvoAudio(c);
        if (!alvo) return c.responder(U.caixa('🎙️ PARA VOZ', ['Responda uma *música* ou *vídeo*', `com *${c.p}paravoz*`]));
        await trabalhar(c, '🎙️ PARA VOZ', async () => {
          const ogg = await FF.converter(await c.baixar(alvo), ['-t', String(MAX_AUDIO_SEG), '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '64k', '-f', 'ogg'], 'ogg', 'bin', [], 180000);
          await c.sock.sendMessage(c.de, { audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: c.msg });
        });
      },
    },
    {
      nomes: ['togif', 'paragif', 'gif'],
      cat: 'audio',
      uso: '(responda figurinha animada)',
      desc: 'figurinha animada vira GIF',
      run: async (c) => {
        const alvo = U.midiaDe(c, 'stickerMessage');
        if (!alvo) return c.responder(U.caixa('🎞️ PARA GIF', ['Responda uma *figurinha animada*', `com *${c.p}togif*`]));
        await trabalhar(c, '🎞️ PARA GIF', async () => {
          if (!sharp) throw new Error('a biblioteca de imagens (sharp) não instalou no servidor.');
          const webp = await c.baixar(alvo);
          const meta = await sharp(webp, { animated: true }).metadata();
          if (!meta.pages || meta.pages < 2) throw new Error(`essa figurinha não é animada. Use *${c.p}toimg*.`);
          const gif = await sharp(webp, { animated: true }).gif().toBuffer();
          const mp4 = await FF.converter(gif, ['-movflags', '+faststart', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast'], 'mp4', 'gif');
          await c.sock.sendMessage(c.de, { video: mp4, gifPlayback: true, caption: '🎞️ Prontinho!' }, { quoted: c.msg });
        });
      },
    },
  ],
};
