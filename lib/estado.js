// Estado global compartilhado e caminhos do projeto.
import path from 'path';
import { fileURLToPath } from 'url';

export const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PASTA_IMAGENS = path.join(RAIZ, 'imagens');

export const estado = { sock: null, inicio: Date.now() };
