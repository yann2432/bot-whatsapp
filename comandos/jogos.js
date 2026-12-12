// Jogos: velha, forca, quiz, adivinha, matemática e palavra embaralhada.
// Um jogo por conversa. As respostas são mandadas SEM prefixo.
import * as U from '../lib/utils.js';
import * as db from '../lib/db.js';
import { estado } from '../lib/estado.js';

const jogos = new Map();

const enviar = (jid, conteudo) => estado.sock?.sendMessage(jid, conteudo).catch(() => {});

function encerrar(de) {
  const j = jogos.get(de);
  if (j) {
    clearTimeout(j.timer);
    jogos.delete(de);
  }
}

// (re)agenda o fim do jogo por tempo
function agendar(de, j, ms, aoExpirar) {
  j.ms = ms;
  j.aoExpirar = aoExpirar;
  clearTimeout(j.timer);
  j.timer = setTimeout(() => {
    if (jogos.get(de) !== j) return;
    jogos.delete(de);
    aoExpirar();
  }, ms);
}
const renovar = (de, j) => agendar(de, j, j.ms, j.aoExpirar);

function premiar(jid, moedas) {
  const u = db.usuario(jid);
  u.moedas += moedas;
  u.vitorias++;
  db.salvar();
}

function iniciarJogo(c, j) {
  const atual = jogos.get(c.de);
  if (atual) {
    c.responder(`⚠️ Já tem um jogo de *${atual.nome}* rolando aqui. Termine ou use ${c.p}parar.`);
    return false;
  }
  j.criador = c.autor;
  jogos.set(c.de, j);
  return true;
}

// =================== JOGO DA VELHA ===================
const LINHAS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const NUM = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
const desenharVelha = (t) =>
  [0, 3, 6].map((i) => [i, i + 1, i + 2].map((k) => (t[k] === 'X' ? '❌' : t[k] === 'O' ? '⭕' : NUM[k])).join(' ')).join('\n');

function vencedorVelha(t) {
  for (const [a, b, d] of LINHAS) if (t[a] && t[a] === t[b] && t[a] === t[d]) return t[a];
  return t.every(Boolean) ? 'empate' : null;
}

function jogadaBot(t) {
  for (const simbolo of ['O', 'X']) {
    for (const l of LINHAS) {
      const v = l.map((i) => t[i]);
      if (v.filter((x) => x === simbolo).length === 2 && v.includes(null)) return l[v.indexOf(null)];
    }
  }
  if (t[4] === null) return 4;
  const cantos = [0, 2, 6, 8].filter((i) => t[i] === null);
  if (cantos.length) return U.sortear(cantos);
  return U.sortear(t.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0));
}

async function iniciarVelha(c) {
  const oponente = c.alvo && c.alvo !== c.autor ? c.alvo : null;
  const contraBot = !oponente || c.botIds.includes(oponente);
  const j = { nome: 'Jogo da Velha', tipo: 'velha', t: Array(9).fill(null), jogadores: [c.autor, contraBot ? 'bot' : oponente], vez: 0 };
  if (!iniciarJogo(c, j)) return;
  const de = c.de;
  agendar(de, j, 5 * 60e3, () => enviar(de, { text: '⌛ Jogo da velha encerrado por inatividade.' }));
  const cab = contraBot
    ? `🎮 *JOGO DA VELHA*\n❌ ${U.tag(c.autor)}  x  ⭕ Bot`
    : `🎮 *JOGO DA VELHA*\n❌ ${U.tag(c.autor)}  x  ⭕ ${U.tag(oponente)}`;
  await c.sock.sendMessage(de, {
    text: `${cab}\n\n${desenharVelha(j.t)}\n\nVez de ${U.tag(c.autor)} — mande um número de 1 a 9.`,
    mentions: j.jogadores.filter((x) => x !== 'bot'),
  });
}

