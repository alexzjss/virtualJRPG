// Validador do bestiário da campanha: coerente com o bestiário fixo de regras/ (todo inimigo fixo passa) e recusa abusos.
import { describe, expect, it } from 'vitest';
import { grafo } from '../grafo';
import { motor } from '../regras';
import { LISTA_INIMIGOS, TECNICAS_INIMIGAS } from '../regras/bestiario';
import { PATENTES, sugerirPorPatente, validarArquivoInimigo, validarDefInimigo, validarTecnica, type ContextoValidacao } from './bestiario';
import type { DefInimigo } from './tipos';

const ctx: ContextoValidacao = { tecnicaFixa: (id) => !!grafo.porId[id] || !!TECNICAS_INIMIGAS[id] };

function base(patente: DefInimigo['patente']): DefInimigo {
  const s = sugerirPorPatente(patente, 'oculto');
  return {
    id: 'onryo-do-poco', nome: 'Onryō do Poço', patente, elemento: 'oculto', attrs: s.attrs, hpMax: s.hpMax, auraMax: s.auraMax,
    quebraMax: s.quebraMax, xp: s.xp, fraquezas: ['amaterasu'], resistencias: ['oculto'],
    nos: LISTA_INIMIGOS.find((d) => d.patente === patente)!.nos.slice(0, 3),
    arma: { nome: 'unhas', cat: 'corte', poder: s.armaPoder }, visual: { nome: 'Onryō do Poço', cor: '#6f8f9a', forma: 'espectro', escala: s.escala },
  };
}

describe('limites por patente', () => {
  it('todo inimigo do bestiário fixo (já ajustado) passa no validador', () => {
    for (const d of LISTA_INIMIGOS) expect(validarDefInimigo(d, new Set(), ctx), d.id).toEqual([]);
  });
  it('a sugestão automática de cada patente é válida', () => {
    for (const p of PATENTES) expect(validarDefInimigo(base(p), new Set(), ctx), p).toEqual([]);
  });
  it('recusa HP de chefe num lacaio, técnica inexistente e fraqueza que também é resistência', () => {
    const d = { ...base('lacaio'), hpMax: 200, nos: ['nao-existe'], fraquezas: ['oculto' as const] };
    const e = validarDefInimigo(d, new Set(), ctx).join('\n');
    expect(e).toMatch(/hpMax/);
    expect(e).toMatch(/nao-existe/);
    expect(e).toMatch(/fraquezas e resistências/);
  });
});

describe('técnicas próprias', () => {
  const t = { id: 'onryo-grito', nome: 'Grito do Poço', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 30,
    desc: 'O grito sobe do fundo da água. Ainda chama um nome.', anim: { familia: 'onda', camera: 'aproximacao' } };
  it('aceita técnica dentro do teto e recusa poder acima, id do grafo, golpe e Limite fora de chefe', () => {
    expect(validarTecnica(t, 'comum', ctx)).toEqual([]);
    expect(validarTecnica({ ...t, poder: 90 }, 'comum', ctx).join()).toMatch(/poder/);
    expect(validarTecnica({ ...t, id: grafo.nos[0].id }, 'comum', ctx).join()).toMatch(/já existe/);
    expect(validarTecnica({ ...t, efeitos: [{ t: 'golpe', poder: 10 }] }, 'comum', ctx).join()).toMatch(/não permitido/);
    expect(validarTecnica({ ...t, limite: true }, 'elite', ctx).join()).toMatch(/limite/);
  });
  it('arquivo do CLI: def + técnicas + sprites', () => {
    const a = { versao: 1, def: { ...base('comum'), nos: ['onryo-grito'] }, tecnicas: [t],
      sprites: { descricao: 'mulher de quimono branco encharcado, cabelo longo cobrindo o rosto', referencias: [] } };
    const r = validarArquivoInimigo(a, ctx);
    expect(r.erros).toEqual([]);
    expect(r.tecnicas[0]).toMatchObject({ id: 'onryo-grito', ramo: 'Bestiário', grau: 1 });
    expect(motor.tecnica('onryo-grito')).toBeUndefined();
  });
});
