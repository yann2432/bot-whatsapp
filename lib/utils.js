// Funções utilitárias usadas pelo bot todo.

export const soNumero = (s) => String(s || '').split('@')[0].split(':')[0].replace(/\D/g, '');
export const tag = (jid) => `@${soNumero(jid)}`;

// Tira os "envelopes" (mensagem temporária, visualização única, etc.)
export function desembrulhar(m) {
  for (let i = 0; i < 5 && m; i++) {
    const interno =
      m.ephemeralMessage?.message ||
      m.viewOnceMessage?.message ||
      m.viewOnceMessageV2?.message ||
      m.viewOnceMessageV2Extension?.message ||
      m.documentWithCaptionMessage?.message ||
      m.editedMessage?.message ||
      m.audioStickerMessage?.message; // figurinha com som
    if (!interno) break;
    m = interno;
  }
  return m;
}

export function textoDe(m) {
  return (
    m?.conversation ||
    m?.extendedTextMessage?.text ||
    m?.imageMessage?.caption ||
    m?.videoMessage?.caption ||
    m?.documentMessage?.caption ||
    ''
  );
}

export function contextoDe(m) {
  if (!m) return null;
  for (const k of Object.keys(m)) {
    const ci = m[k]?.contextInfo;
    if (ci) return ci;
  }
  return null;
}

// Retorna a mensagem com mídia do tipo pedido (a própria ou a respondida)
export function midiaDe(c, tipo) {
  if (c.m[tipo]) return c.msg;
  const q = c.ctx?.quotedMessage && desembrulhar(c.ctx.quotedMessage);
  if (q?.[tipo]) {
    return { key: { remoteJid: c.de, id: c.ctx.stanzaId, participant: c.ctx.participant }, message: q };
  }
  return null;
}

// Baixa a imagem (ou figurinha) enviada/respondida. Retorna Buffer ou null.
export async function obterImagem(c) {
  const alvo = midiaDe(c, 'imageMessage') || midiaDe(c, 'stickerMessage');
  if (!alvo) return null;
  return c.baixar(alvo);
}

export const sortear = (a) => a[Math.floor(Math.random() * a.length)];
export const aleatorio = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
export function embaralhar(a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function formatarTempo(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  const partes = [];
  if (d) partes.push(`${d}d`);
  if (h) partes.push(`${h}h`);
  if (m) partes.push(`${m}m`);
  if (!d && !h) partes.push(`${s % 60}s`);
  return partes.join(' ');
}

// "10m" -> milissegundos
export function parseTempo(s) {
  const r = /^(\d+)\s*(s|seg|m|min|h|d)$/i.exec(String(s || '').trim());
  if (!r) return null;
  const n = Number(r[1]);
  const u = r[2].toLowerCase();
  const mult = u.startsWith('s') ? 1e3 : u.startsWith('m') ? 6e4 : u === 'h' ? 36e5 : 864e5;
  return n * mult;
}

export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();
// Mensagem organizada em caixa:
//   caixa('🔊 TÍTULO', ['linha', '', 'linha'], 'dica no rodapé')
export function caixa(titulo, linhas = [], rodape = '') {
  const corpo = linhas.map((l) => (l === '' ? '│' : `│ ${l}`)).join('\n');
  return `╭─〔 *${titulo}* 〕\n│\n${corpo}\n│\n╰─${rodape ? ` ${rodape}` : '──────────'}`;
}

export const fmtMoedas =(n) => `${Number(n).toLocaleString('pt-BR')} 🪙`;

export function hash(str) {
  let h = 0;
  for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export async function buscarJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'curl/8' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
