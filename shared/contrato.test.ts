// Teste de fumaça do esqueleto: garante que as peças principais carregam e conversam.
import { describe, expect, it } from 'vitest';
import { SETORES } from './tipos';
import { fichasExemplo } from './exemplos';
import { grafo } from '../grafo';

describe('contratos do esqueleto', () => {
  it('mandala tem 12 setores e fichasExemplo devolve 3 fichas', () => {
    expect(SETORES).toHaveLength(12);
    const fichas = fichasExemplo(grafo);
    expect(fichas).toHaveLength(3);
  });
});
