// Todos os tipos de `Efeito`, condições (tiques, duração, controle), selos, Doença, formas e Domínio.
import { describe, expect, it } from 'vitest';
import type { Efeito, EstadoBatalha } from '../shared/tipos';
import { motor } from './index';
import { rngD100 } from './rng';
import { agir, batalha, c, danos, def, evs, ficha, tecs, usar, vez } from './testes.util';

let seq = 0;
/** ataque de poder 20 (FOR, físico) com os efeitos dados */
function atk(efeitos: Efeito[], extra: Partial<Parameters<typeof tecs>[0]> = {}): string {
  return tecs({ id: `t-e-atk-${++seq}`, nome: `Atk${seq}`, tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, efeitos, ...extra })[0];
}
/** suporte sem rolagem com os efeitos dados */
function sup(efeitos: Efeito[], extra: Partial<Parameters<typeof tecs>[0]> = {}): string {
  return tecs({ id: `t-e-sup-${++seq}`, nome: `Sup${seq}`, tipo: 'suporte', elemento: 'fis', alvo: 'self', efeitos, ...extra })[0];
}
const GOLPE = atk([]);
const passar = (e: EstadoBatalha, id: string) => agir(e, { ator: id, tipo: 'passar' });
/** batalha com um herói que conhece `nos` contra `n` inimigos x-1, x-2... que conhecem `nosInimigo` */
function cena(nos: string[], nosInimigo: string[] = [], n = 1) {
  const inimigos = Array.from({ length: n }, () => def('x', { nos: [GOLPE, ...nosInimigo] }));
  return batalha([ficha('h', { nos: [GOLPE, ...nos] }), ficha('amigo', { nos: [GOLPE, ...nos] })], inimigos).e;
}

