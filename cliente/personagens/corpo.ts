// Base dos bonecos procedurais: oficina de materiais, texturas pintadas (cabelo, dobras), geometrias orgânicas e os tipos da montagem.
import * as THREE from 'three';
import type { VisualPersonagem } from '../../shared/tipos';
import { contornoTinta, materialCelRim, type Rim } from './comum';
import type { Junta } from './poses';

export type Arma = NonNullable<VisualPersonagem['arma']>;
export type V3 = [number, number, number];

// ---------- oficina: materiais e peças de um rig ----------
/** Guarda os materiais de um rig (um por cor) e cria peças com contorno. Também usada pelo rig VRM para a arma. */
export class Oficina {
  readonly rim: Rim;
  readonly mats: THREE.MeshToonMaterial[] = [];
  private porCor = new Map<string, THREE.MeshToonMaterial>();
  constructor(readonly tema: string) {
    this.rim = { value: new THREE.Color(tema) };
  }

  /** `pintura`: 'cabelo' (faixa de brilho), 'dobras' (pano em traço) ou uma textura pronta (tronco, pelagem). */
  mat(cor: string, emissivo?: string, lados: THREE.Side = THREE.FrontSide, pintura?: 'cabelo' | 'dobras' | THREE.Texture): THREE.MeshToonMaterial {
    const chave = `${cor}|${emissivo ?? ''}|${lados}|${typeof pintura === 'string' ? pintura : pintura?.uuid ?? ''}`;
    let m = this.porCor.get(chave);
    if (!m) {
      const mapa = pintura === 'cabelo' ? texCabelo(cor) : pintura === 'dobras' ? texDobras(cor) : pintura;
      // panos finos de dois lados (capa, saias) ficam sem filete de luz: em ângulo rasante ele tomaria a peça inteira
      const semRim = lados === THREE.DoubleSide && pintura !== 'cabelo';
      m = materialCelRim(mapa ? '#ffffff' : cor, semRim ? SEM_RIM : this.rim, { emissivo, lados, mapa });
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

export const SEM_RIM: Rim = { value: new THREE.Color(0, 0, 0) };

// ---------- texturas pintadas (canvas): brilho de cabelo e dobras de pano em traço ----------
export const pinturas = new Map<string, THREE.CanvasTexture>();
export function pintura(chave: string, l: number, a: number, desenhar: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  let t = pinturas.get(chave);
  if (!t) {
    const tela = document.createElement('canvas');
    tela.width = l;
    tela.height = a;
    desenhar(tela.getContext('2d')!);
    t = new THREE.CanvasTexture(tela);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.userData.compartilhada = true;
    pinturas.set(chave, t);
  }
  return t;
}
export const luminancia = (cor: string) => { const c = new THREE.Color(cor); return 0.3 * c.r + 0.6 * c.g + 0.1 * c.b; };
/** Cabelo: cor chapada + faixa de brilho em zigue-zague ("anel de anjo"). v = 1 no topo da calota / na ponta da mecha. */
export function texCabelo(cor: string): THREE.CanvasTexture {
  return pintura(`cabelo|${cor}`, 128, 128, (g) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, 128, 128);
    // cabelo escuro ganha brilho azulado; claro ganha quase branco
    const escuro = luminancia(cor) < 0.12;
    const c = new THREE.Color(cor).lerp(new THREE.Color(escuro ? '#8fa8ee' : '#ffffff'), escuro ? 0.62 : 0.8);
    g.fillStyle = `#${c.getHexString()}`;
    g.beginPath();
    const y0 = 40; // faixa larga a ~60% da altura, com dois dentes (lê como mancha de brilho, não como serrilha)
    g.moveTo(0, y0);
    g.lineTo(36, y0 - 7); g.lineTo(52, y0 + 5); g.lineTo(96, y0 - 6); g.lineTo(128, y0);
    g.lineTo(128, y0 + 22); g.lineTo(104, y0 + 34); g.lineTo(84, y0 + 20); g.lineTo(40, y0 + 36); g.lineTo(20, y0 + 22); g.lineTo(0, y0 + 22);
    g.closePath();
    g.fill();
  });
}
/** Pano: cor chapada + dobras em traço de tinta afilado + cunhas de sombra fria. u dá a volta na peça. */
export function texDobras(cor: string): THREE.CanvasTexture {
  return pintura(`dobras|${cor}`, 256, 256, (g) => {
    g.fillStyle = cor;
    g.fillRect(0, 0, 256, 256);
    const claro = luminancia(cor) > 0.35;
    const sombra = `#${new THREE.Color(cor).multiply(new THREE.Color(claro ? '#aab4dc' : '#8088c0')).getHexString()}`;
    const traco = `#${new THREE.Color(cor).lerp(new THREE.Color('#1a2036'), claro ? 0.62 : 0.72).getHexString()}`;
    // cunhas de sombra subindo da barra
    g.fillStyle = sombra;
    for (let i = 0; i < 5; i++) {
      const x = 14 + i * 51 + (i % 2) * 9;
      g.beginPath();
      g.moveTo(x, 256);
      g.lineTo(x + 20, 256);
      g.lineTo(x + 5 + (i % 3) * 3, 110 + (i % 2) * 46);
      g.closePath();
      g.fill();
    }
    // traços afilados: descem do alto e sobem da barra
    g.fillStyle = traco;
    const risco = (x: number, y0: number, y1: number, curva: number, esp: number) => {
      const xm = x + curva;
      g.beginPath();
      g.moveTo(x - esp, y0);
      g.quadraticCurveTo(xm - esp * 0.6, (y0 + y1) / 2, x + curva * 1.6, y1);
      g.quadraticCurveTo(xm + esp * 0.6, (y0 + y1) / 2, x + esp, y0);
      g.closePath();
      g.fill();
    };
    for (let i = 0; i < 5; i++) {
      const x = 30 + i * 51 - (i % 2) * 8;
      risco(x, 256, 150 - (i % 3) * 30, (i % 2 ? 5 : -4), 2.6);
      if (i % 2 === 0) risco(x + 24, 0, 78 + (i % 3) * 22, (i % 4 ? -4 : 5), 2.2);
    }
  });
}

export const osso = (nome: string, pai: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group => {
  const g = new THREE.Group();
  g.name = nome;
  g.position.set(x, y, z);
  pai.add(g);
  return g;
};

// ---------- geometrias ----------
/** Membro afilado: começa na origem e desce até -L. */
export const geoMembro = (r0: number, r1: number, L: number, seg = 10) => new THREE.CylinderGeometry(r0, r1, L, seg, 1).translate(0, -L / 2, 0);
/** Tronco de seção elíptica entre y0 e y1 (meias-larguras e meias-profundidades em cima e embaixo). */
export function geoTorso(lCima: number, lBaixo: number, pCima: number, pBaixo: number, y0: number, y1: number, aberto = false): THREE.BufferGeometry {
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
export function geoCabeca(r: number, parte?: { phi0: number; phiL: number; th0: number; thL: number }): THREE.BufferGeometry {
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
export const geoMecha = (r: number, L: number, achatar = 0.6) => new THREE.ConeGeometry(r, L, 8, 2).translate(0, L / 2, 0).scale(1, 1, achatar);

/** Cor da sombra chapada de uma cor-base (mesmo tom frio do gradiente cel). */
export const sombraDe = (cor: string) => `#${new THREE.Color(cor).multiply(new THREE.Color().setRGB(0.4, 0.44, 0.72)).getHexString()}`;

export const aleatorio = (i: number, semente = 1) => {
  const v = Math.sin(i * 127.1 + semente * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// ---------- balanço secundário ----------
export interface Balanco {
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
export interface Medidas {
  quadrilY: number; coluna: number; peito: number; pescoco: number;
  ombroX: number; ombroY: number; braco: number; ante: number; mao: number;
  coxaX: number; coxa: number; perna: number; tornozelo: number;
  rCabeca: number; larg: number; prof: number; rBraco: number; rPerna: number;
}
export const HUMANO: Medidas = {
  quadrilY: 0.9, coluna: 0.12, peito: 0.16, pescoco: 0.2, ombroX: 0.19, ombroY: 0.155, braco: 0.27, ante: 0.25, mao: 0.09,
  coxaX: 0.092, coxa: 0.42, perna: 0.4, tornozelo: 0.05, rCabeca: 0.138, larg: 0.18, prof: 0.1, rBraco: 0.05, rPerna: 0.07,
};
export const COLOSSO: Medidas = {
  quadrilY: 0.72, coluna: 0.16, peito: 0.24, pescoco: 0.3, ombroX: 0.37, ombroY: 0.2, braco: 0.36, ante: 0.38, mao: 0.13,
  coxaX: 0.16, coxa: 0.33, perna: 0.31, tornozelo: 0.05, rCabeca: 0.115, larg: 0.33, prof: 0.2, rBraco: 0.085, rPerna: 0.11,
};
export const ESPECTRO: Medidas = { ...HUMANO, quadrilY: 1.0, braco: 0.3, ante: 0.32, rBraco: 0.03, larg: 0.15 };

export interface Montagem {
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
