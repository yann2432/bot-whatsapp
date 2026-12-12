import { randomInt } from 'crypto';
import * as U from '../lib/utils.js';
import { estado } from '../lib/estado.js';
import { calcular } from '../lib/calc.js';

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
  ],
};