async function jogadaVelha(c, j) {
  if (!/^[1-9]$/.test(c.texto)) return false;
  if (c.autor !== j.jogadores[j.vez]) return false;
  const pos = Number(c.texto) - 1;
  if (j.t[pos]) {
    await c.responder('❌ Essa casa já está ocupada.');
    return true;
  }
  j.t[pos] = j.vez === 0 ? 'X' : 'O';
  let fim = vencedorVelha(j.t);
  if (!fim && j.jogadores[1] === 'bot') {
    j.t[jogadaBot(j.t)] = 'O';
    fim = vencedorVelha(j.t);
  } else if (!fim) {
    j.vez = 1 - j.vez;
  }

  const mencoes = j.jogadores.filter((x) => x !== 'bot');
  const tab = desenharVelha(j.t);
  let texto;
  if (fim) {
    encerrar(c.de);
    if (fim === 'empate') texto = `${tab}\n\n🤝 Deu velha! Empate.`;
    else {
      const ganhador = j.jogadores[fim === 'X' ? 0 : 1];
      if (ganhador === 'bot') texto = `${tab}\n\n🤖 O bot venceu! Tente de novo.`;
      else {
        premiar(ganhador, 100);
        texto = `${tab}\n\n🏆 ${U.tag(ganhador)} venceu! +${U.fmtMoedas(100)}`;
      }
    }
  } else {
    renovar(c.de, j);
    texto = `${tab}\n\nVez de ${U.tag(j.jogadores[j.vez])}`;
  }
  await c.sock.sendMessage(c.de, { text: texto, mentions: mencoes });
  return true;
}

// =================== FORCA / EMBARALHADA ===================
const PALAVRAS = {
  ANIMAL: ['ELEFANTE', 'GIRAFA', 'CROCODILO', 'PINGUIM', 'TARTARUGA', 'CANGURU', 'BORBOLETA', 'TUBARAO', 'CAMALEAO', 'ORNITORRINCO'],
  FRUTA: ['ABACAXI', 'MORANGO', 'MELANCIA', 'JABUTICABA', 'MARACUJA', 'FRAMBOESA', 'GOIABA', 'PITANGA', 'CARAMBOLA'],
  PAIS: ['ARGENTINA', 'PORTUGAL', 'JAPAO', 'MEXICO', 'AUSTRALIA', 'CANADA', 'ALEMANHA', 'MARROCOS', 'NORUEGA'],
  OBJETO: ['TELEVISAO', 'GELADEIRA', 'COMPUTADOR', 'TRAVESSEIRO', 'LIQUIDIFICADOR', 'VENTILADOR', 'MOCHILA', 'ESPELHO'],
  PROFISSAO: ['BOMBEIRO', 'ENFERMEIRA', 'ASTRONAUTA', 'PROFESSOR', 'ARQUITETO', 'VETERINARIO', 'CARPINTEIRO', 'JORNALISTA'],
  ESPORTE: ['BASQUETE', 'NATACAO', 'CAPOEIRA', 'VOLEIBOL', 'ATLETISMO', 'SKATE', 'HANDEBOL', 'CICLISMO'],
};

function boneco(e) {
  const cab = e >= 1 ? 'O' : ' ';
  const corpo = e >= 4 ? '/|\\' : e === 3 ? '/| ' : e === 2 ? ' | ' : '   ';
  const pernas = e >= 6 ? '/ \\' : e === 5 ? '/  ' : '   ';
  return ['  +---+', '  |   |', `  |   ${cab}`, `  |  ${corpo}`, `  |  ${pernas}`, '=====' ].join('\n');
}
const mascara = (j) => [...j.palavra].map((l) => (j.certas.has(l) ? l : '_')).join(' ');
const telaForca = (j) =>
  `🎯 *FORCA* — Dica: ${j.cat}\n\`\`\`\n${boneco(j.erros)}\n\`\`\`\n*${mascara(j)}*\n\nErros (${j.erros}/6): ${[...j.erradas].join(', ') || '-'}`;

