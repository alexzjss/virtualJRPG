// Rig procedural: boneco 3D cel-shaded montado por código (humanoide, colosso, espectro e besta).
// Peças rígidas presas a um esqueleto de grupos; poses vêm de poses.ts. Nenhuma malha usa escala (o contorno expande em espaço local).
import * as THREE from 'three';
import type { Ancora, AnimNome, Rig } from '../nucleo/contratos';
import type { VisualPersonagem } from '../../shared/tipos';
import { aparenciaDe, type Aparencia } from './aparencias';
import {
  Animador, Cache, contornoTinta, criarSombra, curvas, descartarArvore, efeitosAnim, limitar, materialCelRim, olharRaiz, tom, yawMundo,
  type EfeitosAnim, type Rim,
} from './comum';
import { amostrarBesta, amostrarHumanoide, copiarPose, JUNTAS, misturarPose, novaPose, type EstiloAtaque, type Junta, type Pose } from './poses';

type Arma = NonNullable<VisualPersonagem['arma']>;
type V3 = [number, number, number];

// ---------- oficina: materiais e peças de um rig ----------
/** Guarda os materiais de um rig (um por cor) e cria peças com contorno. Também usada pelo rig VRM para a arma. */
export class Oficina {
  readonly rim: Rim;
  readonly mats: THREE.MeshToonMaterial[] = [];
  private porCor = new Map<string, THREE.MeshToonMaterial>();
  constructor(readonly tema: string) {
    this.rim = { value: new THREE.Color(tema) };
  }

  mat(cor: string, emissivo?: string, lados: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
    const chave = `${cor}|${emissivo ?? ''}|${lados}`;
    let m = this.porCor.get(chave);
    if (!m) {
      // panos de dois lados (capa, cabelo) ficam sem rim: em ângulo rasante ele tomaria a peça inteira
      m = materialCelRim(cor, lados === THREE.DoubleSide ? SEM_RIM : this.rim, { emissivo, lados });
      m.userData.emissivoBase = new THREE.Color(emissivo ?? '#000000');
      this.porCor.set(chave, m);
      this.mats.push(m);
    }
    return m;
  }

  peca(geo: THREE.BufferGeometry, mat: THREE.Material, pai: THREE.Object3D, pos?: V3, esp = 0.011): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (esp > 0) contornoTinta(m, esp);
    pai.add(m);
    return m;
  }
}

const SEM_RIM: Rim = { value: new THREE.Color(0, 0, 0) };

const osso = (nome: string, pai: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group => {
  const g = new THREE.Group();
  g.name = nome;
  g.position.set(x, y, z);
  pai.add(g);
  return g;
};

// ---------- geometrias ----------
/** Membro afilado: começa na origem e desce até -L. */
const geoMembro = (r0: number, r1: number, L: number, seg = 10) => new THREE.CylinderGeometry(r0, r1, L, seg, 1).translate(0, -L / 2, 0);
/** Tronco de seção elíptica entre y0 e y1 (meias-larguras e meias-profundidades em cima e embaixo). */
function geoTorso(lCima: number, lBaixo: number, pCima: number, pBaixo: number, y0: number, y1: number, aberto = false): THREE.BufferGeometry {
  const h = y1 - y0;
  const g = new THREE.CylinderGeometry(1, 1, h, 16, 1, aberto);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / h + 0.5;
    p.setXYZ(i, p.getX(i) * (lBaixo + (lCima - lBaixo) * k), p.getY(i) + (y0 + y1) / 2, p.getZ(i) * (pBaixo + (pCima - pBaixo) * k));
  }
  return g;
}
/** Cabeça anime: esfera com o queixo afilado. Com `parte`, só um recorte (calota do cabelo, máscara do rosto). */
function geoCabeca(r: number, parte?: { phi0: number; phiL: number; th0: number; thL: number }): THREE.BufferGeometry {
  const g = parte
    ? new THREE.SphereGeometry(r, 20, 12, parte.phi0, parte.phiL, parte.th0, parte.thL)
    : new THREE.SphereGeometry(r, 20, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i); let y = p.getY(i); let z = p.getZ(i);
    if (y < 0) {
      const k = -y / r;
      x *= 1 - 0.27 * k ** 1.6;
      z *= 1 - 0.16 * k ** 1.6;
      if (z > 0) z += 0.1 * r * Math.sin(Math.PI * Math.min(1, k)) * 0.6; // queixo levemente projetado
    }
    x *= 0.95; y *= 1.1;
    p.setXYZ(i, x, y, z);
  }
  return g;
}
/** Mecha: cone achatado com a base na origem apontando para +Y. */
const geoMecha = (r: number, L: number, achatar = 0.6) => new THREE.ConeGeometry(r, L, 5, 1).translate(0, L / 2, 0).scale(1, 1, achatar);