describe('condições', () => {
  it('cond: aplica com chance, causa tique por turno e expira', () => {
    const fogo = atk([{ t: 'cond', cond: 'queimadura', turnos: 2 }]);
    const fraca = atk([{ t: 'cond', cond: 'queimadura', turnos: 2, chance: 40 }]);
    const e = cena([fogo, fraca]);
    expect(evs(agir(e, usar('h', fraca, 'x-1')), 'cond')[0]).toMatchObject({ aplicada: false });
    expect(evs(agir(e, usar('h', fogo, 'x-1')), 'cond')[0]).toMatchObject({ alvo: 'x-1', cond: 'queimadura', turnos: 2, aplicada: true });
    const hp = c(e, 'x-1').hp;
    expect(evs(passar(e, 'x-1'), 'tique')[0]).toMatchObject({ alvo: 'x-1', cond: 'queimadura', v: 10 }); // 5% de 200
    expect(c(e, 'x-1').hp).toBe(hp - 10);
    const ev = passar(e, 'x-1');
    expect(evs(ev, 'condFim')).toContainEqual({ t: 'condFim', alvo: 'x-1', cond: 'queimadura' });
    expect(evs(passar(e, 'x-1'), 'tique')).toHaveLength(0);
  });
  it('bônus aplicado no próprio turno dura o número de turnos seguintes', () => {
    const grito = sup([{ t: 'cond', cond: 'atkUp', turnos: 1 }]);
    const e = cena([grito]);
    agir(e, usar('h', grito));
    expect(danos(agir(e, usar('h', GOLPE, 'x-1')))).toEqual([15]); // 20 × 1,25 × 0,8 − 5
    expect(danos(agir(e, usar('h', GOLPE, 'x-1')))).toEqual([11]);
  });
  it('multiplicadores: fraco, exposto, defUp; molhado amplia raio; maldição corta cura', () => {
    const raio = atk([], { elemento: 'indra' });
    const cura = tecs({ id: 't-e-cura', nome: 'Cura', tipo: 'cura', elemento: 'amaterasu', attr: 'SAB', alvo: 'aliado', poder: 20 })[0];
    const e = cena([raio, cura]);
    const com = (quem: string, cond: 'fraco' | 'exposto' | 'defUp' | 'molhado', no = GOLPE) => {
      c(e, quem).conds = [{ cond, turnos: 9 }];
      const d = danos(agir(e, usar('h', no, 'x-1')));
      c(e, quem).conds = [];
      return d;
    };
    expect(com('h', 'fraco')).toEqual([7]);
    expect(com('x-1', 'exposto')).toEqual([14]);
    expect(com('x-1', 'defUp')).toEqual([8]);
    expect(com('x-1', 'molhado', raio)).toEqual([14]); // 11 × 1,3
    c(e, 'amigo').hp = 10;
    expect(evs(agir(e, usar('h', cura, 'amigo')), 'cura')[0]).toMatchObject({ alvo: 'amigo', v: 20, rec: 'hp' });
    c(e, 'amigo').conds = [{ cond: 'maldicao', turnos: 9 }];
    expect(evs(agir(e, usar('h', cura, 'amigo')), 'cura')[0].v).toBe(10);
  });
  it('controle: atordoado perde a vez; paralisia sorteia; sono acorda com dano', () => {
    const marreta = atk([{ t: 'cond', cond: 'atordoado', turnos: 1 }]);
    const e = cena([marreta]);
    /** age com o inimigo logo atrás na fila (o aliado fica longe) */
    const agirAntesDoInimigo = (no: string, d: number) => {
      vez(e, 'h');
      c(e, 'amigo').espera = 9999;
      c(e, 'x-1').espera = 1;
      return motor.resolver(e, usar('h', no, 'x-1'), [], rngD100(d));
    };
    const ev = agirAntesDoInimigo(marreta, 50);
    expect(evs(ev, 'acao').map((a) => a.nome)).toContain('Atordoado');
    expect(evs(ev, 'condFim')).toContainEqual({ t: 'condFim', alvo: 'x-1', cond: 'atordoado' });
    expect(e.daVez).not.toBe('x-1');

    c(e, 'x-1').conds = [{ cond: 'paralisia', turnos: 9 }];
    expect(evs(agirAntesDoInimigo(GOLPE, 30), 'acao').map((a) => a.nome)).toContain('Paralisado');
    agirAntesDoInimigo(GOLPE, 50);
    expect(e.daVez).toBe('x-1');

    c(e, 'x-1').conds = [{ cond: 'sono', turnos: 9 }];
    expect(evs(agir(e, usar('h', GOLPE, 'x-1')), 'condFim')).toContainEqual({ t: 'condFim', alvo: 'x-1', cond: 'sono' });
  });
  it('chefe resiste a controle (chance × 0,4), menos quando Quebrado', () => {
    const marreta = atk([{ t: 'cond', cond: 'atordoado', turnos: 1 }]);
    const { e } = batalha([ficha('h', { nos: [marreta] })], [def('x', { patente: 'chefe' })]);
    expect(evs(agir(e, usar('h', marreta, 'x-1')), 'cond')[0].aplicada).toBe(false);
    c(e, 'x-1').quebrado = 1;
    expect(evs(agir(e, usar('h', marreta, 'x-1')), 'cond')[0].aplicada).toBe(true);
  });
  it('silêncio bloqueia técnicas com custo; provocar puxa os alvos; furtivo esconde', () => {
    const cara = atk([], { custo: { aura: 5 } });
    const e = cena([cara], [], 2);
    vez(e, 'h');
    c(e, 'h').conds = [{ cond: 'silencio', turnos: 2 }];
    expect(motor.opcoes(e, 'h').find((o) => o.no === cara)).toMatchObject({ usavel: false, motivo: 'Silenciado' });
    expect(motor.opcoes(e, 'h').find((o) => o.tipo === 'atacar')!.usavel).toBe(true);
    c(e, 'h').conds = [];
    c(e, 'x-2').conds = [{ cond: 'provocar', turnos: 2 }];
    expect(motor.opcoes(e, 'h').find((o) => o.no === cara)!.alvosValidos).toEqual(['x-2']);
    expect(() => motor.telegrafar(e, usar('h', cara, 'x-1'))).toThrow(/alvo inválido/);
    c(e, 'x-2').conds = [{ cond: 'furtivo', turnos: 2 }];
    expect(motor.opcoes(e, 'h').find((o) => o.no === cara)!.alvosValidos).toEqual(['x-1']);
  });
  it('regen cura por turno (tique negativo); veneno pode derrubar', () => {
    const e = cena([]);
    c(e, 'h').hp = 50;
    c(e, 'h').conds = [{ cond: 'regen', turnos: 2 }];
    expect(evs(passar(e, 'h'), 'tique')[0]).toMatchObject({ cond: 'regen', v: -6 });
    expect(c(e, 'h').hp).toBe(56);
    c(e, 'amigo').hp = 2;
    c(e, 'amigo').conds = [{ cond: 'veneno', turnos: 2 }];
    const ev = passar(e, 'amigo');
    expect(evs(ev, 'queda')).toEqual([{ t: 'queda', id: 'amigo' }]);
    expect(c(e, 'amigo').vivo).toBe(false);
  });
});

