// TODAS as constantes de balanceamento do combate. Mudou um número: rode `npx vitest run regras` e `npx tsx regras/sim.ts`.
import type { Condicao, Patente } from '../shared/tipos';

export const N = {
  // ----- derivados -----
  HP_BASE: 30,
  HP_POR_CON: 1.5,
  AURA_BASE: 10,
  SAN_BASE: 10,
  /** multiplicador da Sanidade máxima dos inimigos, por patente (inimigo não tem ficha) */
  SAN_PATENTE: { lacaio: 0.6, comum: 1, elite: 1.6, chefe: 3 } as Record<Patente, number>,

  // ----- fila CTB -----
  CT_PADRAO: 100,
  CT_DEFENDER: 80,
  CT_PASSAR: 60,
  CT_FUGIR_FALHA: 100,
  CT_CARGA: 50,
  CT_PERDEU_VEZ: 100,
  VEL_MIN: 10,
  /** espera inicial = turno × (ESPERA_INI_MIN + rng × ESPERA_INI_VAR) */
  ESPERA_INI_MIN: 0.4,
  ESPERA_INI_VAR: 0.6,
  /** lado com vantagem começa com a espera multiplicada por isto */
  VANTAGEM: 0.5,
  DESASTRE_ESPERA: 20,
  /** empurrar/acelerar contra chefe e elite valem menos */
  EMPURRAR_PATENTE: { lacaio: 1, comum: 1, elite: 0.75, chefe: 0.5 } as Record<Patente, number>,

  // ----- d100 -----
  CHANCE_BASE: 70,
  CHANCE_MIN: 5,
  CHANCE_MAX: 95,
  DESASTRE_DE: 96,
  CRIT_MULT: 1.5,

  // ----- dano -----
  ESCALA_BASE: 0.5, // dano = poder × (ESCALA_BASE + atributo/100)
  DEF_POR_CON: 0.1,
  /** teto (em %) da redução/aumento de dano por `mods.def` */
  DEF_MOD_MAX: 75,
  FRAQUEZA: 1.5,
  RESISTENCIA: 0.5,
  QUEBRADO_DANO: 1.5,
  DEFENDER_DANO: 0.5,
  DEFENDER_LIMITE: 10,
  /** dano mental vai para a Sanidade nesta escala; defesa mental = SAB × MENTAL_DEF */
  MENTAL_ESCALA: 0.3,
  MENTAL_DEF: 0.04,
  /** teto do escudo: fração do HP máx */
  ESCUDO_MAX_PCT: 0.5,

  // ----- timing -----
  TIMING_PERFEITO: 1.25,
  TIMING_BOM: 1.0,
  TIMING_FALHA: 0.8,
  APARAR_BOM: 0.5,
  ESQUIVAR_BOM: 0.7,
  APARO_LIMITE: 15,
  ESQUIVA_LIMITE: 8,
  ESQUIVA_ADIANTA: 10, // % de um turno
  CONTRA_ATAQUE_MULT: 1.5,

  // ----- votos e choque -----
  CT_VOTO: 30,
  VOTO_MAX: 2,
  /** força base do martelar por patente (IA); humano manda `forca` 0..1 */
  CHOQUE_FORCA: { lacaio: 0.3, comum: 0.45, elite: 0.6, chefe: 0.75 } as Record<Patente, number>,
  /** variação ±10% na força da IA */
  CHOQUE_FORCA_VAR: 0.2,
  /** teto do bônus do vencedor do Choque (margem relativa) */
  CHOQUE_MARGEM_MAX: 0.5,
  /** redução máxima do dano quando o alvo só resiste (martela sem técnica) */
  CHOQUE_RESISTE: 0.5,
  /** sem Choque: `forca` do ator rende até +15% de dano */
  FORCA_SEM_CHOQUE: 0.15,
  /** salto direto de estágio de forma (sem estar no N−1): custo × isto */
  CUSTO_ESTAGIO: 1.5,
  /** penalidade do Domínio Simples na disputa contra um Domínio verdadeiro */
  DOMINIO_MENOR_PENAL: 30,

  // ----- quebra -----
  QUEBRA_FRAQUEZA: 10,
  QUEBRA_CRITICO: 10,
  QUEBRA_PERFEITO: 6,
  QUEBRA_FRAQUEZA_MULT: 2,
  QUEBRADO_TURNOS: 1,

  // ----- limite -----
  LIMITE_MAX: 100,
  /** ao sofrer dano: % do HP máx perdido × isto */
  LIMITE_POR_DANO: 0.8,
  LIMITE_FRAQUEZA: 6,
  LIMITE_CRITICO: 8,

  // ----- sanidade -----
  AFLICAO_ACERTO: -20,
  AFLICAO_VOLTA: 0.25,

  // ----- doença -----
  DOENCA_MAX: 20,
  DOENCA_POR_ESTAGIO: 5,
  DOENCA_DANO: 0.08,
  DOENCA_HP: 0.05,

  // ----- domínio -----
  DOMINIO_DADO: 20,

  // ----- fuga -----
  FUGA_BASE: 50,
  FUGA_MIN: 10,
  FUGA_MAX: 90,

  // ----- gatilhos -----
  HP_BAIXO: 0.3,

  // ----- invocação -----
  INVOCADOS_MAX_LADO: 6,
  INVOCACAO_TURNOS: 3, // turnos do invocador que a invocação permanece

  // ----- IA -----
  IA_CURA_ABAIXO: 0.35,
  IA_CURA_CHANCE: 0.85,
  IA_BUFF_CHANCE: 0.5,
  IA_BUFF_CHANCE_COM: 0.08,
  IA_VOTO_CHANCE: 0.6,
  IA_FOCO_CHANCE: 0.65,

  // ----- ataque básico -----
  ATAQUE_PODER: 2, // + poder da arma
} as const;

