// Poses-chave e curvas das animações do esqueleto (boneco procedural e VRM usam as mesmas).
// Convenção (personagem de frente para +Z, +Y para cima, esquerda dele em +X), ângulos em radianos, ordem XYZ:
//   tronco/cabeça: x > 0 curva para a frente · y > 0 gira para a esquerda dele · z > 0 tomba para a direita dele
//   membros (pendem em -Y): x < 0 leva para a frente, x > 0 para trás · z > 0 leva para +X
//   joelho dobra com perna.x > 0 · cotovelo dobra com ante.x < 0
import type { AnimNome } from '../nucleo/contratos';
import { curvas, TEMPO_QUEDA, type Curva } from './comum';

export const JUNTAS = ['quadril', 'coluna', 'peito', 'pescoco', 'cabeca', 'bracoE', 'anteE', 'maoE', 'bracoD', 'anteD', 'maoD',
  'coxaE', 'pernaE', 'peE', 'coxaD', 'pernaD', 'peD'] as const;
export type Junta = typeof JUNTAS[number];
/** `pos`: deslocamento do corpo inteiro (m, para 1,7 m de altura). `rot`: rotação do corpo inteiro em torno dos pés. */
export type Canal = Junta | 'pos' | 'rot';
const CANAIS: readonly Canal[] = [...JUNTAS, 'pos', 'rot'];
type V3 = readonly [number, number, number];

export interface Pose {
  c: Record<Canal, [number, number, number]>;
  /** 0 = pés presos ao chão (o rig ajusta a altura do quadril); 1 = corpo solto (deitado, no ar) */
  solto: number;
}
type Parcial = Partial<Record<Canal, V3>> & { solto?: number; /** dobra os dois joelhos mantendo os pés sob o quadril */ agachar?: number };

export function novaPose(): Pose {
  const c = {} as Record<Canal, [number, number, number]>;
  for (const k of CANAIS) c[k] = [0, 0, 0];
  return { c, solto: 0 };
}
export function copiarPose(de: Pose, para: Pose): Pose {
  for (const k of CANAIS) { const a = de.c[k]; const b = para.c[k]; b[0] = a[0]; b[1] = a[1]; b[2] = a[2]; }
  para.solto = de.solto;
  return para;
}
export function misturarPose(a: Pose, b: Pose, k: number, saida: Pose): Pose {
  for (const n of CANAIS) {
    const x = a.c[n]; const y = b.c[n]; const s = saida.c[n];
    s[0] = x[0] + (y[0] - x[0]) * k; s[1] = x[1] + (y[1] - x[1]) * k; s[2] = x[2] + (y[2] - x[2]) * k;
  }
  saida.solto = a.solto + (b.solto - a.solto) * k;
  return saida;
}

/** Monta uma pose completa a partir de camadas parciais (as últimas ganham). */
function P(...camadas: Parcial[]): Pose {
  const p = novaPose();
  let agachar = 0;
  for (const cam of camadas) {
    for (const k of CANAIS) { const v = cam[k]; if (v) p.c[k] = [v[0], v[1], v[2]]; }
    if (cam.solto !== undefined) p.solto = cam.solto;
    if (cam.agachar !== undefined) agachar = cam.agachar;
  }
  if (agachar) {
    p.c.coxaE[0] -= agachar; p.c.pernaE[0] += 2 * agachar;
    p.c.coxaD[0] -= agachar; p.c.pernaD[0] += 2 * agachar;
  }
  return p;
}

const PARES: [Junta, Junta][] = [['bracoE', 'bracoD'], ['anteE', 'anteD'], ['maoE', 'maoD'], ['coxaE', 'coxaD'], ['pernaE', 'pernaD'], ['peE', 'peD']];
/** Espelha a pose (troca esquerda/direita). */
function espelhar(p: Pose): Pose {
  const s = copiarPose(p, novaPose());
  for (const [e, d] of PARES) { const t = s.c[e]; s.c[e] = s.c[d]; s.c[d] = t; }
  for (const j of JUNTAS) { s.c[j][1] *= -1; s.c[j][2] *= -1; }
  s.c.rot[1] *= -1; s.c.rot[2] *= -1; s.c.pos[0] *= -1;
  return s;
}

type Chave = [fase: number, pose: Pose, curva?: Curva];
type Clipe = (fase: number, saida: Pose) => void;
/** Clipe por poses-chave: a curva de cada chave diz como se CHEGA nela a partir da anterior. */
function clipe(chaves: Chave[]): Clipe {
  return (fase, saida) => {
    let i = 1;
    while (i < chaves.length - 1 && fase > chaves[i][0]) i++;
    const a = chaves[i - 1]; const b = chaves[i];
    const vao = b[0] - a[0];
    const k = (b[2] ?? curvas.suave)(vao > 0 ? (fase - a[0]) / vao : 1);
    misturarPose(a[1], b[1], k, saida);
  };
}
const espelharClipe = (chaves: Chave[]): Chave[] => chaves.map(([f, p, c]) => [f, espelhar(p), c]);

const { sai, estalo, volta, entra, suave, linear } = curvas;