describe('efeitos de técnica', () => {
  it('acumular: Doença sobe até 20; cada 5 pontos dá +8% de dano e −5% de HP máx', () => {
    const peste = sup([{ t: 'acumular', cond: 'doenca', n: 5 }]);
    const muita = sup([{ t: 'acumular', cond: 'doenca', n: 30 }]);
    const e = cena([peste, muita]);
    expect(evs(agir(e, usar('h', peste)), 'cond')[0]).toMatchObject({ cond: 'doenca', turnos: 5, aplicada: true });
    expect(c(e, 'h').hpMax).toBe(100); // 105 × 0,95
    expect(danos(agir(e, usar('h', GOLPE, 'x-1')))).toEqual([12]); // 20 × 0,8 × 1,08 − 5
    agir(e, usar('h', muita));
    expect(c(e, 'h').conds.find((k) => k.cond === 'doenca')!.n).toBe(20);
    expect(c(e, 'h').hpMax).toBe(84);
    expect(danos(agir(e, usar('h', GOLPE, 'x-1')))).toEqual([16]); // 20 × 0,8 × 1,32 − 5
  });
  it('empurrar atrasa o alvo e acelerar adianta o usuário (em % de um turno)', () => {
    const empurra = atk([{ t: 'empurrar', v: 50 }]);
    const acelera = atk([{ t: 'acelerar', v: 50, em: 'self' }]);
    const folga = (no: string) => {
      const e = cena([empurra, acelera]);
      agir(e, usar('h', no, 'x-1'));
      return c(e, 'x-1').espera - c(e, 'h').espera;
    };
    expect(folga(empurra) - folga(GOLPE)).toBeCloseTo(100, 5);
    expect(folga(acelera) - folga(GOLPE)).toBeCloseTo(100, 5);
  });
  it('selo detona sozinho depois de N turnos do alvo; detonar consome antes', () => {
    const selo = atk([{ t: 'selo', turnos: 2, poder: 10 }]);
    const estouro = atk([{ t: 'detonar', oque: 'selo', poder: 10 }]);
    const e = cena([selo, estouro]);
    expect(evs(agir(e, usar('h', selo, 'x-1')), 'selo')).toEqual([{ t: 'selo', alvo: 'x-1', detonou: false }]);
    expect(c(e, 'x-1').selos).toMatchObject([{ poder: 10, turnos: 2, elemento: 'fis', origem: 'h' }]);
    expect(evs(passar(e, 'x-1'), 'selo')).toHaveLength(0);
    expect(evs(passar(e, 'x-1'), 'selo')).toEqual([{ t: 'selo', alvo: 'x-1', detonou: true, v: 5 }]); // 10 − 5
    expect(c(e, 'x-1').selos).toEqual([]);
    agir(e, usar('h', selo, 'x-1'));
    const hp = c(e, 'x-1').hp;
    const ev = agir(e, usar('h', estouro, 'x-1'));
    expect(evs(ev, 'selo')).toEqual([{ t: 'selo', alvo: 'x-1', detonou: true, v: 15 }]); // selo 10 + extra 10 − 5
    expect(c(e, 'x-1').hp).toBe(hp - 11 - 15);
    expect(evs(agir(e, usar('h', estouro, 'x-1')), 'selo')).toHaveLength(0);
  });
  it('detonar condição: consome e causa dano extra', () => {
    const explode = atk([{ t: 'detonar', oque: 'queimadura', poder: 10 }]);
    const e = cena([explode]);
    expect(danos(agir(e, usar('h', explode, 'x-1')))).toEqual([11]);
    c(e, 'x-1').conds = [{ cond: 'queimadura', turnos: 3 }];
    const ev = agir(e, usar('h', explode, 'x-1'));
    expect(danos(ev)).toEqual([11, 5]);
    expect(evs(ev, 'condFim')).toContainEqual({ t: 'condFim', alvo: 'x-1', cond: 'queimadura' });
  });
  it('drenar: devolve parte do dano como HP, ou rouba Aura do alvo', () => {
    const vampiro = atk([{ t: 'drenar', rec: 'hp', pct: 50 }]);
    const sifao = atk([{ t: 'drenar', rec: 'aura', pct: 50 }]);
    const e = cena([vampiro, sifao]);
    c(e, 'h').hp = 50;
    expect(evs(agir(e, usar('h', vampiro, 'x-1')), 'cura')[0]).toMatchObject({ alvo: 'h', v: 6, rec: 'hp' });
    expect(c(e, 'h').hp).toBe(56);
    c(e, 'h').aura = 10;
    agir(e, usar('h', sifao, 'x-1'));
    expect(c(e, 'x-1').aura).toBe(44);
    expect(c(e, 'h').aura).toBe(16);
  });
  it('ganhar, perder, escudo', () => {
    const sopro = sup([{ t: 'ganhar', rec: 'aura', v: 5 }, { t: 'ganhar', rec: 'limite', v: 20 }, { t: 'ganhar', rec: 'hp', v: 10, em: 'aliados' }, { t: 'escudo', v: 20 }]);
    const seca = atk([{ t: 'perder', rec: 'aura', v: 10 }]);
    const e = cena([sopro, seca]);
    c(e, 'h').aura = 10; c(e, 'h').hp = 50; c(e, 'amigo').hp = 50;
    const ev = agir(e, usar('h', sopro));
    expect(c(e, 'h')).toMatchObject({ aura: 15, limite: 20, hp: 60, escudo: 20 });
    expect(c(e, 'amigo').hp).toBe(60);
    expect(evs(ev, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'aura', delta: 5 });
    const golpe = agir(e, usar('x-1', GOLPE, 'h'));
    expect(evs(golpe, 'dano')[0]).toMatchObject({ v: 11, emEscudo: 11 });
    expect(c(e, 'h')).toMatchObject({ hp: 60, escudo: 9 });
    agir(e, usar('h', seca, 'x-1'));
    expect(c(e, 'x-1').aura).toBe(40);
  });
  it('purificar tira penalidades; dissipar tira bônus', () => {
    const limpa = sup([{ t: 'purificar' }]);
    const anula = atk([{ t: 'dissipar' }]);
    const e = cena([limpa, anula]);
    c(e, 'h').conds = [{ cond: 'veneno', turnos: 5 }, { cond: 'atkUp', turnos: 5 }];
    agir(e, usar('h', limpa));
    expect(c(e, 'h').conds.map((k) => k.cond)).toEqual(['atkUp']);
    c(e, 'x-1').conds = [{ cond: 'defUp', turnos: 5 }, { cond: 'veneno', turnos: 5 }];
    agir(e, usar('h', anula, 'x-1'));
    expect(c(e, 'x-1').conds.map((k) => k.cond)).toEqual(['veneno']);
  });
  it('reviver: só mira caídos e levanta com pct% do HP', () => {
    const fenix = sup([{ t: 'reviver', pct: 50 }], { alvo: 'aliado' });
    const e = cena([fenix]);
    vez(e, 'h');
    expect(motor.opcoes(e, 'h').find((o) => o.no === fenix)).toMatchObject({ usavel: false, motivo: 'Sem alvos' });
    c(e, 'amigo').hp = 1;
    agir(e, usar('x-1', GOLPE, 'amigo'));
    expect(c(e, 'amigo').vivo).toBe(false);
    const ev = agir(e, usar('h', fenix, 'amigo'));
    expect(evs(ev, 'reviveu')).toEqual([{ t: 'reviveu', id: 'amigo', hp: 53 }]);
    expect(c(e, 'amigo')).toMatchObject({ vivo: true, hp: 53 });
  });
  it('perfurar, executar, contra, fúria', () => {
    const fura = atk([{ t: 'perfurar', pct: 100 }]);
    const executa = atk([{ t: 'executar', hpPct: 50, mult: 2 }]);
    const contra = atk([{ t: 'contra', cond: 'marcado', mult: 2 }]);
    const furia = atk([{ t: 'furia', mult: 2 }]);
    const e = cena([fura, executa, contra, furia]);
    expect(danos(agir(e, usar('h', fura, 'x-1')))).toEqual([16]);
    expect(danos(agir(e, usar('h', executa, 'x-1')))).toEqual([11]);
    expect(danos(agir(e, usar('h', contra, 'x-1')))).toEqual([11]);
    expect(danos(agir(e, usar('h', furia, 'x-1')))).toEqual([11]);
    c(e, 'x-1').hp = 100;
    expect(danos(agir(e, usar('h', executa, 'x-1')))).toEqual([27]);
    c(e, 'x-1').conds = [{ cond: 'marcado', turnos: 5 }];
    expect(danos(agir(e, usar('h', contra, 'x-1')))).toEqual([27]);
    c(e, 'x-1').conds = [];
    c(e, 'h').hp = 21; // falta 80% do HP: ×1,8
    expect(danos(agir(e, usar('h', furia, 'x-1')))).toEqual([24]);
  });
  it('ricochete salta para outros inimigos com poder decrescente', () => {
    const salto = atk([{ t: 'ricochete', n: 2, mult: 0.5 }]);
    const e = cena([salto], [], 3);
    vez(e, 'h');
    expect(motor.telegrafar(e, usar('h', salto, 'x-1')).golpes).toEqual([
      { alvo: 'x-1', i: 0, defesa: 'aparar' }, { alvo: 'x-2', i: 1, defesa: 'aparar' }, { alvo: 'x-3', i: 2, defesa: 'aparar' },
    ]);
    const ev = agir(e, usar('h', salto, 'x-1'));
    expect(evs(ev, 'dano').map((d) => [d.alvo, d.v])).toEqual([['x-1', 11], ['x-2', 3], ['x-3', 1]]);
  });
  it('eco repete o golpe com pct% no próximo turno do usuário', () => {
    const eco = atk([{ t: 'eco', pct: 50 }]);
    const e = cena([eco]);
    expect(danos(agir(e, usar('h', eco, 'x-1')))).toEqual([11]);
    const ev = passar(e, 'h');
    expect(evs(ev, 'dano')[0]).toMatchObject({ ator: 'h', alvo: 'x-1', v: 3 });
    expect(danos(passar(e, 'h'))).toEqual([]);
  });
  it('quebra: dano extra na barra de Quebra', () => {
    const quebra = atk([{ t: 'quebra', v: 12 }]);
    const e = cena([quebra]);
    expect(evs(agir(e, usar('h', quebra, 'x-1')), 'quebraDano')[0]).toMatchObject({ v: 12, resta: 18 });
  });
  it('guardar: o usuário recebe os golpes no lugar do aliado', () => {
    const guarda = sup([{ t: 'guardar', turnos: 2 }], { alvo: 'aliado' });
    const e = cena([guarda]);
    agir(e, usar('h', guarda, 'amigo'));
    vez(e, 'x-1');
    expect(motor.telegrafar(e, usar('x-1', GOLPE, 'amigo')).golpes).toEqual([{ alvo: 'h', i: 0, defesa: 'aparar' }]);
    const ev = agir(e, usar('x-1', GOLPE, 'amigo'));
    expect(evs(ev, 'dano')[0].alvo).toBe('h');
    expect(c(e, 'amigo').hp).toBe(105);
    passar(e, 'h');
    passar(e, 'h');
    expect(evs(agir(e, usar('x-1', GOLPE, 'amigo')), 'dano')[0].alvo).toBe('amigo');
  });
  it('turnoExtra: age de novo em seguida, uma vez só', () => {
    const surto = atk([{ t: 'turnoExtra' }]);
    const e = cena([surto]);
    const ev = agir(e, usar('h', surto, 'x-1'));
    expect(ev.at(-1)).toMatchObject({ t: 'turno', id: 'h' });
    const ev2 = motor.resolver(e, usar('h', surto, 'x-1'), [], rngD100(50));
    expect(ev2.at(-1)).toMatchObject({ t: 'turno' });
    expect(e.daVez).not.toBe('h');
  });
  it('invocar: traz um inimigo do bestiário para o lado do usuário', () => {
    const chama = sup([{ t: 'invocar', id: 'onryo' }]);
    const ruim = sup([{ t: 'invocar', id: 'nao-existe' }]);
    const e = cena([chama, ruim]);
    agir(e, usar('h', chama));
    const novo = e.combatentes.at(-1)!;
    expect(novo).toMatchObject({ lado: 'herois', controle: 'ia', vivo: true });
    expect(novo.id).toMatch(/^onryo-inv/);
    expect(motor.previsaoFila(e, 12)).toContain(novo.id);
    // uma invocação por invocador; id fora do bestiário não bloqueia (o limite por invocador, sim)
    vez(e, 'h');
    expect(motor.opcoes(e, 'h').find((o) => o.no === chama)).toMatchObject({ usavel: false, motivo: 'Invocação já em campo' });
    expect(motor.opcoes(e, 'h').find((o) => o.no === ruim)).toMatchObject({ usavel: false, motivo: 'Invocação já em campo' });
    // a invocação some quando o invocador cai
    c(e, 'h').hp = 1;
    const ev = agir(e, usar('x-1', GOLPE, 'h'));
    expect(evs(ev, 'queda').map((q) => q.id)).toEqual(['h', novo.id]);
  });
});

