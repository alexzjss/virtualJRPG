// Ponto de entrada do grafo de habilidades: junta os 12 setores e os textos dos ramos, monta a mandala e reexporta
// validação e slugs.
import type { NoGrafo, RamoInfo } from '../shared/tipos';
import { montarGrafo } from './montar';
import { avisos, validarGrafo } from './validar';
import * as marcial from './setores/marcial';
import * as aura from './setores/aura';
import * as oculto from './setores/oculto';
import * as kagutsuchi from './setores/kagutsuchi';
import * as susanoo from './setores/susanoo';
import * as atlas from './setores/atlas';
import * as indra from './setores/indra';
import * as fuhaku from './setores/fuhaku';
import * as amaterasu from './setores/amaterasu';
import * as tsukuyomi from './setores/tsukuyomi';
import * as shukketsu from './setores/shukketsu';
import * as hiruko from './setores/hiruko';

export const NOS: NoGrafo[] = [
  ...marcial.MARCIAL,
  ...aura.AURA,
  ...oculto.OCULTO,
  ...kagutsuchi.KAGUTSUCHI,
  ...susanoo.SUSANOO,
  ...atlas.ATLAS,
  ...indra.INDRA,
  ...fuhaku.FUHAKU,
  ...amaterasu.AMATERASU,
  ...tsukuyomi.TSUKUYOMI,
  ...shukketsu.SHUKKETSU,
  ...hiruko.HIRUKO,
];

/** `RAMOS_<SETOR>` de um módulo de setor. Tolerante: setor que ainda não exporta (ou exporta outra coisa) entra sem ramos;
 *  quem cobra a falta é o validador ("ramo usado sem RamoInfo"). */
function ramosDe(modulo: object, nome: string): RamoInfo[] {
  const valor = (modulo as Record<string, unknown>)[nome];
  return Array.isArray(valor) ? (valor as RamoInfo[]) : [];
}

/** Textos de todos os ramos, na ordem dos setores de NOS. */
export const RAMOS: RamoInfo[] = [
  ...ramosDe(marcial, 'RAMOS_MARCIAL'),
  ...ramosDe(aura, 'RAMOS_AURA'),
  ...ramosDe(oculto, 'RAMOS_OCULTO'),
  ...ramosDe(kagutsuchi, 'RAMOS_KAGUTSUCHI'),
  ...ramosDe(susanoo, 'RAMOS_SUSANOO'),
  ...ramosDe(atlas, 'RAMOS_ATLAS'),
  ...ramosDe(indra, 'RAMOS_INDRA'),
  ...ramosDe(fuhaku, 'RAMOS_FUHAKU'),
  ...ramosDe(amaterasu, 'RAMOS_AMATERASU'),
  ...ramosDe(tsukuyomi, 'RAMOS_TSUKUYOMI'),
  ...ramosDe(shukketsu, 'RAMOS_SHUKKETSU'),
  ...ramosDe(hiruko, 'RAMOS_HIRUKO'),
];

export const grafo = montarGrafo(NOS, RAMOS);

/** Todos os erros dos dados reais: regras por nó, cobertura de RamoInfo e regras de conjunto (tamanhos, órfãos, Estilos). */
export function errosDoGrafo(): string[] {
  return validarGrafo(NOS, undefined, { ramos: RAMOS, completo: true });
}
/** Avisos dos dados reais (proporções e peças obrigatórias de conteúdo). */
export function avisosDoGrafo(): string[] {
  return avisos(NOS);
}

export { montarGrafo, trancasDe } from './montar';
export { validarGrafo, avisos } from './validar';
export { slug, idAtual } from './slug';