// =====================================================================================================
// HUMANOIDE (também colosso, espectro e VRM)
// =====================================================================================================
// postura de herói: peso numa perna, tronco em 3/4, peito aberto, braços soltos longe do corpo (linha de ação em curva)
const PARADO = P({
  quadril: [0, -0.24, 0.045], coluna: [0.02, 0.08, -0.035], peito: [-0.05, 0.1, -0.03], cabeca: [0.04, 0.08, 0.02],
  bracoE: [0.1, 0, 0.2], anteE: [-0.32, 0, 0], bracoD: [0.0, 0, -0.24], anteD: [-0.4, 0, 0],
  coxaE: [-0.07, 0, 0.14], pernaE: [0.12, 0, 0], coxaD: [0.07, 0, -0.1], pernaD: [0.05, 0, 0],
});
const GUARDA_P: Parcial = {
  quadril: [0, -0.4, 0], coluna: [0.1, 0, 0], peito: [0.08, 0.2, 0], cabeca: [-0.05, 0.25, 0],
  bracoE: [-0.9, 0, 0.25], anteE: [-1.9, 0, 0], bracoD: [-0.45, 0, -0.3], anteD: [-2.1, 0, 0],
  coxaE: [-0.42, 0, 0.14], pernaE: [0.55, 0, 0], coxaD: [0.3, 0, -0.16], pernaD: [0.5, 0, 0],
};
const GUARDA = P(GUARDA_P);

// ----- ataque: corte (katana/cajado/garras) -----
const CORTE_ANTECIPA = P(GUARDA_P, {
  quadril: [0, -0.75, 0], coluna: [-0.18, -0.2, 0], peito: [-0.1, -0.35, 0], cabeca: [0, 0.9, 0], pos: [0, 0, -0.14],
  bracoD: [-3.2, 0, -0.45], anteD: [-1.1, 0, 0], maoD: [-0.4, 0, 0], bracoE: [-1.1, 0, 0.35], anteE: [-0.9, 0, 0],
  agachar: 0.28,
});
const CORTE_GOLPE = P({
  quadril: [0.1, 0.3, 0], coluna: [0.35, 0.1, 0], peito: [0.15, 0.3, 0], cabeca: [-0.3, -0.6, 0], pos: [0, 0, 0.5],
  bracoD: [-0.65, 0, -0.35], anteD: [-0.25, 0, 0], maoD: [0.9, 0, 0], bracoE: [0.7, 0, 0.55], anteE: [-0.5, 0, 0],
  coxaE: [-1.0, 0, 0.12], pernaE: [1.05, 0, 0], coxaD: [0.55, 0, -0.1], pernaD: [0.35, 0, 0],
});
const CORTE_PASSA = P({
  quadril: [0.12, 0.38, 0], coluna: [0.42, 0.12, 0], peito: [0.18, 0.36, 0], cabeca: [-0.32, -0.7, 0], pos: [0, 0, 0.56],
  bracoD: [-0.4, 0, -0.2], anteD: [-0.15, 0, 0], maoD: [1.1, 0, 0], bracoE: [0.85, 0, 0.6], anteE: [-0.4, 0, 0],
  coxaE: [-1.08, 0, 0.12], pernaE: [1.15, 0, 0], coxaD: [0.62, 0, -0.1], pernaD: [0.3, 0, 0],
});
const CHAVES_CORTE: Chave[] = [
  [0, GUARDA], [0.3, CORTE_ANTECIPA, sai], [0.4, CORTE_GOLPE, estalo], [0.47, CORTE_PASSA, sai], [0.66, CORTE_GOLPE, linear], [1, GUARDA, suave],
];
// variante: corte horizontal (da direita para a esquerda)
const CORTE_H_ANTECIPA = P(GUARDA_P, {
  quadril: [0, -0.85, 0], peito: [0, -0.6, 0], cabeca: [0, 1.2, 0], pos: [0, 0, -0.12],
  bracoD: [-1.45, 0, -1.35], anteD: [-0.5, 0, 0], bracoE: [-1.2, 0, 0.1], anteE: [-1.2, 0, 0], agachar: 0.3,
});
const CORTE_H_GOLPE = P({
  quadril: [0.08, 0.35, 0], coluna: [0.2, 0.15, 0], peito: [0.1, 0.4, 0], cabeca: [-0.15, -0.75, 0], pos: [0, 0, 0.5],
  bracoD: [-1.45, 0, 0.3], anteD: [-0.1, 0, 0], maoD: [0, 0, 0.5], bracoE: [0.5, 0, 0.7], anteE: [-0.8, 0, 0],
  coxaE: [-0.95, 0, 0.2], pernaE: [1.0, 0, 0], coxaD: [0.5, 0, -0.2], pernaD: [0.4, 0, 0],
});
const CHAVES_CORTE_H: Chave[] = [
  [0, GUARDA], [0.3, CORTE_H_ANTECIPA, sai], [0.4, CORTE_H_GOLPE, estalo], [0.66, CORTE_H_GOLPE, linear], [1, GUARDA, suave],
];

