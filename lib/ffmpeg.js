// ffmpeg (converte vídeos e áudios). Usa o do sistema se existir; senão baixa
// sozinho um ffmpeg pronto (projeto ffmpeg-static no GitHub) para a pasta bin/.
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import { spawn, spawnSync } from 'child_process';
import { RAIZ } from './estado.js';

const VERSAO = 'b6.1.1';
const PASTA = path.join(RAIZ, 'bin');
const ARQ = path.join(PASTA, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');

function plataforma() {
  if (process.platform === 'win32') return 'win32-x64';
  if (process.platform === 'darwin') return process.arch === 'arm64' ? 'darwin-arm64' : 'darwin-x64';
  return process.arch === 'arm64' ? 'linux-arm64' : 'linux-x64';
}

const funciona = (bin) => {
  try { return spawnSync(bin, ['-hide_banner', '-version'], { timeout: 8000 }).status === 0; } catch { return false; }
};

let caminho = null;
let baixando = null;

async function baixar() {
  fs.mkdirSync(PASTA, { recursive: true });
  const url = `https://github.com/eugeneware/ffmpeg-static/releases/download/${VERSAO}/ffmpeg-${plataforma()}.gz`;
  console.log('[ffmpeg] baixando o ffmpeg (só na primeira vez, ~28 MB)…');
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error(`não consegui baixar o ffmpeg (HTTP ${r.status})`);
  const tmp = `${ARQ}.tmp`;
  fs.writeFileSync(tmp, zlib.gunzipSync(Buffer.from(await r.arrayBuffer())));
  fs.chmodSync(tmp, 0o755);
  fs.renameSync(tmp, ARQ);
  if (!funciona(ARQ)) throw new Error('o ffmpeg baixado não funciona neste servidor');
  console.log('[ffmpeg] pronto.');
  return ARQ;
}

// Devolve o caminho do ffmpeg (baixando se precisar)
export function garantirFfmpeg() {
  if (caminho) return Promise.resolve(caminho);
  if (funciona('ffmpeg')) return Promise.resolve((caminho = 'ffmpeg'));
  if (fs.existsSync(ARQ) && funciona(ARQ)) return Promise.resolve((caminho = ARQ));
  baixando ||= baixar()
    .then((p) => (caminho = p))
    .finally(() => { baixando = null; });
  return baixando;
}

// Roda o ffmpeg com uma entrada (Buffer) e devolve a saída (Buffer).
// Usa arquivos temporários: vídeos MP4 do WhatsApp não podem ser lidos por "pipe".
export async function converter(entrada, argsSaida, extSaida, extEntrada = 'bin', argsEntrada = [], tempoMax = 120000) {
  const bin = await garantirFfmpeg();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-ff-'));
  const ent = path.join(dir, `entrada.${extEntrada}`);
  const sai = path.join(dir, `saida.${extSaida}`);
  try {
    fs.writeFileSync(ent, entrada);
    await new Promise((resolve, reject) => {
      const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', ...argsEntrada, '-i', ent, ...argsSaida, sai], { windowsHide: true });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      const timer = setTimeout(() => p.kill('SIGKILL'), tempoMax);
      p.on('error', reject);
      p.on('close', (cod) => {
        clearTimeout(timer);
        cod === 0 ? resolve() : reject(new Error(err.trim().split('\n').pop() || `ffmpeg saiu com código ${cod}`));
      });
    });
    const out = fs.existsSync(sai) ? fs.readFileSync(sai) : Buffer.alloc(0);
    if (!out.length) throw new Error('arquivo vazio');
    return out;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Roda o ffmpeg direto com arquivos (para vídeos grandes). Devolve o texto de erro/informação.
function rodarArquivos(bin, args, timeout) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    const timer = setTimeout(() => p.kill('SIGKILL'), timeout);
    p.on('error', reject);
    p.on('close', (cod) => { clearTimeout(timer); resolve({ cod, err }); });
  });
}

// Deixa um vídeo baixado no formato que TODO celular toca no WhatsApp:
// MP4 com vídeo H.264 + áudio AAC, até 720p, com "faststart". Só reconverte se precisar.
export async function paraVideoWhatsApp(entrada, saida) {
  const bin = await garantirFfmpeg();
  const { err: info } = await rodarArquivos(bin, ['-hide_banner', '-i', entrada], 30000);
  const altura = Number((info.match(/Video:.*?, (\d{2,5})x(\d{2,5})/) || [])[2]) || 0;
  const jaServe = /Video: h264/.test(info) && (!/Audio:/.test(info) || /Audio: aac/.test(info)) && altura <= 1080;
  const codecs = jaServe
    ? ['-c', 'copy']
    : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p',
       '-vf', 'scale=-2:min(720\\,trunc(ih/2)*2)', '-c:a', 'aac', '-b:a', '128k', '-ac', '2'];
  const { cod, err } = await rodarArquivos(
    bin,
    ['-hide_banner', '-loglevel', 'error', '-y', '-i', entrada, '-map', '0:v:0', '-map', '0:a:0?', ...codecs, '-movflags', '+faststart', saida],
    15 * 60000
  );
  if (cod !== 0 || !fs.existsSync(saida)) throw new Error('não consegui preparar o vídeo: ' + (err.trim().split('\n').pop() || cod));
  return { reconvertido: !jaServe };
}