describe('formas', () => {
  const forma = tecs({
    id: 't-e-forma', nome: 'Forma', tipo: 'forma', elemento: 'fis', alvo: 'self', custo: { aura: 5 },
    forma: { turnos: 2, mods: { atk: 100 }, dreno: { rec: 'aura', v: 5 }, fim: [{ t: 'cond', cond: 'exausto', turnos: 2, em: 'self' }] },
  })[0];
  const outra = tecs({ id: 't-e-forma2', nome: 'Outra', tipo: 'forma', elemento: 'fis', alvo: 'self', forma: { turnos: 3, mods: { agi: 50 } } })[0];
  const soNaForma = atk([], { naForma: forma });

  it('mods valem enquanto dura; dreno por turno; ao acabar aplica `fim`', () => {
    const e = cena([forma, soNaForma]);
    vez(e, 'h');
    expect(motor.opcoes(e, 'h').find((o) => o.no === soNaForma)).toMatchObject({ usavel: false, motivo: 'Requer a forma Forma' });
    const ev = agir(e, usar('h', forma));
    expect(evs(ev, 'forma')).toEqual([{ t: 'forma', id: 'h', no: forma, ativa: true }]);
    expect(c(e, 'h').aura).toBe(30);
    vez(e, 'h');
    expect(motor.opcoes(e, 'h').find((o) => o.no === forma)).toMatchObject({ usavel: false, motivo: 'Forma já ativa' });
    const t1 = agir(e, usar('h', soNaForma, 'x-1'));
    expect(danos(t1)).toEqual([27]); // 20 × 2 × 0,8 − 5
    expect(evs(t1, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'aura', delta: -5 });
    const t2 = agir(e, usar('h', GOLPE, 'x-1'));
    expect(evs(t2, 'forma')).toEqual([{ t: 'forma', id: 'h', no: forma, ativa: false }]);
    expect(evs(t2, 'cond')[0]).toMatchObject({ alvo: 'h', cond: 'exausto', aplicada: true });
    expect(c(e, 'h').forma).toBeUndefined();
    expect(c(e, 'h').aura).toBe(20);
    expect(danos(agir(e, usar('h', GOLPE, 'x-1')))).toEqual([11]);
  });
  it('uma por vez: a nova encerra a antiga; sem recurso para o dreno, a forma cai', () => {
    const e = cena([forma, outra]);
    agir(e, usar('h', forma));
    const ev = agir(e, usar('h', outra));
    expect(evs(ev, 'forma').map((f) => [f.no, f.ativa])).toEqual([[forma, false], [outra, true]]);
    expect(c(e, 'h').forma).toMatchObject({ no: outra });
    const e2 = cena([forma]);
    agir(e2, usar('h', forma));
    c(e2, 'h').aura = 0;
    expect(evs(agir(e2, { ator: 'h', tipo: 'passar' }), 'forma')).toEqual([{ t: 'forma', id: 'h', no: forma, ativa: false }]);
  });
});

