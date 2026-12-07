// Rodada 2 (docs/tarefas/r2.md, seção REGRAS + SERVIDOR): um teste por item.
import { describe, expect, it } from 'vitest';
import type { EstadoBatalha, RespostaTiming } from '../shared/tipos';
import { motor } from './index';
import { N } from './numeros';
import { rngD100, rngSemeado } from './rng';
import { agir, atacar, ATTRS_50, batalha, c, danos, def, evs, ficha, tecs, usar, vez } from './testes.util';

const resp = (combatente: string, extra: Partial<RespostaTiming> = {}): RespostaTiming => ({ seq: 0, combatente, ...extra });

describe('R2.1 — podeAprender com requerLiberacao', () => {
  const [inf] = tecs({ id: 'r2-infusao', nome: 'Infusão', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 10, requerLiberacao: 'indra', xp: 5 });
  it('recusa sem Vínculo e sem liberação; aceita com um dos dois', () => {
    const f = ficha('h', { xp: 100 });
    expect(motor.podeAprender(f, inf, [f])).toMatchObject({ ok: false, motivo: 'Requer liberação do mestre: indra' });
    expect(motor.podeAprender({ ...f, liberados: ['indra'] }, inf, [f])).toMatchObject({ ok: true });
    expect(motor.podeAprender({ ...f, vinculos: ['indra'] }, inf, [f])).toMatchObject({ ok: true });
  });
});

describe('R2.2 — Votos', () => {
  const [vForca, vPedra] = tecs(
    { id: 'r2-voto-forca', nome: 'Voto de Força', tipo: 'voto', elemento: 'fis', alvo: 'self', voto: { mods: { atk: 30 }, restricao: { t: 'semDefender' } } },
    { id: 'r2-voto-pedra', nome: 'Voto de Pedra', tipo: 'voto', elemento: 'fis', alvo: 'self', voto: { mods: { def: 20 }, restricao: { t: 'semCura' } } },
  );
  const [golpe] = tecs({ id: 'r2-v-golpe', nome: 'Golpe', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20 });

  it('jurar emite `voto`, aplica mods até o fim e honra a restrição; máx 2 e sem re-jurar', () => {
    const e = batalha([ficha('h', { nos: [vForca, vPedra, golpe] })], [def('x')]).e;
    const ev = agir(e, usar('h', vForca));
    expect(evs(ev, 'voto')).toContainEqual({ t: 'voto', id: 'h', no: vForca });
    expect(c(e, 'h').votos).toEqual([vForca]);
    // a restrição semDefender tranca o comando Defender
    expect(() => agir(e, { ator: 'h', tipo: 'defender' })).toThrow(/Voto/);
    // e converte qualquer defesa em 'nenhuma' (o golpe entra mesmo com aparo perfeito)
    const d = danos(agir(e, atacar('x-1', 'h'), [resp('h', { defesa: [{ tipo: 'aparar', q: 'perfeito' }] })]));
    expect(d.length).toBeGreaterThan(0);
    // o mod atk vale: mesmo golpe tira mais que o baseline sem voto
    const sem = batalha([ficha('h', { nos: [golpe] })], [def('x')]).e;
    expect(danos(agir(e, usar('h', golpe, 'x-1')))[0]).toBeGreaterThan(danos(agir(sem, usar('h', golpe, 'x-1')))[0]);
    // re-jurar é bloqueado; segundo voto diferente ainda entra
    expect(motor.opcoes(e, 'h').find((o) => o.no === vForca)?.motivo).toBe('Voto já jurado');
    agir(e, usar('h', vPedra));
    expect(c(e, 'h').votos).toEqual([vForca, vPedra]);
    expect(motor.opcoes(e, 'h').find((o) => o.tipo === 'tecnica' && o.usavel && o.no !== golpe)).toBeUndefined();
  });

  it('semCura bloqueia usar e receber cura; alvoJurado trava a mira; preco cobra por turno', () => {
    const [cura, vSemCura, vJurado, vPreco] = tecs(
      { id: 'r2-cura', nome: 'Cura', tipo: 'cura', elemento: 'aura', attr: 'SAB', alvo: 'aliado', poder: 20 },
      { id: 'r2-voto-semcura', nome: 'Voto Seco', tipo: 'voto', elemento: 'fis', alvo: 'self', voto: { mods: {}, restricao: { t: 'semCura' } } },
      { id: 'r2-voto-jurado', nome: 'Voto Jurado', tipo: 'voto', elemento: 'fis', alvo: 'self', voto: { mods: {}, restricao: { t: 'alvoJurado' } } },
      { id: 'r2-voto-preco', nome: 'Voto Caro', tipo: 'voto', elemento: 'fis', alvo: 'self', voto: { mods: {}, restricao: { t: 'preco', rec: 'aura', v: 4 } } },
    );
    // semCura: nem usa nem recebe
    const e1 = batalha([ficha('h', { nos: [vSemCura, cura] }), ficha('a', { nos: [cura] })], [def('x')]).e;
    agir(e1, usar('h', vSemCura));
    expect(motor.opcoes(e1, 'h').find((o) => o.no === cura)?.usavel).toBe(false);
    c(e1, 'h').hp = 50;
    agir(e1, usar('a', cura, 'h'));
    expect(c(e1, 'h').hp).toBe(50);
    // alvoJurado: trava no primeiro atingido até ele cair
    const e2 = batalha([ficha('h', { nos: [vJurado] })], [def('x'), def('y')]).e;
    agir(e2, usar('h', vJurado));
    agir(e2, atacar('h', 'y-2'));
    expect(motor.opcoes(e2, 'h').find((o) => o.tipo === 'atacar')?.alvosValidos).toEqual(['y-2']);
    expect(() => agir(e2, atacar('h', 'x-1'))).toThrow(/alvo inválido|Sem alvos/);
    // preco: cobrado a cada turno próprio
    const e3 = batalha([ficha('h', { nos: [vPreco] })], [def('x')]).e;
    agir(e3, usar('h', vPreco));
    const antes = c(e3, 'h').aura;
    const ev = agir(e3, { ator: 'h', tipo: 'passar' });
    expect(c(e3, 'h').aura).toBe(antes - 4);
    expect(evs(ev, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'aura', delta: -4 });
  });
});

