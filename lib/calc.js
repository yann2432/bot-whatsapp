// Calculadora segura (sem eval). Suporta + - * / % ^ e parênteses.
export function calcular(expr) {
  const s = String(expr)
    .replace(/\s+/g, '')
    .replace(/[x×]/gi, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '.');
  if (!s || !/^[\d.+\-*/^%()]+$/.test(s)) throw new Error('Expressão inválida');

  let i = 0;
  const peek = () => s[i];

  function numero() {
    const ini = i;
    while (i < s.length && /[\d.]/.test(s[i])) i++;
    if (ini === i) throw new Error('Expressão inválida');
    const n = Number(s.slice(ini, i));
    if (Number.isNaN(n)) throw new Error('Expressão inválida');
    return n;
  }
  function fator() {
    if (peek() === '-') { i++; return -fator(); }
    if (peek() === '+') { i++; return fator(); }
    if (peek() === '(') {
      i++;
      const v = soma();
      if (s[i] !== ')') throw new Error('Parêntese não fechado');
      i++;
      return v;
    }
    return numero();
  }
  function potencia() {
    const b = fator();
    if (peek() === '^') { i++; return Math.pow(b, potencia()); }
    return b;
  }
  function termo() {
    let v = potencia();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = s[i++];
      const r = potencia();
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  }
  function soma() {
    let v = termo();
    while (peek() === '+' || peek() === '-') {
      const op = s[i++];
      const r = termo();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }

  const v = soma();
  if (i !== s.length) throw new Error('Expressão inválida');
  if (!Number.isFinite(v)) throw new Error('Resultado inválido (divisão por zero?)');
  return Math.round(v * 1e10) / 1e10;
}
