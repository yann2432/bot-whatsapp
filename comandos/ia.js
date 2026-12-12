// Comandos de inteligência artificial
import config from '../lib/config.js';
import * as IA from '../lib/ia.js';
import * as U from '../lib/utils.js';

const idConversa = (c) => `${c.de}|${c.autor}`;
const ocupados = new Set();

// imagem enviada junto ou respondida (para a IA olhar)
async function imagemDaMensagem(c) {
  const alvo = U.midiaDe(c, 'imageMessage') || U.midiaDe(c, 'stickerMessage');
  if (!alvo) return null;
  const m = alvo === c.msg ? c.m : alvo.message;
  const mime = m.imageMessage?.mimetype?.split(';')[0] || 'image/webp';
  return { buffer: await c.baixar(alvo), mime: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mime) ? mime : 'image/jpeg' };
}

async function responderComIA(c, pergunta, { comImagem = true } = {}) {
  const id = idConversa(c);
  if (ocupados.has(id)) return c.reagir('⏳');
  ocupados.add(id);
  try {
    await c.sock.sendPresenceUpdate('composing', c.de).catch(() => {});
    const imagem = comImagem ? await imagemDaMensagem(c) : null;
    const texto = `${c.nome ? `(${c.nome} pergunta) ` : ''}${pergunta || 'O que tem nesta imagem?'}`;
    const resposta = await IA.perguntar(id, texto, { imagem, nomeBot: config.nomeBot });
    await c.responder(resposta);
  } catch (e) {
    if (e instanceof IA.ErroIA) {
      await c.responder(`🤖 Erro: ${e.message}`);
    } else {
      console.error('[ia]', e);
      await c.responder('🤖 A IA falhou agora, tente de novo.');
    }
  } finally {
    ocupados.delete(id);
    await c.sock.sendPresenceUpdate('paused', c.de).catch(() => {});
  }
}

const textoCitado = (c) => U.textoDe(U.desembrulhar(c.ctx?.quotedMessage)) || '';