describe('R2.3 — efeito `golpe` (contra-ataque sem QTE nem laço)', () => {
  it('gatilho com `golpe` acerta quem atacou, emite `contraAtaque` e não dispara outro golpe', () => {
    const [pele] = tecs({ id: 'r2-pele', nome: 'Pele', tipo: 'passiva', elemento: 'fis', passiva: { gatilho: { em: 'ferido', efeitos: [{ t: 'golpe', poder: 10 }] } } });
    const e = batalha([ficha('h', { nos: [pele] })], [def('x')]).e;
    const ev = agir(e, atacar('x-1', 'h'));
    const contra = evs(ev, 'contraAtaque');
    expect(contra).toHaveLength(1);
    expect(contra[0]).toMatchObject({ ator: 'h', alvo: 'x-1' });
    expect(contra[0].v).toBeGreaterThan(0);
  });
});

describe('R2.4 — efeito `uniao`', () => {
  it('cada aliado vivo que paga `aura` soma +pct% de poder', () => {
    const [uniao] = tecs({ id: 'r2-uniao', nome: 'União', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, efeitos: [{ t: 'uniao', pct: 25, aura: 5 }] });
    const [seco] = tecs({ id: 'r2-seco', nome: 'Golpe', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20 });
    // 'a' paga; 'b' sem aura não entra
    const e = batalha([ficha('h', { nos: [uniao] }), ficha('a'), ficha('b', { aura: 0 })], [def('x')]).e;
    const ev = agir(e, usar('h', uniao, 'x-1'));
    expect(evs(ev, 'recurso')).toContainEqual({ t: 'recurso', id: 'a', rec: 'aura', delta: -5 });
    expect(evs(ev, 'recurso').some((r) => r.id === 'b')).toBe(false);
    const base = batalha([ficha('h', { nos: [seco] }), ficha('a'), ficha('b', { aura: 0 })], [def('x')]).e;
    expect(danos(ev)[0]).toBeGreaterThan(danos(agir(base, usar('h', seco, 'x-1')))[0]);
  });
});

