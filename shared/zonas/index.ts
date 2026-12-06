// Zonas do mundo — esqueleto. O agente de mundo escreve as zonas à mão e o gerador de verdade.
// Grade: cada string é uma linha (eixo z), cada caractere uma célula de 1 m (eixo x). Ver ZonaDef em tipos.ts.
import type { ZonaDef } from '../tipos';

const vila: ZonaDef = {
  id: 'vila',
  nome: 'Vila de Kaen',
  tema: 'vila',
  grade: [
    '################',
    '#..............#',
    '#..,......,....#',
    '#..............#',
    '#.....,,.......#',
    '#..,........,..#',
    '#..............#',
    '#....,.....,...#',
    '#..............#',
    '#..,.......,,..#',
    '#..............#',
    '################',
  ],
  entrada: { x: 2, z: 10 },
  objetos: [{ id: 'placa-vila', tipo: 'placa', x: 4, z: 10, texto: 'Vila de Kaen — ponto de partida.' }],
  inimigos: [],
  hora: 'dia',
};

export const ZONAS: Record<string, ZonaDef> = { vila };

/** Gerador procedural provisório: uma salinha cercada. */
export function gerarMasmorra(semente: number): ZonaDef {
  return {
    id: `masmorra-${semente}`,
    nome: `Masmorra ${semente}`,
    tema: 'masmorra',
    grade: [
      '##########',
      '#........#',
      '#........#',
      '#........#',
      '#........#',
      '##########',
    ],
    entrada: { x: 1, z: 1 },
    objetos: [],
    inimigos: [],
    semente,
  };
}

export function zonaPorId(id: string): ZonaDef | undefined {
  const gerada = id.match(/^gerar:masmorra:(-?\d+)$/);
  if (gerada) return gerarMasmorra(Number(gerada[1]));
  return ZONAS[id];
}
