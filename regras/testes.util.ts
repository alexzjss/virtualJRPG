// Utilitários dos testes do motor: fichas, inimigos e técnicas sintéticas (nada depende de ids do grafo).
import type {
  Atributo, Comando, Combatente, DefInimigo, EstadoBatalha, EventoBatalha, Ficha, NoGrafo, RespostaTiming, Rng,
} from '../shared/tipos';
import { motor, registrarTecnicas } from './index';
import { noTeste } from './kitTeste';
import { rngD100, rngSemeado } from './rng';

export const ATTRS_50: Record<Atributo, number> = { FOR: 50, CON: 50, DES: 50, AGI: 50, INT: 50, SAB: 50, CAR: 50, SOR: 50 };

/** Registra técnicas de teste e devolve os ids. */
export function tecs(...nos: Parameters<typeof noTeste>[0][]): string[] {
  const prontos: NoGrafo[] = nos.map((n) => noTeste(n));
  registrarTecnicas(prontos);
  return prontos.map((n) => n.id);
}

/** Ficha com todos os atributos em 50: HP 105, Aura 35, Sanidade 35. */
export function ficha(id: string, extra: Partial<Ficha> = {}): Ficha {
  const f: Ficha = {
    id, nome: id, vinculos: [], despertares: [], attrs: { ...ATTRS_50 }, xp: 0, xpGasto: 0, nos: [],
    arma: { nome: 'espada', cat: 'corte', poder: 8 }, visual: { nome: id, cor: '#fff', forma: 'humanoide' },
    hp: 9999, aura: 9999, san: 9999, ...extra,
  };
  const d = motor.derivar(f);
  return { ...f, hp: Math.min(f.hp, d.hpMax), aura: Math.min(f.aura, d.auraMax), san: Math.min(f.san, d.sanMax) };
}

/** Inimigo com atributos 50, HP 200, Quebra 30, patente comum. */
export function def(id: string, extra: Partial<DefInimigo> = {}): DefInimigo {
  return {
    id, nome: id, patente: 'comum', elemento: 'fis', attrs: { ...ATTRS_50 }, hpMax: 200, auraMax: 50, quebraMax: 30,
    fraquezas: [], resistencias: [], nos: [], arma: { nome: 'garra', cat: 'corte', poder: 8 },
    visual: { nome: id, cor: '#f00', forma: 'besta' }, xp: 5, ...extra,
  };
}

export interface Cena { e: EstadoBatalha; eventos: EventoBatalha[] }
export function batalha(herois: Ficha[], inimigos: DefInimigo[], rng: Rng = rngSemeado(1)): Cena {
  const { estado, eventos } = motor.criarBatalha({ id: 'teste', herois, inimigos, cenario: 'teste' }, rng);
  return { e: estado, eventos };
}

export function c(e: EstadoBatalha, id: string): Combatente {
  const k = e.combatentes.find((x) => x.id === id);
  if (!k) throw new Error(`teste: combatente '${id}' não existe`);
  return k;
}

/** Dá a vez a `id` (espera 0, os outros ficam atrás na ordem em que estão). */
export function vez(e: EstadoBatalha, id: string): void {
  e.daVez = id;
  for (const k of e.combatentes) k.espera = k.id === id ? 0 : Math.max(k.espera, 1) + 50;
}

/** Dá a vez ao ator do comando e resolve. Rng padrão: d100 sempre 50 (acerto comum, chances ≥ 50% passam). */
export function agir(e: EstadoBatalha, cmd: Comando, respostas: RespostaTiming[] = [], rng: Rng = rngD100(50)): EventoBatalha[] {
  vez(e, cmd.ator);
  return motor.resolver(e, cmd, respostas, rng);
}

export function atacar(ator: string, alvo: string): Comando {
  return { ator, tipo: 'atacar', alvos: [alvo] };
}
export function usar(ator: string, no: string, alvo?: string): Comando {
  return { ator, tipo: 'tecnica', no, alvos: alvo ? [alvo] : undefined };
}

type De<T extends EventoBatalha['t']> = Extract<EventoBatalha, { t: T }>;
export function evs<T extends EventoBatalha['t']>(lista: EventoBatalha[], t: T): De<T>[] {
  return lista.filter((x): x is De<T> => x.t === t);
}
export function danos(lista: EventoBatalha[]): number[] {
  return evs(lista, 'dano').map((d) => d.v);
}
