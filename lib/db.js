// Banco de dados simples em JSON (dados.json), salvo automaticamente.
import fs from 'fs';
import path from 'path';
import { RAIZ } from './estado.js';

const ARQ = path.join(RAIZ, 'dados.json');

export const dados = { grupos: {}, usuarios: {}, config: {} };
try {
  Object.assign(dados, JSON.parse(fs.readFileSync(ARQ, 'utf8')));
} catch {}
dados.config ||= {};
export const config = dados.config;

const PADRAO_GRUPO = () => ({
  boasvindas: false,
  msgBoasvindas: '',
  antilink: false,
  antifake: false,
  antipalavrao: false,
  antiflood: false,
  autoia: false,
  palavroes: [],
  atividade: {},
  contagem: {},
  soadmin: false,
  jogos: true,
  nivelup: true,
  regras: '',
  mutados: [],
  advertencias: {},
});

const PADRAO_USUARIO = () => ({
  nome: '',
  moedas: 100,
  xp: 0,
  nivel: 1,
  msgs: 0,
  vitorias: 0,
  ultDaily: 0,
  ultTrabalho: 0,
  ultRoubo: 0,
  afk: null,
});

function preencher(obj, padrao) {
  for (const [k, v] of Object.entries(padrao)) if (!(k in obj)) obj[k] = v;
  return obj;
}

export const grupo = (jid) => preencher((dados.grupos[jid] ||= {}), PADRAO_GRUPO());
export const usuario = (jid) => preencher((dados.usuarios[jid] ||= {}), PADRAO_USUARIO());

let sujo = false;
export const salvar = () => { sujo = true; };

export function gravarAgora() {
  if (!sujo) return;
  sujo = false;
  try {
    fs.writeFileSync(ARQ + '.tmp', JSON.stringify(dados));
    fs.renameSync(ARQ + '.tmp', ARQ);
  } catch (e) {
    console.error('[db] erro ao salvar:', e.message);
  }
}

setInterval(gravarAgora, 5000);
for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => { gravarAgora(); process.exit(0); });
}
