// Convenções acordadas com os autores do grafo (docs/tarefas/regras-ajustes.md): um teste por item,
// mais a varredura de todos os nós do grafo real descrita no fim do documento.
import { describe, expect, it } from 'vitest';
import type { EstadoBatalha, NoGrafo } from '../shared/tipos';
import { grafo } from '../grafo';
import { motor } from './index';
import { N } from './numeros';
import { rngD100, rngSemeado } from './rng';
import { agir, atacar, ATTRS_50, batalha, c, danos, def, evs, ficha, tecs, usar, vez } from './testes.util';

const passar = (e: EstadoBatalha, id: string) => agir(e, { ator: id, tipo: 'passar' });
const tem = (e: EstadoBatalha, id: string, cond: string) => c(e, id).conds.some((q) => q.cond === cond);

describe('ajustes de regras (regras-ajustes.md)', () => {
  it('1. mods são percentuais: `def` reduz o dano recebido em % (teto ±75)', () => {
    const def50 = tecs({ id: 'aj-def50', nome: 'Def+50%', tipo: 'passiva', elemento: 'fis', passiva: { mods: { def: 50 } } })[0];
    const golpe = tecs({ id: 'aj-golpe-def', nome: 'Golpe', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 30 })[0];
    const sem = batalha([ficha('h')], [def('x', { nos: [golpe] })]).e;
    const com = batalha([ficha('h', { nos: [def50] })], [def('x', { nos: [golpe] })]).e;
    const dSem = danos(agir(sem, usar('x-1', golpe, 'h')))[0];
    const dCom = danos(agir(com, usar('x-1', golpe, 'h')))[0];
    expect(dCom).toBeLessThan(dSem);
    expect(Math.abs(dCom - dSem * 0.5)).toBeLessThanOrEqual(1);
  });

  it('2. campo `dominio` em nó de outro tipo = domínio menor (mesmo mecanismo; disputa com −30 contra Domínio verdadeiro)', () => {
    const [menor, real] = tecs(
      { id: 'aj-dom-menor', nome: 'Domínio Menor', tipo: 'suporte', elemento: 'oculto', alvo: 'self', dominio: { turnos: 3, aliados: { def: 25 } } },
      { id: 'aj-dom-real', nome: 'Domínio Real', tipo: 'dominio', elemento: 'oculto', alvo: 'self', dominio: { turnos: 5 } },
    );
    const e = batalha([ficha('h', { nos: [menor] })], [def('x', { nos: [real] })]).e;
    // ativa o campo como um Domínio
    const ev = agir(e, usar('h', menor));
    expect(e.dominio?.no).toBe(menor);
    expect(evs(ev, 'dominio')).toContainEqual({ t: 'dominio', dono: 'h', no: menor, ativo: true });
    // é substituído por qualquer campo novo, sem disputa
    agir(e, usar('x-1', real));
    expect(e.dominio?.no).toBe(real);
    expect(e.dominio?.dono).toBe('x-1');
    // e a disputa contra um Domínio verdadeiro leva −30 na rolagem (com stats iguais e dado empatado, perde)
    const ev2 = agir(e, usar('h', menor));
    expect(e.dominio?.no).toBe(real);
    expect(evs(ev2, 'dominio')).toContainEqual({ t: 'dominio', dono: 'h', no: menor, ativo: false });
  });

  it('3. efeitos sem `em`: alvo da técnica / usuário em fim de forma e gatilhos próprios / oponente em gatilhos / inimigos do dono no pulso', () => {
    // fim de forma: `perder` drena o usuário
    const forma = tecs({ id: 'aj-forma-perder', nome: 'Forma', tipo: 'forma', elemento: 'fis', alvo: 'self', forma: { turnos: 1, mods: {}, fim: [{ t: 'perder', rec: 'aura', v: 5 }] } })[0];
    const e1 = batalha([ficha('h', { nos: [forma] })], [def('x')]).e;
    const aura0 = c(e1, 'h').aura;
    agir(e1, usar('h', forma));
    const ev1 = passar(e1, 'h');
    expect(evs(ev1, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'aura', delta: -5 });
    expect(c(e1, 'h').aura).toBe(aura0 - 5);
    // gatilho defensivo (ferido): efeito sem `em` atinge quem atacou
    const pele = tecs({ id: 'aj-pele', nome: 'Pele', tipo: 'passiva', elemento: 'fis', passiva: { gatilho: { em: 'ferido', efeitos: [{ t: 'cond', cond: 'queimadura', turnos: 2 }] } } })[0];
    const e2 = batalha([ficha('h', { nos: [pele] })], [def('x')]).e;
    agir(e2, atacar('x-1', 'h'));
    expect(tem(e2, 'x-1', 'queimadura')).toBe(true);
    // gatilho próprio (hpBaixo): efeito sem `em` cai no usuário
    const coracao = tecs({ id: 'aj-coracao', nome: 'Coração', tipo: 'passiva', elemento: 'fis', passiva: { gatilho: { em: 'hpBaixo', efeitos: [{ t: 'perder', rec: 'aura', v: 5 }] } } })[0];
    const e3 = batalha([ficha('h', { nos: [coracao] })], [def('x', { arma: { nome: 'garra', cat: 'corte', poder: 5 } })]).e;
    c(e3, 'h').hp = 30; // já abaixo de 30% de 105
    const ev3 = agir(e3, atacar('x-1', 'h'));
    expect(evs(ev3, 'recurso')).toContainEqual({ t: 'recurso', id: 'h', rec: 'aura', delta: -5 });
    expect(evs(ev3, 'recurso').some((r) => r.id === 'x-1')).toBe(false);
    // gatilho próprio (aliadoCai): efeito sem `em` cai no usuário, não no aliado caído
    const luto = tecs({ id: 'aj-luto', nome: 'Luto', tipo: 'passiva', elemento: 'fis', passiva: { gatilho: { em: 'aliadoCai', efeitos: [{ t: 'cond', cond: 'atkUp', turnos: 2 }] } } })[0];
    const e4 = batalha([ficha('h', { nos: [luto] }), ficha('amigo')], [def('x')]).e;
    c(e4, 'amigo').hp = 1;
    agir(e4, atacar('x-1', 'amigo'));
    expect(c(e4, 'amigo').vivo).toBe(false);
    expect(tem(e4, 'h', 'atkUp')).toBe(true);
    // pulso de domínio sem `em`: cada inimigo do dono
    const dom = tecs({ id: 'aj-dom-pulso', nome: 'Domínio', tipo: 'dominio', elemento: 'oculto', alvo: 'self', dominio: { turnos: 5, pulso: [{ t: 'cond', cond: 'queimadura', turnos: 1 }] } })[0];
    const e5 = batalha([ficha('h', { nos: [dom] })], [def('x'), def('x')]).e;
    agir(e5, usar('h', dom));
    passar(e5, 'h'); // o pulso corre a partir do turno seguinte ao da ativação
    expect(tem(e5, 'x-1', 'queimadura')).toBe(true);
    expect(tem(e5, 'x-2', 'queimadura')).toBe(true);
  });

  it('4. purificar remove todas as condições negativas, inclusive `doenca`', () => {
    const [suja, limpa] = tecs(
      { id: 'aj-suja', nome: 'Sujar', tipo: 'suporte', elemento: 'hiruko', alvo: 'self', efeitos: [{ t: 'acumular', cond: 'doenca', n: 10, em: 'self' }] },
      { id: 'aj-limpa', nome: 'Limpar', tipo: 'suporte', elemento: 'amaterasu', alvo: 'self', efeitos: [{ t: 'purificar', em: 'self' }] },
    );
    const e = batalha([ficha('h', { nos: [suja, limpa] })], [def('x')]).e;
    agir(e, usar('h', suja));
    expect(tem(e, 'h', 'doenca')).toBe(true);
    agir(e, usar('h', limpa));
    expect(tem(e, 'h', 'doenca')).toBe(false);
  });

  it('5. `passiva.amplia` soma poder, golpes e custo de aura (e anexa efeitos)', () => {
    const [atk5, amp] = tecs(
      { id: 'aj-atk5', nome: 'Atk', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 20, golpes: 1, custo: { aura: 5 } },
      { id: 'aj-amp', nome: 'Maestria', tipo: 'passiva', elemento: 'fis', passiva: { amplia: { no: 'aj-atk5', poder: 10, golpes: 1, aura: -2, efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 2 }] } } },
    );
    const e = batalha([ficha('h', { nos: [atk5, amp] })], [def('x')]).e;
    const ev = agir(e, usar('h', atk5, 'x-1'));
    expect(evs(ev, 'dano')).toHaveLength(2); // 1 golpe + 1 da maestria
    expect(c(e, 'h').aura).toBe(35 - 3); // custo 5 − 2
    expect(tem(e, 'x-1', 'sangramento')).toBe(true); // efeito anexado
  });

  it('6. `guardar`/`reviver` com alvo `aliados` cobrem todos os aliados', () => {
    const muralha = tecs({ id: 'aj-muralha', nome: 'Muralha', tipo: 'suporte', elemento: 'atlas', alvo: 'aliados', efeitos: [{ t: 'guardar', turnos: 2 }] })[0];
    const e = batalha([ficha('h', { nos: [muralha] }), ficha('a'), ficha('b')], [def('x'), def('x')]).e;
    agir(e, usar('h', muralha));
    const evA = agir(e, atacar('x-1', 'a'));
    const evB = agir(e, atacar('x-2', 'b'));
    expect(evs(evA, 'dano')[0]?.alvo).toBe('h'); // redirecionado ao guardião
    expect(evs(evB, 'dano')[0]?.alvo).toBe('h');
    const ressurreicao = tecs({ id: 'aj-ress', nome: 'Ressurreição', tipo: 'cura', elemento: 'amaterasu', alvo: 'aliados', efeitos: [{ t: 'reviver', pct: 30 }] })[0];
    const e2 = batalha([ficha('h', { nos: [ressurreicao] }), ficha('a'), ficha('b')], [def('x')]).e;
    for (const id of ['a', 'b']) { c(e2, id).vivo = false; c(e2, id).hp = 0; }
    const ev = agir(e2, usar('h', ressurreicao));
    expect(evs(ev, 'reviveu').map((r) => r.id).sort()).toEqual(['a', 'b']);
    expect(c(e2, 'a').vivo && c(e2, 'b').vivo).toBe(true);
  });

  it('7. `golpeFatal`: sobrevive a 1 PV uma vez por batalha e dispara os efeitos no usuário', () => {
    const ultimo = tecs({ id: 'aj-ultimo', nome: 'Último Suspiro', tipo: 'passiva', elemento: 'fis', passiva: { gatilho: { em: 'golpeFatal', efeitos: [{ t: 'cond', cond: 'atkUp', turnos: 2 }] } } })[0];
    const e = batalha([ficha('h', { nos: [ultimo] })], [def('x', { arma: { nome: 'garra', cat: 'corte', poder: 50 } })]).e;
    c(e, 'h').hp = 5;
    agir(e, atacar('x-1', 'h'));
    expect(c(e, 'h').vivo).toBe(true);
    expect(c(e, 'h').hp).toBe(1);
    expect(tem(e, 'h', 'atkUp')).toBe(true);
    c(e, 'h').hp = 5;
    const ev2 = agir(e, atacar('x-1', 'h'));
    expect(c(e, 'h').vivo).toBe(false);
    expect(evs(ev2, 'queda')).toHaveLength(1);
  });

  it('8. `naForma` aceita a forma indicada ou uma evolução dela (`rel: evolucao`)', () => {
    const [f1, f2, golpe] = tecs(
      { id: 'aj-f1', nome: 'Forma Base', tipo: 'forma', elemento: 'fis', alvo: 'self', forma: { turnos: 5, mods: { atk: 10 } } },
      { id: 'aj-f2', nome: 'Forma Evoluída', tipo: 'forma', elemento: 'fis', alvo: 'self', rel: 'evolucao', requer: ['aj-f1'], forma: { turnos: 5, mods: { atk: 30 } } },
      { id: 'aj-g', nome: 'Golpe', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 15, naForma: 'aj-f1' },
    );
    const e = batalha([ficha('h', { nos: [f1, f2, golpe] })], [def('x')]).e;
    expect(motor.opcoes(e, 'h').find((o) => o.no === golpe)?.usavel).toBe(false);
    agir(e, usar('h', f2)); // evolução de aj-f1 vale como aj-f1
    expect(motor.opcoes(e, 'h').find((o) => o.no === golpe)?.usavel).toBe(true);
    const ev = agir(e, usar('h', golpe, 'x-1'));
    expect(evs(ev, 'dano').length).toBeGreaterThan(0);
  });

  it('9. multi-golpe: `poder` é o total dividido igualmente entre os golpes', () => {
    const [g1, g3] = tecs(
      { id: 'aj-g1', nome: 'G1', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 30, golpes: 1 },
      { id: 'aj-g3', nome: 'G3', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 30, golpes: 3 },
    );
    const e1 = batalha([ficha('h', { nos: [g1] })], [def('x')]).e;
    const e3 = batalha([ficha('h', { nos: [g3] })], [def('x')]).e;
    const d1 = danos(agir(e1, usar('h', g1, 'x-1')))[0];
    const d3 = danos(agir(e3, usar('h', g3, 'x-1')));
    expect(d3).toHaveLength(3);
    for (const d of d3) expect(Math.abs(d - d1 / 3)).toBeLessThanOrEqual(1);
  });

  it('10. `invocar`: id desconhecido é ignorado sem erro; uma por invocador; dura 3 turnos do invocador e emite `fila`', () => {
    const [inv, invRuim] = tecs(
      { id: 'aj-inv', nome: 'Invocar', tipo: 'suporte', elemento: 'susanoo', alvo: 'self', efeitos: [{ t: 'invocar', id: 'kappa-de-poca' }] },
      { id: 'aj-inv-x', nome: 'Invocar X', tipo: 'suporte', elemento: 'susanoo', alvo: 'self', efeitos: [{ t: 'invocar', id: 'nao-existe' }] },
    );
    const e = batalha([ficha('h', { nos: [inv, invRuim] })], [def('x')]).e;
    const n0 = e.combatentes.length;
    agir(e, usar('h', invRuim)); // não bloqueia nem lança erro
    expect(e.combatentes).toHaveLength(n0);
    const ev = agir(e, usar('h', inv));
    const inv1 = e.combatentes.find((k) => k.id.startsWith('kappa-de-poca-inv'));
    expect(inv1).toBeTruthy();
    expect(inv1?.lado).toBe('herois');
    expect(evs(ev, 'fila').length).toBeGreaterThan(0);
    const op = motor.opcoes(e, 'h').find((o) => o.no === inv);
    expect(op?.usavel).toBe(false);
    expect(op?.motivo).toContain('Invocação');
    passar(e, 'h');
    passar(e, 'h');
    expect(e.combatentes.some((k) => k.id === inv1!.id)).toBe(true); // 2 dos 3 turnos do invocador
    passar(e, 'h');
    expect(e.combatentes.some((k) => k.id === inv1!.id)).toBe(false); // 3º turno: vai embora
  });

  it('11. `esperaDe` deriva de `controle`: inimigos do mestre fazem timing de ataque; ação sem golpe não espera ninguém', () => {
    const e = batalha([ficha('h')], [def('x')]).e;
    let tel = motor.telegrafar(e, atacar('x-1', 'h'));
    expect(tel.esperaDe).toEqual(['h']); // IA não faz timing de ataque
    c(e, 'x-1').controle = 'mestre';
    tel = motor.telegrafar(e, atacar('x-1', 'h'));
    expect(tel.esperaDe).toContain('x-1'); // mestre faz timing de ataque
    expect(tel.esperaDe).toContain('h');
    tel = motor.telegrafar(e, { ator: 'x-1', tipo: 'defender' });
    expect(tel.esperaDe).toHaveLength(0);
  });

  it('12. `fim.xp` é o total de XP dos inimigos caídos — valor que cada herói recebe', () => {
    const e = batalha([ficha('h'), ficha('a')], [def('x', { xp: 5 }), def('x', { xp: 7 })]).e;
    c(e, 'x-1').hp = 1;
    c(e, 'x-2').hp = 1;
    agir(e, atacar('h', 'x-1'));
    const ev = agir(e, atacar('h', 'x-2'));
    expect(evs(ev, 'fim')[0]).toMatchObject({ resultado: 'vitoria', xp: 12 });
  });

  it('13. técnicas `atual` abaixo da faixa de poder do grau são intencionais e resolvem normalmente', () => {
    const candidatas = grafo.nos.filter((no) => no.atual && no.tipo !== 'passiva' && (no.poder ?? 0) > 0);
    expect(candidatas.length).toBeGreaterThan(0);
    const no = candidatas[0];
    const e = batalha([ficha('h', { nos: [no.id] })], [def('boneco', { hpMax: 99999, quebraMax: 9999 })]).e;
    const cmd = usar('h', no.id, no.alvo === 'inimigo' ? 'boneco-1' : undefined);
    expect(() => { vez(e, 'h'); motor.telegrafar(e, cmd); motor.resolver(e, cmd, [], rngD100(50)); }).not.toThrow();
  });

  it('extra: o telégrafo marca `simultaneo`/`aparavel`/`esquivavel` com as mesmas regras da defesa', () => {
    // área com 2 golpes: hits de mesmo `i` em alvos diferentes caem juntos
    const area = tecs({ id: 'aj-area', nome: 'Área', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigos', poder: 10, golpes: 2 })[0];
    const e1 = batalha([ficha('h', { nos: [area] })], [def('x'), def('x')]).e;
    vez(e1, 'h');
    const tel1 = motor.telegrafar(e1, usar('h', area));
    expect(tel1.golpes).toHaveLength(4);
    expect(tel1.golpes.map((g) => g.simultaneo ?? false)).toEqual([false, true, false, true]);
    // mental não pode ser aparado
    const mental = tecs({ id: 'aj-mental', nome: 'Mental', tipo: 'mental', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 10 })[0];
    const e2 = batalha([ficha('h', { nos: [mental] })], [def('x')]).e;
    vez(e2, 'h');
    expect(motor.telegrafar(e2, usar('h', mental, 'x-1')).golpes[0].aparavel).toBe(false);
    // certeiro não esquiva
    const certeiro = tecs({ id: 'aj-cert', nome: 'Certeiro', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 10, efeitos: [{ t: 'certeiro' }] })[0];
    const e3 = batalha([ficha('h', { nos: [certeiro] })], [def('x')]).e;
    vez(e3, 'h');
    expect(motor.telegrafar(e3, usar('h', certeiro, 'x-1')).golpes[0].esquivavel).toBe(false);
    // alvo enraizado não esquiva (mesmo num ataque comum)
    const e4 = batalha([ficha('h')], [def('x')]).e;
    c(e4, 'x-1').conds = [{ cond: 'enraizado', turnos: 2 }];
    vez(e4, 'h');
    const tel4 = motor.telegrafar(e4, atacar('h', 'x-1'));
    expect(tel4.golpes[0].esquivavel).toBe(false);
    expect(tel4.golpes[0].aparavel).toBeUndefined();
  });
});

