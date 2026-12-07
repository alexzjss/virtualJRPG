// Animação procedural do plano (squash/stretch, inclinação, deslize) — reserva para quando a pose
// pedida não tem quadros desenhados no manifesto. É o que mantém os PNGs legados (só frente/costas) vivos.
import { curvas, lerp, limitar, TEMPO_QUEDA } from '../comum';
import type { AnimNome } from '../../nucleo/contratos';

export interface Quadro {
  /** deslocamento no referencial do personagem (m para 1,7 m): x = esquerda dele, y = cima, z = frente */
  x: number; y: number; z: number;
  /** inclinação (rad) na direção da frente dele e na direção da esquerda dele */
  inclina: number; inclinaLado: number;
  /** balanço absoluto (rad) */
  balanco: number;
  /** deitar (rad): 0 de pé, ~1,45 deitado */
  deita: number;
  sx: number; sy: number;
}
export const novoQuadro = (): Quadro => ({ x: 0, y: 0, z: 0, inclina: 0, inclinaLado: 0, balanco: 0, deita: 0, sx: 1, sy: 1 });
export const CHAVES_QUADRO: (keyof Quadro)[] = ['x', 'y', 'z', 'inclina', 'inclinaLado', 'balanco', 'deita', 'sx', 'sy'];

const trecho = (f: number, a: number, b: number) => limitar((f - a) / (b - a), 0, 1);
const { sai, estalo, suave, volta, entra } = curvas;