async function iniciarForca(c) {
  const cat = U.sortear(Object.keys(PALAVRAS));
  const palavra = U.sortear(PALAVRAS[cat]);
  const j = { nome: 'Forca', tipo: 'forca', palavra, cat, certas: new Set(), erradas: new Set(), erros: 0 };
  if (!iniciarJogo(c, j)) return;
  const de = c.de;
  agendar(de, j, 5 * 60e3, () => enviar(de, { text: `⌛ Forca encerrada por inatividade. A palavra era *${palavra}*.` }));
  await c.responder(`${telaForca(j)}\n\nMande uma *letra* ou chute a *palavra inteira*!`);
}

async function jogadaForca(c, j) {
  const bruto = c.texto.trim();
  const t = U.normalizar(bruto).replace(/[^A-Z]/g, '');
  if (!t || /\s/.test(bruto)) return false;
  if (bruto.length === 1) {
    if (j.certas.has(t) || j.erradas.has(t)) {
      await c.reagir('🔁');
      return true;
    }
    if (j.palavra.includes(t)) j.certas.add(t);
    else {
      j.erradas.add(t);
      j.erros++;
    }
  } else if (t === j.palavra) {
    for (const l of j.palavra) j.certas.add(l);
  } else {
    if (t.length === j.palavra.length) await c.reagir('❌');
    return t.length === j.palavra.length;
  }

  if ([...j.palavra].every((l) => j.certas.has(l))) {
    encerrar(c.de);
    premiar(c.autor, 80);
    await c.sock.sendMessage(c.de, { text: `🎉 ${U.tag(c.autor)} acertou! A palavra era *${j.palavra}*. +${U.fmtMoedas(80)}`, mentions: [c.autor] });
  } else if (j.erros >= 6) {
    encerrar(c.de);
    await c.sock.sendMessage(c.de, { text: `${telaForca(j)}\n\n💀 Enforcado! A palavra era *${j.palavra}*.` });
  } else {
    renovar(c.de, j);
    await c.sock.sendMessage(c.de, { text: telaForca(j) });
  }
  return true;
}

async function iniciarEmbaralhada(c) {
  const cat = U.sortear(Object.keys(PALAVRAS));
  const palavra = U.sortear(PALAVRAS[cat]);
  let mist = palavra;
  for (let i = 0; i < 10 && mist === palavra; i++) mist = U.embaralhar([...palavra]).join('');
  const j = { nome: 'Palavra Embaralhada', tipo: 'embaralhada', palavra };
  if (!iniciarJogo(c, j)) return;
  const de = c.de;
  agendar(de, j, 60e3, () => enviar(de, { text: `⌛ Tempo esgotado! A palavra era *${palavra}*.` }));
  await c.responder(`🔀 *PALAVRA EMBARALHADA*\nDica: ${cat}\n\n*${mist.split('').join(' ')}*\n\nQual é a palavra? (60s)`);
}

async function jogadaEmbaralhada(c, j) {
  const t = U.normalizar(c.texto).replace(/[^A-Z]/g, '');
  if (!t || /\s/.test(c.texto.trim())) return false;
  if (t === j.palavra) {
    encerrar(c.de);
    premiar(c.autor, 40);
    await c.sock.sendMessage(c.de, { text: `🎉 ${U.tag(c.autor)} acertou: *${j.palavra}*! +${U.fmtMoedas(40)}`, mentions: [c.autor] });
    return true;
  }
  if (t.length === j.palavra.length) {
    await c.reagir('❌');
    return true;
  }
  return false;
}

