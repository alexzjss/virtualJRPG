// Lógica pura do rig billboard (sem three.js): escolha de direção com histerese, mapeamento
// AnimNome → PoseSprite e linha do tempo dos quadros (animação "em dois").
// Separada do rig para ser testável em vitest.
import type { DirecaoSprite, PoseSprite } from '../../../shared/tipos';
import type { AnimNome } from '../../nucleo/contratos';

// ---------- direção ----------
export interface EscolhaDir {
  dir: DirecaoSprite;
  /** perfil espelhado: true quando o personagem olha para a esquerda da tela (a arte de perfil olha para a direita) */
  espelho: boolean;
}
/** faixas de |rel| (rad): <60° frente · 60–120° perfil · >120° costas, com margem de histerese de ~8° */
const LIM_FP = Math.PI / 3;
const LIM_PC = (2 * Math.PI) / 3;
const MARGEM = 0.14;

/**
 * Direção do sprite a partir de `rel` = yaw do personagem − direção da câmera (rad, −π..π).
 * A histerese deixa a faixa atual "mais larga": só troca depois de cruzar a fronteira + margem.
 */
export function escolherDirecao(rel: number, atual: EscolhaDir): EscolhaDir {
  const a = Math.abs(rel);
  const s = Math.sin(rel);
  let dir = atual.dir;
  if (dir === 'frente') {
    if (a > LIM_FP + MARGEM) dir = a >= LIM_PC + MARGEM ? 'costas' : 'perfil';
  } else if (dir === 'costas') {
    if (a < LIM_PC - MARGEM) dir = a <= LIM_FP - MARGEM ? 'frente' : 'perfil';
  } else {
    if (a < LIM_FP - MARGEM) dir = 'frente';
    else if (a > LIM_PC + MARGEM) dir = 'costas';
  }
  // espelho: em perfil decide pelo lado; nas outras mantém até o ângulo ficar claramente de lado
  let espelho = atual.espelho;
  if (dir === 'perfil') espelho = s > 0;
  else if (Math.abs(s) > 0.5) espelho = s > 0;
  else if (Math.abs(s) > 0.16) espelho = espelho ? s > -0.05 : s > 0.05;
  return { dir, espelho };
}

// ---------- animação → pose ----------
export interface PedidoPose {
  pose: PoseSprite;
  /** tocar os quadros de trás para frente (ex.: erguer = atingido invertido) */
  reverso?: boolean;
  /** multiplicador de velocidade da troca de quadros (correr = andar mais rápido) */
  vel?: number;
}
export const MAPA_ANIM_POSE: Record<AnimNome, PedidoPose> = {
  parado: { pose: 'parado' },
  andar: { pose: 'andar' },
  correr: { pose: 'andar', vel: 1.6 },
  guarda: { pose: 'parado' },
  ataque: { pose: 'ataque' },
  investida: { pose: 'ataque', vel: 1.15 },
  conjurar: { pose: 'conjurar' },
  atingido: { pose: 'atingido' },
  aparar: { pose: 'aparar' },
  esquivar: { pose: 'esquivar' },
  caido: { pose: 'caido' },
  vitoria: { pose: 'vitoria' },
  erguer: { pose: 'atingido', reverso: true },
};
export const poseDeAnim = (anim: AnimNome): PedidoPose => MAPA_ANIM_POSE[anim];

// ---------- linha do tempo dos quadros ----------
/**
 * Índice do quadro a mostrar. "Em dois": o quadro só troca quando o relógio cruza o passo do fps;
 * nunca interpola. Nas poses de uma vez só, os quadros até `impacto` tocam no fps e o quadro de
 * impacto é segurado até faltar só o tempo dos quadros restantes (impacto segurado 2–4+ quadros).
 * `t` em segundos, `dur` = duração total da animação (já com velocidade aplicada), `laco` da pose.
 */
export function quadroIndex(pd: { quadros: readonly unknown[]; fps: number; laco: boolean; impacto?: number }, t: number, dur: number, laco: boolean): number {
  const n = pd.quadros.length;
  if (n <= 1) return 0;
  const fps = pd.fps > 0 ? pd.fps : 12;
  if (laco) return Math.floor(Math.max(0, t) * fps) % n;
  const imp = pd.impacto !== undefined ? Math.min(pd.impacto, n - 1) : n - 1;
  const tImp = imp / fps;                  // instante em que o quadro de impacto aparece
  const tPos = (n - 1 - imp) / fps;        // tempo que os quadros depois do impacto precisam
  let i: number;
  if (t < tImp) i = Math.floor(t * fps);
  else if (tPos <= 0 || t < dur - tPos) i = imp; // segura o impacto
  else i = imp + 1 + Math.floor((t - (dur - tPos)) * fps);
  return Math.max(0, Math.min(n - 1, i));
}
