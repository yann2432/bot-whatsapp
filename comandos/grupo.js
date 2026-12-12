import fs from 'fs';
import path from 'path';
import * as U from '../lib/utils.js';
import { PASTA_IMAGENS } from '../lib/estado.js';

// liga/desliga uma opção do grupo
const alternar = (chave, nome, botAdmin = false) => ({
  nomes: [chave],
  cat: 'grupo',
  uso: 'on/off',
  desc: `liga/desliga ${nome}`,
  admin: true,
  botAdmin,
  run: async (c) => {
    const op = (c.args[0] || '').toLowerCase();
    const titulo = `⚙️ ${chave.toUpperCase()}`;
    if (!['on', 'off'].includes(op)) {
      return c.responder(U.caixa(titulo, [`📝 ${nome}`, '', `Agora está: ${c.g[chave] ? '🟢 *LIGADO*' : '🔴 *DESLIGADO*'}`, '', `✦ *${c.p}${chave} on* — liga`, `✦ *${c.p}${chave} off* — desliga`]));
    }
    c.g[chave] = op === 'on';
    c.db.salvar();
    await c.responder(U.caixa(titulo, [c.g[chave] ? '🟢 *LIGADO* com sucesso!' : '🔴 *DESLIGADO* com sucesso!', '', `📝 ${nome}`]));
  },
});

const precisaAlvo = async (c, exemplo) => {
  if (c.alvo) return true;
  await c.responder(U.caixa('👤 QUEM?', ['Marque a pessoa ou responda', 'a mensagem dela.', '', `Ex.: *${c.p}${exemplo}*`]));
  return false;
};
const ehOBot = (c, jid) => c.botIds.includes(jid);

async function todosIds(c) {
  const md = await c.carregarMeta();
  return md.participants.map((x) => x.id);
}