// =================== QUIZ ===================
const PERGUNTAS = [
  { p: 'Qual é a capital da Austrália?', r: 'Canberra', e: ['Sydney', 'Melbourne', 'Perth'] },
  { p: 'Quantos planetas existem no Sistema Solar?', r: '8', e: ['7', '9', '10'] },
  { p: 'Qual é o maior planeta do Sistema Solar?', r: 'Júpiter', e: ['Saturno', 'Netuno', 'Terra'] },
  { p: 'Quem pintou a Mona Lisa?', r: 'Leonardo da Vinci', e: ['Michelangelo', 'Van Gogh', 'Picasso'] },
  { p: 'Qual é o símbolo químico do ouro?', r: 'Au', e: ['Ag', 'Ou', 'Go'] },
  { p: 'Em que ano os portugueses chegaram ao Brasil?', r: '1500', e: ['1492', '1530', '1822'] },
  { p: 'Qual é o maior oceano do mundo?', r: 'Pacífico', e: ['Atlântico', 'Índico', 'Ártico'] },
  { p: 'Quantos lados tem um hexágono?', r: '6', e: ['5', '7', '8'] },
  { p: 'Qual é a capital do Canadá?', r: 'Ottawa', e: ['Toronto', 'Vancouver', 'Montreal'] },
  { p: 'Quantas Copas do Mundo a seleção brasileira já ganhou?', r: '5', e: ['4', '3', '6'] },
  { p: 'Qual é o menor país do mundo?', r: 'Vaticano', e: ['Mônaco', 'Malta', 'San Marino'] },
  { p: 'Qual gás é o mais abundante na atmosfera da Terra?', r: 'Nitrogênio', e: ['Oxigênio', 'Gás carbônico', 'Hidrogênio'] },
  { p: 'Quem escreveu "Dom Casmurro"?', r: 'Machado de Assis', e: ['José de Alencar', 'Clarice Lispector', 'Jorge Amado'] },
  { p: 'Quantos ossos tem o corpo humano adulto?', r: '206', e: ['186', '212', '300'] },
  { p: 'Qual é o maior animal do mundo?', r: 'Baleia-azul', e: ['Elefante-africano', 'Tubarão-baleia', 'Girafa'] },
  { p: 'Qual é a raiz quadrada de 144?', r: '12', e: ['14', '11', '16'] },
  { p: 'Qual planeta é conhecido como "planeta vermelho"?', r: 'Marte', e: ['Vênus', 'Mercúrio', 'Júpiter'] },
  { p: 'Em que ano foi proclamada a Independência do Brasil?', r: '1822', e: ['1889', '1808', '1500'] },
  { p: 'Qual é a capital do Japão?', r: 'Tóquio', e: ['Osaka', 'Kyoto', 'Pequim'] },
  { p: 'Quantos minutos tem um dia?', r: '1440', e: ['1240', '1600', '3600'] },
  { p: 'Qual elemento químico tem o símbolo "H"?', r: 'Hidrogênio', e: ['Hélio', 'Háfnio', 'Mercúrio'] },
  { p: 'Qual é o maior deserto quente do mundo?', r: 'Saara', e: ['Atacama', 'Gobi', 'Kalahari'] },
  { p: 'Quem escreveu "Romeu e Julieta"?', r: 'William Shakespeare', e: ['Charles Dickens', 'Miguel de Cervantes', 'Victor Hugo'] },
  { p: 'Qual é o maior estado do Brasil em área?', r: 'Amazonas', e: ['Pará', 'Mato Grosso', 'Minas Gerais'] },
  { p: 'Em qual continente fica o Egito?', r: 'África', e: ['Ásia', 'Europa', 'Oceania'] },
  { p: 'Quantos jogadores de cada time ficam em campo no futebol?', r: '11', e: ['10', '12', '9'] },
  { p: 'Quem foi o primeiro presidente do Brasil?', r: 'Deodoro da Fonseca', e: ['Getúlio Vargas', 'Floriano Peixoto', 'Dom Pedro II'] },
  { p: 'Qual é a capital da Argentina?', r: 'Buenos Aires', e: ['Córdoba', 'Rosário', 'Montevidéu'] },
  { p: 'Qual órgão bombeia o sangue pelo corpo?', r: 'Coração', e: ['Pulmão', 'Fígado', 'Rim'] },
  { p: 'Quanto é 7 × 8?', r: '56', e: ['54', '48', '63'] },
  { p: 'Quem formulou a Teoria da Relatividade?', r: 'Albert Einstein', e: ['Isaac Newton', 'Galileu Galilei', 'Nikola Tesla'] },
  { p: 'Qual é a moeda do Japão?', r: 'Iene', e: ['Yuan', 'Won', 'Rúpia'] },
  { p: 'Quantas cores tem o arco-íris (tradicionalmente)?', r: '7', e: ['5', '6', '8'] },
  { p: 'Qual é o idioma mais falado no Brasil?', r: 'Português', e: ['Espanhol', 'Inglês', 'Tupi'] },
  { p: 'Qual é o ponto de ebulição da água ao nível do mar?', r: '100 °C', e: ['90 °C', '120 °C', '80 °C'] },
];
const LETRAS = ['A', 'B', 'C', 'D'];

