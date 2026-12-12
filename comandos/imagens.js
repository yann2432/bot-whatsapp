import * as U from '../lib/utils.js';
import * as FF from '../lib/ffmpeg.js';

let sharp = null;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.log('[aviso] sharp não instalado: figurinhas e efeitos de imagem desativados.');
}

const SEM_SHARP = '❌ Indisponível: a biblioteca de imagens (sharp) não instalou no servidor.';

// Envia uma imagem de uma API pública
async function imagemDeApi(c, buscar, legenda) {
  await c.reagir('⏳');
  try {
    const url = await buscar();
    if (!url) throw new Error('sem url');
    await c.sock.sendMessage(c.de, { image: { url }, caption: legenda }, { quoted: c.msg });
    await c.reagir('✅');
  } catch {
    await c.reagir('❌');
    await c.responder('❌ Não consegui buscar a imagem agora. Tente de novo daqui a pouco.');
  }
}

// Cria um comando de efeito: pega a imagem enviada/respondida e aplica "fx"
function efeito(nomes, desc, fx, formato = 'jpeg') {
  return {
    nomes,
    cat: 'imagens',
    desc: `${desc} (envie/responda imagem)`,
    run: async (c) => {
      if (!sharp) return c.responder(SEM_SHARP);
      const buf = await U.obterImagem(c);
      if (!buf) return c.responder(U.caixa(`✨ EFEITO: ${nomes[0].toUpperCase()}`, [`🖼️ Mande uma imagem com a legenda *${c.p}${nomes[0]}*`, `↩️ Ou responda uma imagem com *${c.p}${nomes[0]}*`]));
      await c.reagir('⏳');
      let img = sharp(buf, { animated: false, autoOrient: true });
      img = await fx(img, buf);
      const saida = formato === 'png' ? await img.png().toBuffer() : await img.jpeg({ quality: 90 }).toBuffer();
      await c.sock.sendMessage(c.de, { image: saida, caption: `✨ Efeito: ${nomes[0]}` }, { quoted: c.msg });
      await c.reagir('✅');
    },
  };
}

const mascaraCirculo = Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="256" fill="#fff"/></svg>');