const aleatorio = (i: number, semente = 1) => {
  const v = Math.sin(i * 127.1 + semente * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// ---------- rosto (atlas de expressões em canvas) ----------
const EXPRESSOES = ['neutro', 'serio', 'grito', 'dor', 'piscar', 'feliz'] as const;
type Expressao = typeof EXPRESSOES[number];
const CELULA = 256;

function desenharRostoAnime(g: CanvasRenderingContext2D, e: Expressao, ap: Aparencia): void {
  const tinta = '#1c2030';
  const sobrancelha = tom(ap.cabelo, -0.25);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const ex = 128 + s * 47;
    const ey = 142;
    // sobrancelha: s = -1 é o olho à esquerda de quem vê
    const bravo = e === 'serio' || e === 'grito' ? 1 : e === 'dor' ? -0.8 : e === 'feliz' ? -0.3 : 0.15;
    g.strokeStyle = sobrancelha;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(ex + s * 27, ey - 44 - bravo * 7);
    g.quadraticCurveTo(ex, ey - 50 + bravo * 2, ex - s * 22, ey - 42 + bravo * 11);
    g.stroke();

    if (e === 'piscar' || e === 'feliz') {
      g.strokeStyle = tinta;
      g.lineWidth = 6;
      g.beginPath();
      const d = e === 'feliz' ? -1 : 1;
      g.moveTo(ex - 25, ey + 2 * d);
      g.quadraticCurveTo(ex, ey + 18 * d, ex + 25, ey + 2 * d);
      g.stroke();
      continue;
    }
    if (e === 'dor') {
      g.strokeStyle = tinta;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(ex + s * 24, ey - 16);
      g.lineTo(ex - s * 16, ey);
      g.lineTo(ex + s * 24, ey + 16);
      g.stroke();
      continue;
    }
    const abertura = e === 'serio' ? 0.74 : e === 'grito' ? 0.86 : 1;
    const ry = 28 * abertura;
    // esclera + íris (recortada pela esclera)
    g.save();
    g.beginPath();
    g.ellipse(ex, ey, 25, ry, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#fbfbff';
    g.fillRect(ex - 30, ey - 34, 60, 68);
    const grad = g.createLinearGradient(0, ey - 24, 0, ey + 26);
    grad.addColorStop(0, tom(ap.olhos, -0.6));
    grad.addColorStop(0.55, ap.olhos);
    grad.addColorStop(1, tom(ap.olhos, 0.35));
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(ex - s * 2, ey + 3, e === 'grito' ? 14 : 18, e === 'grito' ? 19 : 24, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#10121c';
    g.beginPath();
    g.ellipse(ex - s * 2, ey + 3, e === 'grito' ? 5 : 7.5, e === 'grito' ? 8 : 12, 0, 0, Math.PI * 2);
    g.fill();
    // sombra da pálpebra
    g.fillStyle = 'rgba(40,44,80,0.28)';
    g.fillRect(ex - 30, ey - 34, 60, 34 - ry + 12);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(ex - 8, ey - 8, 6, 0, Math.PI * 2);
    g.arc(ex + 7, ey + 11, 3, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // cílio de cima grosso + linha de baixo fina
    g.strokeStyle = tinta;
    g.lineWidth = 7.5;
    g.beginPath();
    g.moveTo(ex + s * 30, ey - ry * 0.25 + 3);
    g.quadraticCurveTo(ex + s * 22, ey - ry - 3, ex, ey - ry - 2);
    g.quadraticCurveTo(ex - s * 20, ey - ry - 1, ex - s * 26, ey - ry * 0.35);
    g.stroke();
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(ex - 15, ey + ry);
    g.quadraticCurveTo(ex, ey + ry + 3, ex + 15, ey + ry);
    g.stroke();
  }
  // nariz
  g.strokeStyle = 'rgba(120,70,60,0.75)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(130, 182);
  g.lineTo(134, 190);
  g.stroke();
  // boca
  g.strokeStyle = tinta;
  g.lineWidth = 3.5;
  g.beginPath();
  if (e === 'grito' || e === 'dor') {
    g.fillStyle = '#7a1f2a';
    g.ellipse(128, 217, e === 'grito' ? 17 : 12, e === 'grito' ? 15 : 10, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.fillRect(117, 205, 22, 5);
  } else if (e === 'feliz') {
    g.fillStyle = '#7a1f2a';
    g.moveTo(108, 208);
    g.quadraticCurveTo(128, 236, 148, 208);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (e === 'serio') {
    g.moveTo(114, 216);
    g.quadraticCurveTo(128, 211, 142, 216);
    g.stroke();
  } else {
    g.moveTo(118, 214);
    g.quadraticCurveTo(128, 217, 138, 214);
    g.stroke();
  }
  if (ap.cicatriz) {
    g.strokeStyle = 'rgba(170,95,80,0.85)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(52, 168); g.lineTo(122, 184);
    for (let i = 0; i < 5; i++) { g.moveTo(62 + i * 13, 162 + i * 3); g.lineTo(58 + i * 13, 180 + i * 3); }
    g.stroke();
  }
}

function desenharRostoMonstro(g: CanvasRenderingContext2D, e: Expressao, ap: Aparencia): void {
  g.shadowColor = ap.olhos;
  g.shadowBlur = 14;
  for (const s of [-1, 1]) {
    const ex = 128 + s * 46;
    const ey = 140;
    const h = e === 'piscar' ? 2 : e === 'dor' ? 6 : e === 'grito' ? 20 : 13;
    g.fillStyle = ap.olhos;
    g.beginPath();
    g.moveTo(ex - s * 28, ey + 10);
    g.quadraticCurveTo(ex, ey - h * 1.2, ex + s * 30, ey - 18);
    g.quadraticCurveTo(ex + s * 6, ey + h, ex - s * 28, ey + 10);
    g.fill();
    if (e !== 'piscar') {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(ex + s * 4, ey - 3, 9, Math.max(2, h * 0.3), -s * 0.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (ap.chifres) {
    // boca rachada do colosso
    const a = e === 'grito' ? 14 : e === 'dor' ? 8 : 3;
    g.fillStyle = ap.olhos;
    g.beginPath();
    g.moveTo(92, 212);
    for (let i = 0; i <= 6; i++) g.lineTo(92 + i * 12, 212 - (i % 2 ? a : 0));
    for (let i = 6; i >= 0; i--) g.lineTo(92 + i * 12, 216 + (i % 2 ? 0 : a));
    g.closePath();
    g.fill();
  }
  g.shadowBlur = 0;
}

const cacheRostos = new Cache<THREE.CanvasTexture>((t) => t.dispose());
function criarAtlasRosto(ap: Aparencia): THREE.CanvasTexture {
  const tela = document.createElement('canvas');
  tela.width = CELULA * 3;
  tela.height = CELULA * 2;
  const g = tela.getContext('2d')!;
  EXPRESSOES.forEach((e, i) => {
    g.save();
    g.translate((i % 3) * CELULA, Math.floor(i / 3) * CELULA);
    g.beginPath();
    g.rect(0, 0, CELULA, CELULA);
    g.clip();
    if (ap.rosto === 'anime') desenharRostoAnime(g, e, ap);
    else desenharRostoMonstro(g, e, ap);
    g.restore();
  });
  const tex = new THREE.CanvasTexture(tela);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------- armas ----------
export interface ArmaMontada { direita: THREE.Group | null; esquerda: THREE.Group | null; ponta: THREE.Object3D }
/**
 * Monta a arma no referencial da mão pendente (origem no pulso, a mão desce em -Y, +Z para a frente).
 * `m` é o comprimento da mão. Devolve os grupos para prender em cada mão e o ponto da ponta.
 */
export function criarArma(of: Oficina, tipo: Arma, m = 0.08): ArmaMontada {
  const punho: V3 = [0, -m * 0.55, 0];
  const dir = new THREE.Group();
  dir.position.set(...punho);
  const ponta = new THREE.Object3D();
  const aco = of.mat('#dfe8ef', '#20262c');
  const escuro = of.mat('#23252e');
  switch (tipo) {
    case 'katana': {
      dir.rotation.x = -0.3;
      of.peca(new THREE.CylinderGeometry(0.014, 0.016, 0.24, 8).rotateX(Math.PI / 2), escuro, dir, [0, 0, 0.03], 0.006);
      of.peca(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 10).rotateX(Math.PI / 2), of.mat('#c8a85a'), dir, [0, 0, 0.155], 0.006);
      of.peca(new THREE.BoxGeometry(0.008, 0.032, 0.86), aco, dir, [0, 0.004, 0.59], 0.007);
      ponta.position.set(0, 0, 1.02);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'cajado': {
      dir.rotation.x = -0.6;
      of.peca(new THREE.CylinderGeometry(0.014, 0.018, 1.5, 8).rotateX(Math.PI / 2), of.mat('#5b4336'), dir, [0, 0, 0.2], 0.007);
      of.peca(new THREE.TorusGeometry(0.075, 0.012, 6, 14), of.mat('#c8a85a'), dir, [0, 0, 1.02], 0.006);
      of.peca(new THREE.SphereGeometry(0.05, 12, 10), of.mat(of.tema, of.tema), dir, [0, 0, 1.02], 0);
      ponta.position.set(0, 0, 1.02);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'revolver': {
      // cano paralelo ao antebraço (aponta para onde o braço aponta), acima do punho
      of.peca(new THREE.BoxGeometry(0.026, 0.05, 0.085), of.mat('#5b4336'), dir, [0, 0, 0.005], 0.006);
      of.peca(new THREE.CylinderGeometry(0.026, 0.026, 0.06, 8), escuro, dir, [0, -0.045, 0.055], 0.006);
      of.peca(new THREE.CylinderGeometry(0.011, 0.012, 0.2, 8), aco, dir, [0, -0.16, 0.06], 0.006);
      ponta.position.set(0, -0.27, 0.06);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'manoplas':
    case 'garras': {
      const esq = new THREE.Group();
      esq.position.set(...punho);
      for (const g of [dir, esq]) {
        if (tipo === 'manoplas') {
          of.peca(new THREE.BoxGeometry(0.105, 0.115, 0.11), of.mat('#8b93a3', '#161a22'), g, [0, 0, 0], 0.008);
          of.peca(new THREE.BoxGeometry(0.115, 0.03, 0.118), of.mat(of.tema, tom(of.tema, -0.6)), g, [0, -0.035, 0], 0.006);
          of.peca(new THREE.CylinderGeometry(0.058, 0.05, 0.08, 10), escuro, g, [0, 0.085, 0], 0.007);
        } else {
          for (let i = -1; i <= 1; i++) {
            const garra = of.peca(new THREE.ConeGeometry(0.013, 0.2, 5).rotateX(Math.PI), aco, g, [i * 0.028, -0.12, 0.02], 0.006);
            garra.rotation.x = -0.25;
          }
        }
      }
      ponta.position.set(0, tipo === 'garras' ? -0.22 : -0.06, tipo === 'garras' ? 0.07 : 0);
      dir.add(ponta);
      return { direita: dir, esquerda: esq, ponta };
    }
    default:
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
  }
}

export function estiloAtaqueDe(arma: Arma | undefined): EstiloAtaque {
  if (arma === 'revolver') return 'tiro';
  if (arma === 'katana' || arma === 'cajado' || arma === 'garras') return 'corte';
  return 'soco';
}

// ---------- balanço secundário ----------
interface Balanco {
  obj: THREE.Object3D;
  base: THREE.Quaternion;
  /** direção de repouso no referencial do pai */
  dir: THREE.Vector3;
  ganho: number;
  onda: number;
  fase: number;
  /** rotação extra em X (rad), ex.: aba que acompanha a coxa */
  extra?: () => number;
}

// ---------- montagem ----------
interface Medidas {
  quadrilY: number; coluna: number; peito: number; pescoco: number;
  ombroX: number; ombroY: number; braco: number; ante: number; mao: number;
  coxaX: number; coxa: number; perna: number; tornozelo: number;
  rCabeca: number; larg: number; prof: number; rBraco: number; rPerna: number;
}
const HUMANO: Medidas = {
  quadrilY: 0.9, coluna: 0.12, peito: 0.16, pescoco: 0.19, ombroX: 0.185, ombroY: 0.15, braco: 0.27, ante: 0.25, mao: 0.08,
  coxaX: 0.09, coxa: 0.42, perna: 0.4, tornozelo: 0.05, rCabeca: 0.146, larg: 0.18, prof: 0.1, rBraco: 0.046, rPerna: 0.066,
};
const COLOSSO: Medidas = {
  quadrilY: 0.72, coluna: 0.16, peito: 0.24, pescoco: 0.3, ombroX: 0.37, ombroY: 0.2, braco: 0.36, ante: 0.38, mao: 0.13,
  coxaX: 0.16, coxa: 0.33, perna: 0.31, tornozelo: 0.05, rCabeca: 0.115, larg: 0.33, prof: 0.2, rBraco: 0.085, rPerna: 0.11,
};
const ESPECTRO: Medidas = { ...HUMANO, quadrilY: 1.0, braco: 0.3, ante: 0.32, rBraco: 0.03, larg: 0.15 };

interface Montagem {
  corpo: THREE.Group;
  juntas: Record<Junta, THREE.Object3D>;
  /** pontos de contato com o chão (vazio = flutua) */
  pes: THREE.Object3D[];
  tornozelo: number;
  quadrilY: number;
  altura: number;
  balancos: Balanco[];
  cauda: THREE.Object3D[];
  mandibula: THREE.Object3D | null;
  rosto: { mat: THREE.MeshBasicMaterial; tex: THREE.Texture; chave: string } | null;
  ancoras: { peito: THREE.Object3D; cabeca: THREE.Object3D; mao: THREE.Object3D; arma: THREE.Object3D };
  raioSombra: number;
  flutua: boolean;
}

async function montarHumanoide(v: VisualPersonagem, ap: Aparencia, of: Oficina): Promise<Montagem> {
  const colosso = v.forma === 'colosso';
  const espectro = v.forma === 'espectro';
  const m = colosso ? COLOSSO : espectro ? ESPECTRO : HUMANO;
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  const balancos: Balanco[] = [];
  const J = {} as Record<Junta, THREE.Object3D>;
  const pele = of.mat(ap.pele);
  const roupa = of.mat(ap.roupa);
  const calca = of.mat(ap.calca);
  const detalhe = of.mat(ap.detalhe, colosso || espectro ? ap.detalhe : undefined);
  const esp = colosso ? 0.016 : 0.011;

  const balanco = (obj: THREE.Object3D, dir: V3, ganho: number, onda = 0, extra?: () => number) => {
    balancos.push({ obj, base: obj.quaternion.clone(), dir: new THREE.Vector3(...dir).normalize(), ganho, onda, fase: balancos.length * 1.7, extra });
  };

  // ----- tronco -----
  J.quadril = osso('quadril', corpo, 0, m.quadrilY, 0);
  J.coluna = osso('coluna', J.quadril, 0, m.coluna, 0);
  J.peito = osso('peito', J.coluna, 0, m.peito, 0);
  J.pescoco = osso('pescoco', J.peito, 0, m.pescoco, 0);
  J.cabeca = osso('cabeca', J.pescoco, 0, 0.05, 0);

  if (!espectro) of.peca(geoTorso(m.larg * 0.84, m.larg * 0.9, m.prof * 0.95, m.prof, -0.11, m.coluna + 0.01), calca, J.quadril, undefined, esp);
  of.peca(geoTorso(m.larg * 0.9, m.larg * 0.8, m.prof, m.prof * 0.93, -0.03, m.peito + 0.02), roupa, J.coluna, undefined, esp);
  of.peca(geoTorso(m.larg * 1.04, m.larg * 0.9, m.prof * 1.02, m.prof, -0.02, m.pescoco - 0.035), roupa, J.peito, undefined, esp);
  of.peca(new THREE.CylinderGeometry(m.rBraco * 0.85, m.rBraco * 0.95, 0.12, 10), pele, J.pescoco, [0, 0.01, 0], esp * 0.7);
  if (ap.dentro) {
    // faixa aberta na frente (camiseta sob a camisa, uniforme sob o haori) com botões/debrum
    const dentro = of.mat(ap.dentro);
    of.peca(new THREE.BoxGeometry(m.larg * 0.62, m.pescoco - 0.03, 0.03), dentro, J.peito, [0, (m.pescoco - 0.06) / 2, m.prof * 0.99 - 0.004], 0);
    of.peca(new THREE.BoxGeometry(m.larg * 0.5, m.peito + 0.03, 0.03), dentro, J.coluna, [0, m.peito / 2 - 0.01, m.prof * 0.96 - 0.004], 0);
    for (let i = 0; i < 3; i++) of.peca(new THREE.SphereGeometry(0.011, 6, 5), detalhe, J.peito, [0, 0.02 + i * 0.055, m.prof + 0.012], 0);
  }
  // cinto + fivela
  of.peca(geoTorso(m.larg * 0.86, m.larg * 0.87, m.prof * 1.04, m.prof * 1.04, m.coluna - 0.035, m.coluna + 0.005), of.mat(ap.cinto), J.quadril, undefined, esp * 0.6);
  if (!espectro) of.peca(new THREE.BoxGeometry(0.05, 0.036, 0.02), detalhe, J.quadril, [0, m.coluna - 0.015, m.prof * 1.04], 0.005);

  // ----- cabeça -----
  const r = m.rCabeca;
  const centro: V3 = [0, r * 0.95, 0];
  of.peca(geoCabeca(r), pele, J.cabeca, centro, esp);
  // rosto: máscara curva logo à frente da pele, com o atlas de expressões
  const chaveRosto = [ap.rosto, ap.olhos, ap.cabelo, ap.cicatriz ? 1 : 0, ap.chifres ? 1 : 0].join('|');
  const atlas = await cacheRostos.pegar(chaveRosto, async () => criarAtlasRosto(ap));
  const tex = atlas.clone();
  tex.repeat.set(1 / 3, 1 / 2);
  tex.needsUpdate = true;
  const matRosto = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mascara = new THREE.Mesh(geoCabeca(r * 1.012, { phi0: Math.PI / 2 - 0.95, phiL: 1.9, th0: Math.PI * 0.25, thL: Math.PI * 0.52 }), matRosto);
  mascara.position.set(...centro);
  mascara.renderOrder = 1;
  J.cabeca.add(mascara);

  /** ponto na superfície da cabeça: az a partir da frente (+Z) para a esquerda dele (+X), el acima do horizonte */
  const naCabeca = (az: number, el: number, k = 1): THREE.Vector3 =>
    new THREE.Vector3(Math.sin(az) * Math.cos(el) * r * 0.95 * k, centro[1] + Math.sin(el) * r * 1.1 * k, Math.cos(az) * Math.cos(el) * r * k);
  const mecha = (geo: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Vector3, dir: THREE.Vector3, ganho: number, onda: number, giro = 0) => {
    const g = new THREE.Group();
    g.position.copy(p);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    g.rotateY(giro);
    J.cabeca.add(g);
    of.peca(geo, mat, g, undefined, 0.008);
    balanco(g, [dir.x, dir.y, dir.z], ganho, onda);
  };

  if (ap.estiloCabelo !== 'nenhum') {
    const cab = of.mat(ap.cabelo, tom(ap.cabelo, -0.85), THREE.DoubleSide);
    const k = ap.estiloCabelo === 'ondulado' ? 1.12 : 1.07;
    // calota: topo + nuca (deixa o rosto livre)
    of.peca(geoCabeca(r * k, { phi0: 0, phiL: Math.PI * 2, th0: 0, thL: Math.PI * 0.37 }), cab, J.cabeca, centro, 0.009);
    of.peca(geoCabeca(r * k, { phi0: Math.PI / 2 + 1.05, phiL: Math.PI * 2 - 2.1, th0: Math.PI * 0.3, thL: Math.PI * (ap.estiloCabelo === 'liso' ? 0.5 : 0.36) }), cab, J.cabeca, centro, 0.009);
    if (ap.estiloCabelo === 'espetado') {
      const gs = [geoMecha(0.055, 0.12), geoMecha(0.05, 0.15), geoMecha(0.045, 0.1)];
      let n = 0;
      for (const [el, qtd, az0, az1] of [[1.15, 5, 0, 6.28], [0.62, 9, 0, 6.28], [0.12, 8, 1.1, 5.18]] as const) {
        for (let i = 0; i < qtd; i++, n++) {
          const az = az0 + ((az1 - az0) * (i + aleatorio(n) * 0.5)) / qtd;
          const p = naCabeca(az, el, 0.96);
          const d = p.clone().sub(new THREE.Vector3(...centro)).normalize();
          d.y += 0.25; d.z -= 0.3;
          d.x += (aleatorio(n, 2) - 0.5) * 0.5;
          mecha(gs[n % 3], cab, p, d, 0.5, 0.02, aleatorio(n, 3) * 3);
        }
      }
      // franja caindo na testa
      const gf = geoMecha(0.045, 0.11);
      for (let i = 0; i < 5; i++) {
        const az = (i - 2) * 0.36;
        mecha(gf, cab, naCabeca(az, 0.62, 1.04), new THREE.Vector3(Math.sin(az) * 0.5 + (i - 2) * 0.08, -1, 0.42), 0.7, 0.025, 0.3);
      }
    } else if (ap.estiloCabelo === 'ondulado') {
      const gs = [geoMecha(0.062, 0.11, 0.8), geoMecha(0.055, 0.13, 0.8), geoMecha(0.05, 0.09, 0.8)];
      let n = 0;
      for (const [el, qtd, az0, az1] of [[1.2, 5, 0, 6.28], [0.75, 9, 0, 6.28], [0.3, 10, 0.9, 5.38], [-0.15, 7, 1.5, 4.78]] as const) {
        for (let i = 0; i < qtd; i++, n++) {
          const az = az0 + ((az1 - az0) * (i + aleatorio(n, 5) * 0.6)) / qtd;
          const p = naCabeca(az, el, 1.0);
          const d = p.clone().sub(new THREE.Vector3(...centro)).normalize();
          // cachos: tombam para o lado em vez de espetar
          d.add(new THREE.Vector3(Math.cos(az) * 0.7, el < 0.2 ? -0.5 : 0.15, -Math.sin(az) * 0.7 - 0.1));
          mecha(gs[n % 3], cab, p, d, 0.45, 0.03, aleatorio(n, 3) * 3);
        }
      }
      const gf = geoMecha(0.045, 0.115, 0.7);
      for (let i = 0; i < 6; i++) {
        const az = (i - 2.5) * 0.3;
        mecha(gf, cab, naCabeca(az, 0.68, 1.08), new THREE.Vector3(Math.sin(az) * 0.4 + (i % 2 ? 0.25 : -0.2), -1, 0.45), 0.8, 0.03, 0.4);
      }
    } else {
      // liso: franja reta + mechas longas nas costas
      const gf = geoMecha(0.042, 0.1);
      for (let i = 0; i < 6; i++) {
        const az = (i - 2.5) * 0.3;
        mecha(gf, cab, naCabeca(az, 0.62, 1.05), new THREE.Vector3(Math.sin(az) * 0.4, -1, 0.4), 0.7, 0.02, 0.3);
      }
      const gl = geoMecha(0.06, 0.34);
      for (let i = 0; i < 5; i++) {
        const az = Math.PI + (i - 2) * 0.42;
        mecha(gl, cab, naCabeca(az, -0.15, 1.02), new THREE.Vector3(Math.sin(az) * 0.25, -1, Math.cos(az) * 0.25), 0.9, 0.035, 0);
      }
    }
  }
  if (ap.chifres) {
    const gc = new THREE.ConeGeometry(0.04, 0.2, 6).translate(0, 0.1, 0);
    for (const s of [-1, 1]) {
      const ch = of.peca(gc, of.mat('#d8d2c2'), J.cabeca, [s * r * 0.75, centro[1] + r * 0.7, 0], 0.009);
      ch.rotation.set(-0.25, 0, -s * 0.55);
    }
  }
  if (espectro) {
    // capuz com ponta
    const pano = of.mat(ap.roupa, undefined, THREE.DoubleSide);
    of.peca(geoCabeca(r * 1.22, { phi0: 0, phiL: Math.PI * 2, th0: 0, thL: Math.PI * 0.36 }), pano, J.cabeca, centro, 0.01);
    of.peca(geoCabeca(r * 1.22, { phi0: Math.PI / 2 + 0.85, phiL: Math.PI * 2 - 1.7, th0: Math.PI * 0.3, thL: Math.PI * 0.55 }), pano, J.cabeca, centro, 0.01);
    const pontaCapuz = of.peca(geoMecha(0.07, 0.24, 0.8), pano, J.cabeca, [0, centro[1] + r * 0.9, -r * 0.6], 0.009);
    pontaCapuz.rotation.x = -1.2;
    // manto sobre os ombros
    of.peca(new THREE.CylinderGeometry(0.08, m.ombroX + 0.12, 0.26, 12, 1, true), pano, J.peito, [0, m.pescoco - 0.1, 0], 0.011);
  }

  // ----- braços -----
  const mangaLarga = ap.mangas === 'larga';
  const corAnte = ap.mangas === 'longa' ? roupa : pele;
  const corMao = ap.maos ? of.mat(ap.maos) : pele;
  for (const [s, lado] of [[1, 'E'], [-1, 'D']] as const) {
    const braco = osso(`braco${lado}`, J.peito, s * m.ombroX, m.ombroY, 0);
    const ante = osso(`ante${lado}`, braco, 0, -m.braco, 0);
    const mao = osso(`mao${lado}`, ante, 0, -m.ante, 0);
    J[`braco${lado}`] = braco; J[`ante${lado}`] = ante; J[`mao${lado}`] = mao;
    of.peca(new THREE.SphereGeometry(m.rBraco * (colosso ? 1.9 : 1.5), 10, 8), colosso ? of.mat(tom(ap.roupa, -0.3)) : roupa, braco, undefined, esp);
    if (mangaLarga) {
      of.peca(geoMembro(m.rBraco * 1.4, m.rBraco * 2.5, m.braco * 1.08), roupa, braco, undefined, esp);
      of.peca(geoMembro(m.rBraco * 0.95, m.rBraco * 0.95, m.braco), pele, braco, undefined, 0);
    } else {
      of.peca(geoMembro(m.rBraco * 1.3, m.rBraco * 1.12, m.braco), roupa, braco, undefined, esp);
      if (ap.mangas === 'curta') of.peca(geoMembro(m.rBraco * 1.42, m.rBraco * 1.42, 0.05), roupa, braco, [0, -m.braco + 0.05, 0], esp); // manga dobrada
    }
    of.peca(new THREE.SphereGeometry(m.rBraco * 1.05, 8, 6), corAnte, ante, undefined, 0);
    of.peca(geoMembro(m.rBraco * 1.05, m.rBraco * (colosso ? 1.6 : 0.82), m.ante), corAnte, ante, undefined, esp);
    if (ap.mangas === 'longa' && !colosso) of.peca(geoMembro(m.rBraco * 1.0, m.rBraco * 1.0, 0.035), detalhe, ante, [0, -m.ante + 0.04, 0], 0.006);
    if (espectro) {
      for (let i = -1; i <= 1; i++) {
        const g = of.peca(new THREE.ConeGeometry(0.012, 0.16, 5).rotateX(Math.PI), detalhe, mao, [i * 0.022, -0.08, 0.01], 0.005);
        g.rotation.z = i * 0.25;
      }
    } else {
      of.peca(new THREE.SphereGeometry(m.rBraco * (colosso ? 1.75 : 1.18), 10, 8), colosso ? of.mat(tom(ap.roupa, -0.3)) : corMao, mao, [0, -m.mao * 0.55, 0], esp);
    }
  }

  // ----- pernas (ou véu) -----
  const pes: THREE.Object3D[] = [];
  if (espectro) {
    for (const j of ['coxaE', 'pernaE', 'peE', 'coxaD', 'pernaD', 'peD'] as const) J[j] = osso(j, J.quadril);
    const pano = of.mat(ap.roupa, undefined, THREE.DoubleSide);
    of.peca(geoTorso(m.larg * 0.85, 0.03, m.prof, 0.03, -0.62, m.coluna), pano, J.quadril, undefined, 0.011);
    const gv = [geoMecha(0.075, 0.6, 0.5), geoMecha(0.065, 0.78, 0.5), geoMecha(0.07, 0.48, 0.5)];
    for (let i = 0; i < 8; i++) {
      const az = (i / 8) * Math.PI * 2;
      const g = new THREE.Group();
      g.position.set(Math.sin(az) * 0.1, -0.02, Math.cos(az) * 0.07);
      const d = new THREE.Vector3(Math.sin(az) * 0.22, -1, Math.cos(az) * 0.22).normalize();
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      J.quadril.add(g);
      of.peca(gv[i % 3], pano, g, undefined, 0.009);
      balanco(g, [d.x, d.y, d.z], 1.3, 0.09);
    }
  } else {
    const calcado = of.mat(ap.calcado);
    for (const [s, lado] of [[1, 'E'], [-1, 'D']] as const) {
      const coxa = osso(`coxa${lado}`, J.quadril, s * m.coxaX, -0.03, 0);
      const perna = osso(`perna${lado}`, coxa, 0, -m.coxa, 0);
      const pe = osso(`pe${lado}`, perna, 0, -m.perna, 0);
      J[`coxa${lado}`] = coxa; J[`perna${lado}`] = perna; J[`pe${lado}`] = pe;
      pes.push(pe);
      if (ap.calcaLarga) {
        of.peca(geoMembro(m.rPerna * 1.45, m.rPerna * 1.95, m.coxa), calca, coxa, undefined, esp);
        of.peca(new THREE.SphereGeometry(m.rPerna * 1.93, 10, 8), calca, perna, undefined, 0);
        of.peca(geoMembro(m.rPerna * 1.95, m.rPerna * 0.95, m.perna * 0.72), calca, perna, undefined, esp);
        of.peca(geoMembro(m.rPerna * 0.8, m.rPerna * 0.66, m.perna * 0.34), of.mat(ap.faixasCanela ?? ap.calcado), perna, [0, -m.perna * 0.66, 0], esp * 0.7);
      } else {
        of.peca(geoMembro(m.rPerna * 1.18, m.rPerna * 0.9, m.coxa), calca, coxa, undefined, esp);
        of.peca(new THREE.SphereGeometry(m.rPerna * 0.9, 8, 6), calca, perna, undefined, 0);
        of.peca(geoMembro(m.rPerna * 0.9, m.rPerna * 0.62, m.perna), calca, perna, undefined, esp);
        if (ap.botaAlta) {
          of.peca(geoMembro(m.rPerna * 1.02, m.rPerna * 0.82, m.perna * 0.72), calcado, perna, [0, -m.perna * 0.28, 0], esp);
          of.peca(geoMembro(m.rPerna * 1.12, m.rPerna * 1.12, 0.03), calcado, perna, [0, -m.perna * 0.27, 0], 0.006);
        }
      }
      const rp = m.tornozelo * (colosso ? 1.7 : 0.96);
      of.peca(new THREE.CapsuleGeometry(rp, colosso ? 0.16 : 0.13, 3, 8).rotateX(Math.PI / 2), calcado, pe, [0, rp - m.tornozelo, colosso ? 0.06 : 0.055], esp);
    }
  }

  // ----- abas, capa, placas -----
  if (ap.abas && !espectro) {
    const mat = of.mat(ap.abas, undefined, THREE.DoubleSide);
    const L = 0.34;
    const frente = new THREE.BoxGeometry(m.larg * 0.8, L, 0.014).translate(0, -L / 2, 0);
    const tras = new THREE.BoxGeometry(m.larg * 1.7, L * 1.1, 0.014).translate(0, (-L * 1.1) / 2, 0);
    const c = (j: Junta) => J[j].rotation.x;
    const defs: [THREE.BufferGeometry, V3, () => number][] = [
      [frente, [m.larg * 0.48, m.coluna - 0.03, m.prof + 0.012], () => Math.min(0, c('coxaE')) * 0.85],
      [frente, [-m.larg * 0.48, m.coluna - 0.03, m.prof + 0.012], () => Math.min(0, c('coxaD')) * 0.85],
      [tras, [0, m.coluna - 0.03, -m.prof - 0.012], () => Math.max(0, c('coxaE'), c('coxaD')) * 0.85],
    ];
    for (const [geo, pos, extra] of defs) {
      const g = osso('aba', J.quadril, ...pos);
      of.peca(geo, mat, g, undefined, 0.007);
      // debrum
      of.peca(new THREE.BoxGeometry((geo === frente ? m.larg * 0.8 : m.larg * 1.7) + 0.004, 0.014, 0.018), detalhe, g, [0, geo === frente ? -L : -L * 1.1, 0], 0);
      balanco(g, [0, -1, 0], 0.9, 0.03, extra);
    }
  }
  if (ap.capa) {
    const mat = of.mat(ap.capa, undefined, THREE.DoubleSide);
    const L = 1.02;
    const geo = new THREE.BoxGeometry(0.44, L, 0.016, 6, 6, 1).translate(0, -L / 2, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = -p.getY(i) / L;
      const x = p.getX(i) * (1 + 0.75 * k);
      // abraça os ombros em cima, abre em sino embaixo, barra em pontas
      p.setXYZ(i, x, p.getY(i) - (Math.abs(Math.sin(x * 14)) * 0.05) * k, p.getZ(i) + Math.abs(x) * (0.55 - 0.3 * k) - 0.1 * k);
    }
    geo.computeVertexNormals();
    const g = osso('capa', J.peito, 0, m.pescoco - 0.02, -m.prof - 0.035);
    of.peca(geo, mat, g, undefined, 0.009);
    const inclina = () => {
      const curva = J.quadril.rotation.x + J.coluna.rotation.x + J.peito.rotation.x + corpo.rotation.x;
      return limitar(-curva * 0.85, -0.15, 1.2) * (Math.abs(corpo.rotation.x) > 1 ? 0 : 1);
    };
    balanco(g, [0, -1, 0], 0.8, 0.035, inclina);
    // gola alta
    of.peca(new THREE.CylinderGeometry(0.12, 0.085, 0.12, 12, 1, true, Math.PI * 0.2, Math.PI * 1.6), mat, J.peito, [0, m.pescoco + 0.015, -0.01], 0.008);
    // ombreiras da capa
    for (const s of [-1, 1]) of.peca(new THREE.SphereGeometry(m.rBraco * 1.75, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), mat, J.peito, [s * m.ombroX, m.ombroY + 0.005, -0.01], 0.009);
  }
  if (colosso) {
    // núcleo aceso no peito e placas nas costas
    of.peca(new THREE.SphereGeometry(0.075, 12, 10), of.mat(of.tema, of.tema), J.peito, [0, m.pescoco * 0.45, m.prof * 0.95], 0);
    for (let i = 0; i < 3; i++) {
      const pl = of.peca(new THREE.ConeGeometry(0.07, 0.2, 5), of.mat(tom(ap.roupa, -0.35)), J.peito, [0, 0.05 + i * 0.1, -m.prof - 0.03], 0.012);
      pl.rotation.x = -1.1;
    }
  }

  // ----- arma -----
  const arma = criarArma(of, v.arma ?? 'nenhuma', m.mao);
  if (arma.direita) J.maoD.add(arma.direita);
  if (arma.esquerda) J.maoE.add(arma.esquerda);
  const pontoMao = osso('pontoMao', J.maoD, 0, -m.mao * 0.55, 0);
  const pontoCabeca = osso('pontoCabeca', J.cabeca, ...centro);
  const pontoPeito = osso('pontoPeito', J.peito, 0, m.pescoco * 0.45, 0);

  return {
    corpo, juntas: J, pes, tornozelo: m.tornozelo, quadrilY: m.quadrilY, altura: espectro ? 1.8 : 1.7,
    balancos, cauda: [], mandibula: null, rosto: { mat: matRosto, tex, chave: chaveRosto },
    ancoras: { peito: pontoPeito, cabeca: pontoCabeca, mao: pontoMao, arma: arma.ponta },
    raioSombra: colosso ? 0.55 : 0.32, flutua: espectro,
  };
}

function montarBesta(v: VisualPersonagem, ap: Aparencia, of: Oficina): Montagem {
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  const J = {} as Record<Junta, THREE.Object3D>;
  const balancos: Balanco[] = [];
  const pelo = of.mat(ap.roupa);
  const claro = of.mat(tom(ap.roupa, 0.22));
  const crina = of.mat(ap.cabelo, undefined, THREE.DoubleSide);
  const aceso = of.mat(of.tema, of.tema);
  const esp = 0.012;
  const QY = 0.62;

  J.quadril = osso('quadril', corpo, 0, QY, -0.32);
  J.coluna = osso('coluna', J.quadril, 0, 0, 0.32);
  J.peito = osso('peito', J.coluna, 0, 0.02, 0.32);
  J.pescoco = osso('pescoco', J.peito, 0, 0.1, 0.12);
  J.cabeca = osso('cabeca', J.pescoco, 0, 0.13, 0.1);

  of.peca(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 0.95, 1.3), pelo, J.quadril, [0, 0, 0.03], esp);
  of.peca(new THREE.CylinderGeometry(0.175, 0.15, 0.5, 12).rotateX(Math.PI / 2), pelo, J.quadril, [0, 0.005, 0.32], esp);
  of.peca(new THREE.SphereGeometry(0.2, 14, 10).scale(1, 1.05, 1.15), pelo, J.peito, [0, 0, 0], esp);
  of.peca(new THREE.SphereGeometry(0.11, 10, 8).scale(1, 0.8, 1), claro, J.peito, [0, -0.1, 0.1], 0);
  of.peca(new THREE.SphereGeometry(0.12, 12, 8).scale(1, 1.1, 1), pelo, J.pescoco, [0, 0.03, 0.02], esp);
  // cabeça: crânio, focinho, mandíbula, orelhas, olhos acesos
  of.peca(new THREE.SphereGeometry(0.105, 14, 10).scale(1, 0.92, 1.1), pelo, J.cabeca, undefined, esp);
  of.peca(new THREE.CylinderGeometry(0.042, 0.072, 0.17, 10).rotateX(Math.PI / 2), pelo, J.cabeca, [0, -0.012, 0.15], esp);
  of.peca(new THREE.SphereGeometry(0.022, 8, 6), of.mat('#15161c'), J.cabeca, [0, 0.0, 0.24], 0);
  const mandibula = osso('mandibula', J.cabeca, 0, -0.05, 0.06);
  of.peca(new THREE.CylinderGeometry(0.03, 0.055, 0.15, 8).rotateX(Math.PI / 2).scale(1, 0.6, 1), claro, mandibula, [0, -0.01, 0.075], 0.008);
  for (const s of [-1, 1]) {
    of.peca(new THREE.ConeGeometry(0.008, 0.035, 4).rotateX(Math.PI), of.mat('#f4f0e6'), J.cabeca, [s * 0.03, -0.055, 0.2], 0);
    const orelha = of.peca(new THREE.ConeGeometry(0.04, 0.12, 5).translate(0, 0.06, 0).scale(1, 1, 0.5), pelo, J.cabeca, [s * 0.065, 0.07, -0.03], 0.008);
    orelha.rotation.set(-0.2, 0, -s * 0.35);
    of.peca(new THREE.SphereGeometry(0.02, 8, 6).scale(1.3, 0.7, 1), aceso, J.cabeca, [s * 0.055, 0.03, 0.085], 0);
  }
  // crina e espinhos dorsais
  const gm = [geoMecha(0.05, 0.16), geoMecha(0.045, 0.12)];
  const espinho = (pai: THREE.Object3D, pos: V3, dir: V3, i: number, mat: THREE.Material) => {
    const g = osso('mecha', pai, ...pos);
    const d = new THREE.Vector3(...dir).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    of.peca(gm[i % 2], mat, g, undefined, 0.008);
    balancos.push({ obj: g, base: g.quaternion.clone(), dir: d, ganho: 0.6, onda: 0.03, fase: i * 1.3 });
  };
  for (let i = 0; i < 5; i++) espinho(J.pescoco, [(i % 2 ? 0.04 : -0.04), 0.1 - i * 0.012, -0.02 - i * 0.03], [(i % 2 ? 0.3 : -0.3), 1, -0.9], i, crina);
  for (let i = 0; i < 4; i++) espinho(J.peito, [0, 0.19, -0.03 - i * 0.07], [0, 1, -0.8], i + 5, crina);
  for (let i = 0; i < 4; i++) espinho(J.quadril, [0, 0.15, 0.42 - i * 0.13], [0, 1, -0.7], i + 9, aceso);

  // patas
  const pes: THREE.Object3D[] = [];
  const pata = (nomes: [Junta, Junta, Junta], pai: THREE.Object3D, x: number, y: number, L0: number, L1: number) => {
    const a = osso(nomes[0], pai, x, y, 0);
    const b = osso(nomes[1], a, 0, -L0, 0);
    const c = osso(nomes[2], b, 0, -L1, 0);
    J[nomes[0]] = a; J[nomes[1]] = b; J[nomes[2]] = c;
    of.peca(new THREE.SphereGeometry(0.075, 8, 6), pelo, a, undefined, 0);
    of.peca(geoMembro(0.068, 0.045, L0), pelo, a, undefined, esp);
    of.peca(geoMembro(0.045, 0.034, L1), pelo, b, undefined, esp);
    of.peca(new THREE.SphereGeometry(0.05, 8, 6).scale(1, 0.75, 1.25), claro, c, [0, -0.012, 0.02], esp);
    pes.push(c);
  };
  pata(['bracoE', 'anteE', 'maoE'], J.peito, 0.13, -0.08, 0.27, 0.24);
  pata(['bracoD', 'anteD', 'maoD'], J.peito, -0.13, -0.08, 0.27, 0.24);
  pata(['coxaE', 'pernaE', 'peE'], J.quadril, 0.125, -0.06, 0.27, 0.24);
  pata(['coxaD', 'pernaD', 'peD'], J.quadril, -0.125, -0.06, 0.27, 0.24);

  // cauda em corrente
  const cauda: THREE.Object3D[] = [];
  let pai: THREE.Object3D = J.quadril;
  for (let i = 0; i < 4; i++) {
    const seg = osso('cauda', pai, 0, i === 0 ? 0.06 : 0, i === 0 ? -0.17 : -0.12);
    of.peca(new THREE.CylinderGeometry(0.05 - i * 0.01, 0.038 - i * 0.009, 0.14, 7).rotateX(Math.PI / 2), i === 3 ? aceso : pelo, seg, [0, 0, -0.06], 0.008);
    cauda.push(seg);
    pai = seg;
  }

  // garras (visual.arma) nas patas da frente
  if (v.arma === 'garras') {
    for (const mao of [J.maoE, J.maoD]) {
      for (let i = -1; i <= 1; i++) {
        const g = of.peca(new THREE.ConeGeometry(0.01, 0.07, 4), of.mat('#f4f0e6'), mao, [i * 0.025, -0.03, 0.09], 0);
        g.rotation.x = 1.9;
      }
    }
  }
  const focinho = osso('pontoFocinho', J.cabeca, 0, -0.02, 0.25);
  return {
    corpo, juntas: J, pes, tornozelo: 0.05, quadrilY: QY, altura: 1.0,
    balancos, cauda, mandibula, rosto: null,
    ancoras: { peito: J.peito, cabeca: J.cabeca, mao: J.maoD, arma: focinho },
    raioSombra: 0.42, flutua: false,
  };
}

// ---------- o rig ----------
const EXPR_POR_ANIM: Record<AnimNome, Expressao> = {
  parado: 'neutro', andar: 'neutro', correr: 'serio', guarda: 'serio', ataque: 'grito', conjurar: 'grito', investida: 'grito',
  atingido: 'dor', aparar: 'serio', esquivar: 'serio', caido: 'piscar', vitoria: 'feliz', erguer: 'serio',
};
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _cor = new THREE.Color();
const BRANCO = new THREE.Color('#ffffff');

export async function criarProcedural(visual: VisualPersonagem): Promise<Rig> {
  const escala = visual.escala ?? 1;
  const ap = aparenciaDe(visual);
  const of = new Oficina(visual.cor);
  const besta = visual.forma === 'besta';
  const mt = besta ? montarBesta(visual, ap, of) : await montarHumanoide(visual, ap, of);
  const ataque = estiloAtaqueDe(visual.arma);

  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;
  mt.corpo.scale.setScalar(escala);
  raiz.add(mt.corpo);
  const sombra = criarSombra(mt.raioSombra * escala);
  raiz.add(sombra);

  const anim = new Animador();
  let trocas = anim.trocas;
  const poseDe = novaPose();
  const poseAlvo = novaPose();
  const pose = novaPose();
  const fx: EfeitosAnim = { branco: 0, brilho: 0, escuro: 0, rastro: 0 };
  const tinta = new THREE.Color('#000000');
  let forcaTinta = 0;
  const tema = new THREE.Color(visual.cor);
  let relogio = aleatorio(visual.nome.length, 7) * 10;
  let descartado = false;

  // mola do balanço secundário
  const mola = new THREE.Vector3();
  const velMola = new THREE.Vector3();
  const posAnt = new THREE.Vector3();
  let temPosAnt = false;

  const expressao = (e: Expressao) => {
    if (!mt.rosto) return;
    const i = EXPRESSOES.indexOf(e);
    mt.rosto.tex.offset.set((i % 3) / 3, 1 - (Math.floor(i / 3) + 1) / 2);
  };
  expressao('neutro');

  const aplicar = (dt: number) => {
    const J = mt.juntas;
    for (const j of JUNTAS) { const r = pose.c[j]; J[j].rotation.set(r[0], r[1], r[2]); }
    const p = pose.c.pos; const r = pose.c.rot;
    const fator = (besta ? 0.8 : 1) * escala;
    mt.corpo.position.set(p[0] * fator, p[1] * fator, p[2] * fator);
    mt.corpo.rotation.set(r[0], r[1], r[2]);

    // prende os pés ao chão: mede o pé mais baixo no referencial do corpo e sobe/desce o quadril
    let y = mt.quadrilY;
    if (mt.flutua) y += 0.05 * Math.sin(relogio * 2.1);
    mt.juntas.quadril.position.y = y;
    if (mt.pes.length && pose.solto < 0.999) {
      mt.corpo.updateWorldMatrix(true, true);
      let min = Infinity;
      for (const pe of mt.pes) {
        pe.getWorldPosition(_v);
        mt.corpo.worldToLocal(_v);
        if (_v.y < min) min = _v.y;
      }
      mt.juntas.quadril.position.y = y + (mt.tornozelo - min) * (1 - pose.solto);
    }

    // balanço secundário: a mola persegue a velocidade da cabeça (no referencial do rig) com atraso e ultrapassagem
    mt.ancoras.cabeca.getWorldPosition(_v);
    if (temPosAnt && dt > 1e-4) {
      _v2.copy(_v).sub(posAnt).divideScalar(dt);
      if (_v2.lengthSq() > 64) _v2.setLength(8);
      _v2.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yawMundo(raiz)).multiplyScalar(-0.13);
      if (_v2.lengthSq() > 0.64) _v2.setLength(0.8);
      const h = Math.min(dt, 1 / 30);
      velMola.x += ((_v2.x - mola.x) * 130 - velMola.x * 9) * h;
      velMola.y += ((_v2.y - mola.y) * 130 - velMola.y * 9) * h;
      velMola.z += ((_v2.z - mola.z) * 130 - velMola.z * 9) * h;
      mola.addScaledVector(velMola, h);
    }
    posAnt.copy(_v);
    temPosAnt = true;
    for (const b of mt.balancos) {
      _v2.crossVectors(b.dir, mola);
      const ang = Math.min(1.1, _v2.length() * b.ganho * 2.2);
      if (ang > 1e-4) _q.setFromAxisAngle(_v2.normalize(), ang); else _q.identity();
      b.obj.quaternion.copy(_q).multiply(b.base);
      const extra = (b.extra ? b.extra() : 0) + (b.onda ? Math.sin(relogio * 2.6 + b.fase) * b.onda : 0);
      if (extra) b.obj.rotateX(extra);
    }
    mt.cauda.forEach((seg, i) => {
      seg.rotation.x = (i === 0 ? 0.55 : 0.12) + mola.z * 0.5 - mola.y * 0.4;
      seg.rotation.y = Math.sin(relogio * (anim.anim === 'guarda' ? 7 : 3) - i * 0.8) * 0.22 + mola.x * 0.8;
    });
  };

  const rig: Rig = {
    raiz,
    altura: mt.altura * escala,
    estilo: 'procedural',
    tocar: (a, opts) => anim.tocar(a, opts),
    olharPara: (x, z) => olharRaiz(raiz, x, z),
    ancora(a: Ancora, alvo = new THREE.Vector3()) {
      if (a === 'pe') return raiz.localToWorld(alvo.set(mt.corpo.position.x, 0, mt.corpo.position.z));
      return mt.ancoras[a].getWorldPosition(alvo);
    },
    tingir(cor, forca = 1) {
      if (cor) { tinta.set(cor); forcaTinta = limitar(forca, 0, 1); } else forcaTinta = 0;
    },
    atualizar(dt) {
      if (descartado) return;
      relogio += dt;
      anim.avancar(dt);
      if (anim.trocas !== trocas) { trocas = anim.trocas; copiarPose(pose, poseDe); }
      if (besta) amostrarBesta(anim.anim, anim.t, anim.fase, anim.variante, poseAlvo);
      else amostrarHumanoide(anim.anim, anim.t, anim.fase, anim.variante, ataque, poseAlvo);
      misturarPose(poseDe, poseAlvo, curvas.sai(anim.desdeTroca / 0.14), pose);
      aplicar(dt);

      efeitosAnim(anim.anim, anim.fase, anim.t, fx);
      for (const m of of.mats) {
        m.emissive.copy(m.userData.emissivoBase as THREE.Color);
        if (forcaTinta > 0) m.emissive.add(_cor.copy(tinta).multiplyScalar(forcaTinta * 0.8));
        if (fx.brilho > 0) m.emissive.add(_cor.copy(tema).multiplyScalar(fx.brilho * 0.32));
        if (fx.branco > 0) m.emissive.lerp(BRANCO, fx.branco);
      }
      // expressão do rosto + piscadas
      let e = EXPR_POR_ANIM[anim.anim];
      if ((anim.anim === 'ataque' || anim.anim === 'investida' || anim.anim === 'conjurar') && anim.fase < 0.22) e = 'serio';
      if (e === 'neutro' && relogio % 3.4 < 0.12) e = 'piscar';
      expressao(e);
      if (mt.mandibula) {
        const f = anim.fase;
        const abre = anim.anim === 'ataque' ? (f > 0.3 && f < 0.45 ? 0.8 : 0)
          : anim.anim === 'conjurar' || anim.anim === 'vitoria' ? (f > 0.38 ? 0.55 : 0)
            : anim.anim === 'atingido' ? 0.45 : anim.anim === 'guarda' ? 0.18 : 0;
        mt.mandibula.rotation.x += (abre - mt.mandibula.rotation.x) * Math.min(1, dt * 30);
      }
      // sombra de mancha: segue o corpo e encolhe quando ele sobe
      const alto = Math.max(0, mt.corpo.position.y);
      const k = 1 / (1 + alto * 1.6);
      sombra.position.set(mt.corpo.position.x, 0.012, mt.corpo.position.z);
      sombra.scale.set(mt.raioSombra * escala * k, 1, mt.raioSombra * escala * 0.62 * k);
      sombra.material.opacity = 0.36 * k;
    },
    descartar() {
      if (descartado) return;
      descartado = true;
      anim.encerrar();
      raiz.removeFromParent();
      descartarArvore(raiz);
      if (mt.rosto) {
        mt.rosto.tex.dispose();
        cacheRostos.soltar(mt.rosto.chave);
      }
    },
  };
  // primeira pose já aplicada (a cena pode pedir âncoras antes do primeiro quadro)
  rig.atualizar(0, null as unknown as THREE.Camera);
  return rig;
}
