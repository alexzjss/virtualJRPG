// Ponto de entrada do motor de regras. Fórmulas e números: regras/README.md e regras/numeros.ts.
import type { MotorRegras } from '../shared/tipos';
import { derivarFicha, inimigo, listaInimigos, previsaoFila, registrarInimigos, tecnica } from './base';
import { LISTA_INIMIGOS } from './bestiario';
import { criarBatalha, opcoes, resolver, telegrafar } from './motor';
import { decidirIA } from './ia';
import { podeAprender } from './aprender';

export const motor: MotorRegras = {
  criarBatalha,
  previsaoFila,
  opcoes,
  telegrafar,
  resolver,
  decidirIA,
  tecnica,
  inimigo,
  inimigos: () => listaInimigos(LISTA_INIMIGOS),
  registrarInimigos,
  derivar: derivarFicha,
  podeAprender,
};

export { registrarTecnicas, limparTecnicas } from './base';
export { rngSemeado, rngFixo, rngD100 } from './rng';
export { N, COND, NC } from './numeros';