export default {
  comandos: [
    {
      nomes: ['sticker', 's', 'fig', 'figurinha', 'f'],
      cat: 'imagens',
      uso: '(imagem, vídeo ou GIF)',
      desc: 'transforma em figurinha (vídeo vira figurinha animada)',
      run: async (c) => {
        if (!sharp) return c.responder(SEM_SHARP);
        const video = U.midiaDe(c, 'videoMessage');
        const alvo = U.midiaDe(c, 'imageMessage');
        if (!alvo && !video) {
          return c.responder(
            U.caixa('🎨 CRIAR FIGURINHA', [
              `🖼️ Mande uma *imagem* com a legenda *${c.p}s*`,
              `🎬 Ou um *vídeo/GIF* (vira figurinha animada)`,
              `↩️ Ou responda uma imagem/vídeo com *${c.p}s*`,
              '',
              `⭕ *${c.p}stickerc* · figurinha redonda`,
              `🔊 *${c.p}figsom* · figurinha com som`,
              `🔁 *${c.p}toimg* · figurinha vira imagem`,
            ], '💡 Vídeos: até 10 segundos')
          );
        }
        await c.reagir('⏳');
        try {
          let webp;
          if (alvo) {
            webp = await sharp(await c.baixar(alvo), { autoOrient: true })
              .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
              .webp({ quality: 80 })
              .toBuffer();
          } else {
            webp = await FF.paraFigurinhaAnimada(await c.baixar(video), 10);
            if (webp.length > 1024 * 1024) throw new Error('o vídeo ficou pesado demais. Tente um vídeo mais curto.');
          }
          await c.sock.sendMessage(c.de, { sticker: webp, isAnimated: !alvo }, { quoted: c.msg });
          await c.reagir('✅');
        } catch (e) {
          await c.reagir('❌');
          console.error('[sticker]', e.message);
          await c.responder(U.caixa('🎨 CRIAR FIGURINHA', [`❌ Não deu certo: ${/pesado/.test(e.message) ? e.message : 'não consegui converter esse arquivo.'}`]));
        }
      },
    },
    {
      nomes: ['stickerc', 'sc', 'figredonda'],
      cat: 'imagens',
      desc: 'figurinha redonda',
      run: async (c) => {
        if (!sharp) return c.responder(SEM_SHARP);
        const buf = await U.obterImagem(c);
        if (!buf) return c.responder(U.caixa('⭕ FIGURINHA REDONDA', [`🖼️ Mande uma imagem com a legenda *${c.p}stickerc*`, `↩️ Ou responda uma imagem com *${c.p}stickerc*`]));
        const webp = await sharp(buf, { autoOrient: true })
          .resize(512, 512, { fit: 'cover' })
          .composite([{ input: mascaraCirculo, blend: 'dest-in' }])
          .webp({ quality: 80 })
          .toBuffer();
        await c.sock.sendMessage(c.de, { sticker: webp }, { quoted: c.msg });
      },
    },
    {
      nomes: ['toimg', 'paraimagem'],
      cat: 'imagens',
      desc: 'figurinha vira imagem (responda a figurinha)',
      run: async (c) => {
        if (!sharp) return c.responder(SEM_SHARP);
        const alvo = U.midiaDe(c, 'stickerMessage');
        if (!alvo) return c.responder(U.caixa('🔁 FIGURINHA → IMAGEM', [`↩️ Responda uma figurinha com *${c.p}toimg*`]));
        const buf = await c.baixar(alvo);
        const png = await sharp(buf).png().toBuffer();
        await c.sock.sendMessage(c.de, { image: png, caption: '🔁 Figurinha convertida em imagem!' }, { quoted: c.msg });
      },
    },
    {
      nomes: ['pp', 'fotoperfil', 'foto'],
      cat: 'imagens',
      uso: '[@pessoa]',
      desc: 'foto de perfil de alguém',
      run: async (c) => {
        const jid = c.alvo || c.autor;
        const url = await c.sock.profilePictureUrl(jid, 'image').catch(() => null);
        if (!url) return c.responder('❌ Essa pessoa não tem foto ou ela é privada.');
        await c.sock.sendMessage(c.de, { image: { url }, caption: `📸 Foto de ${U.tag(jid)}`, mentions: [jid] }, { quoted: c.msg });
      },
    },
    {
      nomes: ['fotogrupo', 'ppgrupo'],
      cat: 'imagens',
      grupo: true,
      desc: 'foto do grupo',
      run: async (c) => {
        const url = await c.sock.profilePictureUrl(c.de, 'image').catch(() => null);
        if (!url) return c.responder('❌ Este grupo não tem foto.');
        await c.sock.sendMessage(c.de, { image: { url }, caption: '📸 Foto do grupo' }, { quoted: c.msg });
      },
    },
    {
      nomes: ['gato', 'cat'],
      cat: 'imagens',
      desc: 'foto aleatória de gato',
      run: (c) => imagemDeApi(c, async () => (await U.buscarJSON('https://api.thecatapi.com/v1/images/search'))[0]?.url, '🐱 Miau!'),
    },
    {
      nomes: ['cachorro', 'dog'],
      cat: 'imagens',
      desc: 'foto aleatória de cachorro',
      run: (c) => imagemDeApi(c, async () => (await U.buscarJSON('https://dog.ceo/api/breeds/image/random')).message, '🐶 Au au!'),
    },
    {
      nomes: ['raposa', 'fox'],
      cat: 'imagens',
      desc: 'foto aleatória de raposa',
      run: (c) => imagemDeApi(c, async () => (await U.buscarJSON('https://randomfox.ca/floof/')).image, '🦊'),
    },
    {
      nomes: ['pato', 'duck'],
      cat: 'imagens',
      desc: 'foto aleatória de pato',
      run: (c) => imagemDeApi(c, async () => (await U.buscarJSON('https://random-d.uk/api/v2/random')).url, '🦆 Quack!'),
    },
    {
      nomes: ['wallpaper', 'papeldeparede'],
      cat: 'imagens',
      desc: 'papel de parede aleatório (celular)',
      run: (c) => imagemDeApi(c, async () => `https://picsum.photos/1080/1920?random=${Date.now()}`, '🖼️ Papel de parede'),
    },

    // ---------- efeitos ----------
    efeito(['pb', 'pretoebranco'], 'preto e branco', (img) => img.grayscale()),
    efeito(['sepia', 'antiga'], 'foto antiga (sépia)', (img) =>
      img.recomb([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]])),
    efeito(['blur', 'desfocar'], 'desfoque', (img) => img.blur(8)),
    efeito(['inverter', 'negativo'], 'cores invertidas', (img) => img.negate({ alpha: false })),
    efeito(['espelhar'], 'espelha a imagem', (img) => img.flop()),
    efeito(['girar'], 'gira 90°', (img) => img.rotate(90)),
    efeito(['hd', 'melhorar'], 'aumenta e deixa mais nítida', async (img) => {
      const { width = 800 } = await img.metadata();
      return img.resize({ width: Math.min(width * 2, 4096), kernel: 'lanczos3' }).sharpen();
    }),
    efeito(['pixel', 'pixelar'], 'efeito pixelado', async (img, buf) => {
      const { width = 512, height = 512 } = await sharp(buf).metadata();
      const pequeno = await img.resize(Math.max(8, Math.round(width / 16)), Math.max(8, Math.round(height / 16)), { kernel: 'nearest' }).toBuffer();
      return sharp(pequeno).resize(width, height, { kernel: 'nearest' });
    }),
    efeito(['circulo', 'redondo'], 'recorta em círculo', (img) =>
      img.resize(512, 512, { fit: 'cover' }).composite([{ input: mascaraCirculo, blend: 'dest-in' }]), 'png'),
  ],
};