// ----- ataque: soco (manoplas / desarmado) -----
const SOCO_ANTECIPA = P(GUARDA_P, {
  quadril: [0, -0.8, 0], peito: [0, -0.45, 0], cabeca: [0, 1.0, 0], pos: [0, 0, -0.12],
  bracoD: [0.7, 0, -0.35], anteD: [-2.3, 0, 0], bracoE: [-1.2, 0, 0.1], anteE: [-1.3, 0, 0], agachar: 0.3,
});
const SOCO_GOLPE = P({
  quadril: [0.1, 0.35, 0], coluna: [0.3, 0.1, 0], peito: [0.1, 0.35, 0], cabeca: [-0.3, -0.7, 0], pos: [0, 0, 0.55],
  bracoD: [-1.5, 0, -0.75], anteD: [-0.04, 0, 0], bracoE: [0.5, 0, 0.35], anteE: [-2.2, 0, 0],
  coxaE: [-1.0, 0, 0.12], pernaE: [1.05, 0, 0], coxaD: [0.6, 0, -0.1], pernaD: [0.3, 0, 0],
});
const SOCO_PASSA = P({
  quadril: [0.12, 0.42, 0], coluna: [0.38, 0.12, 0], peito: [0.12, 0.42, 0], cabeca: [-0.32, -0.8, 0], pos: [0, 0, 0.62],
  bracoD: [-1.56, 0, -0.9], anteD: [0, 0, 0], bracoE: [0.6, 0, 0.4], anteE: [-2.3, 0, 0],
  coxaE: [-1.08, 0, 0.12], pernaE: [1.15, 0, 0], coxaD: [0.66, 0, -0.1], pernaD: [0.28, 0, 0],
});
const CHAVES_SOCO: Chave[] = [
  [0, GUARDA], [0.28, SOCO_ANTECIPA, sai], [0.38, SOCO_GOLPE, estalo], [0.45, SOCO_PASSA, sai], [0.64, SOCO_GOLPE, linear], [1, GUARDA, suave],
];

// ----- ataque: tiro (revólver) -----
const TIRO_MIRA = P({
  quadril: [0, 0.5, 0], peito: [0, 0.3, 0], cabeca: [0, -0.75, 0],
  bracoD: [-1.52, 0, -0.8], bracoE: [0.15, 0, 0.2], anteE: [-0.5, 0, 0],
  coxaE: [0.2, 0, 0.16], pernaE: [0.2, 0, 0], coxaD: [-0.25, 0, -0.1], pernaD: [0.25, 0, 0],
});
const TIRO_COICE = P({
  quadril: [-0.05, 0.5, 0], coluna: [-0.14, 0, 0], peito: [-0.05, 0.36, 0], cabeca: [0.1, -0.8, 0], pos: [0, 0, -0.1],
  bracoD: [-2.05, 0, -0.8], anteD: [-0.6, 0, 0], maoD: [-0.4, 0, 0], bracoE: [0.3, 0, 0.3], anteE: [-0.5, 0, 0],
  coxaE: [0.3, 0, 0.16], pernaE: [0.25, 0, 0], coxaD: [-0.2, 0, -0.1], pernaD: [0.3, 0, 0],
});
const CHAVES_TIRO: Chave[] = [
  [0, GUARDA], [0.22, TIRO_MIRA, volta], [0.38, TIRO_MIRA], [0.43, TIRO_COICE, estalo], [0.62, TIRO_MIRA, suave], [0.76, TIRO_MIRA], [1, GUARDA, suave],
];

// ----- conjurar -----
const CONJ_JUNTA = P({
  coluna: [0.25, 0, 0], cabeca: [0.25, 0, 0], bracoE: [-0.95, 0, -0.45], anteE: [-1.7, 0, 0], bracoD: [-0.95, 0, 0.45], anteD: [-1.7, 0, 0],
  coxaE: [0, 0, 0.12], coxaD: [0, 0, -0.12], agachar: 0.3,
});
const CONJ_SOLTA = P({
  coluna: [-0.2, 0, 0], peito: [-0.12, 0, 0], cabeca: [-0.28, 0, 0], pos: [0, 0.1, 0],
  bracoD: [-2.45, 0, -0.45], anteD: [-0.2, 0, 0], bracoE: [-0.5, 0, 0.95], anteE: [-0.3, 0, 0],
  coxaE: [-0.1, 0, 0.16], coxaD: [0.1, 0, -0.16], pernaD: [0.2, 0, 0],
});
const CONJURAR = clipe([[0, PARADO], [0.24, CONJ_JUNTA, sai], [0.4, CONJ_SOLTA, volta], [0.8, CONJ_SOLTA], [1, PARADO, suave]]);

// ----- investida -----
const INV_ANTECIPA = P({
  coluna: [0.4, 0, 0], cabeca: [-0.3, 0, 0], pos: [0, 0, -0.16],
  bracoE: [0.8, 0, 0.25], anteE: [-0.9, 0, 0], bracoD: [0.8, 0, -0.25], anteD: [-0.9, 0, 0], agachar: 0.55,
});
const INV_VOO = P({
  rot: [0.5, 0, 0], pos: [0, 0.04, 0.95], quadril: [0, 0.5, 0], peito: [0, 0.3, 0], cabeca: [-0.5, -0.7, 0],
  bracoD: [-1.25, 0, 0.6], anteD: [-1.7, 0, 0], bracoE: [1.0, 0, 0.3], anteE: [-0.4, 0, 0],
  coxaE: [-1.15, 0, 0], pernaE: [1.35, 0, 0], coxaD: [0.75, 0, 0], pernaD: [0.2, 0, 0],
});
const INVESTIDA = clipe([[0, GUARDA], [0.2, INV_ANTECIPA, sai], [0.34, INV_VOO, estalo], [0.62, P_desloca(INV_VOO, 0.12)], [1, GUARDA, suave]]);
function P_desloca(p: Pose, dz: number): Pose {
  const s = copiarPose(p, novaPose());
  s.c.pos[2] += dz;
  return s;
}