/** Amostra a pose procedural de `anim` em (t, fase f) dentro de `q`. */
export function amostrar(anim: AnimNome, t: number, f: number, variante: number, q: Quadro): void {
  q.x = 0; q.y = 0; q.z = 0; q.inclina = 0; q.inclinaLado = 0; q.balanco = 0; q.deita = 0; q.sx = 1; q.sy = 1;
  const estica = (k: number) => { q.sy = 1 + k; q.sx = 1 - k * 0.7; };
  switch (anim) {
    case 'parado':
      estica(0.018 * Math.sin(t * 2.2));
      break;
    case 'guarda':
      estica(-0.03 + 0.022 * Math.sin(t * 6.2));
      q.inclina = 0.05;
      break;
    case 'andar': {
      const p = t * 6.6;
      q.y = Math.abs(Math.sin(p)) * 0.045;
      q.balanco = 0.05 * Math.sin(p);
      q.inclina = 0.05;
      estica(0.02 * Math.cos(p * 2));
      break;
    }
    case 'correr': {
      const p = t * 11.5;
      q.y = Math.abs(Math.sin(p)) * 0.09;
      q.balanco = 0.06 * Math.sin(p);
      q.inclina = 0.2;
      estica(0.035 * Math.cos(p * 2));
      break;
    }
    case 'ataque': {
      const a = sai(trecho(f, 0, 0.3));
      const g = estalo(trecho(f, 0.3, 0.4));
      const passa = sai(trecho(f, 0.4, 0.47)) * (1 - trecho(f, 0.47, 0.66));
      const v = suave(trecho(f, 0.66, 1));
      q.z = lerp(lerp(-0.16 * a, 0.5, g) + 0.07 * passa, 0, v);
      q.inclina = lerp(lerp(-0.2 * a, 0.3, g) + 0.05 * passa, 0, v);
      const k = lerp(lerp(0.07 * a, -0.1, g), 0, v);
      q.sy = 1 + k; q.sx = 1 - k * 1.6;
      if (variante % 2 === 1) q.y = 0.12 * Math.sin(Math.PI * trecho(f, 0.28, 0.5));
      break;
    }
    case 'investida': {
      const a = sai(trecho(f, 0, 0.2));
      const g = estalo(trecho(f, 0.2, 0.34));
      const v = suave(trecho(f, 0.62, 1));
      q.z = lerp(lerp(-0.16 * a, 0.95, g) + 0.12 * trecho(f, 0.34, 0.62), 0, v);
      q.inclina = lerp(lerp(-0.14 * a, 0.42, g), 0, v);
      const k = lerp(lerp(-0.1 * a, -0.08, g), 0, v);
      q.sy = 1 + k; q.sx = 1 - k * 1.8;
      q.y = 0.05 * Math.sin(Math.PI * trecho(f, 0.2, 0.62));
      break;
    }
    case 'atingido': {
      const g = estalo(trecho(f, 0, 0.16));
      const v = suave(trecho(f, 0.5, 1));
      q.z = lerp(-0.3 * g - 0.06 * trecho(f, 0.16, 0.5), 0, v);
      q.inclina = lerp(-0.3 * g, 0, v);
      q.x = f < 0.5 ? 0.035 * Math.sin(t * 70) : 0;
      estica(lerp(-0.06 * g, 0, v));
      break;
    }
    case 'aparar': {
      const g = estalo(trecho(f, 0, 0.14));
      const imp = estalo(trecho(f, 0.14, 0.26));
      const v = suave(trecho(f, 0.7, 1));
      q.z = lerp(-0.04 * g - 0.16 * imp * (1 - 0.6 * suave(trecho(f, 0.26, 0.7))), 0, v);
      q.inclina = lerp(0.1 * g - 0.18 * imp, 0, v);
      estica(lerp(-0.07 * g, 0, v));
      break;
    }
    case 'esquivar': {
      const lado = variante % 2 === 1 ? 1 : -1;
      const a = sai(trecho(f, 0, 0.12));
      const g = estalo(trecho(f, 0.12, 0.34));
      const v = suave(trecho(f, 0.68, 1));
      q.x = lerp(lado * 0.9 * g, 0, v);
      q.z = lerp(-0.15 * g, 0, v);
      q.inclinaLado = lerp(0.32 * lado * g, 0, v);
      const k = lerp(lerp(-0.1 * a, -0.06, g), 0, v);
      q.sy = 1 + k; q.sx = 1 - k * 2;
      break;
    }
    case 'conjurar': {
      const a = sai(trecho(f, 0, 0.24));
      const g = volta(trecho(f, 0.24, 0.4));
      const v = suave(trecho(f, 0.8, 1));
      q.y = lerp(0.12 * g, 0, v) + (f > 0.4 && f < 0.8 ? 0.012 * Math.sin(t * 9) : 0);
      estica(lerp(lerp(-0.09 * a, 0.07, g), 0, v));
      q.x = f > 0.4 && f < 0.8 ? 0.008 * Math.sin(t * 60) : 0;
      break;
    }
    case 'caido': {
      const k = Math.min(1, t / TEMPO_QUEDA);
      const cai = entra(trecho(k, 0.25, 0.8));
      q.deita = 1.45 * cai + 0.1 * Math.sin(Math.PI * trecho(k, 0.8, 1)) * -1;
      q.z = -0.3 * sai(trecho(k, 0, 0.4));
      q.inclina = -0.3 * sai(trecho(k, 0, 0.4)) * (1 - cai);
      q.y = 0.06 * Math.sin(Math.PI * trecho(k, 0.8, 1));
      break;
    }
    case 'erguer': {
      const v = suave(trecho(f, 0.1, 0.7));
      q.deita = 1.45 * (1 - v);
      q.z = -0.3 * (1 - suave(trecho(f, 0.3, 1)));
      estica(0.06 * Math.sin(Math.PI * trecho(f, 0.62, 1)));
      break;
    }
    case 'vitoria': {
      const a = sai(trecho(f, 0, 0.12));
      const sobe = estalo(trecho(f, 0.12, 0.26));
      const desce = entra(trecho(f, 0.26, 0.4));
      q.y = 0.4 * sobe * (1 - desce) + (f > 0.52 ? 0.035 * Math.abs(Math.sin(t * 7)) : 0);
      const pouso = Math.sin(Math.PI * trecho(f, 0.38, 0.54));
      estica(lerp(-0.1 * a, 0.1, sobe) * (1 - desce) - 0.1 * pouso + (f > 0.52 ? 0.03 : 0));
      break;
    }
  }
}
