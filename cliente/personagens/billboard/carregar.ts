// Carregamento do billboard: manifesto (rede + cache), texturas de sprite (cache por URL com
// contagem de uso) e resolução de quadros (pe/alturaPx medidos pelo alfa quando o manifesto pede).
import * as THREE from 'three';
import type { DirecaoSprite, ManifestoSprite, PoseDirecao, PoseSprite, QuadroSprite, VisualPersonagem } from '../../../shared/tipos';
import { escolherPose, manifestoLegado, validarManifesto } from '../../../shared/sprites';
import { Cache } from '../comum';

// ---------- medição do alfa (pe/alturaPx = 0 pedem isto) ----------
interface Caixa { x0: number; y0: number; x1: number; y1: number }
const CAIXA_CHEIA: Caixa = { x0: 0, y0: 0, x1: 1, y1: 1 };

/** Retângulo (em fração da imagem) dos pixels com alfa > limiar. Imagem de outra origem → caixa cheia. */
export function medirAlfa(img: CanvasImageSource, w: number, h: number, limiar = 48): Caixa {
  try {
    const ah = Math.min(256, h);
    const aw = Math.max(1, Math.round((w / h) * ah));
    const tela = document.createElement('canvas');
    tela.width = aw;
    tela.height = ah;
    const g = tela.getContext('2d', { willReadFrequently: true });
    if (!g) return CAIXA_CHEIA;
    g.drawImage(img, 0, 0, aw, ah);
    const d = g.getImageData(0, 0, aw, ah).data;
    let x0 = aw; let y0 = ah; let x1 = -1; let y1 = -1;
    for (let y = 0; y < ah; y++) {
      for (let x = 0; x < aw; x++) {
        if (d[(y * aw + x) * 4 + 3] > limiar) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return CAIXA_CHEIA;
    return { x0: x0 / aw, y0: y0 / ah, x1: (x1 + 1) / aw, y1: (y1 + 1) / ah };
  } catch {
    return CAIXA_CHEIA;
  }
}

/** Campo de distância da borda opaca: 0 na borda/fora → ~0,5 no fundo do corpo (canal R de uma textura).
 *  Gerado uma vez por sprite (amostrado a ≤128 px de altura, transformada de distância por chamfer). */
export function campoDistancia(img: CanvasImageSource, w: number, h: number): THREE.Texture {
  const ah = Math.min(128, h);
  const aw = Math.max(1, Math.round((w / h) * ah));
  const tela = document.createElement('canvas');
  tela.width = aw;
  tela.height = ah;
  const g = tela.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, aw, ah);
  const d = g.getImageData(0, 0, aw, ah).data;
  const INF = 1e9;
  const dist = new Float32Array(aw * ah);
  for (let i = 0; i < aw * ah; i++) dist[i] = d[i * 4 + 3] > 96 ? INF : 0;
  // chamfer 3-4 em duas passagens (distância dentro da silhueta até a borda)
  const passo = (x0: number, x1: number, y0: number, y1: number, dx: number, dy: number) => {
    for (let y = y0; y !== y1; y += dy) {
      for (let x = x0; x !== x1; x += dx) {
        const i = y * aw + x;
        let m = dist[i];
        if (x - dx >= 0 && x - dx < aw) m = Math.min(m, dist[i - dx] + 1);
        if (y - dy >= 0 && y - dy < ah) {
          m = Math.min(m, dist[i - dy * aw] + 1);
          const diag = i - dy * aw - dx;
          if (x - dx >= 0 && x - dx < aw) m = Math.min(m, dist[diag] + 1.4);
        }
        dist[i] = m;
      }
    }
  };
  passo(0, aw, 0, ah, 1, 1);
  passo(aw - 1, -1, ah - 1, -1, -1, -1);
  const saida = g.createImageData(aw, ah);
  const ESC = 24; // px da amostra até saturar (em 0,5)
  for (let i = 0; i < aw * ah; i++) {
    const v = Math.min(1, dist[i] / ESC) * 0.5 * 255;
    saida.data[i * 4] = v; saida.data[i * 4 + 1] = v; saida.data[i * 4 + 2] = v; saida.data[i * 4 + 3] = 255;
  }
  const tela2 = document.createElement('canvas');
  tela2.width = aw;
  tela2.height = ah;
  tela2.getContext('2d')!.putImageData(saida, 0, 0);
  const tex = new THREE.CanvasTexture(tela2);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.userData.compartilhada = true;
  return tex;
}

// ---------- sprite carregado ----------
export interface Sprite {
  tex: THREE.Texture;
  /** campo de distância da borda (sombra/rim que seguem a forma) */
  sombra: THREE.Texture;
  /** largura/altura da imagem inteira em px */
  w: number;
  h: number;
  /** caixa opaca (fração da imagem, y de cima) — usada quando o manifesto não informa pe/alturaPx */
  alfa: Caixa;
}

export const cacheSprites = new Cache<Sprite>((s) => { s.tex.dispose(); s.sombra.dispose(); });

/** Carrega (ou reusa) a textura de uma URL: sRGB, mipmaps ligados e anisotropia alta (sem serrilhado nem borrão). */
export const carregarSprite = (url: string): Promise<Sprite> => cacheSprites.pegar(url, async () => {
  const tex = await new THREE.TextureLoader().loadAsync(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.premultiplyAlpha = false; // borda reta: o shader escurece a franja para a tinta
  tex.userData.compartilhada = true;
  const img = tex.image as HTMLImageElement;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  return { tex, sombra: campoDistancia(img, w, h), w, h, alfa: medirAlfa(img, w, h) };
});

/** Textura que já existe (canvas de reserva): embrulha em Sprite sem passar pelo cache de URL. */
export function spriteDeCanvas(canvas: HTMLCanvasElement): Sprite {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.compartilhada = true;
  return { tex, sombra: campoDistancia(canvas, canvas.width, canvas.height), w: canvas.width, h: canvas.height, alfa: medirAlfa(canvas, canvas.width, canvas.height) };
}

// ---------- manifesto ----------
const cacheManifestos = new Cache<ManifestoSprite>(() => {});

/** Manifesto do visual: `visual.manifesto` (rede, validado) tem prioridade; senão converte o legado frente/costas. */
export async function manifestoDo(visual: VisualPersonagem): Promise<ManifestoSprite | null> {
  if (visual.manifesto) {
    try {
      return await cacheManifestos.pegar(visual.manifesto, async () => {
        const res = await fetch(visual.manifesto!);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json() as unknown;
        const erros = validarManifesto(json);
        if (erros.length) console.warn(`[billboard] manifesto ${visual.manifesto}:`, erros.join('; '));
        return json as ManifestoSprite;
      });
    } catch (erro) {
      console.warn(`[billboard] manifesto de ${visual.nome} falhou (${erro instanceof Error ? erro.message : String(erro)}), usando o legado`);
    }
  }
  return manifestoLegado(visual.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-'), visual);
}
export const soltarManifesto = (url: string | undefined): void => { if (url) cacheManifestos.soltar(url); };

// ---------- quadro resolvido (sprite + pivôs em px/metros) ----------
export interface QuadroResolvido {
  sprite: Sprite;
  /** recorte UV do quadro [u0, v0, u1, v1] (v para cima, flipY) */
  rect: THREE.Vector4;
  /** pivô dos pés em px DENTRO do recorte (0,0 = canto superior esquerdo do recorte) */
  pe: [number, number];
  /** px do topo da cabeça aos pés dentro do recorte */
  alturaPx: number;
  /** proporção largura/altura do recorte */
  proporcao: number;
  /** pivôs de efeito em px do recorte, quando a arte informa */
  mao?: [number, number]; peito?: [number, number];
  camadas: CamadaResolvida[];
}
export interface CamadaResolvida {
  parte: 'cabelo' | 'capa' | 'arma' | 'acessorio';
  sprite: Sprite;
  rect: THREE.Vector4;
  /** fixação em px do recorte do quadro */
  ancora: [number, number];
  /** pivô próprio da peça em px do recorte dela (onde ela gira) */
  pivo: [number, number];
  balanco: number;
  atras: boolean;
  /** tamanho do recorte da peça em px do quadro (mesma escala do corpo) */
  larguraPx: number; alturaPxCamada: number;
}

function rectUv(q: { rect?: [number, number, number, number] }, sprite: Sprite): { rect: THREE.Vector4; lx: number; ly: number } {
  // q.rect = [x, y, l, a] em px da imagem (y de cima) → UV com v para cima
  if (q.rect) {
    const [x, y, l, a] = q.rect;
    return { rect: new THREE.Vector4(x / sprite.w, 1 - (y + a) / sprite.h, (x + l) / sprite.w, 1 - y / sprite.h), lx: l, ly: a };
  }
  return { rect: new THREE.Vector4(0, 0, 1, 1), lx: sprite.w, ly: sprite.h };
}

/** Resolve um QuadroSprite do manifesto: carrega a textura e mede pe/alturaPx pelo alfa quando vêm em 0. */
export async function resolverQuadro(q: QuadroSprite): Promise<QuadroResolvido> {
  const sprite = await carregarSprite(q.arquivo);
  const { rect, lx, ly } = rectUv(q, sprite);
  const recorte = (p: [number, number]): [number, number] => q.rect ? [p[0] - q.rect[0], p[1] - q.rect[1]] : p;
  let pe: [number, number];
  let alturaPx: number;
  if (q.alturaPx > 0) {
    pe = recorte(q.pe);
    alturaPx = q.alturaPx;
  } else {
    // mede pelo alfa: pés = centro da base opaca; altura = caixa opaca vertical (em px do recorte)
    const a = sprite.alfa;
    const ax0 = q.rect ? Math.max(0, (a.x0 * sprite.w - q.rect[0])) : a.x0 * sprite.w;
    const ax1 = q.rect ? Math.min(lx, (a.x1 * sprite.w - q.rect[0])) : a.x1 * sprite.w;
    const ay0 = q.rect ? Math.max(0, (a.y0 * sprite.h - q.rect[1])) : a.y0 * sprite.h;
    const ay1 = q.rect ? Math.min(ly, (a.y1 * sprite.h - q.rect[1])) : a.y1 * sprite.h;
    pe = [(ax0 + ax1) / 2, ay1];
    alturaPx = Math.max(1, ay1 - ay0);
  }
  const camadas: CamadaResolvida[] = [];
  for (const c of q.camadas ?? []) {
    const sp = c.arquivo === q.arquivo ? sprite : await carregarSprite(c.arquivo);
    const rc = rectUv(c, sp);
    camadas.push({
      parte: c.parte, sprite: sp, rect: rc.rect,
      ancora: recorte(c.ancora),
      pivo: c.rect ? [rc.lx / 2, 0] : [rc.lx / 2, 0], // gira do topo (cabelo, capa, arma pendurada)
      balanco: c.balanco, atras: !!c.atras,
      larguraPx: rc.lx, alturaPxCamada: rc.ly,
    });
  }
  return {
    sprite, rect, pe, alturaPx, proporcao: lx / Math.max(1, ly),
    mao: q.mao ? recorte(q.mao) : undefined,
    peito: q.peito ? recorte(q.peito) : undefined,
    camadas,
  };
}

/** Resolve uma PoseDirecao inteira (todos os quadros). */
export const resolverPose = (pd: PoseDirecao): Promise<QuadroResolvido[]> => Promise.all(pd.quadros.map(resolverQuadro));

// ---------- pose + direção resolvidas ----------
export interface PoseResolvida { quadros: QuadroResolvido[]; fps: number; laco: boolean; impacto?: number }
export type PosesResolvidas = Map<PoseSprite, Map<DirecaoSprite, PoseResolvida>>;

/** Carrega todos os quadros do manifesto de uma vez (os PNGs ficam no cache compartilhado). */
export async function resolverManifesto(m: ManifestoSprite): Promise<PosesResolvidas> {
  const poses: PosesResolvidas = new Map();
  const tarefas: Promise<void>[] = [];
  for (const [pose, dirs] of Object.entries(m.poses) as [PoseSprite, Partial<Record<DirecaoSprite, PoseDirecao>>][]) {
    const porDir = new Map<DirecaoSprite, PoseResolvida>();
    poses.set(pose, porDir);
    for (const [dir, pd] of Object.entries(dirs) as [DirecaoSprite, PoseDirecao][]) {
      tarefas.push(resolverPose(pd).then((quadros) => { porDir.set(dir, { quadros, fps: pd.fps, laco: pd.laco, impacto: pd.impacto }); }));
    }
  }
  await Promise.all(tarefas);
  return poses;
}

/** Escolhe a pose/direção resolvida com os mesmos fallbacks de `escolherPose` (pose → parado; dir → frente). */
export function escolherResolvida(poses: PosesResolvidas, pose: PoseSprite, dir: DirecaoSprite): PoseResolvida | null {
  const daPose = poses.get(pose) ?? poses.get('parado');
  if (!daPose) return null;
  return daPose.get(dir) ?? daPose.get('frente') ?? poses.get('parado')?.get('frente') ?? null;
}

/** O manifesto tem quadros DESENHADOS para esta pose? (false → cai no plano com animação procedural) */
export const temPoseDesenhada = (m: ManifestoSprite, pose: PoseSprite): boolean => !!m.poses[pose] && Object.keys(m.poses[pose]!).length > 0;

// reexport para quem só importa o módulo do billboard
export { escolherPose };
