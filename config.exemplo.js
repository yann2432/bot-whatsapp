// ===================== CONFIGURAÇÃO DO BOT =====================
// NÃO edite este arquivo. Na primeira vez que o bot liga, ele cria uma cópia
// chamada "config.js": edite ESSA cópia (na host, em Files > config.js).
// O config.js não vai para o GitHub, então suas edições nunca travam as atualizações.
//
// Você NÃO precisa mexer em nada para começar: ligue o bot e siga o console.
// Números: com DDI + DDD, só dígitos. Ex.: 5511999998888

export default {
  // Número do WhatsApp que vai virar o BOT.
  // Vazio = o bot mostra QR code e você pode digitar o número no console para receber um código.
  // Preenchido = o código de pareamento aparece sozinho no console.
  numeroBot: process.env.NUMERO_BOT || '',

  // Número(s) do dono do bot (acesso a todos os comandos). Separe vários por vírgula.
  // Vazio? Sem problema: o console mostra um comando "!virardono CÓDIGO" para você virar dono pelo WhatsApp.
  dono: process.env.DONO || '',

  // Nome que aparece no menu
  nomeBot: process.env.NOME_BOT || 'MeuBot',

  // Prefixo dos comandos (ex.: !menu)
  prefixo: process.env.PREFIXO || '!',

  // Imagem do menu: caminho de arquivo (dentro do bot) ou link https://...
  // Também dá para trocar pelo WhatsApp com o comando !setmenu (dono).
  imagemMenu: process.env.IMAGEM_MENU || './imagens/menu.png',

  // ---------- Inteligência artificial (!ia) ----------
  // Funciona SEM chave (serviço gratuito). Para respostas melhores com o Claude,
  // coloque aqui uma chave da Anthropic (console.anthropic.com > API Keys).
  chaveClaude: process.env.ANTHROPIC_API_KEY || '',

  // ---------- Transcrição de áudio (!transcrever) ----------
  // Chave GRÁTIS da Groq: crie em console.groq.com/keys e cole aqui.
  chaveGroq: process.env.GROQ_API_KEY || '',

  // ---------- Página de conexão ----------
  // O bot abre uma página com o QR code e o código na porta da host (automático).
  // Senha da página (vazio = uma senha nova a cada vez que liga, mostrada no console)
  senhaPainel: process.env.SENHA_PAINEL || '',

  // ---------- Downloads (!play, !video, !tiktok, !insta…) ----------
  // Tamanho máximo dos arquivos enviados, em MB
  limiteDownloadMB: 90,
};