// ----- atingido / aparar / esquivar -----
const ATINGIDO_P = P({
  pos: [0, 0, -0.3], coluna: [-0.42, 0, 0.1], peito: [-0.2, 0.25, 0], cabeca: [-0.4, 0, 0.15],
  bracoE: [-0.5, 0, 0.95], anteE: [-0.6, 0, 0], bracoD: [-0.3, 0, -1.0], anteD: [-0.8, 0, 0],
  coxaE: [-0.45, 0, 0.1], pernaE: [0.6, 0, 0], coxaD: [0.15, 0, -0.15], pernaD: [0.45, 0, 0],
});
const ATINGIDO = clipe([[0, PARADO], [0.16, ATINGIDO_P, estalo], [0.5, P_desloca(ATINGIDO_P, -0.06)], [1, PARADO, suave]]);

const APARAR_P = P(GUARDA_P, {
  pos: [0, 0, -0.04], coluna: [0.15, 0, 0],
  bracoD: [-1.5, 0, 0.7], anteD: [-1.75, 0, 0], bracoE: [-1.3, 0, -0.5], anteE: [-1.9, 0, 0], agachar: 0.3,
});
const APARAR_IMPACTO = P(GUARDA_P, {
  pos: [0, 0, -0.2], coluna: [-0.08, 0, 0], cabeca: [-0.15, 0.25, 0],
  bracoD: [-1.35, 0, 0.7], anteD: [-2.0, 0, 0], bracoE: [-1.15, 0, -0.5], anteE: [-2.1, 0, 0], agachar: 0.4,
});
const APARAR = clipe([[0, GUARDA], [0.14, APARAR_P, estalo], [0.26, APARAR_IMPACTO, estalo], [0.7, APARAR_P, suave], [1, GUARDA, suave]]);

const ESQ_ANTECIPA = P({ coluna: [0.2, 0, -0.15], pos: [0.06, 0, 0], agachar: 0.4 });
const ESQ_DESLIZE = P({
  pos: [-0.9, 0, -0.15], rot: [0, 0, 0.3], coluna: [0.2, 0, 0.2], cabeca: [0, 0, -0.3],
  bracoE: [-0.3, 0, 0.9], anteE: [-0.6, 0, 0], bracoD: [0.4, 0, -0.5], anteD: [-1.2, 0, 0],
  coxaE: [-0.1, 0, 0.75], pernaE: [0.1, 0, 0], coxaD: [-0.6, 0, -0.25], pernaD: [1.3, 0, 0],
});
const CHAVES_ESQ: Chave[] = [[0, GUARDA], [0.12, ESQ_ANTECIPA, sai], [0.34, ESQ_DESLIZE, estalo], [0.68, ESQ_DESLIZE], [1, GUARDA, suave]];

// ----- caído / erguer -----
const CAMBALEIA = P({
  rot: [-0.45, 0, 0], pos: [0, 0, -0.2], coluna: [-0.3, 0, 0], cabeca: [-0.4, 0, 0],
  bracoE: [-0.9, 0, 0.8], bracoD: [-0.7, 0, -0.9], coxaE: [-0.5, 0, 0.1], pernaE: [0.7, 0, 0], pernaD: [0.3, 0, 0],
});
const DEITADO_P: Parcial = {
  rot: [-1.5, 0, 0], pos: [0, 0.1, 0.75], solto: 1, cabeca: [0.1, 0.5, 0],
  bracoE: [0, 0, 1.1], anteE: [-0.4, 0, 0], bracoD: [0, 0, -1.25], anteD: [-0.6, 0, 0],
  coxaE: [0, 0, 0.2], coxaD: [-0.15, 0, -0.28], pernaD: [0.5, 0, 0],
};
const DEITADO = P(DEITADO_P);
const DEITADO_QUICA = P(DEITADO_P, { pos: [0, 0.2, 0.75], coluna: [0.2, 0, 0] });
const QUEDA = clipe([[0, ATINGIDO_P], [0.4, CAMBALEIA, sai], [0.78, DEITADO, entra], [0.88, DEITADO_QUICA, sai], [1, DEITADO, entra]]);

const SENTA = P({
  rot: [-0.7, 0, 0], pos: [0, 0.02, 0.4], solto: 1, coluna: [0.9, 0, 0], cabeca: [0.3, 0, 0],
  bracoE: [0.6, 0, 0.4], bracoD: [0.6, 0, -0.4], coxaE: [-1.3, 0, 0.1], pernaE: [1.5, 0, 0], coxaD: [-1.1, 0, -0.1], pernaD: [1.3, 0, 0],
});
const AJOELHA = P({
  coluna: [0.55, 0, 0], cabeca: [0.2, 0, 0], bracoE: [-0.7, 0, 0.1], anteE: [-0.6, 0, 0], bracoD: [0.2, 0, -0.3],
  coxaE: [-1.5, 0, 0.1], pernaE: [1.7, 0, 0], coxaD: [-0.2, 0, -0.1], pernaD: [1.9, 0, 0],
});
const ESTICA = P({ coluna: [-0.1, 0, 0], cabeca: [-0.1, 0, 0], bracoE: [0.2, 0, 0.3], bracoD: [0.2, 0, -0.3] });
const ERGUER = clipe([[0, DEITADO], [0.32, SENTA, suave], [0.62, AJOELHA, suave], [0.86, ESTICA, volta], [1, PARADO, suave]]);

