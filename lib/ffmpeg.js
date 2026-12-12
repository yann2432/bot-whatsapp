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
export async function converter(entrada, argsSaida, extSaida, extEntrada = 'bin') {
  const bin = await garantirFfmpeg();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-ff-'));
  const ent = path.join(dir, `entrada.${extEntrada}`);
  const sai = path.join(dir, `saida.${extSaida}`);
  try {
    fs.writeFileSync(ent, entrada);
    await new Promise((resolve, reject) => {
      const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', ent, ...argsSaida, sai], { windowsHide: true });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      const timer = setTimeout(() => p.kill('SIGKILL'), 120000);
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

// Vídeo/GIF -> figurinha animada (webp 512x512, fundo transparente), até "maxSeg"
export async function paraFigurinhaAnimada(buf, maxSeg) {
  const tentativas = [
    { fps: 15, q: 60 },
    { fps: 12, q: 40 },
    { fps: 10, q: 25 },
  ];
  let ultima;
  for (const t of tentativas) {
    ultima = await converter(
      buf,
      [
        '-t', String(maxSeg), '-an',
        '-vf', `fps=${t.fps},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000`,
        '-c:v', 'libwebp', '-loop', '0', '-q:v', String(t.q), '-compression_level', '6', '-preset', 'default', '-vsync', '0',
      ],
      'webp',
      'mp4'
    );
    if (ultima.length <= 900 * 1024) return ultima; // limite do WhatsApp para figurinha animada é ~1 MB
  }
  return ultima;
}

// Primeiro quadro de um vídeo -> PNG
export const primeiroQuadro = (buf) => converter(buf, ['-frames:v', '1', '-f', 'image2'], 'png', 'mp4');

// baixa em segundo plano ao ligar, para o primeiro comando já ser rápido
garantirFfmpeg().catch((e) => console.log(`[ffmpeg] indisponível: ${e.message}`));
