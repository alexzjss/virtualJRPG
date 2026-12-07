// Biblioteca de VFX cel da batalha: peças (pecas.ts), assinaturas dos 13 elementos (elementos.ts) e composições por família (familias.ts).
export { criarPecas } from './pecas';
export type { Pecas, AuraViva, FeixeVivo, FormaParticula } from './pecas';
export { ESTILOS, estiloDe, assinatura } from './elementos';
export type { EstiloElemento } from './elementos';
export { fxPreparo, fxTrajeto, fxImpacto } from './familias';
export type { DadosGolpe, PontoAlvo } from './familias';
export { descartarMateriaisFx, corSombra } from './materiais';