// ----- vitória -----
const VIT_AGACHA = P({ coluna: [0.3, 0, 0], bracoE: [0.5, 0, 0.2], bracoD: [0.5, 0, -0.2], anteE: [-1, 0, 0], anteD: [-1, 0, 0], agachar: 0.5 });
const VIT_PULO = P({
  pos: [0, 0.38, 0], coluna: [-0.2, 0, 0], cabeca: [-0.3, 0, 0],
  bracoD: [-3.0, 0, -0.2], anteD: [-0.1, 0, 0], bracoE: [-0.4, 0, 0.5], anteE: [-1.9, 0, 0],
  coxaE: [-0.9, 0, 0.1], pernaE: [1.5, 0, 0], coxaD: [0.1, 0, -0.1], pernaD: [0.9, 0, 0],
});
const VIT_POUSA = P({
  coluna: [0.15, 0, 0], bracoD: [-2.9, 0, -0.25], anteD: [-0.3, 0, 0], bracoE: [-0.3, 0, 0.4], anteE: [-1.9, 0, 0],
  coxaE: [0, 0, 0.2], coxaD: [0, 0, -0.2], agachar: 0.45,
});
const VIT_POSE = P({
  quadril: [0, -0.2, 0], peito: [-0.15, 0.1, 0], cabeca: [-0.2, 0.1, 0],
  bracoD: [-3.0, 0, -0.3], anteD: [-0.15, 0, 0], bracoE: [0.1, 0, 0.5], anteE: [-1.9, 0, -0.6],
  coxaE: [-0.1, 0, 0.22], coxaD: [0.05, 0, -0.2],
});
const VITORIA = clipe([[0, PARADO], [0.12, VIT_AGACHA, sai], [0.26, VIT_PULO, estalo], [0.4, VIT_POUSA, entra], [0.52, VIT_POSE, volta], [1, VIT_POSE]]);

export type EstiloAtaque = 'corte' | 'soco' | 'tiro';
const ATAQUES: Record<EstiloAtaque, Clipe[]> = {
  corte: [clipe(CHAVES_CORTE), clipe(CHAVES_CORTE_H)],
  soco: [clipe(CHAVES_SOCO), clipe(espelharClipe(CHAVES_SOCO))],
  tiro: [clipe(CHAVES_TIRO)],
};
const ESQUIVAS = [clipe(CHAVES_ESQ), clipe(espelharClipe(CHAVES_ESQ))];

function zerar(s: Pose): void {
  for (const k of CANAIS) { const v = s.c[k]; v[0] = 0; v[1] = 0; v[2] = 0; }
  s.solto = 0;
}

