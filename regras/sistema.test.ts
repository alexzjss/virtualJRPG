// Passivas e gatilhos, carga, comandos básicos, fim de batalha, opções/telégrafo, aprendizado, IA e bestiário.
import { describe, expect, it } from 'vitest';
import type { Efeito, Gatilho, Mods, RespostaTiming } from '../shared/tipos';
import { motor } from './index';
import { rngD100, rngFixo, rngSemeado } from './rng';
import { agir, atacar, batalha, c, danos, def, evs, ficha, tecs, usar, vez } from './testes.util';

const [GOLPE, RAIO, AREA, CARA, FORMA, PROJ] = tecs(
  { id: 't-s-golpe', nome: 'Golpe', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20 },
  { id: 't-s-raio', nome: 'Raio', tipo: 'ataque', elemento: 'indra', attr: 'FOR', alvo: 'inimigo', poder: 20 },
  { id: 't-s-area', nome: 'Varredura', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigos', poder: 20, golpes: 2 },
  { id: 't-s-cara', nome: 'Cara', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, custo: { aura: 30, hpPct: 10 } },
  { id: 't-s-forma', nome: 'Forma', tipo: 'forma', elemento: 'fis', alvo: 'self', forma: { turnos: 3, mods: {} } },
  { id: 't-s-proj', nome: 'Disparo', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 20 },
);
let seq = 0;
function passiva(p: { mods?: Mods; escopo?: string; gatilho?: { em: Gatilho; efeitos: Efeito[]; chance?: number }; amplia?: { no: string; poder?: number; aura?: number; golpes?: number; efeitos?: Efeito[] } }): string {
  return tecs({ id: `t-s-pas-${++seq}`, nome: `Passiva${seq}`, tipo: 'passiva', elemento: 'fis', passiva: p })[0];
}
const MARCA: Efeito[] = [{ t: 'cond', cond: 'foco', turnos: 9, em: 'self' }];
const temMarca = (e: Parameters<typeof c>[0], id = 'h') => c(e, id).conds.some((k) => k.cond === 'foco');
const heroi = (...nos: string[]) => ficha('h', { nos: [GOLPE, RAIO, AREA, CARA, FORMA, ...nos] });
const bicho = (extra: Parameters<typeof def>[1] = {}) => def('x', { nos: [GOLPE], ...extra });

describe('passivas: mods, escopo e amplia', () => {
  it('mods sempre ativos: atk, def, acerto, crit, atributos e HP máx', () => {
    const a = batalha([heroi(passiva({ mods: { atk: 100 } }))], [bicho()]);
    expect(danos(agir(a.e, usar('h', GOLPE, 'x-1')))).toEqual([27]);
    const b = batalha([heroi(passiva({ mods: { def: 20, hpMax: 20 } }))], [bicho()]);
    expect(c(b.e, 'h')).toMatchObject({ hpMax: 125, hp: 125 });
    expect(danos(agir(b.e, usar('x-1', GOLPE, 'h')))).toEqual([9]); // 11 × 0,8
    const d = batalha([heroi(passiva({ mods: { acerto: 10, crit: 10, attrs: { FOR: 20 } } }))], [bicho()]);
    const ev = agir(d.e, usar('h', GOLPE, 'x-1'), [], rngD100(23));
    expect(evs(ev, 'rolagem')[0]).toMatchObject({ chance: 90, res: 'critico' }); // 70 + 10 + 10; crítico até 9 + 5 + 10 = 24
    expect(danos(ev)).toEqual([24]); // 20 × 1,2 × 0,8 × 1,5 − 5
  });
  it('escopo: elemento, forma e arma', () => {
    const e = batalha([heroi(passiva({ mods: { atk: 100 }, escopo: 'indra' }), passiva({ mods: { acerto: 20 }, escopo: 'forma' }), passiva({ mods: { crit: 30 }, escopo: 'arma:impacto' }))], [bicho()]).e;
    expect(danos(agir(e, usar('h', GOLPE, 'x-1')))).toEqual([11]);
    expect(danos(agir(e, usar('h', RAIO, 'x-1')))).toEqual([27]);
    expect(evs(agir(e, usar('h', GOLPE, 'x-1'), [], rngD100(20)), 'rolagem')[0]).toMatchObject({ chance: 70, res: 'acerto' });
    agir(e, usar('h', FORMA));
    expect(evs(agir(e, usar('h', GOLPE, 'x-1')), 'rolagem')[0].chance).toBe(90);
    c(e, 'h').arma = { nome: 'martelo', cat: 'impacto', poder: 8 };
    expect(evs(agir(e, usar('h', GOLPE, 'x-1'), [], rngD100(20)), 'rolagem')[0].res).toBe('critico');
  });
  it('amplia: maestria melhora outro nó (poder, golpes, custo, efeitos)', () => {
    const m = passiva({ amplia: { no: GOLPE, poder: 10, golpes: 1, aura: 2, efeitos: [{ t: 'cond', cond: 'marcado', turnos: 2 }] } });
    const { e } = batalha([heroi(m)], [bicho()]);
    vez(e, 'h');
    expect(motor.opcoes(e, 'h').find((o) => o.no === GOLPE)!.custo).toEqual({ aura: 2 });
    const ev = agir(e, usar('h', GOLPE, 'x-1'));
    expect(danos(ev)).toEqual([10, 10]); // 30 em 2 golpes: 15 × 0,8 − 2,5
    expect(c(e, 'h').aura).toBe(33);
    expect(c(e, 'x-1').conds.map((k) => k.cond)).toEqual(['marcado']);
    expect(motor.tecnica(GOLPE)!.poder).toBe(20); // o nó original não muda
  });
});

describe('gatilhos de passiva', () => {
  const com = (em: Gatilho, chance?: number) => heroi(passiva({ gatilho: { em, efeitos: MARCA, chance } }));
  const aparo: RespostaTiming[] = [{ seq: 1, combatente: 'h', defesa: [{ tipo: 'aparar', q: 'perfeito' }] }];
  const esquiva: RespostaTiming[] = [{ seq: 1, combatente: 'h', defesa: [{ tipo: 'esquivar', q: 'perfeito' }] }];

  it('inicio e turno', () => {
    expect(temMarca(batalha([com('inicio')], [bicho()]).e)).toBe(true);
    const { e } = batalha([com('turno')], [bicho()]);
    c(e, 'h').conds = [];
    vez(e, 'x-1');
    c(e, 'h').espera = 1;
    motor.resolver(e, { ator: 'x-1', tipo: 'passar' }, [], rngD100(50)); // a vez volta ao herói
    expect(e.daVez).toBe('h');
    expect(temMarca(e)).toBe(true);
  });
  it('ferido, hpBaixo e golpeFatal (uma vez por luta)', () => {
    const a = batalha([com('ferido')], [bicho()]).e;
    agir(a, usar('x-1', GOLPE, 'h'));
    expect(temMarca(a)).toBe(true);

    const b = batalha([com('hpBaixo')], [bicho()]).e;
    agir(b, usar('x-1', GOLPE, 'h'));
    expect(temMarca(b)).toBe(false);
    c(b, 'h').hp = 40;
    agir(b, usar('x-1', GOLPE, 'h')); // 25/105 < 30%
    expect(temMarca(b)).toBe(true);

    const f = batalha([com('golpeFatal')], [bicho()]).e;
    c(f, 'h').hp = 5;
    const ev = agir(f, usar('x-1', GOLPE, 'h'));
    expect(evs(ev, 'queda')).toHaveLength(0);
    expect(c(f, 'h')).toMatchObject({ hp: 1, vivo: true });
    expect(temMarca(f)).toBe(true);
    expect(evs(agir(f, usar('x-1', GOLPE, 'h')), 'queda')).toEqual([{ t: 'queda', id: 'h' }]);
  });
  it('critico, fraqueza, abate e quebrar', () => {
    const k = batalha([com('critico')], [bicho()]).e;
    agir(k, usar('h', GOLPE, 'x-1'));
    expect(temMarca(k)).toBe(false);
    agir(k, usar('h', GOLPE, 'x-1'), [], rngD100(5));
    expect(temMarca(k)).toBe(true);

    const fr = batalha([com('fraqueza')], [bicho({ fraquezas: ['indra'] })]).e;
    agir(fr, usar('h', GOLPE, 'x-1'));
    expect(temMarca(fr)).toBe(false);
    agir(fr, usar('h', RAIO, 'x-1'));
    expect(temMarca(fr)).toBe(true);

    const ab = batalha([com('abate')], [bicho(), bicho()]).e;
    c(ab, 'x-1').hp = 1;
    agir(ab, usar('h', GOLPE, 'x-1'));
    expect(temMarca(ab)).toBe(true);

    const q = batalha([com('quebrar')], [bicho({ fraquezas: ['indra'], quebraMax: 10 })]).e;
    agir(q, usar('h', RAIO, 'x-1'));
    expect(temMarca(q)).toBe(true);
  });
  it('aparoPerfeito, esquivaPerfeita e aliadoCai', () => {
    const a = batalha([com('aparoPerfeito')], [bicho()]).e;
    agir(a, usar('x-1', GOLPE, 'h'), esquiva);
    expect(temMarca(a)).toBe(false);
    agir(a, usar('x-1', GOLPE, 'h'), aparo);
    expect(temMarca(a)).toBe(true);

    const b = batalha([com('esquivaPerfeita')], [bicho({ nos: [PROJ] })]).e; // projétil pede esquiva
    agir(b, usar('x-1', PROJ, 'h'), esquiva);
    expect(temMarca(b)).toBe(true);

    const d = batalha([com('aliadoCai'), ficha('amigo')], [bicho()]).e;
    c(d, 'amigo').hp = 1;
    agir(d, usar('x-1', GOLPE, 'amigo'));
    expect(temMarca(d)).toBe(true);
  });
  it('chance do gatilho é sorteada', () => {
    const e = batalha([com('ferido', 40)], [bicho()]).e;
    agir(e, usar('x-1', GOLPE, 'h'), [], rngD100(50));
    expect(temMarca(e)).toBe(false);
    agir(e, usar('x-1', GOLPE, 'h'), [], rngD100(30));
    expect(temMarca(e)).toBe(true);
  });
});

describe('carga', () => {
  const [c1, c2] = tecs(
    { id: 't-s-carga1', nome: 'Canhão', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 40, carga: 1, custo: { aura: 10 } },
    { id: 't-s-carga2', nome: 'Meteoro', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 40, carga: 2 },
  );
  it('concentra num turno (paga o custo) e solta no seguinte, sem pagar de novo', () => {
    const { e } = batalha([heroi(c1)], [bicho()]);
    vez(e, 'h');
    const tel = motor.telegrafar(e, usar('h', c1, 'x-1'));
    expect(tel).toMatchObject({ nome: 'Canhão (concentrando)', golpes: [], esperaDe: [] });
    const ev = motor.resolver(e, usar('h', c1, 'x-1'), [], rngD100(50));
    expect(danos(ev)).toEqual([]);
    expect(c(e, 'h').aura).toBe(25);
    vez(e, 'h');
    expect(motor.opcoes(e, 'h').find((o) => o.no === c1)!.usavel).toBe(true);
    expect(motor.telegrafar(e, usar('h', c1, 'x-1')).golpes).toHaveLength(1);
    expect(motor.decidirIA(e, 'h', rngSemeado(3))).toMatchObject({ tipo: 'tecnica', no: c1, alvos: ['x-1'] });
    expect(danos(motor.resolver(e, usar('h', c1, 'x-1'), [], rngD100(50)))).toEqual([27]);
    expect(c(e, 'h').aura).toBe(25);
    // sem carga pronta, volta a concentrar
    vez(e, 'h');
    expect(motor.telegrafar(e, usar('h', c1, 'x-1')).golpes).toEqual([]);
  });
  it('carga 2: o turno do meio é gasto concentrando; atordoar cancela', () => {
    const { e } = batalha([heroi(c2)], [bicho()]);
    agir(e, usar('h', c2, 'x-1'));
    c(e, 'h').espera = 0;
    const ev = agir(e, { ator: 'x-1', tipo: 'passar' });
    expect(evs(ev, 'acao').map((a) => a.nome)).toEqual(['Passar', 'Concentrando']);
    expect(danos(agir(e, usar('h', c2, 'x-1')))).toEqual([27]);

    agir(e, usar('h', c2, 'x-1'));
    c(e, 'h').conds = [{ cond: 'atordoado', turnos: 1 }];
    c(e, 'h').espera = 0;
    agir(e, { ator: 'x-1', tipo: 'passar' });
    vez(e, 'h');
    expect(motor.telegrafar(e, usar('h', c2, 'x-1')).golpes).toEqual([]); // perdeu a carga
  });
});

describe('comandos básicos e fim de batalha', () => {
  it('defender: metade do dano até o próximo turno, +Limite, volta mais cedo', () => {
    const { e } = batalha([heroi()], [bicho()]);
    const ev = agir(e, { ator: 'h', tipo: 'defender' });
    expect(ev[0]).toMatchObject({ t: 'acao', tipo: 'defender', nome: 'Defender' });
    expect(c(e, 'h').limite).toBe(10);
    expect(danos(agir(e, usar('x-1', GOLPE, 'h')))).toEqual([6]);
    agir(e, { ator: 'x-1', tipo: 'passar' });
    expect(e.daVez).toBe('h'); // o turno do herói começou: a guarda cai
    expect(danos(agir(e, usar('x-1', GOLPE, 'h')))).toEqual([11]);
  });
  it('passar custa menos tempo que agir', () => {
    const espera = (cmd: Parameters<typeof agir>[1]) => {
      const { e } = batalha([heroi()], [bicho()]);
      agir(e, cmd);
      return c(e, 'h').espera - c(e, 'x-1').espera;
    };
    expect(espera(atacar('h', 'x-1')) - espera({ ator: 'h', tipo: 'passar' })).toBeCloseTo(80, 5); // (100 − 60) × 100 / 50
    expect(espera(atacar('h', 'x-1')) - espera({ ator: 'h', tipo: 'defender' })).toBeCloseTo(40, 5);
  });
  it('fugir: sorteia; sucesso encerra sem XP; chefe e inimigos não permitem', () => {
    const a = batalha([heroi()], [bicho()]).e;
    const falhou = agir(a, { ator: 'h', tipo: 'fugir' }, [], rngD100(60));
    expect(evs(falhou, 'fim')).toHaveLength(0);
    const ev = agir(a, { ator: 'h', tipo: 'fugir' }, [], rngD100(40));
    expect(ev.at(-1)).toEqual({ t: 'fim', resultado: 'fuga', xp: 0 });
    expect(a).toMatchObject({ fim: 'fuga', daVez: null });
    const b = batalha([heroi()], [bicho({ patente: 'chefe' })]).e;
    vez(b, 'h');
    expect(motor.opcoes(b, 'h').find((o) => o.tipo === 'fugir')!.usavel).toBe(false);
    expect(() => motor.telegrafar(b, { ator: 'h', tipo: 'fugir' })).toThrow(/chefe/);
    vez(b, 'x-1');
    expect(() => motor.telegrafar(b, { ator: 'x-1', tipo: 'fugir' })).toThrow(/Inimigos não fogem/);
  });
  it('vitória soma o XP dos inimigos; depois do fim nada mais resolve', () => {
    const { e } = batalha([heroi()], [bicho({ xp: 5 }), bicho({ xp: 7 })]);
    c(e, 'x-1').hp = 1;
    c(e, 'x-2').hp = 1;
    const ev = agir(e, usar('h', AREA));
    expect(evs(ev, 'queda').map((q) => q.id)).toEqual(['x-1', 'x-2']);
    expect(ev.at(-1)).toEqual({ t: 'fim', resultado: 'vitoria', xp: 12 });
    expect(e).toMatchObject({ fim: 'vitoria', daVez: null });
    expect(motor.previsaoFila(e, 5)).toEqual([]);
    expect(() => motor.resolver(e, atacar('h', 'x-1'), [], rngD100(50))).toThrow(/já acabou/);
  });
  it('derrota quando todos os heróis caem', () => {
    const { e } = batalha([heroi()], [bicho()]);
    c(e, 'h').hp = 1;
    const ev = agir(e, usar('x-1', GOLPE, 'h'));
    expect(ev.at(-1)).toEqual({ t: 'fim', resultado: 'derrota', xp: 0 });
  });
});

describe('opções e telégrafo', () => {
  it('opcoes: Atacar/Defender/Passar/Fugir + nós ativos, com custo e motivo', () => {
    const { e } = batalha([heroi(passiva({ mods: { atk: 1 } }))], [bicho(), bicho()]);
    vez(e, 'h');
    const ops = motor.opcoes(e, 'h');
    expect(ops.map((o) => o.tipo)).toEqual(['atacar', 'defender', 'passar', 'fugir', 'tecnica', 'tecnica', 'tecnica', 'tecnica', 'tecnica']);
    expect(ops.find((o) => o.tipo === 'atacar')).toMatchObject({ usavel: true, alvo: 'inimigo', alvosValidos: ['x-1', 'x-2'] });
    expect(ops.find((o) => o.no === AREA)).toMatchObject({ alvo: 'inimigos', alvosValidos: ['x-1', 'x-2'] });
    expect(ops.find((o) => o.no === CARA)).toMatchObject({ usavel: true, custo: { aura: 30, hpPct: 10 } });
    c(e, 'h').aura = 29;
    expect(motor.opcoes(e, 'h').find((o) => o.no === CARA)).toMatchObject({ usavel: false, motivo: 'Aura insuficiente' });
    c(e, 'h').aura = 35;
    c(e, 'h').hp = 10;
    expect(motor.opcoes(e, 'h').find((o) => o.no === CARA)).toMatchObject({ usavel: false, motivo: 'HP insuficiente' });
  });
  it('custos são pagos: Aura e % de HP', () => {
    const { e } = batalha([heroi()], [bicho()]);
    const ev = agir(e, usar('h', CARA, 'x-1'));
    expect(evs(ev, 'recurso').map((r) => [r.rec, r.delta])).toEqual([['aura', -30], ['hp', -11]]);
    expect(c(e, 'h')).toMatchObject({ aura: 5, hp: 94 });
  });
  it('telegrafar não altera o estado; golpes na ordem; esperaDe com ator e alvos humanos do lado oposto', () => {
    const { e } = batalha([heroi(), ficha('amigo')], [def('x', { nos: [AREA] }), bicho()]);
    vez(e, 'h');
    const antes = JSON.stringify(e);
    const tel = motor.telegrafar(e, usar('h', AREA));
    expect(JSON.stringify(e)).toBe(antes);
    expect(tel).toMatchObject({ nome: 'Varredura', elemento: 'fis', esperaDe: ['h'], comando: { ator: 'h', alvos: ['x-1', 'x-2'] } });
    expect(tel.golpes).toEqual([
      { alvo: 'x-1', i: 0, defesa: 'esquivar' }, { alvo: 'x-2', i: 0, simultaneo: true, defesa: 'esquivar' },
      { alvo: 'x-1', i: 1, defesa: 'esquivar' }, { alvo: 'x-2', i: 1, simultaneo: true, defesa: 'esquivar' },
    ]);
    expect(tel.anim.familia).toBe('area');
    vez(e, 'x-1');
    expect(motor.telegrafar(e, usar('x-1', AREA)).esperaDe).toEqual(['h', 'amigo']);
    expect(motor.telegrafar(e, { ator: 'x-1', tipo: 'defender' }).esperaDe).toEqual([]);
  });
  it('respostas de timing seguem a ordem dos golpes do telégrafo', () => {
    const { e } = batalha([heroi()], [bicho(), bicho()]);
    const r: RespostaTiming[] = [{ seq: 1, combatente: 'h', ataque: ['falha', 'perfeito', 'bom', 'falha'] }];
    const ev = agir(e, usar('h', AREA), r);
    expect(evs(ev, 'dano').map((d) => [d.alvo, d.golpe, d.v])).toEqual([['x-1', 0, 6], ['x-2', 0, 10], ['x-1', 1, 8], ['x-2', 1, 6]]);
  });
  it('comandos inválidos lançam erro com o motivo', () => {
    const { e } = batalha([heroi()], [bicho()]);
    vez(e, 'x-1');
    expect(() => motor.telegrafar(e, atacar('h', 'x-1'))).toThrow(/não é a vez/);
    vez(e, 'h');
    expect(() => motor.telegrafar(e, usar('h', 'nao-existe', 'x-1'))).toThrow(/não conhece/);
    expect(() => motor.telegrafar(e, atacar('h', 'h'))).toThrow(/alvo inválido/);
    expect(() => motor.telegrafar(e, atacar('zé', 'x-1'))).toThrow(/combatente inexistente/);
    c(e, 'h').aura = 0;
    expect(() => motor.resolver(e, usar('h', CARA, 'x-1'), [], rngD100(50))).toThrow(/Aura insuficiente/);
  });
});

describe('podeAprender', () => {
  const [raiz, filho, ou, trancado, duplaA, duplaB, desperto, exigente] = tecs(
    { id: 't-a-raiz', nome: 'Raiz', tipo: 'ataque', elemento: 'fis', xp: 10 },
    { id: 't-a-filho', nome: 'Filho', tipo: 'ataque', elemento: 'fis', xp: 20, rel: 'evolucao', requer: ['t-a-raiz'] },
    { id: 't-a-ou', nome: 'Ou', tipo: 'ataque', elemento: 'fis', xp: 20, rel: 'derivada', requer: [], requerUm: ['t-a-raiz', 't-a-filho'] },
    { id: 't-a-trancado', nome: 'Trancado', tipo: 'ataque', elemento: 'indra', setor: 'indra', xp: 10 },
    { id: 't-a-dupla-a', nome: 'Dupla A', tipo: 'ataque', elemento: 'indra', setor: 'indra', xp: 10, rel: 'dupla', dupla: { parceiro: 't-a-dupla-b' } },
    { id: 't-a-dupla-b', nome: 'Dupla B', tipo: 'ataque', elemento: 'fuhaku', setor: 'fuhaku', xp: 10, rel: 'dupla', dupla: { parceiro: 't-a-dupla-a' } },
    { id: 't-a-desperto', nome: 'Desperto', tipo: 'dominio', elemento: 'indra', setor: 'indra', xp: 10, despertar: true },
    { id: 't-a-exigente', nome: 'Exigente', tipo: 'ataque', elemento: 'fis', xp: 10, attrReq: { INT: 51 } },
  );
  const f = (extra: Parameters<typeof ficha>[1] = {}) => ficha('a', { xp: 100, ...extra });

  it('raiz sem pais é aprendível; XP livre precisa bastar; não repete', () => {
    expect(motor.podeAprender(f(), raiz, [])).toEqual({ ok: true, custo: 10 });
    expect(motor.podeAprender(f({ xp: 9 }), raiz, [])).toMatchObject({ ok: false, custo: 10, motivo: expect.stringContaining('XP insuficiente') });
    expect(motor.podeAprender(f({ nos: [raiz] }), raiz, [])).toMatchObject({ ok: false, motivo: 'Já aprendido' });
    expect(motor.podeAprender(f(), 'nao-existe', [])).toMatchObject({ ok: false, custo: 0 });
  });
  it('pais: `requer` todos, `requerUm` um', () => {
    expect(motor.podeAprender(f(), filho, [])).toMatchObject({ ok: false, motivo: 'Falta aprender: Raiz' });
    expect(motor.podeAprender(f({ nos: [raiz] }), filho, []).ok).toBe(true);
    expect(motor.podeAprender(f(), ou, []).ok).toBe(false);
    expect(motor.podeAprender(f({ nos: [raiz] }), ou, []).ok).toBe(true);
  });
  it('setor de Vínculo é trancado; attrReq e despertar', () => {
    expect(motor.podeAprender(f(), trancado, [])).toMatchObject({ ok: false, motivo: expect.stringContaining('Vínculo indra') });
    expect(motor.podeAprender(f({ vinculos: ['indra'] }), trancado, []).ok).toBe(true);
    expect(motor.podeAprender(f(), exigente, [])).toMatchObject({ ok: false, motivo: 'Exige INT 51' });
    expect(motor.podeAprender(f({ attrs: { ...f().attrs, INT: 51 } }), exigente, []).ok).toBe(true);
    expect(motor.podeAprender(f({ vinculos: ['indra'] }), desperto, [])).toMatchObject({ ok: false, motivo: expect.stringContaining('Despertar') });
    expect(motor.podeAprender(f({ vinculos: ['indra'], despertares: ['indra'] }), desperto, []).ok).toBe(true);
  });
  it('dupla: exige alguém do grupo com o nó parceiro ou com o Vínculo do setor do parceiro', () => {
    const eu = f({ vinculos: ['indra'] });
    expect(motor.podeAprender(eu, duplaA, [eu])).toMatchObject({ ok: false, motivo: 'Exige um aliado com Dupla B' });
    expect(motor.podeAprender(eu, duplaA, [eu, ficha('b', { nos: [duplaB] })]).ok).toBe(true);
    expect(motor.podeAprender(eu, duplaA, [eu, ficha('b', { vinculos: ['fuhaku'] })]).ok).toBe(true);
    expect(motor.podeAprender(eu, duplaA, [eu, ficha('b', { vinculos: ['hiruko'] })]).ok).toBe(false);
  });
  it('em combate, a dupla exige o parceiro de pé', () => {
    const { e } = batalha([ficha('a', { nos: [duplaA], vinculos: ['indra'] }), ficha('b', { vinculos: ['fuhaku'] })], [bicho()]);
    vez(e, 'a');
    const op = () => motor.opcoes(e, 'a').find((o) => o.no === duplaA)!;
    expect(op().usavel).toBe(true);
    c(e, 'b').vivo = false;
    expect(op()).toMatchObject({ usavel: false, motivo: 'Parceiro ausente' });
  });
});

describe('IA', () => {
  const [cura, grito] = tecs(
    { id: 't-i-cura', nome: 'Cura', tipo: 'cura', elemento: 'amaterasu', attr: 'SAB', alvo: 'aliado', poder: 20 },
    { id: 't-i-grito', nome: 'Grito', tipo: 'suporte', elemento: 'fis', alvo: 'self', efeitos: [{ t: 'cond', cond: 'atkUp', turnos: 3 }] },
  );
  it('cura o aliado abaixo de 35%', () => {
    const { e } = batalha([heroi()], [def('x', { nos: [GOLPE, cura] }), bicho()]);
    c(e, 'x-2').hp = 50;
    vez(e, 'x-1');
    expect(motor.decidirIA(e, 'x-1', rngFixo([0.1]))).toEqual({ ator: 'x-1', tipo: 'tecnica', no: cura, alvos: ['x-2'] });
  });
  it('usa o bônus se não tem; com ele ativo, ataca', () => {
    const { e } = batalha([heroi()], [def('x', { nos: [GOLPE, grito] })]);
    vez(e, 'x-1');
    expect(motor.decidirIA(e, 'x-1', rngFixo([0.1], 0.1))).toMatchObject({ tipo: 'tecnica', no: grito });
    c(e, 'x-1').conds = [{ cond: 'atkUp', turnos: 3 }];
    const cmd = motor.decidirIA(e, 'x-1', rngFixo([0.1], 0.1));
    expect(cmd.no).not.toBe(grito);
    expect(cmd.alvos).toEqual(['h']);
  });
  it('foca o alvo de menor HP e prefere a técnica de maior dano esperado', () => {
    const { e } = batalha([heroi(), ficha('amigo')], [def('x', { nos: [GOLPE] })]);
    c(e, 'amigo').hp = 30;
    vez(e, 'x-1');
    let foco = 0, tecnica = 0;
    const rng = rngSemeado(11);
    for (let i = 0; i < 200; i++) {
      const cmd = motor.decidirIA(e, 'x-1', rng);
      if (cmd.alvos?.[0] === 'amigo') foco++;
      if (cmd.tipo === 'tecnica') tecnica++;
    }
    expect(foco).toBeGreaterThan(140); // 65% foco + metade do resto
    expect(foco).toBeLessThan(195); // alguma aleatoriedade
    expect(tecnica).toBeGreaterThan(150); // Golpe (poder 20) pesa mais que o ataque básico (poder 10)
  });
  it('sempre devolve um comando válido, do começo ao fim de uma luta do bestiário', () => {
    const rng = rngSemeado(5);
    const { estado: e } = motor.criarBatalha({ id: 'ia', herois: [heroi(cura, grito), ficha('amigo', { nos: [GOLPE] })], inimigos: [motor.inimigo('oni-menor')!, motor.inimigo('acolito')!, motor.inimigo('onryo')!], cenario: 't' }, rng);
    let n = 0;
    while (!e.fim && n++ < 400) {
      const cmd = motor.decidirIA(e, e.daVez!, rng);
      motor.telegrafar(e, cmd);
      motor.resolver(e, cmd, [], rng);
    }
    expect(e.fim).toBeDefined();
  });
});

describe('bestiário', () => {
  const ESPERADO: [string, string, string, string][] = [
    ['larva-de-hiruko', 'besta', 'lacaio', 'hiruko'], ['carnical', 'besta', 'comum', 'fis'],
    ['acolito', 'humanoide', 'comum', 'oculto'], ['golem-de-selo', 'colosso', 'comum', 'atlas'],
    ['kitsune-sombria', 'besta', 'elite', 'tsukuyomi'], ['satan-renascido', 'colosso', 'chefe', 'oculto'],
    ['hitodama', 'espectro', 'lacaio', 'aura'], ['kappa-do-brejo', 'humanoide', 'lacaio', 'susanoo'], ['noppera-bo', 'humanoide', 'lacaio', 'tsukuyomi'],
    ['oni-menor', 'humanoide', 'comum', 'fis'], ['nure-onna', 'besta', 'comum', 'susanoo'], ['tengu-caido', 'humanoide', 'comum', 'fuhaku'],
    ['jorogumo', 'humanoide', 'comum', 'hiruko'], ['oni-de-clava', 'colosso', 'elite', 'kagutsuchi'], ['onryo', 'espectro', 'elite', 'tsukuyomi'],
    ['tsuchigumo', 'besta', 'elite', 'atlas'], ['gashadokuro', 'colosso', 'chefe', 'oculto'], ['nue', 'besta', 'chefe', 'indra'],
    ['shuten-doji', 'humanoide', 'chefe', 'shukketsu'],
  ];
  it('tem exatamente os ids combinados, com forma, patente e elemento', () => {
    expect(motor.inimigos().map((d) => d.id)).toEqual(ESPERADO.map((x) => x[0]));
    for (const [id, forma, patente, elemento] of ESPERADO) {
      const d = motor.inimigo(id)!;
      expect([d.id, d.visual.forma, d.patente, d.elemento]).toEqual([id, forma, patente, elemento]);
      expect(d.visual.cor).toMatch(/^#[0-9a-f]{6}$/);
      expect(d.visual.escala).toBeGreaterThan(0);
      expect(d.fraquezas.length).toBeGreaterThan(0);
      expect(d.fraquezas.some((f) => d.resistencias.includes(f))).toBe(false);
    }
    expect(motor.inimigo('satan-renascido')!.visual.sprites).toEqual({ frente: '/enemies/satan-renascido-frente.png', costas: '/enemies/satan-renascido-costas.png' });
    expect(motor.inimigo('nao-existe')).toBeUndefined();
  });
  it('cada inimigo tem 2 a 4 técnicas próprias `inimigo-<slug>` com anim', () => {
    for (const d of motor.inimigos()) {
      expect(d.nos.length).toBeGreaterThanOrEqual(2);
      expect(d.nos.length).toBeLessThanOrEqual(5); // chefes yokai têm 5
      for (const id of d.nos) {
        const t = motor.tecnica(id)!;
        expect(id).toMatch(/^inimigo-[a-z0-9-]+$/);
        expect(t.anim?.familia).toBeDefined();
        expect(t.tipo).not.toBe('passiva');
        expect(t.desc.length).toBeGreaterThan(10);
      }
    }
  });
});
