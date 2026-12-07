// Defesa em tempo real, Quebra, Limite, Sanidade/Aflição.
import { describe, expect, it } from 'vitest';
import type { Qualidade, RespostaTiming, TipoDefesa } from '../shared/tipos';
import { motor } from './index';
import { rngD100 } from './rng';
import { agir, batalha, c, danos, def, evs, ficha, tecs, usar, vez } from './testes.util';

const [GOLPE, DUPLO, CERTEIRO, MENTAL, APICE, RITUAL, PROJ] = tecs(
  { id: 't-d-golpe', nome: 'Golpe', tipo: 'ataque', elemento: 'indra', attr: 'FOR', alvo: 'inimigo', poder: 20 },
  { id: 't-d-duplo', nome: 'Duplo', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, golpes: 2 },
  { id: 't-d-certeiro', nome: 'Certeiro', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, efeitos: [{ t: 'certeiro' }] },
  { id: 't-d-mental', nome: 'Sussurro', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo', poder: 40 },
  { id: 't-d-apice', nome: 'Ápice', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 60, limite: true },
  { id: 't-d-ritual', nome: 'Ritual', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 20, custo: { san: 35 } },
  { id: 't-d-proj', nome: 'Disparo', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 20 },
);
const heroi = () => ficha('h', { nos: [GOLPE, APICE, RITUAL, MENTAL] });
const bicho = () => def('x', { nos: [GOLPE, DUPLO, CERTEIRO, MENTAL, PROJ] });
const resp = (...d: [TipoDefesa, Qualidade][]): RespostaTiming[] => [{ seq: 1, combatente: 'h', defesa: d.map(([tipo, q]) => ({ tipo, q })) }];

describe('defesa por golpe', () => {
  it('aparar perfeito: dano 0, +15 de Limite, e contra-ataque se todos os golpes forem aparados', () => {
    const { e } = batalha([heroi()], [bicho()]);
    const ev = agir(e, usar('x-1', DUPLO, 'h'), resp(['aparar', 'perfeito'], ['aparar', 'perfeito']));
    expect(danos(ev)).toEqual([]);
    expect(evs(ev, 'errou').map((x) => x.defesa)).toEqual([{ tipo: 'aparar', q: 'perfeito' }, { tipo: 'aparar', q: 'perfeito' }]);
    expect(c(e, 'h').hp).toBe(105);
    expect(c(e, 'h').limite).toBe(30);
    const contra = evs(ev, 'contraAtaque');
    expect(contra).toHaveLength(1);
    expect(contra[0]).toMatchObject({ ator: 'h', alvo: 'x-1', v: 10 }); // (2+8) × 1,5 − 5
    expect(c(e, 'x-1').hp).toBe(190);
  });
  it('sem aparar TODOS com perfeição não há contra-ataque', () => {
    const { e } = batalha([heroi()], [bicho()]);
    const ev = agir(e, usar('x-1', DUPLO, 'h'), resp(['aparar', 'perfeito'], ['aparar', 'bom']));
    expect(evs(ev, 'contraAtaque')).toHaveLength(0);
    expect(danos(ev)).toEqual([3]); // 6 × 0,5
  });
  it('aparar bom −50%; esquivar bom −30%; falha ou nenhuma = dano cheio', () => {
    const com = (tipo: TipoDefesa, q: Qualidade, tec = GOLPE) => {
      const { e } = batalha([heroi()], [bicho()]);
      return danos(agir(e, usar('x-1', tec, 'h'), resp([tipo, q])));
    };
    expect(com('aparar', 'bom')).toEqual([6]);
    expect(com('esquivar', 'bom', PROJ)).toEqual([8]); // projétil pede esquiva
    expect(com('aparar', 'falha')).toEqual([11]);
    expect(com('nenhuma', 'perfeito')).toEqual([11]);
  });
  it('esquivar perfeito: dano 0 e +10% de adiantamento na fila', () => {
    const a = batalha([heroi()], [bicho()]);
    agir(a.e, usar('x-1', PROJ, 'h'), resp(['esquivar', 'falha']));
    const b = batalha([heroi()], [bicho()]);
    const ev = agir(b.e, usar('x-1', PROJ, 'h'), resp(['esquivar', 'perfeito']));
    expect(danos(ev)).toEqual([]);
    expect(evs(ev, 'contraAtaque')).toHaveLength(0);
    // 10% de um turno de 200 = 20 de espera a menos (medido contra o inimigo, que não muda)
    const folga = (e: typeof a.e) => c(e, 'x-1').espera - c(e, 'h').espera;
    expect(folga(b.e) - folga(a.e)).toBeCloseTo(20, 5);
  });
  it('certeiro não pode ser esquivado, mas pode ser aparado', () => {
    const a = batalha([heroi()], [bicho()]);
    expect(danos(agir(a.e, usar('x-1', CERTEIRO, 'h'), resp(['esquivar', 'perfeito']), rngD100(90)))).toEqual([11]);
    const b = batalha([heroi()], [bicho()]);
    expect(danos(agir(b.e, usar('x-1', CERTEIRO, 'h'), resp(['aparar', 'perfeito'])))).toEqual([]);
  });
  it('ataque mental não pode ser aparado, mas pode ser esquivado', () => {
    const a = batalha([heroi()], [bicho()]);
    const ev = agir(a.e, usar('x-1', MENTAL, 'h'), resp(['aparar', 'perfeito']));
    expect(evs(ev, 'dano')[0]).toMatchObject({ mental: true, v: 8 }); // 40 × 0,8 × 0,3 − 50 × 0,04
    expect(c(a.e, 'h').san).toBe(27);
    expect(c(a.e, 'h').hp).toBe(105);
    const b = batalha([heroi()], [bicho()]);
    expect(danos(agir(b.e, usar('x-1', MENTAL, 'h'), resp(['esquivar', 'perfeito'])))).toEqual([]);
  });
  it('inimigo controlado pela IA não defende; assumido pelo mestre, defende', () => {
    const { e } = batalha([heroi()], [bicho()]);
    const r: RespostaTiming[] = [{ seq: 1, combatente: 'x-1', defesa: [{ tipo: 'aparar', q: 'perfeito' }] }];
    expect(danos(agir(e, usar('h', GOLPE, 'x-1'), r))).toEqual([11]);
    c(e, 'x-1').controle = 'mestre';
    vez(e, 'h');
    expect(motor.telegrafar(e, usar('h', GOLPE, 'x-1')).esperaDe).toEqual(['h', 'x-1']);
    expect(danos(agir(e, usar('h', GOLPE, 'x-1'), r))).toEqual([]);
  });
});

describe('Quebra', () => {
  it('fraqueza tira Quebra em dobro; crítico e timing perfeito também gastam; golpe comum não', () => {
    const { e } = batalha([heroi()], [def('x', { fraquezas: ['indra'], quebraMax: 100 }), def('y', { quebraMax: 100 })]);
    expect(evs(agir(e, usar('h', GOLPE, 'x-1')), 'quebraDano')[0]).toMatchObject({ v: 20, resta: 80 });
    expect(evs(agir(e, usar('h', GOLPE, 'y-2')), 'quebraDano')).toHaveLength(0);
    expect(evs(agir(e, usar('h', GOLPE, 'y-2'), [], rngD100(5)), 'quebraDano')[0].v).toBe(10);
    expect(evs(agir(e, usar('h', GOLPE, 'y-2'), [{ seq: 1, combatente: 'h', ataque: ['perfeito'] }]), 'quebraDano')[0].v).toBe(6);
  });
  it('em 0 fica Quebrado: perde a vez, leva +50%, depois a barra volta cheia', () => {
    const { e } = batalha([heroi()], [def('x', { fraquezas: ['indra'], quebraMax: 20 })]);
    const ev = agir(e, usar('h', GOLPE, 'x-1'));
    expect(evs(ev, 'quebrou')).toHaveLength(1);
    // agir() deixou o inimigo logo atrás na fila: o turno dele já foi perdido dentro da mesma resolução
    expect(evs(ev, 'acao').map((a) => a.nome)).toEqual(['Golpe', 'Quebrado']);
    expect(evs(ev, 'recuperou')).toHaveLength(1);
    expect(c(e, 'x-1')).toMatchObject({ quebrado: 0, quebra: 20 });
    expect(e.daVez).toBe('h');
  });
  it('Quebrado leva +50% de dano', () => {
    const { e } = batalha([heroi()], [def('x', { quebraMax: 20 })]);
    c(e, 'x-1').quebrado = 1;
    c(e, 'x-1').quebra = 0;
    e.daVez = 'h';
    c(e, 'h').espera = 0;
    c(e, 'x-1').espera = 500;
    const ev = motor.resolver(e, usar('h', GOLPE, 'x-1'), [], rngD100(50));
    expect(danos(ev)).toEqual([17]); // 11 × 1,5
    expect(evs(ev, 'quebraDano')).toHaveLength(0);
  });
  it('heróis não têm barra de Quebra', () => {
    const { e } = batalha([heroi()], [bicho()]);
    const ev = agir(e, usar('x-1', GOLPE, 'h'), [], rngD100(5));
    expect(evs(ev, 'quebraDano')).toHaveLength(0);
    expect(c(e, 'h').quebra).toBeUndefined();
  });
});

describe('Limite', () => {
  it('enche ao sofrer dano, acertar fraqueza e crítico; defender dá +10', () => {
    const { e } = batalha([heroi()], [def('x', { fraquezas: ['indra'], nos: [GOLPE], quebraMax: 500 })]);
    agir(e, usar('x-1', GOLPE, 'h'));
    const antes = c(e, 'h').limite;
    expect(antes).toBeCloseTo((11 / 105) * 100 * 0.8, 0);
    agir(e, usar('h', GOLPE, 'x-1'));
    expect(c(e, 'h').limite).toBeCloseTo(antes + 6, 5);
    agir(e, usar('h', GOLPE, 'x-1'), [], rngD100(5));
    expect(c(e, 'h').limite).toBeCloseTo(antes + 6 + 6 + 8, 5);
    agir(e, { ator: 'h', tipo: 'defender' });
    expect(c(e, 'h').limite).toBeCloseTo(antes + 30, 5);
  });
  it('técnica `limite` só com a barra cheia, e a consome inteira', () => {
    const { e } = batalha([heroi()], [bicho()]);
    vez(e, 'h');
    const op = () => motor.opcoes(e, 'h').find((o) => o.no === APICE)!;
    expect(op()).toMatchObject({ usavel: false, motivo: 'Limite incompleto' });
    expect(() => motor.telegrafar(e, usar('h', APICE, 'x-1'))).toThrow(/Limite incompleto/);
    c(e, 'h').limite = 95;
    const ev = agir(e, { ator: 'h', tipo: 'defender' });
    expect(evs(ev, 'limitePronto')).toEqual([{ t: 'limitePronto', id: 'h' }]);
    vez(e, 'h');
    expect(op().usavel).toBe(true);
    const ev2 = agir(e, usar('h', APICE, 'x-1'));
    expect(evs(ev2, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'limite', delta: -100 });
    expect(c(e, 'h').limite).toBe(0);
    expect(danos(ev2)).toEqual([43]);
  });
});

describe('Sanidade e Aflição', () => {
  it('Sanidade em 0 causa Aflição: −acerto e alvo aleatório; não sai até o fim', () => {
    const { e } = batalha([heroi(), ficha('amigo')], [bicho()]);
    const ev = agir(e, usar('h', RITUAL, 'x-1'));
    expect(evs(ev, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'san', delta: -35 });
    expect(evs(ev, 'aflicao')).toEqual([{ t: 'aflicao', id: 'h' }]);
    // aflito: chance 70 − 20; o alvo pode ser qualquer um, inclusive o aliado
    const alvos = new Set<string>();
    for (let i = 0; i < 12; i++) {
      c(e, 'h').aura = 35 - i; // muda o estado para variar o sorteio determinístico
      vez(e, 'h');
      const tel = motor.telegrafar(e, usar('h', GOLPE, 'x-1'));
      alvos.add(tel.golpes[0].alvo);
      const r = motor.resolver(e, usar('h', GOLPE, 'x-1'), [], rngD100(60));
      expect(evs(r, 'rolagem')[0]).toMatchObject({ chance: 50, alvo: tel.golpes[0].alvo });
    }
    expect([...alvos].sort()).toEqual(['amigo', 'x-1']);
    expect(c(e, 'h').conds.some((k) => k.cond === 'aflicao')).toBe(true);
  });
  it('ataque mental em quem já está aflito fere o HP; ao fim da luta a Sanidade volta com 25%', () => {
    const { e } = batalha([heroi()], [def('x', { nos: [MENTAL], hpMax: 10 })]);
    c(e, 'h').san = 5;
    const ev = agir(e, usar('x-1', MENTAL, 'h'));
    expect(evs(ev, 'aflicao')).toHaveLength(1);
    expect(c(e, 'h').san).toBe(0);
    const ev2 = agir(e, usar('x-1', MENTAL, 'h'));
    expect(evs(ev2, 'dano')[0]).toMatchObject({ v: 27, mental: true }); // 40 × 0,8 − 5, no HP
    expect(c(e, 'h').hp).toBe(78);
    const fim = agir(e, usar('h', GOLPE, 'x-1'));
    expect(evs(fim, 'fim')[0].resultado).toBe('vitoria');
    expect(c(e, 'h').san).toBe(9); // 25% de 35
  });
});