// ---------- varredura de todos os nós do grafo real (fim de regras-ajustes.md) ----------
describe('varredura do grafo real', () => {
  const boneco = () => def('boneco', { hpMax: 99999, quebraMax: 9999, arma: { nome: 'pena', cat: 'corte', poder: 1 }, attrs: { ...ATTRS_50, FOR: 5 } });

  /** h conhece só o nó testado; 'vivo'/'vivo2' conhecem tudo (cobre pares `dupla` e `tripla`, que exigem aliados distintos); 'morto' começa caído (alvo de `reviver`). */
  function cenaPara(no: NoGrafo): EstadoBatalha {
    const todos = grafo.nos.map((n) => n.id);
    const e = batalha(
      [ficha('h', { nos: [no.id] }), ficha('vivo', { nos: todos }), ficha('vivo2', { nos: todos }), ficha('morto')],
      [boneco()],
      rngSemeado(3),
    ).e;
    const m = c(e, 'morto');
    m.vivo = false;
    m.hp = 0;
    const h = c(e, 'h');
    h.hp = h.hpMax;
    h.aura = h.auraMax;
    h.san = h.sanMax;
    if (no.naForma) h.forma = { no: no.naForma, turnos: 9 };
    if (no.limite) h.limite = N.LIMITE_MAX;
    return e;
  }
  const alvoPara = (no: NoGrafo): string | undefined => {
    if (no.alvo === 'inimigo') return 'boneco-1';
    if (no.alvo === 'aliado') return no.efeitos?.some((f) => f.t === 'reviver') ? 'morto' : 'vivo';
    return undefined;
  };

  it('nós não-passivos: telegrafam e resolvem sem erro e o estado continua válido', () => {
    const quebrados: string[] = [];
    for (const no of grafo.nos.filter((n) => n.tipo !== 'passiva')) {
      try {
        const e = cenaPara(no);
        const cmd = usar('h', no.id, alvoPara(no));
        vez(e, 'h');
        motor.telegrafar(e, cmd);
        motor.resolver(e, cmd, [], rngD100(50));
        for (const k of e.combatentes) {
          if (![k.hp, k.hpMax, k.aura, k.san, k.limite, k.espera].every(Number.isFinite)) throw new Error(`valor não-finito em '${k.id}'`);
          if (k.hp < 0 || k.hp > k.hpMax) throw new Error(`hp fora de 0..hpMax em '${k.id}': ${k.hp}/${k.hpMax}`);
        }
      } catch (err) {
        quebrados.push(`${no.id}: ${(err as Error).message}`);
      }
    }
    expect(quebrados).toEqual([]);
  }, 20000);

  it('passivas: aplicadas a um combatente numa batalha de 3 rodadas sem erro', () => {
    const quebrados: string[] = [];
    for (const no of grafo.nos.filter((n) => n.tipo === 'passiva')) {
      try {
        const e = batalha([ficha('h', { nos: [no.id] })], [boneco()], rngSemeado(7)).e;
        let acoes = 0;
        while (!e.fim && e.rodada <= 3 && acoes < 400) {
          const ator = e.combatentes.find((k) => k.id === e.daVez);
          if (!ator) break;
          const cmd = motor.decidirIA(e, ator.id, rngSemeado(acoes + 1));
          motor.telegrafar(e, cmd);
          motor.resolver(e, cmd, [], rngD100(50));
          acoes++;
        }
        if (acoes === 0) throw new Error('batalha não rodou');
      } catch (err) {
        quebrados.push(`${no.id}: ${(err as Error).message}`);
      }
    }
    expect(quebrados).toEqual([]);
  }, 20000);
});
