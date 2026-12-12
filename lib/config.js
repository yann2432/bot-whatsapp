// Carrega o config.js do usuário. Se ainda não existir, cria a partir do config.exemplo.js.
// Assim o config.js fica fora do Git e pode ser editado na host sem travar atualizações.
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { RAIZ } from './estado.js';

const ARQ = path.join(RAIZ, 'config.js');
const EXEMPLO = path.join(RAIZ, 'config.exemplo.js');

if (!fs.existsSync(ARQ)) {
  fs.copyFileSync(EXEMPLO, ARQ);
  console.log('[config] Criei o arquivo config.js. Edite ele para colocar seus números.');
}

const padrao = (await import(pathToFileURL(EXEMPLO).href)).default;
const usuario = (await import(pathToFileURL(ARQ).href)).default;

// opções novas que surgirem em atualizações entram com o valor padrão
const config = { ...padrao, ...usuario };
export default config;
