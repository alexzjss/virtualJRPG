// Derivados, fila CTB, d100, dano, fraqueza/resistência e timing de ataque.
import { describe, expect, it } from 'vitest';
import { motor } from './index';
import { rngD100, rngSemeado } from './rng';
import { agir, atacar, batalha, c, danos, def, evs, ficha, tecs, usar, vez } from './testes.util';

const [GOLPE, DUPLO, RAPIDO] = tecs(
  { id: 't-n-golpe', nome: 'Golpe', tipo: 'ataque', elemento: 'indra', attr: 'FOR', alvo: 'inimigo', poder: 20 },
  { id: 't-n-duplo', nome: 'Duplo', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, golpes: 2 },
  { id: 't-n-rapido', nome: 'Rápido', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, ct: 50 },
);
const heroi = () => ficha('h', { nos: [GOLPE, DUPLO, RAPIDO] });

describe('derivados', () => {
  it('HP = 30 + CON×1,5; Aura = 10 + (INT+SAB)/4; Sanidade = 10 + (SAB+CAR)/4', () => {
    const f = ficha('h');
    f.attrs = { ...f.attrs, CON: 40, INT: 40, SAB: 55, CAR: 40 };
    expect(motor.derivar(f)).toEqual({ hpMax: 90, auraMax: 33, sanMax: 33 });
  });
  it('combatente nasce com os máximos derivados e Limite 0', () => {
    const { e } = batalha([heroi()], [def('x')]);
    expect(c(e, 'h')).toMatchObject({ hpMax: 105, hp: 105, auraMax: 35, sanMax: 35, limite: 0, lado: 'herois', controle: 'jogador' });
    expect(c(e, 'x-1')).toMatchObject({ hpMax: 200, quebra: 30, quebraMax: 30, lado: 'inimigos', controle: 'ia' });
  });
});

describe('fila CTB', () => {
  it('o mais veloz age primeiro e a previsão começa por quem age', () => {
    const rapido = ficha('r');
    rapido.attrs = { ...rapido.attrs, AGI: 90 };
    const { e, eventos } = batalha([rapido], [def('x', { attrs: { ...def('x').attrs, AGI: 20 } })], () => 0.5);
    expect(e.daVez).toBe('r');
    expect(motor.previsaoFila(e, 5)[0]).toBe('r');
    expect(motor.previsaoFila(e, 9).filter((id) => id === 'r').length).toBeGreaterThan(5);
    expect(eventos[0].t).toBe('inicio');
    expect(eventos.at(-2)!.t).toBe('fila');
    expect(eventos.at(-1)).toMatchObject({ t: 'turno', id: 'r' });
  });
  it('ação soma ct × 100 / velocidade à espera; ct menor volta antes', () => {
    const { e } = batalha([heroi()], [def('x')]);
    vez(e, 'h');
    const outros = c(e, 'x-1').espera;
    motor.resolver(e, usar('h', GOLPE, 'x-1'), [], rngD100(50));
    // depois de agir a fila é renormalizada pelo próximo (x-1): h ficou com 200 − espera de x
    expect(c(e, 'h').espera).toBeCloseTo(200 - outros, 5);
    vez(e, 'h');
    motor.resolver(e, usar('h', RAPIDO, 'x-1'), [], rngD100(50));
    expect(c(e, 'h').espera).toBeCloseTo(100 - outros, 5);
  });
  it('vantagem adianta o lado', () => {
    const cfg = { id: 'v', herois: [heroi()], inimigos: [def('x')], cenario: 't' };
    const sem = motor.criarBatalha(cfg, () => 0.5).estado;
    const com = motor.criarBatalha({ ...cfg, vantagem: 'herois' }, () => 0.5).estado;
    expect(com.daVez).toBe('h');
    expect(c(com, 'x-1').espera).toBeGreaterThan(c(sem, 'x-1').espera);
  });
  it('emite fila e turno do próximo ao fim de cada ação', () => {
    const { e } = batalha([heroi()], [def('x')]);
    const ev = agir(e, atacar('h', 'x-1'));
    expect(ev[0]).toMatchObject({ t: 'acao', ator: 'h', tipo: 'atacar', alvos: ['x-1'] });
    expect(ev.at(-2)!.t).toBe('fila');
    expect(ev.at(-1)).toMatchObject({ t: 'turno', id: e.daVez });
  });
});

