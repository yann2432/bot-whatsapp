// Inteligência artificial do bot.
// - Com "chaveClaude" no config.js: usa o Claude (Anthropic), com memória da conversa e leitura de imagens.
// - Sem chave: usa um serviço gratuito (Pollinations), só texto.
import Anthropic from '@anthropic-ai/sdk';
import config from './config.js';

const MODELO_CLAUDE = 'claude-opus-5-5';

// erro com mensagem para mostrar ao usuário
export class ErroIA extends Error {}
const MAX_TURNOS = 12; // perguntas guardadas por conversa antes de recomeçar
const EXPIRA = 30 * 60e3; // conversa esquecida após 30 min parada

const SISTEMA = (nomeBot) =>
  `Você é ${nomeBot}, um assistente divertido e prestativo dentro de um bot de WhatsApp brasileiro. ` +
  'Responda sempre em português do Brasil, de forma curta e direta (no máximo uns 3 parágrafos curtos), como numa conversa de WhatsApp. ' +
  'Use a formatação do WhatsApp quando ajudar: *negrito*, _itálico_, listas com •. Não use Markdown com # ou **. ' +
  'Se não souber algo, diga que não sabe.';

let cliente = null;
const chave = () => String(config.chaveClaude || '').trim();
const usaClaude = () => chave().length > 20;
function claude() {
  cliente ||= new Anthropic({ apiKey: chave(), timeout: 120000 });
  return cliente;
}

// memória: "chat|pessoa" -> { msgs, em, turnos }
const conversas = new Map();
export function esquecer(id) {
  conversas.delete(id);
}
function conversa(id) {
  let cv = conversas.get(id);
  if (!cv || Date.now() - cv.em > EXPIRA || cv.turnos >= MAX_TURNOS) {
    cv = { msgs: [], em: Date.now(), turnos: 0 };
    conversas.set(id, cv);
  }
  return cv;
}
setInterval(() => {
  for (const [id, cv] of conversas) if (Date.now() - cv.em > EXPIRA) conversas.delete(id);
}, 10 * 60e3).unref();

async function perguntarClaude(id, texto, imagem, nomeBot) {
  const cv = conversa(id);
  const conteudo = [];
  if (imagem) conteudo.push({ type: 'image', source: { type: 'base64', media_type: imagem.mime, data: imagem.buffer.toString('base64') } });
  conteudo.push({ type: 'text', text: texto });
  const msgs = [...cv.msgs, { role: 'user', content: conteudo }];

  let resp;
  try {
    resp = await claude().beta.messages.create({
      model: MODELO_CLAUDE,
      max_tokens: 16000,
      system: SISTEMA(nomeBot),
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: msgs,
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new ErroIA('a chave do Claude no config.js é inválida.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new ErroIA('a chave do Claude não tem permissão (veja créditos/limites na conta).');
    if (e instanceof Anthropic.RateLimitError) throw new ErroIA('muitas perguntas agora, espere um pouco.');
    if (e instanceof Anthropic.APIError) throw new ErroIA(`a IA respondeu com erro (${e.status ?? 'sem conexão'}).`);
    throw e;
  }
  if (resp.stop_reason === 'refusal') {
    esquecer(id);
    return 'Desculpe, não posso ajudar com isso. 🙏';
  }
  // histórico só cresce (nunca editamos o que já foi enviado); ao passar do limite a conversa recomeça
  cv.msgs = [...msgs, { role: 'assistant', content: resp.content }];
  cv.turnos++;
  cv.em = Date.now();
  const resposta = resp.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  return resposta || '🤔 Não consegui pensar em uma resposta.';
}

// o serviço gratuito aceita poucos pedidos por minuto: um de cada vez
let filaGratis = Promise.resolve();
function perguntarGratis(...a) {
  const vez = filaGratis.then(() => perguntarGratisAgora(...a));
  filaGratis = vez.catch(() => {});
  return vez;
}

async function perguntarGratisAgora(id, texto, nomeBot) {
  const cv = conversa(id);
  const msgs = [...cv.msgs, { role: 'user', content: texto }];
  let r;
  // o serviço gratuito às vezes recusa pedidos muito seguidos: tenta de novo algumas vezes
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    if (tentativa) await new Promise((ok) => setTimeout(ok, 6000 * tentativa));
    r = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai', messages: [{ role: 'system', content: SISTEMA(nomeBot) }, ...msgs] }),
      signal: AbortSignal.timeout(60000),
    }).catch(() => null);
    if (r?.ok || (r && r.status < 429 && r.status !== 402)) break;
  }
  if (!r) throw new ErroIA('não consegui falar com o serviço gratuito de IA agora. Tente de novo.');
  if (!r.ok) throw new ErroIA(`a IA gratuita está cheia agora (HTTP ${r.status}). Tente de novo em 1 minuto. (Para não ter limite, o dono pode colocar uma chave do Claude no config.js.)`);
  const j = await r.json();
  const resposta = String(j?.choices?.[0]?.message?.content || '').replace(/\*\*(.+?)\*\*/g, '*$1*').trim();
  if (!resposta) throw new ErroIA('a IA não respondeu, tente de novo.');
  cv.msgs = [...msgs, { role: 'assistant', content: resposta }];
  cv.turnos++;
  cv.em = Date.now();
  return resposta;
}

// id: identifica a conversa (chat + pessoa). imagem: { buffer, mime } opcional
export async function perguntar(id, texto, { imagem = null, nomeBot = 'Bot' } = {}) {
  if (usaClaude()) return perguntarClaude(id, texto, imagem, nomeBot);
  if (imagem) throw new ErroIA('para a IA ver imagens, coloque uma chave do Claude em "chaveClaude" no config.js.');
  return perguntarGratis(id, texto, nomeBot);
}

export const nomeDoMotor = () => (usaClaude() ? `Claude (${MODELO_CLAUDE})` : 'IA gratuita');

// Gera imagem a partir de um texto (serviço gratuito)
export async function gerarImagem(prompt) {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&nologo=true&seed=${Math.floor(Math.random() * 1e9)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!r.ok || !String(r.headers.get('content-type')).startsWith('image/')) throw new ErroIA(`o gerador de imagens está indisponível agora (HTTP ${r.status}).`);
  return Buffer.from(await r.arrayBuffer());
}