async function iniciarQuiz(c) {
  const q = U.sortear(PERGUNTAS);
  const opcoes = U.embaralhar([q.r, ...q.e]);
  const j = { nome: 'Quiz', tipo: 'quiz', q, correta: LETRAS[opcoes.indexOf(q.r)], ja: new Set() };
  if (!iniciarJogo(c, j)) return;
  const de = c.de;
  agendar(de, j, 30e3, () => enviar(de, { text: `⌛ Tempo esgotado! A resposta era *${j.correta}) ${q.r}*.` }));
  await c.responder(
    `🧠 *QUIZ*\n\n${q.p}\n\n${opcoes.map((o, i) => `*${LETRAS[i]})* ${o}`).join('\n')}\n\nResponda A, B, C ou D (30s). Cada um tem 1 chance!`
  );
}

async function jogadaQuiz(c, j) {
  if (!/^[a-d]$/i.test(c.texto)) return false;
  if (j.ja.has(c.autor)) return true;
  j.ja.add(c.autor);
  if (c.texto.toUpperCase() === j.correta) {
    encerrar(c.de);
    premiar(c.autor, 50);
    await c.sock.sendMessage(c.de, { text: `✅ ${U.tag(c.autor)} acertou! Resposta: *${j.correta}) ${j.q.r}*. +${U.fmtMoedas(50)}`, mentions: [c.autor] });
  } else {
    await c.reagir('❌');
  }
  return true;
}

// =================== ADIVINHA ===================
async function iniciarAdivinha(c) {
  const j = { nome: 'Adivinhe o Número', tipo: 'adivinha', numero: U.aleatorio(1, 100), tentativas: 0 };
  if (!iniciarJogo(c, j)) return;
  const de = c.de;
  agendar(de, j, 3 * 60e3, () => enviar(de, { text: `⌛ Ninguém acertou! O número era *${j.numero}*.` }));
  await c.responder('🔢 *ADIVINHE O NÚMERO*\nPensei em um número de *1 a 100*. Mande seu palpite!');
}

async function jogadaAdivinha(c, j) {
  if (!/^\d{1,3}$/.test(c.texto)) return false;
  const n = Number(c.texto);
  j.tentativas++;
  if (n === j.numero) {
    encerrar(c.de);
    const premio = Math.max(20, 120 - j.tentativas * 10);
    premiar(c.autor, premio);
    await c.sock.sendMessage(c.de, {
      text: `🎉 ${U.tag(c.autor)} acertou! Era *${j.numero}* (${j.tentativas} tentativas). +${U.fmtMoedas(premio)}`,
      mentions: [c.autor],
    });
  } else {
    renovar(c.de, j);
    await c.responder(n < j.numero ? `⬆️ É *maior* que ${n}` : `⬇️ É *menor* que ${n}`);
  }
  return true;
}