// ---------- conversões prontas ----------

// Áudio (de áudio OU de vídeo) -> áudio de voz do WhatsApp (ogg/opus), cortado em "maxSeg"
export async function paraOpus(buf, maxSeg) {
  try {
    return await converter(buf, ['-t', String(maxSeg), '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '64k', '-f', 'ogg'], 'ogg');
  } catch (e) {
    if (/does not contain any stream|matches no streams|Error opening output files|Output file.*does not contain|arquivo vazio/i.test(e.message)) {
      throw new Error('esse vídeo não tem som.');
    }
    throw e;
  }
}

// Tamanho máximo de figurinha animada que o WhatsApp aceita bem
export const MAX_FIGURINHA = 500 * 1024;

// Vídeo/GIF (ou imagem parada repetida) -> figurinha animada (webp 512x512, fundo transparente)
// imagemParada: true = a entrada é uma imagem (PNG) que vira animação de "seg" segundos
export async function paraFigurinhaAnimada(buf, maxSeg, { imagemParada = false } = {}) {
  const tentativas = imagemParada
    ? [{ fps: 5, q: 75 }, { fps: 2, q: 50 }]
    : [{ fps: 15, q: 60 }, { fps: 12, q: 50 }, { fps: 10, q: 40 }, { fps: 8, q: 30 }, { fps: 6, q: 22 }];
  let ultima;
  for (const t of tentativas) {
    ultima = await converter(
      buf,
      [
        '-t', String(maxSeg), '-an',
        '-vf', `fps=${t.fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1`,
        '-c:v', 'libwebp', '-lossless', '0', '-loop', '0', '-q:v', String(t.q), '-compression_level', '6', '-vsync', '0',
      ],
      'webp',
      imagemParada ? 'png' : 'mp4',
      imagemParada ? ['-loop', '1'] : []
    );
    if (ultima.length <= MAX_FIGURINHA) return ultima;
  }
  return ultima;
}

// Duração (segundos) de um arquivo ogg/opus, lida do último pedaço do arquivo
export function duracaoOgg(buf) {
  const pos = buf.lastIndexOf(Buffer.from('OggS'));
  if (pos < 0 || pos + 14 > buf.length) return 0;
  const amostras = Number(buf.readBigInt64LE(pos + 6));
  return Math.max(0, (amostras - 312) / 48000);
}

// Áudio para figurinha com som: ogg/opus 48 kHz mono, até "maxSeg". Devolve { audio, seconds }
export async function audioDaFigurinha(buf, maxSeg) {
  let audio;
  try {
    audio = await converter(buf, ['-t', String(maxSeg), '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-application', 'audio', '-map_metadata', '-1', '-f', 'ogg'], 'ogg');
  } catch (e) {
    if (/does not contain any stream|matches no streams|Error opening output files|arquivo vazio/i.test(e.message)) throw new Error('esse vídeo não tem som.');
    throw e;
  }
  const seg = duracaoOgg(audio);
  return { audio, seconds: Math.max(1, Math.min(maxSeg, Math.round(seg) || maxSeg)), duracao: seg || maxSeg };
}

// Forma de onda do áudio (64 barras de 0 a 100), mostrada pelo WhatsApp
export async function formaDeOnda(oggOpus, barras = 64) {
  try {
    const pcm = await converter(oggOpus, ['-vn', '-ac', '1', '-ar', '8000', '-f', 's16le'], 'raw', 'ogg');
    const n = Math.floor(pcm.length / 2);
    const porBarra = Math.max(1, Math.floor(n / barras));
    const niveis = [];
    for (let b = 0; b < barras; b++) {
      let soma = 0;
      const ini = b * porBarra;
      const fim = Math.min(n, ini + porBarra);
      for (let i = ini; i < fim; i++) soma += Math.abs(pcm.readInt16LE(i * 2));
      niveis.push(fim > ini ? soma / (fim - ini) : 0);
    }
    const pico = Math.max(...niveis) || 1;
    return Uint8Array.from(niveis.map((v) => Math.round((v / pico) * 100)));
  } catch {
    return undefined;
  }
}

// Primeiro quadro de um vídeo -> PNG
export const primeiroQuadro = (buf) => converter(buf, ['-frames:v', '1', '-f', 'image2'], 'png', 'mp4');

// baixa em segundo plano ao ligar, para o primeiro comando já ser rápido
garantirFfmpeg().catch((e) => console.log(`[ffmpeg] indisponível: ${e.message}`));
