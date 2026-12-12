// Downloads com yt-dlp (YouTube, TikTok, Instagram, X, Facebook…).
// O programa é baixado sozinho do GitHub oficial do yt-dlp na primeira vez e atualizado a cada 3 dias.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { RAIZ } from './estado.js';
import * as FF from './ffmpeg.js';

const PASTA = path.join(RAIZ, 'bin');
const ARQ = path.join(PASTA, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
const VALIDADE = 3 * 864e5;

function nomeDoArquivo() {
  if (process.platform === 'win32') return 'yt-dlp.exe';
  if (process.platform === 'darwin') return 'yt-dlp_macos';
  if (process.arch === 'arm64') return 'yt-dlp_linux_aarch64';
  if (fs.existsSync('/etc/alpine-release')) return 'yt-dlp_musllinux';
  return 'yt-dlp_linux';
}

let baixando = null;
function baixarYtdlp() {
  baixando ||= (async () => {
    fs.mkdirSync(PASTA, { recursive: true });
    const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${nomeDoArquivo()}`;
    console.log('[downloads] baixando o yt-dlp (só na primeira vez)…');
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(300000) });
    if (!r.ok) throw new Error(`não consegui baixar o yt-dlp (HTTP ${r.status})`);
    const tmp = `${ARQ}.tmp`;
    fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
    fs.chmodSync(tmp, 0o755);
    fs.renameSync(tmp, ARQ);
    console.log('[downloads] yt-dlp pronto.');
    return ARQ;
  })().finally(() => { baixando = null; });
  return baixando;
}

async function garantirYtdlp() {
  if (fs.existsSync(ARQ) && fs.statSync(ARQ).size > 1e6) {
    // versão antiga: atualiza em segundo plano e continua usando a atual
    if (Date.now() - fs.statSync(ARQ).mtimeMs > VALIDADE && !baixando) baixarYtdlp().catch(() => {});
    return ARQ;
  }
  return baixarYtdlp();
}

function mensagemDeErro(stderr) {
  const linha = stderr.split('\n').reverse().find((l) => l.includes('ERROR:')) || stderr.trim().split('\n').pop() || 'erro desconhecido';
  const msg = linha.replace(/^.*ERROR:\s*(\[[^\]]+\]\s*)?([\w-]+:\s*)?/, '').trim();
  if (/sign in|bot|cookies/i.test(msg)) return 'o site bloqueou o download deste servidor (pede login). Tente outro link ou mais tarde.';
  if (/private|login required|logged-in/i.test(msg)) return 'esse conteúdo é privado ou precisa de login.';
  if (/unsupported url/i.test(msg)) return 'esse link não é suportado.';
  if (/unable to download webpage|failed to resolve|404|not found/i.test(msg)) return 'não consegui abrir esse link. Confira se ele está certo.';
  if (/max-filesize|larger than/i.test(msg)) return 'o arquivo é grande demais para o WhatsApp.';
  return msg.slice(0, 180);
}

function rodar(args, timeout = 300000) {
  return garantirYtdlp().then(
    (bin) =>
      new Promise((resolve, reject) => {
        const p = spawn(bin, ['--no-warnings', '--no-playlist', '--no-progress', '--js-runtimes', `node:${process.execPath}`, ...args], { windowsHide: true });
        let out = '';
        let err = '';
        p.stdout.on('data', (d) => (out += d));
        p.stderr.on('data', (d) => (err += d));
        const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('demorou demais, tente de novo.')); }, timeout);
        p.on('error', (e) => { clearTimeout(timer); reject(e); });
        p.on('close', (cod) => {
          clearTimeout(timer);
          cod === 0 ? resolve(out) : reject(new Error(mensagemDeErro(err)));
        });
      })
  );
}

// Informações do vídeo (aceita link ou texto para pesquisar no YouTube)
export async function informacoes(alvo) {
  const ehLink = /^https?:\/\//i.test(alvo);
  const out = await rodar(['-J', ehLink ? alvo : `ytsearch1:${alvo}`], 120000);
  const j = JSON.parse(out);
  const v = j.entries ? j.entries[0] : j;
  if (!v) throw new Error('não encontrei nada com essa pesquisa.');
  return v;
}

// Baixa e devolve { buffer, ext }
export async function baixar(alvo, formato, maxMB = 90) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-dl-'));
  try {
    await rodar(['-f', formato, '--max-filesize', `${maxMB}M`, '-o', path.join(dir, 'arquivo.%(ext)s'), alvo]);
    const nome = fs.readdirSync(dir).find((f) => f.startsWith('arquivo.') && !f.endsWith('.part'));
    if (!nome) throw new Error(`o arquivo passa de ${maxMB} MB ou não está disponível.`);
    return { buffer: fs.readFileSync(path.join(dir, nome)), ext: path.extname(nome).slice(1).toLowerCase() };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Vídeo pronto para o WhatsApp: junta a melhor imagem (até 720p) com o áudio
// e garante MP4 H.264 + AAC (o que todo celular toca). Devolve { buffer, ext: 'mp4' }
const FORMATO_VIDEO =
  'bv*[height<=720][vcodec^=avc1]+ba[ext=m4a]/b[height<=720][ext=mp4][vcodec^=avc1]/bv*[height<=720]+ba/b[height<=720]/bv*+ba/b';
const FORMATO_VIDEO_SIMPLES = 'best[ext=mp4][height<=720]/best[ext=mp4]/best[height<=720]/best';

export async function baixarVideo(alvo, maxMB = 90) {
  let ff = null;
  try { ff = await FF.garantirFfmpeg(); } catch { /* sem ffmpeg: baixa um arquivo único */ }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-dl-'));
  try {
    const args = ff
      ? ['-f', FORMATO_VIDEO, '--merge-output-format', 'mp4', ...(ff === 'ffmpeg' ? [] : ['--ffmpeg-location', ff])]
      : ['-f', FORMATO_VIDEO_SIMPLES];
    await rodar([...args, '--max-filesize', `${maxMB}M`, '-o', path.join(dir, 'arquivo.%(ext)s'), alvo], 10 * 60000);
    const nome = fs.readdirSync(dir).find((f) => f.startsWith('arquivo.') && !/\.(part|ytdl)$/.test(f) && !/\.f\d+\./.test(f));
    if (!nome) throw new Error(`o vídeo passa de ${maxMB} MB ou não está disponível.`);
    const original = path.join(dir, nome);
    if (!ff) return { buffer: fs.readFileSync(original), ext: path.extname(nome).slice(1).toLowerCase() };
    const final = path.join(dir, 'final.mp4');
    await FF.paraVideoWhatsApp(original, final);
    const buffer = fs.readFileSync(final);
    if (buffer.length > maxMB * 1024 * 1024) throw new Error(`o vídeo passa de ${maxMB} MB.`);
    return { buffer, ext: 'mp4' };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export const ytdlpPronto = () => fs.existsSync(ARQ);