describe('R2.5 — triplas', () => {
  const [p1, p2] = tecs(
    { id: 'r2-par-a', nome: 'Par A', tipo: 'passiva', elemento: 'fis' },
    { id: 'r2-par-b', nome: 'Par B', tipo: 'passiva', elemento: 'fis' },
  );
  const [tri] = tecs({ id: 'r2-tripla', nome: 'Tripla', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, rel: 'tripla', dupla: { parceiro: p1, parceiro2: p2 } });
  it('exige dois aliados vivos com os dois parceiros, em qualquer ordem', () => {
    const ok = batalha([ficha('h', { nos: [tri] }), ficha('a', { nos: [p1] }), ficha('b', { nos: [p2] })], [def('x')]).e;
    agir(ok, usar('h', tri, 'x-1')); // resolveu
    const ok2 = batalha([ficha('h', { nos: [tri] }), ficha('a', { nos: [p2] }), ficha('b', { nos: [p1] })], [def('x')]).e;
    agir(ok2, usar('h', tri, 'x-1'));
    // um único aliado com os dois nós não basta
    const falta = batalha([ficha('h', { nos: [tri] }), ficha('a', { nos: [p1, p2] })], [def('x')]).e;
    expect(motor.opcoes(falta, 'h').find((o) => o.no === tri)?.motivo).toBe('Parceiros ausentes');
  });
});

describe('R2.6 — estágios de forma', () => {
  const [f1, f2, g1] = tecs(
    { id: 'r2-forma1', nome: 'Primeira Forma', tipo: 'forma', elemento: 'fis', alvo: 'self', custo: { aura: 4 }, forma: { turnos: 5, mods: { atk: 10 }, estagio: 1, fim: [{ t: 'perder', rec: 'hp', v: 40 }] } },
    { id: 'r2-forma2', nome: 'Segunda Forma', tipo: 'forma', elemento: 'fis', alvo: 'self', custo: { aura: 6 }, rel: 'evolucao', requer: [ 'r2-forma1' ], forma: { turnos: 5, mods: { atk: 20 }, estagio: 2 } },
    { id: 'r2-outra1', nome: 'Outra Forma', tipo: 'forma', elemento: 'fis', alvo: 'self', custo: { aura: 4 }, forma: { turnos: 5, mods: { def: 10 }, estagio: 1, fim: [{ t: 'perder', rec: 'hp', v: 40 }] } },
  );
  it('mesmo encadeamento: substitui sem pagar `fim`; estágio 2 direto custa ×1,5', () => {
    const e = batalha([ficha('h', { nos: [f1, f2] })], [def('x')]).e;
    agir(e, usar('h', f1));
    expect(c(e, 'h').forma?.no).toBe(f1);
    // estágio 1 → 2 da mesma cadeia: sem `perder` do fim
    const hp0 = c(e, 'h').hp;
    const ev = agir(e, usar('h', f2));
    expect(c(e, 'h').forma?.no).toBe(f2);
    expect(evs(ev, 'recurso').filter((r) => r.rec === 'hp')).toHaveLength(0);
    expect(c(e, 'h').hp).toBe(hp0);
    // salto direto (sem estar no estágio 1): custo ×1,5 → 9 aura
    const e2 = batalha([ficha('h', { nos: [f2] })], [def('x')]).e;
    const aura0 = c(e2, 'h').aura;
    const ev2 = agir(e2, usar('h', f2));
    expect(c(e2, 'h').forma?.no).toBe(f2);
    expect(aura0 - c(e2, 'h').aura).toBe(9);
    expect(evs(ev2, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'aura', delta: -9 });
  });
  it('cadeias separadas: trocar para forma de outra cadeia cobra o `fim` da atual', () => {
    const e = batalha([ficha('h', { nos: [f1, g1] })], [def('x')]).e;
    agir(e, usar('h', f1));
    const hp0 = c(e, 'h').hp;
    const ev = agir(e, usar('h', g1));
    expect(c(e, 'h').forma?.no).toBe(g1);
    expect(evs(ev, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'hp', delta: -40 });
    expect(c(e, 'h').hp).toBe(hp0 - 40);
  });
});