export default {
  comandos: [
    {
      nomes: ['ia', 'gpt', 'chatgpt', 'claude', 'perguntar'],
      cat: 'ia',
      uso: '<pergunta>',
      desc: 'converse com a IA (lembra da conversa; manda foto junto que ela vê*)',
      run: async (c) => {
        const temImagem = U.midiaDe(c, 'imageMessage') || U.midiaDe(c, 'stickerMessage');
        const pergunta = c.resto || (temImagem ? '' : textoCitado(c));
        if (!pergunta && !temImagem) return c.responder(`🤖 Use: ${c.p}ia <sua pergunta>\nEx.: ${c.p}ia me dá uma receita de bolo de cenoura\n\nMotor atual: ${IA.nomeDoMotor()}`);
        await responderComIA(c, pergunta);
      },
    },
    {
      nomes: ['resetia', 'novaconversa', 'limparia'],
      cat: 'ia',
      desc: 'a IA esquece a conversa e começa do zero',
      run: async (c) => {
        IA.esquecer(idConversa(c));
        await c.responder('🧹 Pronto! Começamos uma conversa nova.');
      },
    },
    {
      nomes: ['imagine', 'gerarimg', 'criarimagem', 'img'],
      cat: 'ia',
      uso: '<descrição>',
      desc: 'cria uma imagem com IA a partir do texto',
      run: async (c) => {
        if (!c.resto) return c.responder(`🎨 Use: ${c.p}imagine <descrição>\nEx.: ${c.p}imagine um gato astronauta na lua, estilo desenho`);
        await c.reagir('🎨');
        try {
          const img = await IA.gerarImagem(c.resto);
          await c.sock.sendMessage(c.de, { image: img, caption: `🎨 *${c.resto.slice(0, 200)}*` }, { quoted: c.msg });
          await c.reagir('✅');
        } catch (e) {
          await c.reagir('❌');
          await c.responder(`❌ Não consegui criar a imagem: ${e.message}`);
        }
      },
    },
    {
      nomes: ['resumir', 'resumo'],
      cat: 'ia',
      uso: '(responda um texto)',
      desc: 'resume um texto grande',
      run: async (c) => {
        const t = c.resto || textoCitado(c);
        if (!t) return c.responder(`Responda uma mensagem com ${c.p}resumir (ou ${c.p}resumir <texto>)`);
        IA.esquecer(idConversa(c));
        await responderComIA(c, `Resuma em poucos tópicos curtos o texto abaixo:\n\n${t}`, { comImagem: false });
      },
    },
    {
      nomes: ['traduzir', 'tradutor', 'tr'],
      cat: 'ia',
      uso: '<idioma> <texto> (ou responda)',
      desc: 'traduz textos. Ex.: !traduzir ingles bom dia',
      run: async (c) => {
        const [idioma, ...resto] = c.args;
        const t = resto.join(' ') || textoCitado(c);
        if (!idioma || !t) return c.responder(`Use: ${c.p}traduzir <idioma> <texto>\nOu responda uma mensagem com: ${c.p}traduzir ingles`);
        IA.esquecer(idConversa(c));
        await responderComIA(c, `Traduza para ${idioma}. Responda só com a tradução:\n\n${t}`, { comImagem: false });
      },
    },
    {
      nomes: ['corrigir', 'revisar'],
      cat: 'ia',
      uso: '<texto> (ou responda)',
      desc: 'corrige português (ortografia e gramática)',
      run: async (c) => {
        const t = c.resto || textoCitado(c);
        if (!t) return c.responder(`Use: ${c.p}corrigir <texto> (ou responda uma mensagem)`);
        IA.esquecer(idConversa(c));
        await responderComIA(c, `Corrija a ortografia e a gramática do texto abaixo. Responda com o texto corrigido e, se houver, uma lista curta do que mudou:\n\n${t}`, { comImagem: false });
      },
    },
    {
      nomes: ['autoia', 'chatbot'],
      cat: 'ia',
      uso: 'on/off',
      desc: 'grupo: IA responde quando marcam o bot · privado: IA responde tudo',
      run: async (c) => {
        const op = (c.args[0] || '').toLowerCase();
        const alvo = c.ehGrupo ? c.g : c.u;
        if (!['on', 'off'].includes(op)) {
          return c.responder(`Use: ${c.p}autoia on  ou  ${c.p}autoia off\nAtual: ${alvo.autoia ? '✅ on' : '❌ off'}\n\n${c.ehGrupo ? 'No grupo, a IA responde quando alguém marca o bot ou responde uma mensagem dele.' : 'No privado, a IA responde todas as suas mensagens.'}`);
        }
        if (c.ehGrupo && !c.ehDono && !(await c.ehAdmin(c.autor))) return c.responder('❌ Só administradores podem mudar isso no grupo.');
        alvo.autoia = op === 'on';
        c.db.salvar();
        await c.responder(`🤖 Auto-IA ${alvo.autoia ? 'ativada' : 'desativada'}.`);
      },
    },
  ],

  // Auto-IA: responde sem precisar de comando
  aoMensagem: async (c) => {
    if (!c.texto) return false;
    if (c.ehGrupo) {
      if (!c.g.autoia) return false;
      const marcouBot = (c.ctx?.mentionedJid || []).some((j) => c.botIds.includes(j));
      const respondeuBot = c.ctx?.participant && c.botIds.includes(c.ctx.participant);
      if (!marcouBot && !respondeuBot) return false;
      if (respondeuBot && c.ctx?.quotedMessage && !marcouBot && /^(\p{Emoji}|\s)+$/u.test(c.texto)) return false;
      const pergunta = c.texto.replace(/@\d+/g, '').trim();
      if (!pergunta) return false;
      await responderComIA(c, pergunta, { comImagem: false });
      return true;
    }
    if (!c.u.autoia) return false;
    await responderComIA(c, c.texto, { comImagem: false });
    return true;
  },
};