// =================== MATEMÁTICA ===================
async function iniciarMat(c) {
  const op = U.sortear(['+', '-', '×']);
  let a, b;
  if (op === '×') { a = U.aleatorio(2, 15); b = U.aleatorio(2, 15); }
  else { a = U.aleatorio(10, 200); b = U.aleatorio(10, 200); }
  const resp = op === '+' ? a + b : op === '-' ? a - b : a * b;
  const j = { nome: 'Desafio de Matemática', tipo: 'mat', resp };
  if (!iniciarJogo(c, j)) return;
  const de = c.de;
  agendar(de, j, 30e3, () => enviar(de, { text: `⌛ Tempo esgotado! A resposta era *${resp}*.` }));
  await c.responder(`➗ *DESAFIO RÁPIDO*\n\nQuanto é *${a} ${op} ${b}*?\nQuem responder primeiro ganha! (30s)`);
}

async function jogadaMat(c, j) {
  if (!/^-?\d+$/.test(c.texto)) return false;
  if (Number(c.texto) === j.resp) {
    encerrar(c.de);
    premiar(c.autor, 30);
    await c.sock.sendMessage(c.de, { text: `⚡ ${U.tag(c.autor)} foi o mais rápido! Resposta: *${j.resp}*. +${U.fmtMoedas(30)}`, mentions: [c.autor] });
  } else {
    await c.reagir('❌');
  }
  return true;
}

const JOGADAS = {
  velha: jogadaVelha,
  forca: jogadaForca,
  quiz: jogadaQuiz,
  adivinha: jogadaAdivinha,
  mat: jogadaMat,
  embaralhada: jogadaEmbaralhada,
};

export default {
  // chamado para mensagens sem prefixo
  aoMensagem: async (c) => {
    const j = jogos.get(c.de);
    if (!j) return false;
    const fn = JOGADAS[j.tipo];
    return fn ? fn(c, j) : false;
  },
  comandos: [
    { nomes: ['velha', 'jogodavelha', 'ttt'], cat: 'jogos', uso: '[@pessoa]', desc: 'jogo da velha (contra alguém ou o bot) — 100 🪙', run: iniciarVelha },
    { nomes: ['forca'], cat: 'jogos', desc: 'jogo da forca — 80 🪙', run: iniciarForca },
    { nomes: ['quiz', 'perguntas'], cat: 'jogos', desc: 'quiz de conhecimentos gerais — 50 🪙', run: iniciarQuiz },
    { nomes: ['adivinha', 'adivinhar'], cat: 'jogos', desc: 'adivinhe o número de 1 a 100 — até 110 🪙', run: iniciarAdivinha },
    { nomes: ['mat', 'matematica'], cat: 'jogos', desc: 'desafio rápido de matemática — 30 🪙', run: iniciarMat },
    { nomes: ['embaralhada', 'anagrama'], cat: 'jogos', desc: 'descubra a palavra embaralhada — 40 🪙', run: iniciarEmbaralhada },
    {
      nomes: ['parar', 'desistir', 'pararjogo'],
      cat: 'jogos',
      desc: 'encerra o jogo atual',
      run: async (c) => {
        const j = jogos.get(c.de);
        if (!j) return c.responder('Não tem nenhum jogo rolando aqui.');
        const pode = j.criador === c.autor || c.ehDono || (j.jogadores || []).includes(c.autor) || (await c.ehAdmin(c.autor));
        if (!pode) return c.responder('❌ Só quem começou o jogo ou um admin pode parar.');
        encerrar(c.de);
        const extra = j.palavra ? ` A palavra era *${j.palavra}*.` : j.numero ? ` O número era *${j.numero}*.` : '';
        await c.responder(`🛑 Jogo de *${j.nome}* encerrado.${extra}`);
      },
    },
  ],
};
