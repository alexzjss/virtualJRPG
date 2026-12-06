// Geradores de números determinísticos para o motor, os testes e a simulação.
import type { Rng } from '../shared/tipos';

/** mulberry32: mesmo `semente`, mesma sequência. */
export function rngSemeado(semente: number): Rng {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Devolve os valores dados em ordem; quando acabam, repete `resto` (padrão 0,5). */
export function rngFixo(valores: number[], resto = 0.5): Rng {
  let i = 0;
  return () => (i < valores.length ? valores[i++] : resto);
}

/** Rng que faz o d100 cair sempre em `d100` (1..100). Serve também para chances: rng()*100 < chance. */
export function rngD100(d100: number): Rng {
  return () => (d100 - 0.5) / 100;
}

/** Semente estável a partir de um texto (FNV-1a). */
export function sementeDe(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
