// Lutas completas com IA dos dois lados: o estado nunca fica inválido e a ordem dos eventos é a da tela.
import { describe, expect, it } from 'vitest';
import type { Ficha, Qualidade, RespostaTiming } from '../shared/tipos';
import { motor, registrarTecnicas } from './index';
import { KIT_TESTE } from './kitTeste';
import { rngSemeado } from './rng';
import { ficha } from './testes.util';

for (const kit of Object.values(KIT_TESTE)) registrarTecnicas(kit);
const grupo = (): Ficha[] => Object.entries(KIT_TESTE).map(([id, kit]) => ficha(id, { nos: kit.map((n) => n.id) }));

describe('lutas completas', () => {
  it('60 lutas contra o bestiário: recursos dentro dos limites, fila coerente, sempre terminam', () => {
    const lista = motor.inimigos();
    const fins = new Set<string>();
    for (let s = 0; s < 60; s++) {
      const rng = rngSemeado(s + 1);
      const inimigos = Array.from({ length: 1 + (s % 4) }, (_, i) => lista[(s + i * 3) % lista.length]);
      const { estado: e, eventos } = motor.criarBatalha({ id: `r${s}`, herois: grupo(), inimigos, cenario: 't', vantagem: s % 3 === 0 ? 'herois' : undefined }, rng);
      expect(eventos[0].t).toBe('inicio');
      let n = 0;
      while (!e.fim && n++ < 600) {
        const cmd = motor.decidirIA(e, e.daVez!, rng);
        const tel = motor.telegrafar(e, cmd);
        const q = (): Qualidade => (rng() < 0.3 ? 'perfeito' : rng() < 0.5 ? 'bom' : 'falha');
        const respostas: RespostaTiming[] = tel.esperaDe.map((id) => ({
          seq: n, combatente: id, ataque: tel.golpes.map(q),
          defesa: tel.golpes.filter((g) => g.alvo === id).map(() => ({ tipo: rng() < 0.5 ? 'aparar' as const : 'esquivar' as const, q: q() })),
        }));
        const ev = motor.resolver(e, cmd, respostas, rng);
        expect(ev[0]).toMatchObject({ t: 'acao', ator: cmd.ator });
        const ultimo = ev.at(-1)!;
        if (e.fim) expect(ultimo).toMatchObject({ t: 'fim', resultado: e.fim });
        else {
          expect(ultimo).toMatchObject({ t: 'turno', id: e.daVez });
          expect(ev.at(-2)!.t).toBe('fila');
          expect(motor.previsaoFila(e, 6)[0]).toBe(e.daVez);
          expect(e.combatentes.find((k) => k.id === e.daVez)!.vivo).toBe(true);
        }
        for (const k of e.combatentes) {
          const ok = Number.isInteger(k.hp) && k.hp >= 0 && k.hp <= k.hpMax && k.aura >= 0 && k.aura <= k.auraMax && k.san >= 0 && k.san <= k.sanMax
            && k.limite >= 0 && k.limite <= 100 && Number.isFinite(k.espera) && k.vivo === k.hp > 0 && k.escudo >= 0;
          if (!ok) throw new Error(`estado inválido na luta ${s}: ${JSON.stringify(k)}`);
        }
      }
      expect(e.fim).toBeDefined();
      expect(e.daVez).toBeNull();
      fins.add(e.fim!);
      expect(() => JSON.parse(JSON.stringify(e))).not.toThrow();
    }
    expect(fins.has('vitoria')).toBe(true);
    expect(fins.has('derrota')).toBe(true);
  });
  it('o estado sobrevive a JSON (rede) no meio da luta', () => {
    const rng = rngSemeado(42);
    let { estado: e } = motor.criarBatalha({ id: 'j', herois: grupo(), inimigos: [motor.inimigo('oni-menor')!, motor.inimigo('acolito')!], cenario: 't' }, rng);
    let n = 0;
    while (!e.fim && n++ < 600) {
      e = JSON.parse(JSON.stringify(e));
      motor.resolver(e, motor.decidirIA(e, e.daVez!, rng), [], rng);
    }
    expect(e.fim).toBeDefined();
  });
});