/** Pose do humanoide para a animação no tempo `t` (s) / `fase` (0..1 nas de uma vez só). */
export function amostrarHumanoide(anim: AnimNome, t: number, fase: number, variante: number, ataque: EstiloAtaque, s: Pose): Pose {
  const c = s.c;
  switch (anim) {
    case 'parado': {
      copiarPose(PARADO, s);
      const r = Math.sin(t * 1.9);
      c.coluna[0] += 0.025 * r; c.peito[0] += 0.03 * r; c.cabeca[0] -= 0.04 * r;
      c.bracoE[2] += 0.03 * r; c.bracoD[2] -= 0.03 * r;
      c.quadril[2] = 0.015 * Math.sin(t * 0.9); c.cabeca[1] = 0.06 * Math.sin(t * 0.6);
      break;
    }
    case 'guarda': {
      copiarPose(GUARDA, s);
      // quique de luta: os joelhos pulsam, os punhos acompanham
      const q = Math.sin(t * 6.2);
      const d = 0.07 + 0.07 * q;
      c.coxaE[0] -= d; c.pernaE[0] += 2 * d; c.coxaD[0] -= d; c.pernaD[0] += 2 * d;
      c.bracoE[0] += 0.05 * q; c.bracoD[0] -= 0.04 * q; c.peito[0] += 0.03 * q;
      break;
    }
    case 'andar': {
      zerar(s);
      const f = t * 6.6;
      const se = Math.sin(f); const ce = Math.cos(f);
      c.coxaE[0] = -0.52 * se; c.pernaE[0] = 0.12 + 0.75 * Math.max(0, ce);
      c.coxaD[0] = 0.52 * se; c.pernaD[0] = 0.12 + 0.75 * Math.max(0, -ce);
      c.bracoE[0] = 0.42 * se; c.bracoD[0] = -0.42 * se;
      c.bracoE[2] = 0.1; c.bracoD[2] = -0.1;
      c.anteE[0] = -0.3 - 0.2 * Math.max(0, -se); c.anteD[0] = -0.3 - 0.2 * Math.max(0, se);
      c.quadril[1] = -0.1 * se; c.quadril[2] = 0.04 * ce; c.peito[1] = 0.2 * se; c.coluna[0] = 0.06;
      c.cabeca[1] = -0.08 * se;
      break;
    }
    case 'correr': {
      zerar(s);
      const f = t * 11.5;
      const se = Math.sin(f); const ce = Math.cos(f);
      c.coxaE[0] = -0.25 - 0.95 * se; c.pernaE[0] = 0.35 + 1.25 * Math.max(0, ce);
      c.coxaD[0] = -0.25 + 0.95 * se; c.pernaD[0] = 0.35 + 1.25 * Math.max(0, -ce);
      c.bracoE[0] = 0.95 * se; c.bracoD[0] = -0.95 * se; c.bracoE[2] = 0.12; c.bracoD[2] = -0.12;
      c.anteE[0] = -1.5; c.anteD[0] = -1.5;
      c.rot[0] = 0.2; c.coluna[0] = 0.22; c.cabeca[0] = -0.3;
      c.quadril[1] = -0.2 * se; c.peito[1] = 0.38 * se;
      c.pos[1] = 0.07 * Math.abs(se);
      break;
    }
    case 'ataque': {
      const lista = ATAQUES[ataque];
      lista[Math.abs(variante) % lista.length](fase, s);
      break;
    }
    case 'conjurar': {
      CONJURAR(fase, s);
      if (fase > 0.4 && fase < 0.8) { const tr = 0.03 * Math.sin(t * 40); c.bracoD[2] += tr; c.bracoE[2] -= tr; }
      break;
    }
    case 'investida': INVESTIDA(fase, s); break;
    case 'atingido': {
      ATINGIDO(fase, s);
      if (fase < 0.5) c.pos[0] = 0.03 * Math.sin(t * 70);
      break;
    }
    case 'aparar': APARAR(fase, s); break;
    case 'esquivar': ESQUIVAS[Math.abs(variante) % 2](fase, s); break;
    case 'caido': QUEDA(Math.min(1, t / TEMPO_QUEDA), s); break;
    case 'erguer': ERGUER(fase, s); break;
    case 'vitoria': {
      VITORIA(fase, s);
      if (fase > 0.52) c.bracoD[2] += 0.06 * Math.sin(t * 9);
      break;
    }
  }
  // pés paralelos ao chão enquanto estão presos nele
  const preso = 1 - s.solto;
  c.peE[0] -= (c.coxaE[0] + c.pernaE[0] + c.quadril[0]) * preso;
  c.peD[0] -= (c.coxaD[0] + c.pernaD[0] + c.quadril[0]) * preso;
  return s;
}

