# 🤖 Bot de WhatsApp completo

Bot de WhatsApp em Node.js usando a versão mais nova do **[Baileys](https://github.com/WhiskeySockets/Baileys) (7.2)**, que conecta pelo WhatsApp Web (multi-device) sem API paga.

**Tem:** 🧠 IA (conversa, vê imagens, cria imagens, traduz) · 📥 downloads (YouTube, TikTok, Instagram, Facebook, X…) · 🎮 jogos · 🖼️ figurinhas (até com áudio) e efeitos · 💰 economia com níveis e ranking · 👥 moderação completa de grupos (antilink, antifake, antipalavrão, antiflood, inativos…) · 🧰 utilidades · 👑 painel do dono

---

## ⚡ Como ligar (sem configurar nada)

```bash
npm install
npm start
```

> Requer **Node.js 20 ou mais novo**.

Ao ligar, o console mostra **3 jeitos de conectar** — use o que for mais fácil:

1. **QR code**: no celular do bot, **WhatsApp → Aparelhos conectados → Conectar um aparelho** e escaneie o QR do console.
2. **Código**: digite no **console** o número do bot com DDI e DDD (ex.: `5511999998888`) e aperte Enter. Aparece um código de 8 letras: no celular vá em **Aparelhos conectados → Conectar um aparelho → Conectar com número de telefone** e digite.
3. **Página de conexão**: o console mostra um link `http://IP:PORTA/?chave=...`. Abra no navegador (até no celular) para ver o QR e gerar o código com um botão.

Quando aparecer `[OK] ... conectado`, **o número conectado já é dono do bot automaticamente**. Para ser dono também pelo **seu** WhatsApp, mande para o bot o comando `!virardono 123456` que aparece no console (ou, pelo número do bot, use `!addono 5511999999999`). Pronto! Mande `!menu`.

A sessão fica salva na pasta `sessao/`. Se o bot for desconectado pelo celular, ele apaga a sessão sozinho e mostra um QR novo.

### Configurações (opcional)
Na primeira vez, o bot cria o arquivo **`config.js`**. Edite-o se quiser (na host: **Files → config.js**) e reinicie. Ele **não vai para o GitHub**, então atualizar o bot nunca apaga suas configurações.

| Campo | O que é |
|---|---|
| `numeroBot` | Número do bot. Preenchido = o código de pareamento aparece sozinho |
| `dono` | Seu(s) número(s), separados por vírgula (ou use o `!virardono`) |
| `nomeBot` | Nome que aparece no menu |
| `prefixo` | Símbolo dos comandos (padrão `!`) |
| `imagemMenu` | Imagem do menu (arquivo ou link). Também dá para trocar com `!setmenu` |
| `chaveClaude` | Opcional: chave da Anthropic para a IA usar o Claude (sem limite, mais inteligente e vê imagens) |
| `senhaPainel` | Senha fixa da página de conexão (vazio = muda a cada vez que liga) |
| `limiteDownloadMB` | Tamanho máximo dos downloads (padrão 90 MB) |

Também funciona com variáveis de ambiente: `NUMERO_BOT`, `DONO`, `NOME_BOT`, `PREFIXO`, `IMAGEM_MENU`, `ANTHROPIC_API_KEY`, `SENHA_PAINEL`.

> 💡 Use um número separado para o bot, não o seu principal.

---

### 🎧 Áudio & vídeo (`!menuaudio`)
Responda um áudio (ou vídeo) com: `!grave` · `!vozfina` · `!esquilo` · `!monstro` · `!robo` · `!radio` · `!eco` · `!bass` · `!estourar` · `!lento` · `!rapido` · `!reverso` · `!nightcore` · `!slowed` · `!8d`
Vídeos: `!videolento` · `!videorapido` · `!videoreverso` · `!tomp3` (só o som)
Outros: `!falar texto` (voz do Google) · `!paravoz` · `!togif` · `!transcrever` (precisa de `chaveGroq` grátis em console.groq.com/keys)
Utilidades novas: `!ddd 21` · `!encurtar link` · `!ler` (texto de uma foto, precisa de `chaveClaude`)

## 🖥️ Na Bronxys Host (ou outro painel Pterodactyl)

1. Em **Startup**, coloque no campo **Git Repo Address**: `https://github.com/yann2432/bot-whatsapp.git`
2. Deixe **Auto Update** (`RESET`) = `1` e **Node Packages** (`MODULES`) = `1`, e o comando de iniciar como `npm start`.
3. Em **Files**, a pasta precisa estar **vazia** na primeira vez (o painel só baixa do GitHub se não houver nenhum arquivo).
4. Clique em **Start** e siga o console (QR, código ou página de conexão).

Para atualizar o bot depois: é só **reiniciar** — com `RESET = 1` o painel baixa a versão nova do GitHub sozinho.

---
## 📚 Comandos

Digite `!menu` para ver os menus. Cada assunto tem o seu: `!menudownloads`, `!menufig`, `!menuia`, `!menujogos`, `!menudiversao`, `!menueconomia`, `!menuutil`, `!menumembros`, `!menuinfo`. **`!menuadm` só aparece para administradores e `!menudono` só para o dono.** `!menu tudo` mostra tudo o que você pode usar.

### 📌 Geral
`!menu` · `!ping` · `!info` · `!dono` · `!hora`

### 🧠 Inteligência artificial
| Comando | O que faz |
|---|---|
| `!ia pergunta` | Conversa com a IA (ela lembra do que vocês falaram). Com chave do Claude, mande uma foto com `!ia` na legenda que ela vê a imagem |
| `!imagine descrição` | Cria uma imagem com IA |
| `!traduzir ingles texto` | Traduz (ou responda uma mensagem) |
| `!resumir` · `!corrigir` | Resume textos grandes / corrige português |
| `!resetia` | Começa uma conversa nova |
| `!autoia on` | Grupo: a IA responde quando marcam o bot. Privado: responde tudo |

Sem chave, a IA usa um serviço gratuito (pode ficar "cheio" em horários de pico). Com `chaveClaude` no `config.js`, usa o Claude.

### 📥 Downloads
| Comando | O que faz |
|---|---|
| `!play nome ou link` | Baixa a música do YouTube |
| `!video nome ou link` | Baixa o vídeo do YouTube |
| `!tiktok link` · `!insta link` · `!face link` · `!twitter link` | Baixa vídeos dessas redes |
| `!baixar link` | Quase qualquer site (Kwai, Pinterest, Vimeo…) |
| `!videodoc` | Manda o vídeo como arquivo |
| `!pesquisayt texto` | Mostra o primeiro resultado do YouTube |

O bot baixa sozinho a ferramenta [yt-dlp](https://github.com/yt-dlp/yt-dlp) na primeira vez (pasta `bin/`) e a atualiza a cada 3 dias. O YouTube às vezes bloqueia servidores de hospedagem; se o `!play` falhar com "pede login", tente de novo mais tarde.

### 🧰 Utilidades
| Comando | O que faz |
|---|---|
| `!calc 2+3*4` | Calculadora |
| `!clima São Paulo` | Previsão do tempo |
| `!cep 01001000` | Endereço pelo CEP |
| `!lembrete 10m texto` | Lembrete |
| `!afk motivo` | Avisa quem te marcar que você está ausente |
| `!escolher a \| b \| c` | O bot escolhe |
| `!senha 16` | Gera senha forte |

### 🖼️ Imagens
| Comando | O que faz |
|---|---|
| `!sticker` / `!s` | Imagem vira figurinha; vídeo ou GIF vira figurinha animada (mande com o comando na legenda, ou responda) |
| `!figsom` 🔊 | **Figurinha com áudio**: mande um **vídeo com som** com `!figsom` na legenda (vira figurinha animada com o som), ou uma imagem com `!figsom` e depois um áudio de até 10s |
| `!pegaraudio` | Tira o áudio de uma figurinha com som (responda a figurinha) |
| `!stickerc` | Figurinha redonda |
| `!toimg` | Figurinha vira imagem |
| `!pp @pessoa` · `!fotogrupo` | Foto de perfil / do grupo |
| `!gato` · `!cachorro` · `!raposa` · `!pato` | Foto aleatória |
| `!wallpaper` | Papel de parede aleatório |
| `!pb` · `!sepia` · `!blur` · `!inverter` · `!espelhar` · `!girar` · `!hd` · `!pixel` · `!circulo` | Efeitos na imagem enviada ou respondida |

### 🎉 Diversão
`!dado` · `!moeda` · `!ppt pedra` · `!bola8` · `!chance` · `!ship @a @b` · `!roleta` · `!piada` · `!frase` · `!sorteio` · `!casal` · `!top5 tema`

### 🎮 Jogos (as respostas vão **sem** o `!`)
| Comando | Jogo | Prêmio |
|---|---|---|
| `!velha [@pessoa]` | Jogo da velha contra alguém ou contra o bot (responda 1–9) | 100 🪙 |
| `!forca` | Forca (mande letras ou a palavra) | 80 🪙 |
| `!quiz` | Quiz de conhecimentos gerais (A/B/C/D) | 50 🪙 |
| `!adivinha` | Adivinhe o número de 1 a 100 | até 110 🪙 |
| `!mat` | Desafio rápido de matemática | 30 🪙 |
| `!embaralhada` | Descubra a palavra embaralhada | 40 🪙 |
| `!parar` | Encerra o jogo atual | |

### 💰 Economia
Toda mensagem dá XP. Ao subir de nível, você ganha moedas.
`!perfil` · `!daily` · `!trabalhar` · `!apostar 100` · `!transferir @pessoa 100` · `!roubar @pessoa` · `!rank` · `!rank nivel`

### 👥 Grupo (admins)
| Comando | O que faz |
|---|---|
| `!marcar` · `!hidetag texto` · `!admins` | Marcar pessoas |
| `!ban` · `!add` · `!promover` · `!rebaixar` | Gerenciar membros |
| `!advertir` (3 = ban) · `!rmadv` · `!mutar` · `!desmutar` · `!apagar` | Moderação |
| `!abrir` · `!fechar` · `!link` · `!revogar` | Configurações do grupo |
| `!nomegrupo` · `!descgrupo` · `!setfotogrupo` | Editar o grupo |
| `!regras` · `!setregras` · `!infogrupo` | Regras e informações |
| `!boasvindas on` · `!setbv texto` | Boas-vindas com imagem (`@user` e `@grupo` são substituídos) |
| `!antilink on` · `!antifake on` · `!antipalavrao on` · `!antiflood on` | Proteções automáticas (o bot precisa ser admin) |
| `!palavroes add palavra` | Bloqueia palavras extras no antipalavrão |
| `!inativos 7` · `!ativos` | Quem não fala há X dias / quem mais conversa |
| `!totag` | Reenvia a mensagem respondida (foto, vídeo, figurinha…) marcando todos |
| `!config` | Mostra o que está ligado no grupo |
| `!soadmin on` · `!jogos off` · `!nivelup off` · `!autoia on` | Liga/desliga recursos |

Comandos como `!ban`, `!add`, `!antilink` e `!mutar` só funcionam se o **bot for admin** do grupo.

### 👑 Dono
`!addono número` · `!rmdono número` · `!donos` · `!setmenu` (troca a imagem do menu) · `!setfotobot` · `!setprefixo` · `!bc texto` (aviso para todos os grupos) · `!entrar link` · `!sair` · `!bloquear` · `!desbloquear` · `!addmoedas @pessoa 500` · `!reconectar`

---

## 🖼️ Imagens personalizadas
- **Menu:** mande uma foto com a legenda `!setmenu`, ou troque o arquivo `imagens/menu.png`.
- **Boas-vindas:** num grupo, mande uma foto com a legenda `!setbv Olá @user, bem-vindo ao @grupo!` e depois `!boasvindas on`. Sem imagem definida, o bot usa a foto de perfil de quem entrou.

## 🛠️ Problemas comuns
- **Código não funciona ou expirou**: digite o número no console de novo, ou pare o bot, apague a pasta `sessao` e ligue de novo.
- **A página de conexão não abre**: use o IP e a porta que aparecem em *Network* no painel da host. Se não abrir, conecte pelo console (QR ou número).
- **Console da host não aceita digitar**: use a página de conexão ou preencha `numeroBot` no `config.js`.
- **`!play` / `!video` dão erro**: o site pode ter bloqueado o servidor. Tente outro link ou mais tarde.
- **Erro ao instalar `sharp`**: o bot funciona mesmo assim; só figurinhas e efeitos ficam desativados.
- **Figurinha com áudio não toca**: o recurso ainda está sendo liberado aos poucos pelo WhatsApp. Quem recebe precisa ter o app atualizado e o recurso ativo na conta. Sem o `ffmpeg` no servidor, use áudio de **voz** (segurando o microfone); com `ffmpeg`, qualquer áudio funciona e é cortado em 10s.

## ➕ Criar comandos
Cada categoria fica em `comandos/`. Para criar um comando, adicione um objeto na lista do arquivo:
```js
{
  nomes: ['oi', 'ola'],
  cat: 'diversao',
  desc: 'diz oi',
  run: (c) => c.responder(`Olá, ${c.nome}! 👋`),
},
```
Ele aparece no menu automaticamente.

## ⚠️ Aviso
O Baileys não é oficial do WhatsApp. Números usados como bot podem ser banidos, principalmente se mandarem muitas mensagens. Use um chip separado.