describe('d100 rolar-baixo', () => {
  const rolar = (d: number) => {
    const { e } = batalha([heroi()], [def('x')]);
    const ev = agir(e, usar('h', GOLPE, 'x-1'), [], rngD100(d));
    return { e, ev, rol: evs(ev, 'rolagem')[0] };
  };
  it('chance = 70 + (atributo − AGI)/2; d100 ≤ chance acerta', () => {
    const { rol, ev } = rolar(70);
    expect(rol).toMatchObject({ d100: 70, chance: 70, res: 'acerto', golpe: 0 });
    expect(danos(ev)).toEqual([11]); // 20 × (0,5 + 50/100) × 0,8 (falha) − CON/10
  });
  it('acima da chance erra', () => {
    const { rol, ev } = rolar(71);
    expect(rol.res).toBe('falha');
    expect(evs(ev, 'errou')).toHaveLength(1);
    expect(danos(ev)).toEqual([]);
  });
  it('d100 ≤ chance/10 + SOR/10 é crítico (×1,5)', () => {
    const { rol, ev } = rolar(12);
    expect(rol.res).toBe('critico');
    expect(evs(ev, 'dano')[0]).toMatchObject({ v: 19, critico: true }); // 20 × 0,8 × 1,5 − 5
    expect(rolar(13).rol.res).toBe('acerto');
  });
  it('96–100 é desastre: erra e perde 20 de espera', () => {
    const a = rolar(80);
    const b = rolar(96);
    expect(b.rol.res).toBe('desastre');
    expect(c(b.e, 'h').espera - c(a.e, 'h').espera).toBeCloseTo(20, 5);
  });
  it('chance fica entre 5 e 95', () => {
    const forte = heroi();
    forte.attrs = { ...forte.attrs, FOR: 100 };
    const lento = def('x', { attrs: { ...def('x').attrs, AGI: 0 } });
    const a = batalha([forte], [lento]);
    expect(evs(agir(a.e, usar('h', GOLPE, 'x-1')), 'rolagem')[0].chance).toBe(95);
    const fraco = heroi();
    fraco.attrs = { ...fraco.attrs, FOR: 0 };
    const b = batalha([fraco], [def('x', { attrs: { ...def('x').attrs, AGI: 100 } })]);
    expect(evs(agir(b.e, usar('h', GOLPE, 'x-1')), 'rolagem')[0].chance).toBe(20);
    c(b.e, 'h').conds.push({ cond: 'cego', turnos: 3 }); // −25 de acerto
    expect(evs(agir(b.e, usar('h', GOLPE, 'x-1')), 'rolagem')[0].chance).toBe(5);
  });
});

describe('dano', () => {
  it('ataque básico soma o poder da arma e usa a família da categoria', () => {
    const { e } = batalha([heroi()], [def('x')]);
    expect(motor.telegrafar(e, { ator: e.daVez!, tipo: 'defender' }).golpes).toEqual([]);
    vez(e, 'h');
    expect(motor.telegrafar(e, atacar('h', 'x-1')).anim.familia).toBe('corte');
    expect(danos(agir(e, atacar('h', 'x-1')))).toEqual([3]); // (2 + 8) × 0,8 − 5
  });
  it('multi-golpe divide o poder e rola cada golpe', () => {
    const { e } = batalha([heroi()], [def('x')]);
    const ev = agir(e, usar('h', DUPLO, 'x-1'));
    expect(evs(ev, 'rolagem').map((r) => r.golpe)).toEqual([0, 1]);
    expect(danos(ev)).toEqual([6, 6]); // 10 × 0,8 − 2,5 = 5,5 por golpe
  });
  it('dano mínimo é 1', () => {
    const duro = def('x', { attrs: { ...def('x').attrs, CON: 100 } });
    const fraco = heroi();
    fraco.arma = { nome: 'graveto', cat: 'corte', poder: 1 };
    const { e } = batalha([fraco], [duro]);
    expect(danos(agir(e, atacar('h', 'x-1')))).toEqual([1]);
  });
  it('fraqueza ×1,5 e resistência ×0,5', () => {
    const a = batalha([heroi()], [def('x', { fraquezas: ['indra'] })]);
    expect(evs(agir(a.e, usar('h', GOLPE, 'x-1')), 'dano')[0]).toMatchObject({ v: 17, fraqueza: true });
    const b = batalha([heroi()], [def('x', { resistencias: ['indra'] })]);
    expect(evs(agir(b.e, usar('h', GOLPE, 'x-1')), 'dano')[0]).toMatchObject({ v: 6, resistido: true });
  });
});

describe('timing de ataque', () => {
  const com = (q: 'perfeito' | 'bom' | 'falha') => {
    const { e } = batalha([heroi()], [def('x')]);
    return agir(e, usar('h', GOLPE, 'x-1'), [{ seq: 1, combatente: 'h', ataque: [q] }]);
  };
  it('perfeito ×1,25, bom ×1,0, falha ×0,8', () => {
    expect(danos(com('perfeito'))).toEqual([20]);
    expect(danos(com('bom'))).toEqual([15]);
    expect(danos(com('falha'))).toEqual([11]);
    expect(evs(com('perfeito'), 'dano')[0].timing).toBe('perfeito');
  });
  it('IA usa sempre ×0,8 (sem timing = falha)', () => {
    const { e } = batalha([heroi()], [def('x', { nos: [GOLPE] })]);
    const ev = agir(e, usar('x-1', GOLPE, 'h'), [{ seq: 1, combatente: 'x-1', ataque: ['perfeito'] }]);
    expect(danos(ev)).toEqual([11]);
  });
  it('mesmo Rng, mesmo resultado', () => {
    const rodar = () => {
      const { e } = batalha([heroi()], [def('x')], rngSemeado(7));
      const rng = rngSemeado(9);
      const tudo = [];
      for (let i = 0; i < 12 && !e.fim; i++) tudo.push(...motor.resolver(e, motor.decidirIA(e, e.daVez!, rng), [], rng));
      return JSON.stringify(tudo);
    };
    expect(rodar()).toBe(rodar());
  });
});
