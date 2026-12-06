// Ponto de entrada do grafo de habilidades: junta os 12 setores e monta a mandala.
import type { NoGrafo } from '../shared/tipos';
import { montarGrafo } from './montar';
import { MARCIAL } from './setores/marcial';
import { AURA } from './setores/aura';
import { OCULTO } from './setores/oculto';
import { KAGUTSUCHI } from './setores/kagutsuchi';
import { SUSANOO } from './setores/susanoo';
import { ATLAS } from './setores/atlas';
import { INDRA } from './setores/indra';
import { FUHAKU } from './setores/fuhaku';
import { AMATERASU } from './setores/amaterasu';
import { TSUKUYOMI } from './setores/tsukuyomi';
import { SHUKKETSU } from './setores/shukketsu';
import { HIRUKO } from './setores/hiruko';

export const NOS: NoGrafo[] = [
  ...MARCIAL,
  ...AURA,
  ...OCULTO,
  ...KAGUTSUCHI,
  ...SUSANOO,
  ...ATLAS,
  ...INDRA,
  ...FUHAKU,
  ...AMATERASU,
  ...TSUKUYOMI,
  ...SHUKKETSU,
  ...HIRUKO,
];

export const grafo = montarGrafo(NOS);
