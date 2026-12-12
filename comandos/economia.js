import * as U from '../lib/utils.js';

const TRABALHOS = [
  'entregador de pizza 🍕', 'programador 💻', 'motorista de app 🚗', 'garçom 🍽️', 'jardineiro 🌳',
  'youtuber 🎥', 'pedreiro 🧱', 'professor particular 📚', 'DJ de festa 🎧', 'vendedor de açaí 🍧',
  'mecânico 🔧', 'streamer 🎮', 'fotógrafo 📸', 'confeiteiro 🎂', 'personal trainer 🏋️',
];

const espera = (ult, ms) => Math.max(0, (ult || 0) + ms - Date.now());

function lerValor(arg, saldo) {
  if (/^(tudo|all|max)$/i.test(arg || '')) return saldo;
  const n = parseInt(String(arg || '').replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : NaN;
}

export default {
  comandos: [
    {
      nomes: ['perfil', 'saldo', 'carteira', 'me'],
      cat: 'economia',
      uso: '[@pessoa]',
      desc: 'seu perfil, nível e moedas',
      run: async (c) => {
        const jid = c.alvo || c.autor;
        const u = c.db.usuario(jid);
        const todos = Object.entries(c.db.dados.usuarios).sort((a, b) => (b[1].moedas || 0) - (a[1].moedas || 0));
        const pos = todos.findIndex(([k]) => k === jid) + 1;
        const prox = u.nivel * 100;
        const barra = '▰'.repeat(Math.floor((u.xp / prox) * 10)) + '▱'.repeat(10 - Math.floor((u.xp / prox) * 10));
        const texto =
          `👤 *PERFIL* — ${u.nome || U.tag(jid)}\n\n` +
          `⭐ Nível: *${u.nivel}*\n` +
          `📈 XP: ${u.xp}/${prox}  ${barra}\n` +
          `💰 Moedas: *${U.fmtMoedas(u.moedas)}*\n` +
          `🏆 Vitórias em jogos: ${u.vitorias}\n` +
          `💬 Mensagens: ${u.msgs}\n` +
          `🥇 Ranking geral: #${pos || '-'}`;
        const foto = await c.sock.profilePictureUrl(jid, 'image').catch(() => null);
        if (foto) return c.sock.sendMessage(c.de, { image: { url: foto }, caption: texto, mentions: [jid] }, { quoted: c.msg });
        return c.sock.sendMessage(c.de, { text: texto, mentions: [jid] }, { quoted: c.msg });
      },
    },
    {
      nomes: ['daily', 'diario', 'bonus'],
      cat: 'economia',
      desc: 'bônus diário de moedas',
      run: async (c) => {
        const falta = espera(c.u.ultDaily, 864e5);
        if (falta) return c.responder(`⏳ Você já pegou o bônus hoje. Volte em *${U.formatarTempo(falta)}*.`);
        const ganho = U.aleatorio(200, 500);
        c.u.moedas += ganho;
        c.u.ultDaily = Date.now();
        c.db.salvar();
        await c.responder(`🎁 Bônus diário: +${U.fmtMoedas(ganho)}\n💰 Saldo: ${U.fmtMoedas(c.u.moedas)}`);
      },
    },
    {
      nomes: ['trabalhar', 'work'],
      cat: 'economia',
      desc: 'trabalha e ganha moedas (a cada 1h)',
      run: async (c) => {
        const falta = espera(c.u.ultTrabalho, 36e5);
        if (falta) return c.responder(`😮‍💨 Você está cansado. Descanse mais *${U.formatarTempo(falta)}*.`);
        const ganho = U.aleatorio(50, 200);
        c.u.moedas += ganho;
        c.u.ultTrabalho = Date.now();
        c.db.salvar();
        await c.responder(`💼 Você trabalhou como *${U.sortear(TRABALHOS)}* e ganhou ${U.fmtMoedas(ganho)}!`);
      },
    },
    {
      nomes: ['apostar', 'bet', 'cassino'],
      cat: 'economia',
      uso: '<valor|tudo>',
      desc: '50% de chance de dobrar',
      run: async (c) => {
        const valor = lerValor(c.args[0], c.u.moedas);
        if (!valor || valor < 10) return c.responder(`Use: ${c.p}apostar 100  (mínimo 10, ou "tudo")`);
        if (valor > c.u.moedas) return c.responder(`❌ Você só tem ${U.fmtMoedas(c.u.moedas)}.`);
        const ganhou = Math.random() < 0.5;
        c.u.moedas += ganhou ? valor : -valor;
        c.db.salvar();
        await c.responder(
          ganhou
            ? `🎰 *GANHOU!* +${U.fmtMoedas(valor)}\n💰 Saldo: ${U.fmtMoedas(c.u.moedas)}`
            : `🎰 Perdeu… -${U.fmtMoedas(valor)}\n💰 Saldo: ${U.fmtMoedas(c.u.moedas)}`
        );
      },
    },
    {
      nomes: ['transferir', 'pagar', 'pix'],
      cat: 'economia',
      uso: '@pessoa <valor>',
      desc: 'envia moedas para alguém',
      run: async (c) => {
        const alvo = c.alvo;
        const valor = lerValor(c.args.find((a) => /^\d+$/.test(a)), c.u.moedas);
        if (!alvo || !valor || valor < 1) return c.responder(`Use: ${c.p}transferir @pessoa 100`);
        if (alvo === c.autor) return c.responder('❌ Não dá para transferir para você mesmo.');
        if (valor > c.u.moedas) return c.responder(`❌ Você só tem ${U.fmtMoedas(c.u.moedas)}.`);
        c.u.moedas -= valor;
        c.db.usuario(alvo).moedas += valor;
        c.db.salvar();
        await c.sock.sendMessage(c.de, { text: `💸 ${U.tag(c.autor)} enviou ${U.fmtMoedas(valor)} para ${U.tag(alvo)}.`, mentions: [c.autor, alvo] }, { quoted: c.msg });
      },
    },
    {
      nomes: ['roubar', 'assaltar'],
      cat: 'economia',
      uso: '@pessoa',
      desc: 'tenta roubar moedas (40% de chance)',
      run: async (c) => {
        const alvo = c.alvo;
        if (!alvo || alvo === c.autor) return c.responder(`Use: ${c.p}roubar @pessoa`);
        const falta = espera(c.u.ultRoubo, 30 * 60e3);
        if (falta) return c.responder(`🚓 A polícia está de olho. Espere *${U.formatarTempo(falta)}*.`);
        const v = c.db.usuario(alvo);
        if (v.moedas < 100) return c.responder('❌ Essa pessoa está quase sem moedas. Deixa ela em paz. 😅');
        c.u.ultRoubo = Date.now();
        if (Math.random() < 0.4) {
          const qtd = Math.min(2000, Math.floor(v.moedas * (U.aleatorio(10, 30) / 100)));
          v.moedas -= qtd;
          c.u.moedas += qtd;
          c.db.salvar();
          return c.sock.sendMessage(c.de, { text: `🦹 ${U.tag(c.autor)} roubou ${U.fmtMoedas(qtd)} de ${U.tag(alvo)}!`, mentions: [c.autor, alvo] });
        }
        const multa = Math.min(c.u.moedas, Math.max(50, Math.floor(c.u.moedas * 0.1)));
        c.u.moedas -= multa;
        c.db.salvar();
        return c.responder(`🚔 Você foi pego! Pagou multa de ${U.fmtMoedas(multa)}.`);
      },
    },
    {
      nomes: ['rank', 'ranking', 'top'],
      cat: 'economia',
      uso: '[nivel]',
      desc: 'ranking de moedas ou nível',
      run: async (c) => {
        const porNivel = /^n[ií]vel|xp|lvl/i.test(c.args[0] || '');
        let lista = Object.entries(c.db.dados.usuarios);
        if (c.ehGrupo) {
          const md = await c.carregarMeta();
          const ids = new Set(md.participants.flatMap((x) => [x.id, x.lid, x.phoneNumber].filter(Boolean)));
          lista = lista.filter(([k]) => ids.has(k));
        }
        lista.sort((a, b) =>
          porNivel ? b[1].nivel - a[1].nivel || b[1].xp - a[1].xp : (b[1].moedas || 0) - (a[1].moedas || 0)
        );
        const medalhas = ['🥇', '🥈', '🥉'];
        const linhas = lista.slice(0, 10).map(([k, u], i) =>
          `${medalhas[i] || `${i + 1}.`} ${u.nome || U.soNumero(k)} — ${porNivel ? `nível ${u.nivel}` : U.fmtMoedas(u.moedas)}`
        );
        await c.responder(`🏆 *RANKING ${porNivel ? 'DE NÍVEL' : 'DE MOEDAS'}*${c.ehGrupo ? ' (grupo)' : ''}\n\n${linhas.join('\n') || 'Ninguém ainda.'}`);
      },
    },
  ],
};
