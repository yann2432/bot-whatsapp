// Conexão fácil: página web (QR + código) e números digitados no console da host.
import http from 'http';
import readline from 'readline';
import { randomInt } from 'crypto';
import QRCode from 'qrcode';

// estado compartilhado com o index.js
export const painel = {
  qr: null, // texto do QR atual
  codigo: null, // último código de pareamento
  conectado: false,
  numero: null,
  pedirCodigo: null, // função definida pelo index.js a cada conexão
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

async function pagina(chave, aviso = '') {
  let corpo;
  if (painel.conectado) {
    corpo = `<div class="ok">✅ Bot conectado${painel.numero ? ` como <b>${esc(painel.numero)}</b>` : ''}!</div><p>Pode fechar esta página. Mande <b>!menu</b> no WhatsApp.</p>`;
  } else {
    const qr = painel.qr ? `<img alt="QR code" src="${await QRCode.toDataURL(painel.qr, { width: 300, margin: 1 })}">` : '<p>⏳ Gerando QR code…</p>';
    corpo = `
      <h2>Opção 1 · QR code</h2>
      <p>No celular do bot: <b>WhatsApp → Aparelhos conectados → Conectar um aparelho</b> e escaneie:</p>
      ${qr}
      <h2>Opção 2 · Código</h2>
      ${painel.codigo ? `<div class="codigo">${esc(painel.codigo)}</div><p>Digite esse código em <b>Aparelhos conectados → Conectar um aparelho → Conectar com número de telefone</b>.</p>` : ''}
      <form method="post" action="/codigo?chave=${esc(chave)}">
        <input name="numero" placeholder="Número do bot. Ex.: 5511999998888" inputmode="numeric" required>
        <button>Gerar código</button>
      </form>`;
  }
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conectar bot</title>${painel.conectado ? '' : '<meta http-equiv="refresh" content="15">'}
<style>
body{font-family:system-ui,sans-serif;background:#0b141a;color:#e9edef;max-width:480px;margin:0 auto;padding:24px;text-align:center}
h1{color:#25d366}h2{font-size:1.05rem;margin-top:28px;color:#8696a0}
img{background:#fff;padding:12px;border-radius:12px;max-width:100%}
input{width:100%;box-sizing:border-box;padding:12px;border-radius:8px;border:1px solid #2a3942;background:#202c33;color:#e9edef;font-size:1rem;margin-bottom:8px}
button{width:100%;padding:12px;border:0;border-radius:8px;background:#25d366;color:#0b141a;font-weight:700;font-size:1rem;cursor:pointer}
.codigo{font-size:2.2rem;letter-spacing:6px;font-weight:800;background:#202c33;border-radius:12px;padding:16px;margin:12px 0}
.ok{font-size:1.4rem;background:#103529;border-radius:12px;padding:20px;margin-top:20px}
.aviso{background:#3b2a12;border-radius:8px;padding:10px;margin-top:12px}
</style></head><body><h1>🤖 Conectar o bot</h1>${aviso ? `<div class="aviso">${esc(aviso)}</div>` : ''}${corpo}</body></html>`;
}

export function iniciarPainel(config) {
  const porta = Number(config.portaPainel || process.env.SERVER_PORT || 0);
  if (!porta) return;
  const chave = String(config.senhaPainel || randomInt(100000, 1000000));

  const servidor = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.searchParams.get('chave') !== chave) {
        res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Acesso negado. Use o link completo que aparece no console do bot.');
      }
      let aviso = '';
      if (req.method === 'POST' && url.pathname === '/codigo') {
        let corpo = '';
        for await (const parte of req) corpo += parte;
        const numero = new URLSearchParams(corpo).get('numero') || '';
        try {
          await painel.pedirCodigo?.(numero);
        } catch (e) {
          aviso = e.message;
        }
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(await pagina(chave, aviso));
    } catch (e) {
      res.writeHead(500);
      res.end('erro');
    }
  });
  servidor.on('error', (e) => console.log(`[painel] não consegui abrir a página na porta ${porta}: ${e.message}`));
  servidor.listen(porta, '0.0.0.0', () => {
    const ip = process.env.SERVER_IP && process.env.SERVER_IP !== '0.0.0.0' ? process.env.SERVER_IP : 'IP-DO-SERVIDOR';
    painel.link = `http://${ip}:${porta}/?chave=${chave}`;
    console.log(`[painel] Página de conexão (QR + código): ${painel.link}`);
  });
}

// Permite digitar o número do bot direto no console da host
export function iniciarConsole() {
  if (!process.stdin || process.stdin.destroyed) return;
  try {
    const rl = readline.createInterface({ input: process.stdin, terminal: false });
    rl.on('line', async (linha) => {
      const numero = linha.replace(/\D/g, '');
      if (numero.length < 10 || painel.conectado) return;
      try {
        await painel.pedirCodigo?.(numero);
      } catch (e) {
        console.log(`[ERRO] ${e.message}`);
      }
    });
    rl.on('error', () => {});
  } catch {}
}