describe('R2.7 — telégrafo rico', () => {
  const [corte, mental, cert, limite] = tecs(
    { id: 'r2-corte', nome: 'Corte', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, grau: 2, anim: { familia: 'corte' } },
    { id: 'r2-mental', nome: 'Choque Mental', tipo: 'mental', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 20 },
    { id: 'r2-cert', nome: 'Tiro Certo', tipo: 'ataque', elemento: 'fis', attr: 'DES', alvo: 'inimigo', poder: 20, efeitos: [{ t: 'certeiro' }], anim: { familia: 'tiro' } },
    { id: 'r2-limite', nome: 'Ápice', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 40, limite: true },
  );
  const cena = (nos: string[]): EstadoBatalha => batalha([ficha('h', { nos })], [def('x')]).e;
  it('grau (Atacar=1), apice (limite/cutscene) e `golpes[].defesa` por família', () => {
    const e = cena([corte, mental, cert, limite]);
    vez(e, 'h');
    const t0 = motor.telegrafar(e, atacar('h', 'x-1'));
    expect(t0.grau).toBe(1);
    expect(t0.apice).toBeUndefined();
    expect(t0.golpes[0].defesa).toBe('aparar'); // Atacar usa a arma (corte → contato)
    vez(e, 'h');
    const tCorte = motor.telegrafar(e, usar('h', corte, 'x-1'));
    expect(tCorte.grau).toBe(2);
    expect(tCorte.golpes[0].defesa).toBe('aparar');
    vez(e, 'h');
    expect(motor.telegrafar(e, usar('h', mental, 'x-1')).golpes[0].defesa).toBe('esquivar');
    vez(e, 'h');
    expect(motor.telegrafar(e, usar('h', cert, 'x-1')).golpes[0].defesa).toBe('aparar'); // certeiro não esquiva
    c(e, 'h').limite = N.LIMITE_MAX;
    vez(e, 'h');
    expect(motor.telegrafar(e, usar('h', limite, 'x-1')).apice).toBe(true);
  });
  it('defesa de tipo diferente do pedido vale nenhuma', () => {
    // corte pede aparar; responder esquivar não vale nada → dano integral
    // (o alvo defende apenas se for controlado por humano → 'mestre')
    const e = cena([corte]);
    const completo = danos(agir(e, usar('h', corte, 'x-1'), [resp('x-1')])).at(-1)!;
    const e2 = cena([corte]);
    c(e2, 'x-1').controle = 'mestre';
    const errada = danos(agir(e2, usar('h', corte, 'x-1'), [resp('x-1', { defesa: [{ tipo: 'esquivar', q: 'perfeito' }] })])).at(-1)!;
    expect(errada).toBe(completo);
    const e3 = cena([corte]);
    c(e3, 'x-1').controle = 'mestre';
    const aparou = danos(agir(e3, usar('h', corte, 'x-1'), [resp('x-1', { defesa: [{ tipo: 'aparar', q: 'perfeito' }] })]));
    expect(aparou).toHaveLength(0); // aparo perfeito anula o golpe
  });
});

describe('R2.8 — qualidade do ataque', () => {
  const [golpe] = tecs({ id: 'r2-q', nome: 'Golpe', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 30 });
  it('perfeito ×1,25 / bom ×1,0 / falha ×0,8', () => {
    const semDefesa = { ...ATTRS_50, CON: 0 }; // defesa 0: o multiplicador vale sobre o dano final
    const dano = (q: 'perfeito' | 'bom' | 'falha'): number => {
      const e = batalha([ficha('h', { nos: [golpe] })], [def('x', { attrs: semDefesa })]).e;
      return danos(agir(e, usar('h', golpe, 'x-1'), [resp('h', { ataque: [q] })]))[0];
    };
    const [perf, bom, falha] = [dano('perfeito'), dano('bom'), dano('falha')];
    expect(Math.abs(perf - bom * 1.25)).toBeLessThanOrEqual(1);
    expect(Math.abs(falha - bom * 0.8)).toBeLessThanOrEqual(1);
  });
});