/**
 * Ajuste do bestiário por patente, aplicado sobre os valores-base de regras/bestiario.ts:
 * hp multiplica HP máx; poder multiplica o poder das técnicas próprias e da arma; quebra multiplica a barra de Quebra.
 * É o botão principal da simulação (taxa de vitória e duração).
 */
export const AJUSTE_PATENTE: Record<Patente, { hp: number; poder: number; quebra: number }> = {
  lacaio: { hp: 0.6, poder: 2.9, quebra: 1 },
  comum: { hp: 0.5, poder: 2.9, quebra: 1 },
  elite: { hp: 0.6, poder: 1.6, quebra: 1 },
  chefe: { hp: 0.35, poder: 1.3, quebra: 1 },
};

/** Efeito numérico de cada condição. Campos ausentes = neutro. */
export interface NumCond {
  /** bônus (dissipar remove) ou penalidade (purificar remove) */
  bonus?: true;
  /** impede de agir */
  perdeVez?: true;
  /** chance (%) de perder a vez a cada turno */
  chancePerderVez?: number;
  /** multiplicador do dano causado */
  dano?: number;
  /** multiplicador do dano recebido */
  recebe?: number;
  /** pontos de acerto de quem tem a condição */
  acerto?: number;
  /** pontos de acerto de quem ataca o portador */
  acertoContra?: number;
  crit?: number;
  critContra?: number;
  /** multiplicador da velocidade */
  vel?: number;
  /** tique por turno: fração do HP máx (positivo = dano, negativo = cura) */
  tique?: number;
  /** resistível pela patente (controle) */
  controle?: true;
}

export const COND: Record<Condicao, NumCond> = {
  queimadura: { tique: 0.05, dano: 0.9 },
  sangramento: { tique: 0.04, recebe: 1.1 },
  veneno: { tique: 0.06 },
  paralisia: { chancePerderVez: 35, vel: 0.85, controle: true },
  atordoado: { perdeVez: true, controle: true, acertoContra: 10 },
  enraizado: { acertoContra: 15, controle: true },
  congelado: { perdeVez: true, controle: true, acertoContra: 15 },
  derrubado: { perdeVez: true, controle: true, acertoContra: 15 },
  medo: { dano: 0.85, acerto: -10, controle: true },
  silencio: { controle: true },
  cego: { acerto: -25 },
  sono: { perdeVez: true, controle: true, acertoContra: 20 },
  molhado: {},
  maldicao: {},
  marcado: { acertoContra: 15, critContra: 10 },
  exposto: { recebe: 1.25 },
  fraco: { dano: 0.75 },
  lento: { vel: 0.7 },
  exausto: {},
  aflicao: { acerto: N.AFLICAO_ACERTO },
  atkUp: { bonus: true, dano: 1.25 },
  defUp: { bonus: true, recebe: 0.75 },
  agiUp: { bonus: true, vel: 1.3 },
  foco: { bonus: true, acerto: 15, crit: 10 },
  evasao: { bonus: true, acertoContra: -20 },
  furtivo: { bonus: true, acertoContra: -10 },
  regen: { bonus: true, tique: -0.06 },
  provocar: { bonus: true },
  refletir: { bonus: true },
  doenca: {},
};

/** Números de condições com regra própria. */
export const NC = {
  /** tiques de dano contra patentes altas valem menos (HP grande) */
  TIQUE_PATENTE: { lacaio: 1, comum: 1, elite: 0.5, chefe: 0.25 } as Record<Patente, number>,
  /** chance de condições de controle × isto, por patente do alvo (Quebrado ignora) */
  CONTROLE_PATENTE: { lacaio: 1, comum: 1, elite: 0.7, chefe: 0.4 } as Record<Patente, number>,
  MOLHADO_INDRA: 1.3,
  MOLHADO_FRIO: 1.3,
  MOLHADO_FOGO: 0.75,
  MALDICAO_CURA: 0.5,
  MALDICAO_SAN: 2,
  EXAUSTO_CUSTO: 1.5,
  REFLETIR: 0.3,
  /** duração de aflição/doença (não expira na luta) */
  SEM_FIM: 99,
} as const;
