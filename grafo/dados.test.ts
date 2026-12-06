// Valida os dados reais dos 12 setores. Falha listando todos os erros.
import { describe, expect, it } from 'vitest';
import { NOS, grafo, validarGrafo } from './index';
import { DIST_MIN } from './montar';

describe('dados do grafo', () => {
  it('validarGrafo(NOS) não acha erros', () => {
    const erros = validarGrafo(NOS);
    expect(erros, `\n${erros.length} erro(s) nos dados do grafo:\n${erros.join('\n')}\n`).toEqual([]);
  });

  it('todo nó tem posição e a distância mínima vale nos dados reais', () => {
    const ps = Object.values(grafo.pos);
    expect(ps).toHaveLength(Object.keys(grafo.porId).length);
    let menor = Infinity;
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      menor = Math.min(menor, Math.hypot(ps[i]!.x - ps[j]!.x, ps[i]!.y - ps[j]!.y));
    }
    expect(menor).toBeGreaterThanOrEqual(DIST_MIN);
  });
});