// =====================================================================================================
// BESTA (quadrúpede). Mesmos canais: braço/ante = patas da frente, coxa/perna = patas de trás.
// O corpo é horizontal: quadril.x > 0 baixa a frente, quadril.x < 0 empina.
// =====================================================================================================
const B_PARADO = P({});
const B_GUARDA = P({
  quadril: [0.2, 0, 0], pescoco: [-0.25, 0, 0], cabeca: [-0.15, 0, 0],
  bracoE: [-0.75, 0, 0.15], anteE: [1.1, 0, 0], bracoD: [-0.75, 0, -0.15], anteD: [1.1, 0, 0],
  coxaE: [-0.4, 0, 0.1], pernaE: [0.5, 0, 0], coxaD: [-0.4, 0, -0.1], pernaD: [0.5, 0, 0],
});
const B_EMPINA = P({
  pos: [0, 0, -0.25], quadril: [-0.35, 0, 0], pescoco: [0.3, 0, 0], cabeca: [0.2, 0, 0],
  bracoE: [-0.9, 0, 0.1], anteE: [1.6, 0, 0], bracoD: [-0.6, 0, -0.1], anteD: [1.4, 0, 0],
  coxaE: [-0.75, 0, 0.1], pernaE: [1.2, 0, 0], coxaD: [-0.75, 0, -0.1], pernaD: [1.2, 0, 0],
});
const B_BOTE = P({
  pos: [0, 0.16, 0.75], quadril: [0.12, 0, 0], pescoco: [-0.35, 0, 0], cabeca: [-0.35, 0, 0],
  bracoE: [-1.3, 0, 0.1], anteE: [0.2, 0, 0], bracoD: [-1.5, 0, -0.1], anteD: [0.1, 0, 0],
  coxaE: [0.9, 0, 0.1], pernaE: [0.15, 0, 0], coxaD: [0.9, 0, -0.1], pernaD: [0.15, 0, 0], solto: 0.6,
});
const B_MORDE = P({
  pos: [0, 0.02, 0.85], quadril: [0.25, 0, 0], pescoco: [0.25, 0, 0], cabeca: [0.45, 0, 0.25],
  bracoE: [-0.8, 0, 0.1], anteE: [0.9, 0, 0], bracoD: [-0.8, 0, -0.1], anteD: [0.9, 0, 0],
  coxaE: [0.4, 0, 0.1], pernaE: [0.3, 0, 0], coxaD: [0.4, 0, -0.1], pernaD: [0.3, 0, 0],
});
const B_ATAQUE = clipe([[0, B_GUARDA], [0.3, B_EMPINA, sai], [0.4, B_BOTE, estalo], [0.47, B_MORDE, estalo], [0.66, B_MORDE], [1, B_GUARDA, suave]]);
const B_UIVO = P({
  quadril: [-0.16, 0, 0], coluna: [-0.1, 0, 0], pescoco: [-0.75, 0, 0], cabeca: [-0.55, 0, 0],
  coxaE: [-0.35, 0, 0.1], pernaE: [0.7, 0, 0], coxaD: [-0.35, 0, -0.1], pernaD: [0.7, 0, 0],
});
const B_ENCOLHE = P({ quadril: [0.15, 0, 0], pescoco: [0.5, 0, 0], cabeca: [0.4, 0, 0], bracoE: [-0.5, 0, 0], anteE: [0.9, 0, 0], bracoD: [-0.5, 0, 0], anteD: [0.9, 0, 0] });
const B_CONJURAR = clipe([[0, B_PARADO], [0.24, B_ENCOLHE, sai], [0.4, B_UIVO, volta], [0.8, B_UIVO], [1, B_PARADO, suave]]);
const B_INV_VOO = P({
  pos: [0, 0.1, 1.0], quadril: [0.1, 0, 0], pescoco: [0.4, 0, 0], cabeca: [0.3, 0, 0],
  bracoE: [-1.4, 0, 0.1], anteE: [0.3, 0, 0], bracoD: [-1.4, 0, -0.1], anteD: [0.3, 0, 0],
  coxaE: [1.0, 0, 0.1], pernaE: [0.1, 0, 0], coxaD: [1.0, 0, -0.1], pernaD: [0.1, 0, 0], solto: 0.7,
});
const B_INVESTIDA = clipe([[0, B_GUARDA], [0.2, B_EMPINA, sai], [0.34, B_INV_VOO, estalo], [0.62, P_desloca(B_INV_VOO, 0.12)], [1, B_GUARDA, suave]]);
const B_ATINGIDO_P = P({
  pos: [0, 0, -0.3], quadril: [-0.12, 0.3, 0.1], pescoco: [0.3, -0.5, 0], cabeca: [0.3, 0, 0.4],
  bracoE: [-0.6, 0, 0.3], anteE: [1.2, 0, 0], bracoD: [0.3, 0, -0.2], coxaE: [-0.3, 0, 0.1], pernaE: [0.6, 0, 0], coxaD: [-0.5, 0, -0.1], pernaD: [0.9, 0, 0],
});
const B_ATINGIDO = clipe([[0, B_PARADO], [0.16, B_ATINGIDO_P, estalo], [0.5, P_desloca(B_ATINGIDO_P, -0.06)], [1, B_PARADO, suave]]);
const B_APARAR_P = P({
  pos: [0, 0, -0.08], quadril: [0.3, 0, 0], pescoco: [0.6, 0, 0], cabeca: [0.5, 0, 0],
  bracoE: [-0.9, 0, 0.2], anteE: [1.5, 0, 0], bracoD: [-0.9, 0, -0.2], anteD: [1.5, 0, 0],
  coxaE: [-0.6, 0, 0.15], pernaE: [1.0, 0, 0], coxaD: [-0.6, 0, -0.15], pernaD: [1.0, 0, 0],
});
const B_APARAR = clipe([[0, B_GUARDA], [0.14, B_APARAR_P, estalo], [0.26, P_desloca(B_APARAR_P, -0.14), estalo], [0.7, B_APARAR_P, suave], [1, B_GUARDA, suave]]);
const B_ESQ = P({
  pos: [-0.85, 0.22, -0.1], rot: [0, 0, 0.3], quadril: [0, 0.25, 0], cabeca: [0, -0.4, 0],
  bracoE: [-0.9, 0, 0.5], anteE: [1.2, 0, 0], bracoD: [-0.7, 0, -0.1], anteD: [1.4, 0, 0],
  coxaE: [0.5, 0, 0.5], pernaE: [0.3, 0, 0], coxaD: [-0.6, 0, -0.1], pernaD: [1.3, 0, 0], solto: 1,
});
const B_CHAVES_ESQ: Chave[] = [[0, B_GUARDA], [0.12, B_APARAR_P, sai], [0.34, B_ESQ, estalo], [0.6, B_ESQ], [0.74, P({ pos: [-0.85, 0, -0.1] }, {}), entra], [1, B_GUARDA, suave]];
const B_ESQUIVAS = [clipe(B_CHAVES_ESQ), clipe(espelharClipe(B_CHAVES_ESQ))];
const B_DEITADO = P({
  rot: [0, 0, 1.45], pos: [0.55, 0.16, 0], solto: 1, pescoco: [0.3, 0, 0], cabeca: [0.2, 0, -0.3],
  bracoE: [-0.5, 0, 0], anteE: [0.5, 0, 0], bracoD: [-0.9, 0, 0], anteD: [0.9, 0, 0],
  coxaE: [0.4, 0, 0], pernaE: [0.3, 0, 0], coxaD: [0.7, 0, 0], pernaD: [0.6, 0, 0],
});
const B_TOMBA = P({ rot: [0, 0, 0.5], pos: [0.1, 0, -0.2], quadril: [-0.1, 0.2, 0], cabeca: [0.4, 0, 0.3], bracoE: [-0.4, 0, 0.5], coxaE: [0, 0, 0.5] });
const B_QUEDA = clipe([[0, B_ATINGIDO_P], [0.4, B_TOMBA, sai], [0.8, B_DEITADO, entra], [0.9, P_sobe(B_DEITADO, 0.08), sai], [1, B_DEITADO, entra]]);
function P_sobe(p: Pose, dy: number): Pose {
  const s = copiarPose(p, novaPose());
  s.c.pos[1] += dy;
  return s;
}
const B_ERGUER = clipe([[0, B_DEITADO], [0.4, B_TOMBA, suave], [0.7, B_APARAR_P, suave], [0.88, B_UIVO, volta], [1, B_PARADO, suave]]);
const B_VIT_PULO = P({
  pos: [0, 0.3, 0], quadril: [-0.3, 0, 0], pescoco: [-0.5, 0, 0], cabeca: [-0.4, 0, 0],
  bracoE: [-1.0, 0, 0.1], anteE: [1.5, 0, 0], bracoD: [-1.0, 0, -0.1], anteD: [1.5, 0, 0], solto: 1,
});
const B_VITORIA = clipe([[0, B_PARADO], [0.12, B_APARAR_P, sai], [0.26, B_VIT_PULO, estalo], [0.4, B_GUARDA, entra], [0.55, B_UIVO, volta], [1, B_UIVO]]);