describe('Domínio', () => {
  const dom = tecs({
    id: 't-e-dominio', nome: 'Domínio', tipo: 'dominio', elemento: 'fis', alvo: 'campo', custo: { aura: 10 },
    dominio: { turnos: 2, aliados: { atk: 100 }, inimigos: { agi: -20 }, pulso: [{ t: 'perder', rec: 'aura', v: 5 }] },
  })[0];

  it('um por campo: mods para aliados e inimigos, pulso por turno do dono, duração', () => {
    const e = cena([dom]);
    expect(evs(agir(e, usar('h', dom)), 'dominio')).toEqual([{ t: 'dominio', dono: 'h', no: dom, ativo: true }]);
    expect(e.dominio).toMatchObject({ no: dom, dono: 'h', turnos: 2 });
    const t1 = agir(e, usar('h', GOLPE, 'x-1'));
    expect(evs(t1, 'rolagem')[0].chance).toBe(80); // AGI do inimigo −20
    expect(danos(t1)).toEqual([27]);
    expect(c(e, 'x-1').aura).toBe(45); // pulso
    expect(danos(agir(e, usar('amigo', GOLPE, 'x-1')))).toEqual([27]);
    const t2 = agir(e, { ator: 'h', tipo: 'passar' });
    expect(evs(t2, 'dominio')).toEqual([{ t: 'dominio', dono: 'h', no: dom, ativo: false }]);
    expect(e.dominio).toBeUndefined();
    expect(danos(agir(e, usar('h', GOLPE, 'x-1')))).toEqual([11]);
  });
  it('novo Domínio disputa (INT+SAB+Aura) com o atual', () => {
    const e = cena([dom], [dom]);
    agir(e, usar('h', dom)); // herói fica com 25 de Aura
    // inimigo: 100 + 50 de Aura contra 100 + 25: vence a disputa
    const ev = agir(e, usar('x-1', dom));
    expect(evs(ev, 'dominio')).toEqual([{ t: 'dominio', dono: 'h', no: dom, ativo: false }, { t: 'dominio', dono: 'x-1', no: dom, ativo: true }]);
    expect(e.dominio!.dono).toBe('x-1');
    // o herói tenta de novo com menos Aura: perde, o Domínio do inimigo fica
    const ev2 = agir(e, usar('h', dom));
    expect(evs(ev2, 'dominio')).toEqual([{ t: 'dominio', dono: 'h', no: dom, ativo: false }]);
    expect(e.dominio!.dono).toBe('x-1');
    // dono cai: Domínio acaba
    c(e, 'x-1').hp = 1;
    expect(evs(agir(e, usar('h', GOLPE, 'x-1')), 'dominio')).toEqual([{ t: 'dominio', dono: 'x-1', no: dom, ativo: false }]);
  });
});
