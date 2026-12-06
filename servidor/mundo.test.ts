// Patrulha, cone de visão e perseguição dos inimigos do mapa (lógica pura).
import { describe, expect, it } from 'vitest';
import type { PosJogador, ZonaDef } from '../shared/tipos';
import { andavelGrade, CONTATO, criarVivos, passoInimigos, type Andavel } from './mundo';

const zona: ZonaDef = {
  id: 't', nome: 't', tema: 'vila', entrada: { x: 1, z: 1 }, objetos: [], inimigos: [],
  grade: ['####################', ...Array.from({ length: 12 }, () => '#..................#'), '####################'],
};
const andavel: Andavel = (x, z) => andavelGrade(zona, x, z);
const jogador = (x: number, z: number): PosJogador => ({ id: 'heroi', x, z, dir: 0, andando: false });
function rodar(vivos: ReturnType<typeof criarVivos>, jogadores: PosJogador[], segundos: number) {
  let mudou = false;
  let contatos: { inimigo: string; ficha: string }[] = [];
  for (let i = 0; i < segundos * 10; i++) {
    const r = passoInimigos(vivos, jogadores, andavel, 0.1);
    mudou ||= r.mudou;
    if (r.contatos.length) contatos = r.contatos;
  }
  return { mudou, contatos };
}

describe('mundo vivo', () => {
  it('grade: chão é pisável, parede e fora do mapa não', () => {
    expect(andavelGrade(zona, 2.5, 2.5)).toBe(true);
    expect(andavelGrade(zona, 0.2, 2.5)).toBe(false);
    expect(andavelGrade(zona, -3, 40)).toBe(false);
  });

  it('patrulha vai e volta pela rota; sem rota fica parado', () => {
    const [a, b] = criarVivos(
      [
        { id: 'a', def: 'lobo', x: 3, z: 3, patrulha: [{ x: 3, z: 3 }, { x: 6, z: 3 }] }, // origem repetida é fundida
        { id: 'b', def: 'lobo', x: 10, z: 10 },
      ],
      [],
    );
    expect(rodar([a, b], [], 1).mudou).toBe(true);
    expect(a.def.x).toBeGreaterThan(4);
    expect(a.def.z).toBe(3);
    rodar([a, b], [], 1.1);
    expect(a.def.x).toBeCloseTo(6, 0);
    rodar([a, b], [], 2.5);
    expect(a.def.x).toBeCloseTo(3, 0);
    expect(b.def).toMatchObject({ x: 10, z: 10 });
  });

  it('persegue quem entra no cone e encosta; ignora quem está às costas', () => {
    // sem rota, olha para +z
    const [v] = criarVivos([{ id: 'a', def: 'lobo', x: 5, z: 3 }], []);
    expect(rodar([v], [jogador(5, 1)], 1).mudou).toBe(false); // atrás, a 2 m
    const r = rodar([v], [jogador(5, 7)], 2); // à frente, a 4 m
    expect(v.presa).toBe('heroi');
    expect(r.contatos).toEqual([{ inimigo: 'a', ficha: 'heroi' }]);
    expect(Math.hypot(v.def.x - 5, v.def.z - 7)).toBeLessThanOrEqual(CONTATO + 1e-9);
  });

  it('desiste quando a presa some e volta para a origem; derrotado não se move', () => {
    const [v, morto] = criarVivos(
      [
        { id: 'a', def: 'lobo', x: 5, z: 3 },
        { id: 'm', def: 'lobo', x: 8, z: 3, patrulha: [{ x: 12, z: 3 }] },
      ],
      ['m'],
    );
    expect(morto.def.derrotado).toBe(true);
    rodar([v, morto], [jogador(5, 7)], 0.5);
    expect(v.presa).toBe('heroi');
    rodar([v, morto], [], 6);
    expect(v.presa).toBeUndefined();
    expect(v.def).toMatchObject({ x: 5, z: 3 });
    expect(morto.def).toMatchObject({ x: 8, z: 3 });
  });

  it('é determinístico: mesmas entradas, mesmas posições', () => {
    const defs = [{ id: 'a', def: 'lobo', x: 3, z: 3, patrulha: [{ x: 9, z: 8 }, { x: 4, z: 10 }] }];
    const [x] = criarVivos(defs, []);
    const [y] = criarVivos(defs, []);
    rodar([x], [jogador(6, 6)], 4);
    rodar([y], [jogador(6, 6)], 4);
    expect(x.def).toEqual(y.def);
  });
});
