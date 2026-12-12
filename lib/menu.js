// Menus do bot: um menu principal + um menu para cada assunto.
// Cada pessoa só vê o que pode usar: menu ADM só para administradores, menu DONO só para o dono.
import * as U from './utils.js';

const FUSO = 'America/Sao_Paulo';

// nível: quem pode ver o menu ('todos' | 'adm' | 'dono')
export const MENUS = [
  { id: 'downloads', cmd: 'menudownloads', titulo: 'ᴅᴏᴡɴʟᴏᴀᴅs', emoji: '📥', resumo: 'músicas e vídeos', nivel: 'todos', filtro: (x) => x.cat === 'downloads' },
  { id: 'figurinhas', cmd: 'menufig', titulo: 'ғɪɢᴜʀɪɴʜᴀs & ɪᴍᴀɢᴇɴs', emoji: '🖼️', resumo: 'figurinhas, com som e efeitos', nivel: 'todos', filtro: (x) => x.cat === 'imagens' },
  { id: 'audio', cmd: 'menuaudio', titulo: 'ᴀ́ᴜᴅɪᴏ & ᴠɪ́ᴅᴇᴏ', emoji: '🎧', resumo: 'efeitos de voz, falar e transcrever', nivel: 'todos', filtro: (x) => x.cat === 'audio' },
  { id: 'ia', cmd: 'menuia', titulo: 'ɪɴᴛᴇʟɪɢêɴᴄɪᴀ ᴀʀᴛɪғɪᴄɪᴀʟ', emoji: '🧠', resumo: 'converse e crie imagens', nivel: 'todos', filtro: (x) => x.cat === 'ia' },
  { id: 'jogos', cmd: 'menujogos', titulo: 'ᴊᴏɢᴏs', emoji: '🎮', resumo: 'jogue com a galera', nivel: 'todos', filtro: (x) => x.cat === 'jogos' },
  { id: 'diversao', cmd: 'menudiversao', titulo: 'ʙʀɪɴᴄᴀᴅᴇɪʀᴀs', emoji: '🎉', resumo: 'zoeiras e sorteios', nivel: 'todos', filtro: (x) => x.cat === 'diversao' },
  { id: 'economia', cmd: 'menueconomia', titulo: 'ᴇᴄᴏɴᴏᴍɪᴀ', emoji: '💰', resumo: 'moedas, loja e ranking', nivel: 'todos', filtro: (x) => x.cat === 'economia' },
  { id: 'utilidades', cmd: 'menuutil', titulo: 'ᴜᴛɪʟɪᴅᴀᴅᴇs', emoji: '🧰', resumo: 'ferramentas do dia a dia', nivel: 'todos', filtro: (x) => x.cat === 'utilidades' },
  { id: 'membros', cmd: 'menumembros', titulo: 'ᴍᴇᴍʙʀᴏs', emoji: '👥', resumo: 'comandos de grupo para todos', nivel: 'todos', filtro: (x) => x.cat === 'grupo' && !x.admin && !x.botAdmin },
  { id: 'info', cmd: 'menuinfo', titulo: 'ɪɴғᴏs', emoji: '📌', resumo: 'sobre o bot', nivel: 'todos', filtro: (x) => x.cat === 'geral' },
  { id: 'adm', cmd: 'menuadm', titulo: 'ᴀᴅᴍɪɴɪsᴛʀᴀᴄ̧ᴀ̃ᴏ', emoji: '🛡️', resumo: 'só administradores', nivel: 'adm', filtro: (x) => x.cat === 'grupo' && (x.admin || x.botAdmin) },
  { id: 'dono', cmd: 'menudono', titulo: 'ᴅᴏɴᴏ', emoji: '👑', resumo: 'só o dono do bot', nivel: 'dono', filtro: (x) => x.cat === 'dono' },
];

// nomes aceitos em "!menu <nome>" e nos atalhos "!menuXXX"
const APELIDOS = {
  downloads: ['downloads', 'download', 'baixar', 'midias', 'menudownloads', 'menudl', 'menubaixar', 'menumidias'],
  figurinhas: ['figurinhas', 'fig', 'figs', 'imagens', 'sticker', 'menufig', 'menufigurinhas', 'menuimagens', 'menusticker'],
  audio: ['audio', 'audios', 'efeitos', 'voz', 'menuaudio', 'menuaudios', 'menuefeitos', 'menuvoz', 'menuvideo'],
  ia: ['ia', 'ai', 'gpt', 'menuia'],
  jogos: ['jogos', 'games', 'menujogos', 'menugames'],
  diversao: ['diversao', 'brincadeiras', 'zoeira', 'menudiversao', 'menubrincadeiras'],
  economia: ['economia', 'moedas', 'rpg', 'menueconomia', 'menumoedas'],
  utilidades: ['utilidades', 'util', 'ferramentas', 'menuutil', 'menuutilidades'],
  membros: ['membros', 'grupo', 'menumembros', 'menugrupo'],
  info: ['info', 'geral', 'menuinfo', 'menugeral'],
  adm: ['adm', 'adms', 'admin', 'menuadm', 'menuadmin', 'menuadms'],
  dono: ['dono', 'owner', 'menudono', 'menuowner'],
};

