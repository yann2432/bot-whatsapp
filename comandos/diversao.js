import * as U from '../lib/utils.js';

const PIADAS = [
  'Por que o livro de matemática estava triste?\nPorque tinha muitos problemas. 📚',
  'O que o pato disse para a pata?\nVem quá! 🦆',
  'Por que a plantinha não foi atendida no hospital?\nPorque só tinha médico de plantão. 🌱',
  'O que o tomate foi fazer no banco?\nTirar extrato. 🍅',
  'Por que o jacaré tirou o filho da escola?\nPorque ele réptil de ano. 🐊',
  'Como o elétron atende o telefone?\nPróton! ⚛️',
  'O que o zero disse para o oito?\nQue cinto maneiro! 0️⃣8️⃣',
  'Qual é o contrário de volátil?\nVem cá, sobrinho. 😂',
  'Por que o computador foi ao médico?\nPorque estava com vírus. 💻',
  'O que a vaca foi fazer no espaço?\nProcurar a Via Láctea. 🐄',
  'Qual é o café mais perigoso do mundo?\nO ex-presso. ☕',
  'Por que a galinha atravessou a rua?\nPara chegar do outro lado. 🐔',
  'O que é um pontinho verde no canto da sala?\nUma ervilha de castigo. 🟢',
  'Qual o animal que anda com as patas?\nO pato. 🦆',
];

const BOLA8 = [
  'Com certeza! ✅', 'Sim! 👍', 'Sem dúvida. 💯', 'Pode contar com isso. 🙌', 'Provavelmente sim. 🙂',
  'Os sinais dizem que sim. ✨', 'Pergunte de novo mais tarde. ⏳', 'Melhor não te dizer agora. 🤐',
  'Não consigo prever agora. 🔮', 'Não conte com isso. 🙅', 'Minha resposta é não. ❌',
  'Muito duvidoso. 🤨', 'Nem pensar! 😅', 'Talvez… 🤔',
];

const FRASES = [
  'Acredite em você e tudo será possível. 💪',
  'Pequenos passos todos os dias levam a grandes resultados. 🚶',
  'O sucesso é a soma de pequenos esforços repetidos dia após dia. 📈',
  'Não espere por oportunidades, crie-as. 🔨',
  'Feito é melhor que perfeito. ✅',
  'A disciplina vence o talento quando o talento não tem disciplina. 🏆',
  'Cada dia é uma nova chance de recomeçar. 🌅',
  'Você é mais forte do que imagina. 🦁',
];

const PPT = { pedra: '🪨', papel: '📄', tesoura: '✂️' };
const VENCE = { pedra: 'tesoura', papel: 'pedra', tesoura: 'papel' };

async function membros(c) {
  const md = await c.carregarMeta();
  return md.participants.filter((x) => !c.botIds.includes(x.id) && !c.botIds.includes(x.phoneNumber)).map((x) => x.id);
}