export default {
  comandos: [
    {
      nomes: ['marcar', 'todos', 'tagall'],
      cat: 'grupo',
      uso: '[texto]',
      admin: true,
      desc: 'marca todo mundo com lista',
      run: async (c) => {
        const ids = await todosIds(c);
        const lista = ids.map((j) => `➤ ${U.tag(j)}`).join('\n');
        await c.sock.sendMessage(c.de, { text: `📢 *${c.resto || 'Atenção, pessoal!'}*\n\n${lista}`, mentions: ids });
      },
    },
    {
      nomes: ['hidetag', 'avisar'],
      cat: 'grupo',
      uso: '<texto>',
      admin: true,
      desc: 'aviso que marca todos sem mostrar a lista',
      run: async (c) => {
        const texto = c.resto || U.textoDe(U.desembrulhar(c.ctx?.quotedMessage));
        if (!texto) return c.responder(`Use: ${c.p}hidetag sua mensagem`);
        await c.sock.sendMessage(c.de, { text: texto, mentions: await todosIds(c) });
      },
    },
    {
      nomes: ['admins', 'adms'],
      cat: 'grupo',
      grupo: true,
      desc: 'chama os administradores',
      run: async (c) => {
        const md = await c.carregarMeta();
        const adm = md.participants.filter((x) => x.admin).map((x) => x.id);
        await c.sock.sendMessage(c.de, { text: `👮 *Administradores:*\n${adm.map((j) => `➤ ${U.tag(j)}`).join('\n')}${c.resto ? `\n\n📝 ${c.resto}` : ''}`, mentions: adm });
      },
    },
    {
      nomes: ['infogrupo', 'grupoinfo'],
      cat: 'grupo',
      grupo: true,
      desc: 'informações e configurações do grupo',
      run: async (c) => {
        const md = await c.carregarMeta();
        const s = (v) => (v ? '✅' : '❌');
        const texto =
          `👥 *${md.subject}*\n\n` +
          `🙋 Membros: ${md.participants.length}\n` +
          `👮 Admins: ${md.participants.filter((x) => x.admin).length}\n` +
          (md.creation ? `📅 Criado em: ${new Date(md.creation * 1000).toLocaleDateString('pt-BR')}\n` : '') +
          `\n⚙️ *Configurações do bot*\n` +
          `${s(c.g.boasvindas)} Boas-vindas\n${s(c.g.antilink)} Anti-link\n${s(c.g.soadmin)} Só admins\n${s(c.g.jogos)} Jogos\n${s(c.g.nivelup)} Aviso de nível\n` +
          (md.desc ? `\n📝 *Descrição:*\n${md.desc}` : '');
        const foto = await c.sock.profilePictureUrl(c.de, 'image').catch(() => null);
        if (foto) return c.sock.sendMessage(c.de, { image: { url: foto }, caption: texto }, { quoted: c.msg });
        return c.responder(texto);
      },
    },
    {
      nomes: ['ban', 'remover', 'kick'],
      cat: 'grupo',
      uso: '@pessoa',
      admin: true,
      botAdmin: true,
      desc: 'remove membro',
      run: async (c) => {
        if (!(await precisaAlvo(c, 'ban @fulano'))) return;
        if (ehOBot(c, c.alvo)) return c.responder('😅 Não vou me remover.');
        await c.sock.groupParticipantsUpdate(c.de, [c.alvo], 'remove');
        c.limparCacheGrupo();
        await c.sock.sendMessage(c.de, { text: `✅ ${U.tag(c.alvo)} foi removido.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['add', 'adicionar'],
      cat: 'grupo',
      uso: '<número>',
      admin: true,
      botAdmin: true,
      desc: 'adiciona membro (ex.: 5511999998888)',
      run: async (c) => {
        const num = U.soNumero(c.resto);
        if (num.length < 10) return c.responder(`Use: ${c.p}add 5511999998888`);
        const jid = `${num}@s.whatsapp.net`;
        const [r] = await c.sock.groupParticipantsUpdate(c.de, [jid], 'add');
        c.limparCacheGrupo();
        if (String(r?.status) === '200') return c.sock.sendMessage(c.de, { text: `✅ ${U.tag(jid)} adicionado.`, mentions: [jid] });
        return c.responder(`⚠️ Não consegui adicionar (código ${r?.status}). A pessoa pode ter privacidade ativada — mande o ${c.p}link pra ela.`);
      },
    },
    {
      nomes: ['promover', 'promote'],
      cat: 'grupo',
      uso: '@pessoa',
      admin: true,
      botAdmin: true,
      desc: 'torna admin',
      run: async (c) => {
        if (!(await precisaAlvo(c, 'promover @fulano'))) return;
        await c.sock.groupParticipantsUpdate(c.de, [c.alvo], 'promote');
        c.limparCacheGrupo();
        await c.sock.sendMessage(c.de, { text: `👑 ${U.tag(c.alvo)} agora é admin.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['rebaixar', 'demote'],
      cat: 'grupo',
      uso: '@pessoa',
      admin: true,
      botAdmin: true,
      desc: 'tira o admin',
      run: async (c) => {
        if (!(await precisaAlvo(c, 'rebaixar @fulano'))) return;
        await c.sock.groupParticipantsUpdate(c.de, [c.alvo], 'demote');
        c.limparCacheGrupo();
        await c.sock.sendMessage(c.de, { text: `⬇️ ${U.tag(c.alvo)} não é mais admin.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['advertir', 'adv', 'warn'],
      cat: 'grupo',
      uso: '@pessoa',
      admin: true,
      botAdmin: true,
      desc: 'advertência (3 = removido)',
      run: async (c) => {
        if (!(await precisaAlvo(c, 'advertir @fulano'))) return;
        if (ehOBot(c, c.alvo)) return c.responder('😅 Não posso me advertir.');
        const n = (c.g.advertencias[c.alvo] || 0) + 1;
        if (n >= 3) {
          delete c.g.advertencias[c.alvo];
          c.db.salvar();
          await c.sock.sendMessage(c.de, { text: `🚫 ${U.tag(c.alvo)} chegou a 3 advertências e foi removido.`, mentions: [c.alvo] });
          await c.sock.groupParticipantsUpdate(c.de, [c.alvo], 'remove');
          c.limparCacheGrupo();
          return;
        }
        c.g.advertencias[c.alvo] = n;
        c.db.salvar();
        await c.sock.sendMessage(c.de, { text: `⚠️ ${U.tag(c.alvo)} recebeu uma advertência (${n}/3).${c.resto.replace(/@\d+/g, '').trim() ? `\n📝 Motivo: ${c.resto.replace(/@\d+/g, '').trim()}` : ''}`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['rmadv', 'tiraradv'],
      cat: 'grupo',
      uso: '@pessoa',
      admin: true,
      desc: 'zera as advertências',
      run: async (c) => {
        if (!(await precisaAlvo(c, 'rmadv @fulano'))) return;
        delete c.g.advertencias[c.alvo];
        c.db.salvar();
        await c.sock.sendMessage(c.de, { text: `✅ Advertências de ${U.tag(c.alvo)} zeradas.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['mutar', 'mute'],
      cat: 'grupo',
      uso: '@pessoa',
      admin: true,
      botAdmin: true,
      desc: 'apaga toda mensagem da pessoa',
      run: async (c) => {
        if (!(await precisaAlvo(c, 'mutar @fulano'))) return;
        if (ehOBot(c, c.alvo)) return c.responder('😅 Não posso me mutar.');
        if (!c.g.mutados.includes(c.alvo)) c.g.mutados.push(c.alvo);
        c.db.salvar();
        await c.sock.sendMessage(c.de, { text: `🔇 ${U.tag(c.alvo)} foi mutado. Use ${c.p}desmutar para liberar.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['desmutar', 'unmute'],
      cat: 'grupo',
      uso: '@pessoa',
      admin: true,
      desc: 'libera quem estava mutado',
      run: async (c) => {
        if (!(await precisaAlvo(c, 'desmutar @fulano'))) return;
        c.g.mutados = c.g.mutados.filter((j) => j !== c.alvo);
        c.db.salvar();
        await c.sock.sendMessage(c.de, { text: `🔊 ${U.tag(c.alvo)} foi desmutado.`, mentions: [c.alvo] });
      },
    },
    {
      nomes: ['apagar', 'del', 'delete'],
      cat: 'grupo',
      admin: true,
      desc: 'apaga a mensagem respondida',
      run: async (c) => {
        if (!c.ctx?.stanzaId) return c.responder(`❌ Responda a mensagem que quer apagar com ${c.p}apagar`);
        const doBot = ehOBot(c, c.ctx.participant);
        if (!doBot && !(await c.botEhAdmin())) return c.responder('❌ Preciso ser admin para apagar mensagens dos outros.');
        await c.sock.sendMessage(c.de, { delete: { remoteJid: c.de, id: c.ctx.stanzaId, participant: c.ctx.participant, fromMe: doBot } });
      },
    },
    {
      nomes: ['abrir'],
      cat: 'grupo',
      admin: true,
      botAdmin: true,
      desc: 'todos podem falar',
      run: async (c) => {
        await c.sock.groupSettingUpdate(c.de, 'not_announcement');
        await c.responder('🔓 Grupo aberto: todos podem falar.');
      },
    },
    {
      nomes: ['fechar'],
      cat: 'grupo',
      admin: true,
      botAdmin: true,
      desc: 'só admins podem falar',
      run: async (c) => {
        await c.sock.groupSettingUpdate(c.de, 'announcement');
        await c.responder('🔒 Grupo fechado: só admins podem falar.');
      },
    },
    {
      nomes: ['link', 'convite'],
      cat: 'grupo',
      admin: true,
      botAdmin: true,
      desc: 'link de convite',
      run: async (c) => c.responder(`🔗 https://chat.whatsapp.com/${await c.sock.groupInviteCode(c.de)}`),
    },
    {
      nomes: ['revogar', 'resetlink'],
      cat: 'grupo',
      admin: true,
      botAdmin: true,
      desc: 'gera um novo link (o antigo para de funcionar)',
      run: async (c) => c.responder(`🔄 Link redefinido:\nhttps://chat.whatsapp.com/${await c.sock.groupRevokeInvite(c.de)}`),
    },
    {
      nomes: ['nomegrupo', 'setnome'],
      cat: 'grupo',
      uso: '<nome>',
      admin: true,
      botAdmin: true,
      desc: 'muda o nome do grupo',
      run: async (c) => {
        if (!c.resto) return c.responder(`Use: ${c.p}nomegrupo Novo nome`);
        await c.sock.groupUpdateSubject(c.de, c.resto.slice(0, 100));
        c.limparCacheGrupo();
        await c.responder('✅ Nome alterado.');
      },
    },
    {
      nomes: ['descgrupo', 'setdesc'],
      cat: 'grupo',
      uso: '<texto>',
      admin: true,
      botAdmin: true,
      desc: 'muda a descrição',
      run: async (c) => {
        await c.sock.groupUpdateDescription(c.de, c.resto);
        c.limparCacheGrupo();
        await c.responder('✅ Descrição alterada.');
      },
    },
    {
      nomes: ['fotogruposet', 'setfotogrupo'],
      cat: 'grupo',
      admin: true,
      botAdmin: true,
      desc: 'muda a foto do grupo (envie/responda imagem)',
      run: async (c) => {
        const alvo = U.midiaDe(c, 'imageMessage');
        if (!alvo) return c.responder(`❌ Envie/responda uma imagem com ${c.p}setfotogrupo`);
        await c.sock.updateProfilePicture(c.de, await c.baixar(alvo));
        await c.responder('✅ Foto do grupo atualizada.');
      },
    },
    {
      nomes: ['regras'],
      cat: 'grupo',
      grupo: true,
      desc: 'mostra as regras do grupo',
      run: (c) => c.responder(c.g.regras ? `📜 *REGRAS*\n\n${c.g.regras}` : `Nenhuma regra definida. Admins usam ${c.p}setregras`),
    },
    {
      nomes: ['setregras'],
      cat: 'grupo',
      uso: '<texto>',
      admin: true,
      desc: 'define as regras',
      run: async (c) => {
        const texto = c.texto.slice(c.p.length).trim().replace(/^\S+\s*/, '');
        if (!texto) return c.responder(`Use: ${c.p}setregras 1. Respeito\n2. Sem spam`);
        c.g.regras = texto;
        c.db.salvar();
        await c.responder('✅ Regras salvas.');
      },
    },
    {
      nomes: ['setbv', 'msgboasvindas'],
      cat: 'grupo',
      uso: '<texto>',
      admin: true,
      desc: 'texto/imagem de boas-vindas (@user, @grupo)',
      run: async (c) => {
        const texto = c.texto.slice(c.p.length).trim().replace(/^\S+\s*/, '');
        const alvo = U.midiaDe(c, 'imageMessage');
        const arq = path.join(PASTA_IMAGENS, `bv-${U.soNumero(c.de)}.jpg`);
        if (/^(reset|padrao|padrão)$/i.test(texto)) {
          c.g.msgBoasvindas = '';
          if (fs.existsSync(arq)) fs.unlinkSync(arq);
          c.db.salvar();
          return c.responder('✅ Boas-vindas voltaram ao padrão (foto de perfil de quem entrou).');
        }
        if (!texto && !alvo) {
          return c.responder(
            `Use: ${c.p}setbv Olá @user, bem-vindo ao @grupo!\n` +
            `📸 Para usar uma imagem, mande a imagem com esse comando na legenda (ou responda uma imagem).\n` +
            `↩️ ${c.p}setbv reset — volta ao padrão\n` +
            `Lembre de ligar: ${c.p}boasvindas on`
          );
        }
        if (texto) c.g.msgBoasvindas = texto;
        if (alvo) fs.writeFileSync(arq, await c.baixar(alvo));
        c.db.salvar();
        await c.responder(`✅ Boas-vindas atualizadas${alvo ? ' (com imagem)' : ''}.${c.g.boasvindas ? '' : `\nAtive com ${c.p}boasvindas on`}`);
      },
    },
    {
      nomes: ['palavroes', 'palavrao'],
      cat: 'grupo',
      uso: 'add/rm <palavra>',
      admin: true,
      desc: 'palavras extras bloqueadas pelo antipalavrao',
      run: async (c) => {
        const [acao, ...resto] = c.args;
        const palavra = U.normalizar(resto.join(' ')).toLowerCase().trim();
        c.g.palavroes ||= [];
        if (acao === 'add' && palavra) {
          if (!c.g.palavroes.includes(palavra)) c.g.palavroes.push(palavra);
        } else if (['rm', 'del', 'remover'].includes(acao) && palavra) {
          c.g.palavroes = c.g.palavroes.filter((x) => x !== palavra);
        } else {
          return c.responder(`Use:\n${c.p}palavroes add <palavra>\n${c.p}palavroes rm <palavra>\n\nExtras deste grupo: ${c.g.palavroes.join(', ') || 'nenhuma'}\n(O ${c.p}antipalavrao já bloqueia os palavrões mais comuns.)`);
        }
        c.db.salvar();
        await c.responder(`✅ Lista atualizada: ${c.g.palavroes.join(', ') || 'nenhuma palavra extra'}.`);
      },
    },
    {
      nomes: ['inativos', 'fantasmas'],
      cat: 'grupo',
      uso: '[dias]',
      admin: true,
      desc: 'lista quem não manda mensagem há X dias (padrão 7)',
      run: async (c) => {
        const dias = Math.max(1, Number(c.args[0]) || 7);
        const limite = Date.now() - dias * 864e5;
        const md = await c.carregarMeta();
        const at = c.g.atividade || {};
        const ultima = (x) => Math.max(...[x.id, x.lid, x.phoneNumber].filter(Boolean).map((j) => at[j] || 0), 0);
        const lista = md.participants.filter((x) => !x.admin && !c.botIds.includes(x.id) && ultima(x) < limite);
        if (!lista.length) return c.responder(`✅ Ninguém inativo há mais de ${dias} dia(s).`);
        const linhas = lista.slice(0, 80).map((x) => {
          const u = ultima(x);
          return `➤ ${U.tag(x.id)} — ${u ? `há ${U.formatarTempo(Date.now() - u)}` : 'sem mensagens registradas'}`;
        });
        await c.sock.sendMessage(c.de, {
          text: `👻 *Inativos há mais de ${dias} dia(s): ${lista.length}*\n_(o bot conta desde que entrou no grupo)_\n\n${linhas.join('\n')}`,
          mentions: lista.slice(0, 80).map((x) => x.id),
        });
      },
    },
    {
      nomes: ['ativos', 'rankativos'],
      cat: 'grupo',
      grupo: true,
      desc: 'quem mais conversa no grupo',
      run: async (c) => {
        const cont = Object.entries(c.g.contagem || {}).sort((a, b) => b[1] - a[1]).slice(0, 10);
        if (!cont.length) return c.responder('Ainda não tenho dados de mensagens deste grupo.');
        const med = ['🥇', '🥈', '🥉'];
        await c.sock.sendMessage(c.de, {
          text: `🔥 *Mais ativos do grupo*\n\n${cont.map(([j, n], i) => `${med[i] || `${i + 1}.`} ${U.tag(j)} — ${n} msgs`).join('\n')}`,
          mentions: cont.map(([j]) => j),
        });
      },
    },
    {
      nomes: ['totag', 'reenviartodos'],
      cat: 'grupo',
      uso: '(responda algo)',
      admin: true,
      desc: 'reenvia a mensagem respondida marcando todos',
      run: async (c) => {
        if (!c.ctx?.quotedMessage) return c.responder(`Responda uma mensagem (texto, foto, vídeo, figurinha…) com ${c.p}totag`);
        const q = U.desembrulhar(c.ctx.quotedMessage);
        const mentions = await todosIds(c);
        const tipo = ['imageMessage', 'videoMessage', 'stickerMessage', 'audioMessage', 'documentMessage'].find((t) => q[t]);
        if (!tipo) return c.sock.sendMessage(c.de, { text: U.textoDe(q) || c.resto || '📢', mentions });
        const buf = await c.baixar({ key: { ...c.msg.key, id: c.ctx.stanzaId, participant: c.ctx.participant }, message: q });
        const legenda = c.resto || q[tipo].caption || '';
        const conteudo = {
          imageMessage: { image: buf, caption: legenda },
          videoMessage: { video: buf, caption: legenda },
          stickerMessage: { sticker: buf },
          audioMessage: { audio: buf, mimetype: q.audioMessage?.mimetype || 'audio/ogg; codecs=opus', ptt: !!q.audioMessage?.ptt },
          documentMessage: { document: buf, mimetype: q.documentMessage?.mimetype, fileName: q.documentMessage?.fileName || 'arquivo' },
        }[tipo];
        await c.sock.sendMessage(c.de, { ...conteudo, mentions });
      },
    },
    {
      nomes: ['config', 'status', 'statusgrupo'],
      cat: 'grupo',
      grupo: true,
      desc: 'mostra o que está ligado no grupo',
      run: async (c) => {
        const op = (k, n) => `${c.g[k] ? '🟢' : '🔴'} ${n}`;
        await c.responder(
          U.caixa('⚙️ CONFIGURAÇÕES DO GRUPO', [
            '🛡️ *Proteção*',
            op('antilink', 'antilink'),
            op('antifake', 'antifake'),
            op('antipalavrao', 'antipalavrao'),
            op('antiflood', 'antiflood'),
            op('soadmin', 'soadmin'),
            '',
            '🎉 *Recursos*',
            op('boasvindas', 'boasvindas'),
            op('jogos', 'jogos'),
            op('nivelup', 'nivelup'),
            op('autoia', 'autoia'),
          ], `💡 Adm muda com ${c.p}<nome> on/off`)
        );
      },
    },
    alternar('boasvindas', 'boas-vindas'),
    alternar('antilink', 'anti-link', true),
    alternar('antifake', 'anti-fake (remove números de fora do Brasil ao entrar)', true),
    alternar('antipalavrao', 'anti-palavrão (apaga e adverte)', true),
    alternar('antiflood', 'anti-flood (remove quem manda muitas mensagens seguidas)', true),
    alternar('soadmin', 'modo só admins'),
    alternar('jogos', 'jogos'),
    alternar('nivelup', 'aviso de nível'),
  ],
};
