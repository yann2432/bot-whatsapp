// ===================== CONFIGURAÇÃO DO BOT =====================
// NÃO edite este arquivo. Na primeira vez que o bot liga, ele cria uma cópia
// chamada "config.js": edite ESSA cópia (na host, em Files > config.js).
// O config.js não vai para o GitHub, então suas edições nunca travam as atualizações.
//
// Números: com DDI + DDD, só dígitos. Ex.: 5511999998888

export default {
  // Como conectar ao WhatsApp:
  //   'codigo' -> gera um código de 8 letras para digitar no celular (precisa do numeroBot)
  //   'qr'     -> mostra um QR code no console para escanear
  // Se o numeroBot não estiver preenchido, o bot usa o QR code automaticamente.
  metodoConexao: process.env.METODO_CONEXAO || 'codigo',

  // Número do WhatsApp que vai virar o BOT (usado no método 'codigo')
  numeroBot: process.env.NUMERO_BOT || '5500000000000',

  // Seu número (dono do bot) — tem acesso a todos os comandos.
  // Mais de um dono? Separe por vírgula: '5511999998888,5521988887777'
  dono: process.env.DONO || '5500000000000',

  // Nome que aparece no menu
  nomeBot: process.env.NOME_BOT || 'MeuBot',

  // Prefixo dos comandos (ex.: !menu)
  prefixo: process.env.PREFIXO || '!',

  // Imagem do menu: caminho de arquivo (dentro do bot) ou link https://...
  // Também dá para trocar pelo WhatsApp com o comando !setmenu (dono).
  imagemMenu: process.env.IMAGEM_MENU || './imagens/menu.png',
};
