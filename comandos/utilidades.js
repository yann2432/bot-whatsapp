import { randomInt } from 'crypto';
import * as U from '../lib/utils.js';
import { estado } from '../lib/estado.js';
import { calcular } from '../lib/calc.js';
import * as IA from '../lib/ia.js';

export default {
  comandos: [
    {
      nomes: ['calc', 'calcular', 'conta'],
      cat: 'utilidades',
      uso: '<conta>',
      desc: 'calculadora (ex.: 2+3*4)',
      run: async (c) => {
        if (!c.resto) return c.responder(`Use: ${c.p}calc 2+3*(4-1)\nOperações: + - * / % ^`);
        try {
          const r = calcular(c.resto);
          await c.responder(`🧮 ${c.resto} = *${r.toLocaleString('pt-BR', { maximumFractionDigits: 10 })}*`);
        } catch (e) {
          await c.responder(`❌ ${e.message}`);
        }
      },
    },
    {
      nomes: ['clima', 'tempo'],
      cat: 'utilidades',
      uso: '<cidade>',
      desc: 'previsão do tempo',
      run: async (c) => {
        if (!c.resto) return c.responder(`Use: ${c.p}clima São Paulo`);
        let d;
        try {
          d = await U.buscarJSON(`https://wttr.in/${encodeURIComponent(c.resto)}?format=j1&lang=pt`);
        } catch {
          return c.responder('❌ Não encontrei essa cidade (ou o serviço de clima está fora do ar).');
        }
        const a = d.current_condition?.[0];
        if (!a) return c.responder('❌ Cidade não encontrada.');
        const area = d.nearest_area?.[0];
        const local = [area?.areaName?.[0]?.value, area?.region?.[0]?.value, area?.country?.[0]?.value].filter(Boolean).join(', ');
        const desc = a.lang_pt?.[0]?.value || a.weatherDesc?.[0]?.value || '';
        const hoje = d.weather?.[0];
        await c.responder(
          `🌤️ *Clima — ${local || c.resto}*\n\n` +
          `🌡️ Agora: *${a.temp_C}°C* (sensação ${a.FeelsLikeC}°C)\n` +
          `☁️ ${desc}\n` +
          (hoje ? `🔺 Máx: ${hoje.maxtempC}°C  🔻 Mín: ${hoje.mintempC}°C\n` : '') +
          `💧 Umidade: ${a.humidity}%\n` +
          `💨 Vento: ${a.windspeedKmph} km/h`
        );
      },
    },
    {
      nomes: ['cep'],
      cat: 'utilidades',
      uso: '<cep>',
      desc: 'consulta endereço pelo CEP',
      run: async (c) => {
        const cep = U.soNumero(c.resto);
        if (cep.length !== 8) return c.responder(`Use: ${c.p}cep 01001000`);
        let d;
        try { d = await U.buscarJSON(`https://viacep.com.br/ws/${cep}/json/`); } catch { d = null; }
        if (!d || d.erro) return c.responder('❌ CEP não encontrado.');
        await c.responder(
          `📮 *CEP ${d.cep}*\n\n` +
          `🛣️ ${d.logradouro || '-'}\n` +
          `🏘️ Bairro: ${d.bairro || '-'}\n` +
          `🏙️ Cidade: ${d.localidade} - ${d.uf}\n` +
          `☎️ DDD: ${d.ddd || '-'}`
        );
      },
    },
    {
      nomes: ['lembrete', 'lembrar'],
      cat: 'utilidades',
      uso: '<tempo> <texto>',
      desc: 'lembrete (ex.: 10m tirar o bolo)',
      run: async (c) => {
        const ms = U.parseTempo(c.args[0]);
        if (!ms || ms > 864e5) return c.responder(`Use: ${c.p}lembrete 10m tirar o bolo\nUnidades: s, m, h (máximo 24h)`);
        const texto = c.args.slice(1).join(' ') || 'Seu lembrete chegou!';
        const { de, autor } = c;
        setTimeout(() => {
          estado.sock?.sendMessage(de, { text: `⏰ *LEMBRETE* para ${U.tag(autor)}\n\n${texto}`, mentions: [autor] }).catch(() => {});
        }, ms);
        await c.responder(`✅ Ok! Vou te lembrar daqui a ${U.formatarTempo(ms)}.\n_(lembretes se perdem se o bot reiniciar)_`);
      },
    },
    {
      nomes: ['afk', 'ausente'],
      cat: 'utilidades',
      uso: '[motivo]',
      desc: 'avisa que você está ausente',
      run: async (c) => {
        c.u.afk = { motivo: c.resto || 'sem motivo', desde: Date.now() };
        c.db.salvar();
        await c.responder(`💤 ${c.nome || 'Você'} agora está AFK.\n📝 Motivo: ${c.u.afk.motivo}`);
      },
    },
    {
      nomes: ['escolher', 'escolha'],
      cat: 'utilidades',
      uso: '<a | b | c>',
      desc: 'o bot escolhe uma opção',
      run: async (c) => {
        const ops = c.resto.split(/\s*[|,]\s*|\s+ou\s+/i).filter(Boolean);
        if (ops.length < 2) return c.responder(`Use: ${c.p}escolher pizza | hambúrguer | sushi`);
        await c.responder(`🤔 Eu escolho: *${U.sortear(ops)}*`);
      },
    },
    {
      nomes: ['senha', 'gerarsenha'],
      cat: 'utilidades',
      uso: '[tamanho]',
      desc: 'gera uma senha forte',
      run: async (c) => {
        const tam = Math.min(Math.max(parseInt(c.args[0], 10) || 16, 6), 64);
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?';
        const senha = Array.from({ length: tam }, () => chars[randomInt(chars.length)]).join('');
        await c.responder(`🔐 Sua senha: \`\`\`${senha}\`\`\``);
      },
    },
    {
      nomes: ['ddd'],
      cat: 'utilidades',
      uso: '<número do DDD>',
      desc: 'de onde é um DDD',
      run: async (c) => {
        const ddd = U.soNumero(c.args[0] || '');
        if (ddd.length !== 2) return c.responder(U.caixa('📞 DDD', [`Use: *${c.p}ddd 21*`]));
        const r = await fetch(`https://brasilapi.com.br/api/ddd/v1/${ddd}`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
        if (!r?.ok) return c.responder(U.caixa('📞 DDD', [`❌ Não achei o DDD *${ddd}*.`]));
        const j = await r.json();
        const cidades = (j.cities || []).map((x) => x.toLowerCase().split(' ').map((w, i) => (i && /^(de|da|do|das|dos|e)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')).sort();
        await c.responder(U.caixa(`📞 DDD ${ddd}`, [`🗺️ Estado: *${j.state}*`, `🏙️ ${cidades.length} cidades:`, '', ...cidades.slice(0, 25).map((x) => `• ${x}`), ...(cidades.length > 25 ? [`_…e mais ${cidades.length - 25}_`] : [])]));
      },
    },
    {
      nomes: ['encurtar', 'encurtalink', 'short'],
      cat: 'utilidades',
      uso: '<link>',
      desc: 'encurta um link grande',
      run: async (c) => {
        const link = c.args[0] || '';
        if (!/^https?:\/\/\S+\.\S+/i.test(link)) return c.responder(U.caixa('🔗 ENCURTAR', [`Use: *${c.p}encurtar https://...*`]));
        const r = await fetch(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(link)}`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
        const curto = r?.ok ? (await r.text()).trim() : '';
        if (!/^https?:\/\//.test(curto)) return c.responder(U.caixa('🔗 ENCURTAR', ['❌ Não consegui encurtar agora.', 'Tente de novo daqui a pouco.']));
        await c.responder(U.caixa('🔗 LINK CURTO', [`✅ ${curto}`]));
      },
    },
    {
      nomes: ['ler', 'ocr', 'lerfoto'],
      cat: 'utilidades',
      uso: '(responda uma foto)',
      desc: 'copia o texto escrito numa foto',
      run: async (c) => {
        const alvo = U.midiaDe(c, 'imageMessage');
        if (!alvo) return c.responder(U.caixa('🔎 LER FOTO', ['📸 Responda uma *foto com texto*', `com *${c.p}ler*`]));
        await c.reagir('⏳');
        try {
          const im = alvo === c.msg ? c.m.imageMessage : alvo.message.imageMessage;
          const id = `ocr-${Date.now()}`;
          const texto = await IA.perguntar(id, 'Transcreva exatamente todo o texto que aparece nesta imagem, mantendo as quebras de linha. Responda só com o texto. Se não houver texto, diga "Nenhum texto encontrado".', { imagem: { buffer: await c.baixar(alvo), mime: im?.mimetype || 'image/jpeg' } });
          IA.esquecer(id);
          await c.reagir('✅');
          await c.responder(U.caixa('🔎 TEXTO DA FOTO', texto.split('\n')));
        } catch (e) {
          await c.reagir('❌');
          await c.responder(U.caixa('🔎 LER FOTO', ['❌ ' + (e instanceof IA.ErroIA ? e.message : 'não consegui ler essa foto.')]));
        }
      },
    },
  ],
};