describe('R2.9 — Choque', () => {
  const [feixe, feixeForte, feixeAlvo] = tecs(
    { id: 'r2-feixe', nome: 'Feixe', tipo: 'ataque', elemento: 'aura', attr: 'INT', alvo: 'inimigo', poder: 60, choque: true },
    { id: 'r2-feixe-forte', nome: 'Feixe Forte', tipo: 'ataque', elemento: 'aura', attr: 'INT', alvo: 'inimigo', poder: 400, choque: true },
    { id: 'r2-feixe-alvo', nome: 'Contra-Feixe', tipo: 'ataque', elemento: 'aura', attr: 'INT', alvo: 'inimigo', poder: 20, custo: { aura: 5 }, choque: true },
  );
  it('telégrafo expõe `choque` com opções/forcado/certo', () => {
    const e = batalha([ficha('h', { nos: [feixe] })], [def('x', { patente: 'elite', nos: [feixeAlvo] }), def('y')]).e;
    vez(e, 'h');
    const t = motor.telegrafar(e, usar('h', feixe, 'x-1'));
    expect(t.choque).toMatchObject({ alvo: 'x-1', certo: true });
    expect(t.choque?.opcoes).toEqual([feixeAlvo]);
    expect(t.choque?.forcado).toBeUndefined();
    const e2 = batalha([ficha('h')], [def('x', { patente: 'chefe', nos: [feixe] })]).e;
    vez(e2, 'x-1');
    expect(motor.telegrafar(e2, usar('x-1', feixe, 'h')).choque?.forcado).toBe(true);
  });
  it('disputa: vencedor atinge com bônus da margem; técnica do perdedor é anulada', () => {
    // alvo (IA elite) choca com o melhor poder disponível — aqui bem menor → ator vence
    const e = batalha([ficha('h', { nos: [feixeForte] })], [def('x', { patente: 'elite', nos: [feixeAlvo] })]).e;
    const ev = agir(e, usar('h', feixeForte, 'x-1'), [resp('h', { forca: 0.9 })], rngSemeado(2));
    const choque = evs(ev, 'choque')[0];
    expect(choque).toMatchObject({ ator: 'h', alvo: 'x-1', noAtor: feixeForte, noAlvo: feixeAlvo, vencedor: 'h' });
    // alvo pagou a técnica de choque
    expect(evs(ev, 'recurso').some((r) => r.id === 'x-1' && r.delta < 0)).toBe(true);
    // inverso: alvo mais forte → técnica do ator anulada e ele é atingido
    const e2 = batalha([ficha('h', { nos: [feixeAlvo] })], [def('x', { patente: 'elite', nos: [feixeForte] })]).e;
    const hp0 = c(e2, 'h').hp;
    const ev2 = agir(e2, usar('h', feixeAlvo, 'x-1'), [resp('h', { forca: 0 })], rngSemeado(2));
    expect(evs(ev2, 'choque')[0]).toMatchObject({ vencedor: 'x-1' });
    expect(c(e2, 'h').hp).toBeLessThan(hp0);
    expect(c(e2, 'x-1').hp).toBe(c(e2, 'x-1').hpMax); // anulada: alvo não tomou o golpe
  });
  it('alvo só resiste (choque:\'\' ou forçado sem opção): dano ×(1−0,5·forçaAlvo)', () => {
    const e = batalha([ficha('h', { nos: [feixe] })], [def('x')]).e;
    const cheio = danos(agir(e, usar('h', feixe, 'x-1'), [resp('h', { forca: 0.5 })]))[0];
    const e2 = batalha([ficha('h', { nos: [feixe] })], [def('x')]).e;
    const ev = agir(e2, usar('h', feixe, 'x-1'), [resp('h', { forca: 0.5 }), resp('x-1', { choque: '', forca: 1 })]); // resiste no máximo
    expect(evs(ev, 'choque')[0]).toMatchObject({ vencedor: 'h' });
    expect(danos(ev)[0]).toBeLessThan(cheio);
  });
});

describe('R2.10 — def, falas e entrou/saiu', () => {
  it('combatente.def, fala de entrada (elite/chefe) e de queda; `entrou` na invocação', () => {
    const entrada = 'Vocês chegaram até o fundo.';
    const queda = 'A névoa me leva de volta.';
    const { e, eventos } = batalha([ficha('h')], [def('boss', { patente: 'elite', falas: { entrada, queda } })]);
    expect(c(e, 'boss-1').def).toBe('boss');
    expect(evs(eventos, 'fala')).toContainEqual({ t: 'fala', id: 'boss-1', texto: entrada });
    const [exec] = tecs({ id: 'r2-exec', nome: 'Exec', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 9999 });
    c(e, 'h').nos.push(exec);
    const ev = agir(e, usar('h', exec, 'boss-1'));
    expect(evs(ev, 'queda')).toContainEqual({ t: 'queda', id: 'boss-1' });
    expect(evs(ev, 'fala')).toContainEqual({ t: 'fala', id: 'boss-1', texto: queda });
    // invocação: entrou ao invocar, saiu ao ir embora
    const [inv] = tecs({ id: 'r2-inv', nome: 'Invocar', tipo: 'suporte', elemento: 'fis', alvo: 'self', efeitos: [{ t: 'invocar', id: 'kappa-de-poca' }] });
    const e2 = batalha([ficha('h', { nos: [inv] })], [def('x')]).e;
    const ev2 = agir(e2, usar('h', inv));
    expect(evs(ev2, 'entrou')).toHaveLength(1);
    expect(e2.combatentes.some((k) => k.id === evs(ev2, 'entrou')[0].id)).toBe(true);
  });
});