export default {
  comandos: [
    {
      nomes: ['dado'],
      cat: 'diversao',
      uso: '[lados]',
      desc: 'rola um dado',
      run: (c) => {
        const lados = Math.min(Math.max(parseInt(c.args[0], 10) || 6, 2), 1000);
        return c.responder(`🎲 Dado de ${lados} lados: *${U.aleatorio(1, lados)}*`);
      },
    },
    {
      nomes: ['moeda', 'caraoucoroa'],
      cat: 'diversao',
      desc: 'cara ou coroa',
      run: (c) => c.responder(`🪙 Deu: *${Math.random() < 0.5 ? 'Cara' : 'Coroa'}*`),
    },
    {
      nomes: ['ppt', 'jokenpo'],
      cat: 'diversao',
      uso: '<pedra|papel|tesoura>',
      desc: 'pedra, papel e tesoura (+20 🪙)',
      run: async (c) => {
        const voce = U.normalizar(c.args[0]).toLowerCase();
        if (!PPT[voce]) return c.responder(`Use: ${c.p}ppt pedra | papel | tesoura`);
        const bot = U.sortear(Object.keys(PPT));
        let res;
        if (voce === bot) res = '🤝 Empate!';
        else if (VENCE[voce] === bot) {
          c.u.moedas += 20;
          c.db.salvar();
          res = '🏆 Você ganhou! +20 🪙';
        } else res = '😈 Eu ganhei!';
        await c.responder(`Você: ${PPT[voce]}  x  Bot: ${PPT[bot]}\n\n${res}`);
      },
    },
    {
      nomes: ['bola8', 'pergunta', '8ball'],
      cat: 'diversao',
      uso: '<pergunta>',
      desc: 'a bola mágica responde',
      run: (c) => (c.resto ? c.responder(`🎱 ${U.sortear(BOLA8)}`) : c.responder(`Use: ${c.p}bola8 vou ficar rico?`)),
    },
    {
      nomes: ['chance', 'porcentagem'],
      cat: 'diversao',
      uso: '<algo>',
      desc: 'chance de algo acontecer',
      run: (c) =>
        c.resto ? c.responder(`📊 A chance de *${c.resto}* é de *${U.aleatorio(0, 100)}%*`) : c.responder(`Use: ${c.p}chance de chover amanhã`),
    },
    {
      nomes: ['ship', 'casalzinho'],
      cat: 'diversao',
      uso: '@pessoa [@pessoa]',
      desc: 'compatibilidade amorosa',
      run: async (c) => {
        const ment = c.ctx?.mentionedJid || [];
        const a = ment.length >= 2 ? ment[0] : c.autor;
        const b = ment.length >= 2 ? ment[1] : ment[0] || c.ctx?.participant;
        if (!b) return c.responder(`Use: ${c.p}ship @pessoa (ou marque duas pessoas)`);
        const pct = U.hash([a, b].sort().join('+')) % 101;
        const barra = '❤️'.repeat(Math.round(pct / 10)) + '🤍'.repeat(10 - Math.round(pct / 10));
        const veredito = pct > 85 ? 'Casal perfeito! 💍' : pct > 60 ? 'Tem futuro! 😍' : pct > 35 ? 'Quem sabe… 🤔' : 'Melhor ficar na amizade. 😅';
        await c.sock.sendMessage(c.de, { text: `💘 *SHIP*\n${U.tag(a)} + ${U.tag(b)}\n\n${barra}\n*${pct}%* — ${veredito}`, mentions: [a, b] }, { quoted: c.msg });
      },
    },
    {
      nomes: ['roleta', 'roletarussa'],
      cat: 'diversao',
      desc: 'roleta russa (perde 50 🪙 se der azar)',
      run: async (c) => {
        if (U.aleatorio(1, 6) === 1) {
          const perda = Math.min(50, c.u.moedas);
          c.u.moedas -= perda;
          c.db.salvar();
          return c.responder(`💥 *BANG!* Você perdeu ${U.fmtMoedas(perda)}.`);
        }
        return c.responder('🔫 *Click…* Você sobreviveu! 😮‍💨');
      },
    },
    {
      nomes: ['piada'],
      cat: 'diversao',
      desc: 'conta uma piada',
      run: (c) => c.responder(`😂 ${U.sortear(PIADAS)}`),
    },
    {
      nomes: ['frase', 'motivacao'],
      cat: 'diversao',
      desc: 'frase motivacional',
      run: (c) => c.responder(`✨ ${U.sortear(FRASES)}`),
    },
    {
      nomes: ['sorteio', 'sortear'],
      cat: 'diversao',
      grupo: true,
      uso: '[prêmio]',
      desc: 'sorteia um membro do grupo',
      run: async (c) => {
        const j = U.sortear(await membros(c));
        await c.sock.sendMessage(c.de, { text: `🎉 *SORTEIO*${c.resto ? ` — ${c.resto}` : ''}\n\nO(a) vencedor(a) é: ${U.tag(j)} 🏆`, mentions: [j] });
      },
    },
    {
      nomes: ['casal'],
      cat: 'diversao',
      grupo: true,
      desc: 'forma um casal aleatório do grupo',
      run: async (c) => {
        const [a, b] = U.embaralhar(await membros(c));
        if (!b) return c.responder('❌ Precisa de pelo menos 2 pessoas no grupo.');
        await c.sock.sendMessage(c.de, { text: `💑 O casal do dia é:\n${U.tag(a)} ❤️ ${U.tag(b)}`, mentions: [a, b] });
      },
    },
    {
      nomes: ['top5', 'rankfake'],
      cat: 'diversao',
      grupo: true,
      uso: '<tema>',
      desc: 'top 5 aleatório do grupo',
      run: async (c) => {
        if (!c.resto) return c.responder(`Use: ${c.p}top5 mais dorminhocos`);
        const top = U.embaralhar(await membros(c)).slice(0, 5);
        const medalhas = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
        const txt = top.map((j, i) => `${medalhas[i]} ${U.tag(j)}`).join('\n');
        await c.sock.sendMessage(c.de, { text: `🏆 *TOP 5 — ${c.resto}*\n\n${txt}`, mentions: top });
      },
    },
  ],
};
