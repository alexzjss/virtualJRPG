// Manifesto de sprites do billboard: validação e conversão do formato antigo (frente/costas). Usado pelo cliente, servidor e CLI.
import type { DirecaoSprite, ManifestoSprite, PoseDirecao, PoseSprite, QuadroSprite, VisualPersonagem } from './tipos';
import { QUADROS_POSE } from './tipos';

export const DIRECOES: DirecaoSprite[] = ['frente', 'perfil', 'costas'];
export const POSES = Object.keys(QUADROS_POSE) as PoseSprite[];
/** poses em laço; as demais tocam uma vez */
export const POSES_LACO: PoseSprite[] = ['parado', 'andar', 'caido'];

const par = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const rect = (v: unknown): boolean => v === undefined || (Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number' && n >= 0));

/** Lista de problemas (vazia = válido). Exige pelo menos 'parado' de frente. */
export function validarManifesto(m: unknown): string[] {
  const erros: string[] = [];
  const o = m as Partial<ManifestoSprite> | null;
  if (!o || typeof o !== 'object') return ['manifesto: esperado um objeto'];
  if (o.versao !== 1) erros.push('versao: esperado 1');
  if (typeof o.id !== 'string' || !/^[a-z0-9-]+$/.test(o.id)) erros.push('id: minúsculas, números e hífen');
  if (typeof o.nome !== 'string' || !o.nome) erros.push('nome: obrigatório');
  if (typeof o.altura !== 'number' || o.altura < 0.3 || o.altura > 12) erros.push('altura: metros entre 0,3 e 12');
  if (typeof o.cor !== 'string' || !/^#[0-9a-f]{6}$/i.test(o.cor)) erros.push('cor: #rrggbb');
  if (!o.poses || typeof o.poses !== 'object') return [...erros, 'poses: obrigatório'];
  for (const [pose, dirs] of Object.entries(o.poses)) {
    if (!POSES.includes(pose as PoseSprite)) { erros.push(`poses.${pose}: pose desconhecida`); continue; }
    for (const [dir, pd] of Object.entries(dirs ?? {})) {
      const onde = `poses.${pose}.${dir}`;
      if (!DIRECOES.includes(dir as DirecaoSprite)) { erros.push(`${onde}: direção desconhecida`); continue; }
      const p = pd as PoseDirecao;
      if (!Array.isArray(p.quadros) || p.quadros.length === 0) { erros.push(`${onde}.quadros: ao menos 1`); continue; }
      if (typeof p.fps !== 'number' || p.fps < 0 || p.fps > 30) erros.push(`${onde}.fps: 0..30`);
      if (typeof p.laco !== 'boolean') erros.push(`${onde}.laco: booleano`);
      if (p.impacto !== undefined && (p.impacto < 0 || p.impacto >= p.quadros.length)) erros.push(`${onde}.impacto: índice fora dos quadros`);
      p.quadros.forEach((q: QuadroSprite, i) => {
        const oq = `${onde}.quadros[${i}]`;
        if (typeof q.arquivo !== 'string' || !q.arquivo) erros.push(`${oq}.arquivo: obrigatório`);
        if (!rect(q.rect)) erros.push(`${oq}.rect: [x, y, l, a]`);
        if (!par(q.pe)) erros.push(`${oq}.pe: [x, y]`);
        if (typeof q.alturaPx !== 'number' || q.alturaPx <= 0) erros.push(`${oq}.alturaPx: > 0`);
        for (const c of q.camadas ?? []) if (!c.arquivo || !par(c.ancora) || !rect(c.rect)) erros.push(`${oq}.camadas: arquivo, ancora e rect válidos`);
      });
    }
  }
  if (!o.poses.parado?.frente) erros.push('poses.parado.frente: obrigatório');
  return erros;
}

/** Formato antigo (1 PNG de frente e 1 de costas) como manifesto de uma pose. pe/alturaPx = 0 pedem medição pelo alfa no cliente. */
export function manifestoLegado(id: string, v: VisualPersonagem): ManifestoSprite | null {
  if (!v.sprites) return null;
  const q = (arquivo: string): PoseDirecao => ({ quadros: [{ arquivo, pe: [0, 0], alturaPx: 0 }], fps: 0, laco: true });
  return {
    versao: 1, id, nome: v.nome, altura: 1.7 * (v.escala ?? 1), cor: v.cor, retrato: v.sprites.retrato,
    poses: { parado: { frente: q(v.sprites.frente), costas: q(v.sprites.costas) } },
  };
}

/** Melhor quadro disponível: pose pedida → 'parado'; direção pedida → frente (perfil cai em frente; costas em frente). */
export function escolherPose(m: ManifestoSprite, pose: PoseSprite, dir: DirecaoSprite): PoseDirecao {
  const daPose = m.poses[pose] ?? m.poses.parado!;
  return daPose[dir] ?? daPose.frente ?? m.poses.parado!.frente!;
}