/** Pose da besta (quadrúpede). */
export function amostrarBesta(anim: AnimNome, t: number, fase: number, variante: number, s: Pose): Pose {
  const c = s.c;
  switch (anim) {
    case 'parado': {
      zerar(s);
      const r = Math.sin(t * 2.1);
      c.coluna[0] = 0.02 * r; c.pescoco[0] = -0.05 * r; c.cabeca[1] = 0.15 * Math.sin(t * 0.7); c.cabeca[2] = 0.06 * Math.sin(t * 0.5);
      break;
    }
    case 'guarda': {
      copiarPose(B_GUARDA, s);
      const q = Math.sin(t * 7);
      c.quadril[0] += 0.03 * q; c.cabeca[2] = 0.05 * Math.sin(t * 23); c.bracoE[0] -= 0.05 * q; c.anteE[0] += 0.1 * q; c.bracoD[0] -= 0.05 * q; c.anteD[0] += 0.1 * q;
      break;
    }
    case 'andar': {
      zerar(s);
      const f = t * 7.5;
      const se = Math.sin(f); const ce = Math.cos(f);
      // trote: diagonais juntas
      c.bracoE[0] = -0.45 * se; c.anteE[0] = 0.7 * Math.max(0, ce);
      c.coxaD[0] = -0.45 * se; c.pernaD[0] = 0.1 + 0.7 * Math.max(0, ce);
      c.bracoD[0] = 0.45 * se; c.anteD[0] = 0.7 * Math.max(0, -ce);
      c.coxaE[0] = 0.45 * se; c.pernaE[0] = 0.1 + 0.7 * Math.max(0, -ce);
      c.quadril[1] = 0.06 * se; c.peito[1] = -0.1 * se; c.pescoco[0] = 0.05 * Math.sin(f * 2); c.quadril[2] = 0.03 * ce;
      break;
    }
    case 'correr': {
      zerar(s);
      const f = t * 13;
      const sf = Math.sin(f); const st = Math.sin(f - 1.9);
      // galope: a frente junta, depois a traseira
      c.bracoE[0] = -0.2 - 0.95 * sf; c.bracoD[0] = -0.2 - 0.95 * Math.sin(f - 0.35);
      c.anteE[0] = 0.9 * Math.max(0, Math.cos(f)); c.anteD[0] = 0.9 * Math.max(0, Math.cos(f - 0.35));
      c.coxaE[0] = 0.1 - 0.95 * st; c.coxaD[0] = 0.1 - 0.95 * Math.sin(f - 2.25);
      c.pernaE[0] = 0.2 + 0.9 * Math.max(0, Math.cos(f - 1.9)); c.pernaD[0] = 0.2 + 0.9 * Math.max(0, Math.cos(f - 2.25));
      c.quadril[0] = 0.14 * Math.sin(f - 0.9); c.coluna[0] = -0.12 * Math.sin(f - 0.9); c.pescoco[0] = 0.2 - 0.1 * sf;
      c.pos[1] = 0.1 * Math.abs(Math.sin(f * 0.5));
      break;
    }
    case 'ataque': B_ATAQUE(fase, s); break;
    case 'conjurar': {
      B_CONJURAR(fase, s);
      if (fase > 0.4 && fase < 0.8) c.cabeca[2] = 0.05 * Math.sin(t * 40);
      break;
    }
    case 'investida': B_INVESTIDA(fase, s); break;
    case 'atingido': {
      B_ATINGIDO(fase, s);
      if (fase < 0.5) c.pos[0] = 0.03 * Math.sin(t * 70);
      break;
    }
    case 'aparar': B_APARAR(fase, s); break;
    case 'esquivar': B_ESQUIVAS[Math.abs(variante) % 2](fase, s); break;
    case 'caido': B_QUEDA(Math.min(1, t / TEMPO_QUEDA), s); break;
    case 'erguer': B_ERGUER(fase, s); break;
    case 'vitoria': B_VITORIA(fase, s); break;
  }
  return s;
}
