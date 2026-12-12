# 🤖 Bot de WhatsApp completo

Bot de WhatsApp em Node.js usando a versão mais nova do **[Baileys](https://github.com/WhiskeySockets/Baileys) (7.2)**, que conecta pelo WhatsApp Web (multi-device) sem API paga.
Conecta por **código de pareamento** (ideal para hospedagem: Bronxys Host, Pterodactyl, VPS…) ou por **QR code**.

**Tem:** 🎮 jogos · 🖼️ figurinhas e efeitos de imagem · 💰 economia com níveis e ranking · 👥 moderação de grupos · 🧰 utilidades · 👑 painel do dono

---

## ⚡ Como ligar

```bash
npm install
npm start
```

> Requer **Node.js 20 ou mais novo**.

### 1. Configure
Na primeira vez que o bot liga, ele cria o arquivo **`config.js`** (uma cópia do `config.exemplo.js`). Abra o **`config.js`**, preencha e reinicie:

> O `config.js` **não vai para o GitHub**. Por isso você pode editá-lo na host à vontade, e as atualizações do bot nunca apagam os seus números. Não edite o `config.exemplo.js`.

| Campo | O que é |
|---|---|
| `metodoConexao` | `'codigo'` (código de 8 letras) ou `'qr'` (QR code). Sem `numeroBot`, usa QR automaticamente |
| `numeroBot` | Número do chip que vai ser o bot (ex.: `5511999998888`) |
| `dono` | Seu número. Para mais de um dono, separe por vírgula |
| `nomeBot` | Nome que aparece no menu |
| `prefixo` | Símbolo dos comandos (padrão `!`) |
| `imagemMenu` | Imagem do menu (arquivo ou link). Também dá para trocar com `!setmenu` |

Também funciona com variáveis de ambiente: `METODO_CONEXAO`, `NUMERO_BOT`, `DONO`, `NOME_BOT`, `PREFIXO`, `IMAGEM_MENU`.

> 💡 Use um número separado para o bot, não o seu principal.

### 2. Conecte o WhatsApp

**Por código** (`metodoConexao: 'codigo'` + `numeroBot` preenchido). Aparece no console:
```
CÓDIGO DE PAREAMENTO: ABCD-EFGH
```
No celular do número do bot, vá em **WhatsApp → Aparelhos conectados → Conectar um aparelho → Conectar com número de telefone** e digite o código.

**Por QR code** (`metodoConexao: 'qr'`, ou sem `numeroBot`): aparece um QR no console. No celular, vá em **WhatsApp → Aparelhos conectados → Conectar um aparelho** e escaneie. Se o QR aparecer desfigurado no console da host, baixe o arquivo **`qr.png`** em *Files* e abra no PC. O QR muda a cada ~20 segundos.

Quando aparecer `[OK] ... conectado`, mande `!menu` para testar.

A sessão fica salva na pasta `sessao/`, então você não precisa parear de novo ao reiniciar.

---

## 🖥️ Na Bronxys Host (ou outro painel Pterodactyl)

**Opção A, pelo GitHub:** se o seu servidor tiver o campo **Git Repo Address** em *Startup*, cole o link deste repositório e reinicie. O painel baixa os arquivos sozinho.

**Opção B, por upload:**
1. Baixe este repositório em **Code → Download ZIP**.
2. No painel, vá em **Files → Upload**, envie o zip e clique em **Unarchive**. Os arquivos (`index.js`, `package.json`…) precisam ficar na **raiz**: se ficarem dentro de uma pasta, mova-os para fora.
3. Em **Startup**, deixe o arquivo principal como `index.js` (ou o comando `npm start`).
4. Clique em **Start**. Na primeira vez ele instala as dependências (1 a 2 minutos) e cria o `config.js`.
5. Edite o `config.js` pelo próprio painel (**Files → config.js**) e reinicie.

---

## 📚 Comandos

Digite `!menu` para ver todos, ou `!menu jogos`, `!menu imagens` etc. para ver só uma categoria.

### 📌 Geral
`!menu` · `!ping` · `!info` · `!dono` · `!hora`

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
| `!sticker` / `!s` | Imagem vira figurinha (mande a imagem com o comando na legenda, ou responda a imagem) |
| `!figsom` 🔊 | **Figurinha com áudio** (novidade do WhatsApp): mande uma imagem com `!figsom` na legenda e depois um áudio de voz de até 10s. Também funciona ao contrário: responda um áudio com `!figsom` e depois mande a imagem |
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
| `!antilink on` · `!soadmin on` · `!jogos off` · `!nivelup off` | Liga/desliga recursos |

Comandos como `!ban`, `!add`, `!antilink` e `!mutar` só funcionam se o **bot for admin** do grupo.

### 👑 Dono
`!setmenu` (troca a imagem do menu) · `!setfotobot` · `!setprefixo` · `!bc texto` (aviso para todos os grupos) · `!entrar link` · `!sair` · `!bloquear` · `!desbloquear` · `!addmoedas @pessoa 500` · `!reconectar`

---

## 🖼️ Imagens personalizadas
- **Menu:** mande uma foto com a legenda `!setmenu`, ou troque o arquivo `imagens/menu.png`.
- **Boas-vindas:** num grupo, mande uma foto com a legenda `!setbv Olá @user, bem-vindo ao @grupo!` e depois `!boasvindas on`. Sem imagem definida, o bot usa a foto de perfil de quem entrou.

## 🛠️ Problemas comuns
- **Apareceu QR code em vez do código**: o `numeroBot` não está preenchido no `config.js`.
- **Código não funciona ou expirou**: pare o bot, apague a pasta `sessao` e ligue de novo.
- **"Sessão desconectada pelo celular"**: apague a pasta `sessao` e pareie de novo.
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
