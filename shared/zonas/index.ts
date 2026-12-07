// Zonas do mundo: duas feitas à mão (vila e floresta) e o gerador de masmorra. Puro: sem three nem DOM (o servidor importa).
// Grade: cada string é uma linha (eixo z), cada caractere uma célula de 1 m (eixo x). Ver ZonaDef em tipos.ts.
import type { ZonaDef } from '../tipos';
import { vila } from './vila';
import { floresta } from './floresta';
import { gerarMasmorra } from './masmorra';

export { gerarMasmorra, VOLTA_FLORESTA, CHEFE_MASMORRA } from './masmorra';
export { ID_MASMORRA } from './floresta';
export {
  celula, celulaAndavel, andavel, alturaChao, validarZona, resolverColisao, linhaDeVisao, alcancaveis, conectado,
  pegada, ehSolido, raioObjeto, distanciaObjeto, tamanhoZona, criarRng, acaso2, esquecerZona,
} from './util';
export type { Pegada } from './util';

export const ZONAS: Record<string, ZonaDef> = { vila, floresta };

/** Zona pelo id: as fixas de `ZONAS`, ou uma masmorra gerada ('gerar:masmorra:<semente>' ou 'masmorra-<semente>'). */
export function zonaPorId(id: string): ZonaDef | undefined {
  const gerada = id.match(/^(?:gerar:masmorra:|masmorra-)(-?\d+)$/);
  if (gerada) return gerarMasmorra(Number(gerada[1]));
  return Object.prototype.hasOwnProperty.call(ZONAS, id) ? ZONAS[id] : undefined;
}
