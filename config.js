// ===================== CONFIGURAÇÃO DO BOT =====================
// Edite os valores abaixo antes de iniciar (ou use variáveis de ambiente).
// Números: com DDI + DDD, só dígitos. Ex.: 5511999998888

export default {
  // Número do WhatsApp que vai virar o BOT (o código de pareamento é gerado para ele)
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