describe('R2.11 — bestiário yokai', () => {
  it('inimigos e técnicas yokai entram no registro (com ajuste de patente)', () => {
    const hito = motor.inimigo('hitodama');
    expect(hito).toBeTruthy();
    expect(motor.tecnica('inimigo-chama-de-alma')).toBeTruthy();
    expect(motor.inimigos().some((d) => d.id === 'shuten-doji')).toBe(true);
  });
});

describe('R2.12 — IA', () => {
  it('usa Voto uma vez quando há um utilizável; chefe puxa técnica `choque`', () => {
    const [voto, golpeFraco, feixe] = tecs(
      { id: 'r2-ia-voto', nome: 'Voto', tipo: 'voto', elemento: 'fis', alvo: 'self', voto: { mods: { atk: 20 }, restricao: { t: 'semFugir' } } },
      { id: 'r2-ia-golpe', nome: 'Golpe', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 10 },
      { id: 'r2-ia-feixe', nome: 'Feixe', tipo: 'ataque', elemento: 'aura', attr: 'INT', alvo: 'inimigo', poder: 10, choque: true },
    );
    const e = batalha([ficha('h')], [def('x', { nos: [voto, golpeFraco] })]).e;
    const cmd = motor.decidirIA(e, 'x-1', rngD100(50));
    expect(cmd).toMatchObject({ tipo: 'tecnica', no: voto });
    c(e, 'x-1').votos = [voto];
    const cmd2 = motor.decidirIA(e, 'x-1', rngD100(50));
    expect(cmd2.no).not.toBe(voto); // não jura de novo
    // chefe com choque: peso dobrado decide o feixe
    const e2 = batalha([ficha('h')], [def('x', { patente: 'chefe', nos: [golpeFraco, feixe] })]).e;
    const escolhas = new Set([0, 1, 2, 3].map((s) => motor.decidirIA(e2, 'x-1', rngSemeado(s)).no));
    expect(escolhas.has(feixe)).toBe(true);
  });
});

describe('R2 extras — domínio menor e naForma em estágio posterior', () => {
  it('Domínio Simples disputa um Domínio verdadeiro com −30 e pode vencer', () => {
    const [menor, real] = tecs(
      { id: 'r2-dom-menor', nome: 'Domínio Simples', tipo: 'suporte', elemento: 'oculto', alvo: 'self', dominio: { turnos: 3, aliados: { def: 25 } } },
      { id: 'r2-dom-real', nome: 'Domínio Real', tipo: 'dominio', elemento: 'oculto', alvo: 'self', dominio: { turnos: 5 } },
    );
    // dono do Domínio verdadeiro com stats mínimos: a penalidade não impede a vitória
    const fracote = { ...ATTRS_50, INT: 0, SAB: 0 };
    const e = batalha([ficha('h', { nos: [menor] })], [def('x', { attrs: fracote, auraMax: 0, nos: [real] })]).e;
    agir(e, usar('x-1', real));
    expect(e.dominio?.no).toBe(real);
    const ev = agir(e, usar('h', menor), [], rngD100(50));
    expect(e.dominio?.no).toBe(menor); // venceu a disputa: Domínio verdadeiro encerra e o campo menor entra
    expect(evs(ev, 'dominio')).toContainEqual({ t: 'dominio', dono: 'h', no: menor, ativo: true });
  });
  it('`naForma` num estágio intermediário vale em estágio posterior da mesma cadeia', () => {
    const [f1, f2, f3, golpe] = tecs(
      { id: 'r2-nf1', nome: 'Estágio 1', tipo: 'forma', elemento: 'fis', alvo: 'self', forma: { turnos: 9, mods: {}, estagio: 1 } },
      { id: 'r2-nf2', nome: 'Estágio 2', tipo: 'forma', elemento: 'fis', alvo: 'self', rel: 'evolucao', requer: ['r2-nf1'], forma: { turnos: 9, mods: {}, estagio: 2 } },
      { id: 'r2-nf3', nome: 'Estágio 3', tipo: 'forma', elemento: 'fis', alvo: 'self', rel: 'evolucao', requer: ['r2-nf2'], forma: { turnos: 9, mods: {}, estagio: 3 } },
      { id: 'r2-nf-golpe', nome: 'Descarga', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 10, naForma: 'r2-nf1' },
    );
    const e = batalha([ficha('h', { nos: [f1, f2, f3, golpe] })], [def('x')]).e;
    c(e, 'h').forma = { no: f3, turnos: 9 }; // já no estágio 3: o requisito naForma=f1 continua satisfeito
    agir(e, usar('h', golpe, 'x-1')); // não lança "Requer a forma"
  });
});