export const ATALHOS = [...new Set(Object.values(APELIDOS).flat().filter((a) => a.startsWith('menu')))];

export function acharMenu(nome) {
  const n = U.normalizar(String(nome || '')).toLowerCase();
  if (!n) return null;
  const id = Object.keys(APELIDOS).find((k) => APELIDOS[k].includes(n));
  return MENUS.find((m) => m.id === id) || null;
}

const podeVer = (menu, quem) => menu.nivel === 'todos' || (menu.nivel === 'adm' && (quem.adm || quem.dono)) || (menu.nivel === 'dono' && quem.dono);

function saudacao() {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: FUSO }).format(new Date()));
  return h < 5 ? '🌙 Boa madrugada' : h < 12 ? '☀️ Bom dia' : h < 18 ? '🌤️ Boa tarde' : '🌙 Boa noite';
}

const linhaFim = '╰━━━━━━━━━━━━━━━━━━━━╯';

function cabecalho(info, quem) {
  const agora = new Date();
  const data = agora.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: FUSO });
  const dia = agora.toLocaleDateString('pt-BR', { weekday: 'long', timeZone: FUSO });
  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO });
  const cargo = quem.dono ? '👑 Dono' : quem.adm ? '🛡️ Admin' : '🙋 Membro';
  return (
    `╭━━━「 🤖 *${info.nomeBot.toUpperCase()}* 」━━━╮\n` +
    `┃\n` +
    `┃ ${saudacao()}, *${info.nome || 'usuário'}*!\n` +
    `┃\n` +
    `┃ 🏷️ Cargo: *${cargo}*\n` +
    (info.u ? `┃ 🏅 Nível *${info.u.nivel}*  •  💰 ${U.fmtMoedas(info.u.moedas)}\n` : '') +
    `┃ 📅 ${dia}, ${data}\n` +
    `┃ 🕒 ${hora}  •  ⏱️ on há ${info.online}\n` +
    `┃ ⌨️ Prefixo: *「 ${info.p} 」*\n` +
    `┃\n` +
    `${linhaFim}\n`
  );
}

function blocoComandos(menu, cmds, p) {
  let t = `\n╭─「 ${menu.emoji} *${menu.titulo}* 」\n│\n`;
  for (const x of cmds) {
    t += `│ ✦ *${p}${x.nomes[0]}*${x.uso ? ` ${x.uso}` : ''}\n│    ↳ _${x.desc}_\n`;
  }
  return t + `│\n╰──────────────────╯\n`;
}

// Menu principal: lista os menus que a pessoa pode abrir
export function menuPrincipal(info, quem, listaCmds) {
  const p = info.p;
  let t = cabecalho(info, quem);
  t += `\n╭─「 📂 *ᴍᴇɴᴜs* 」\n│\n`;
  for (const m of MENUS) {
    if (!podeVer(m, quem)) continue;
    const n = listaCmds.filter(m.filtro).length;
    if (!n) continue;
    t += `│ ${m.emoji} *${p}${m.cmd}*\n│    ↳ _${m.resumo}_ (${n})\n`;
  }
  t += `│\n╰──────────────────╯\n`;
  t +=
    `\n╭─「 ⭐ *ᴍᴀɪs ᴜsᴀᴅᴏs* 」\n│\n` +
    `│ ✦ *${p}s* — figurinha de foto/vídeo\n` +
    `│ ✦ *${p}figsom* — figurinha com som\n` +
    `│ ✦ *${p}play* — baixar música\n` +
    `│ ✦ *${p}video* — baixar vídeo\n` +
    `│ ✦ *${p}ia* — falar com a IA\n` +
    `│\n╰──────────────────╯\n`;
  t += `\n💡 _Digite o nome de um menu acima para abrir._\n📚 _${p}menu tudo mostra todos os seus comandos._`;
  return t + `\n\n> © ${info.nomeBot} • feito com ❤️`;
}

// Um menu específico (ou "tudo")
export function menuDe(nome, info, quem, listaCmds) {
  const p = info.p;
  const n = U.normalizar(String(nome || '')).toLowerCase();
  if (['tudo', 'todos', 'completo', 'all'].includes(n)) {
    let t = cabecalho(info, quem);
    for (const m of MENUS) {
      if (!podeVer(m, quem)) continue;
      const cmds = listaCmds.filter(m.filtro);
      if (cmds.length) t += blocoComandos(m, cmds, p);
    }
    return { texto: t + `\n> © ${info.nomeBot} • feito com ❤️` };
  }
  const menu = acharMenu(n);
  if (!menu) return null;
  if (!podeVer(menu, quem)) {
    return { negado: U.caixa('🔒 ACESSO RESTRITO', [menu.nivel === 'dono' ? 'Esse menu é só para o *dono* do bot.' : 'Esse menu é só para *administradores*', menu.nivel === 'adm' ? 'do grupo.' : ''].filter(Boolean)) };
  }
  const cmds = listaCmds.filter(menu.filtro);
  let t = cabecalho(info, quem) + blocoComandos(menu, cmds, p);
  t += `\n↩️ _${p}menu para voltar ao menu principal_`;
  return { texto: t + `\n\n> © ${info.nomeBot} • feito com ❤️` };
}
