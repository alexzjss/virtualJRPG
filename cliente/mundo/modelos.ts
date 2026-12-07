// Modelos de cenário pintado feitos por código (massas de cor chapada, quase sem linha). Cada modelo é UMA geometria com cor por vértice
// (para instanciar com um material só) e, quando tem partes que brilham, uma segunda geometria emissiva.
// Origem nos pés, +Y para cima, frente em +Z, 1 unidade = 1 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ObjetoZona, TemaZona } from '../../shared/tipos';

export interface Modelo {
  geo: THREE.BufferGeometry;
  emissivo?: THREE.BufferGeometry;
  /** pontos de chama (posição local e tamanho) */
  chamas?: { x: number; y: number; z: number; tam: number }[];
  /** raio da sombra de mancha (0 = sem) */
  sombra: number;
  /** sem contorno: fundo pintado (árvores, pedras, casas) e peças muito finas */
  semContorno?: boolean;
  /** massa redonda: não recebe sombra projetada (a sombra própria é só o corte cel, sem facetas) */
  macio?: boolean;
}

const cor = new THREE.Color();
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();

/** Junta peças coloridas numa geometria facetada só. */
class Molde {
  private pecas: THREE.BufferGeometry[] = [];
  /** adiciona a geometria (é consumida) com cor chapada e transformação */
  por(geo: THREE.BufferGeometry, hex: string, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], esc: [number, number, number] | number = 1): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    const s = typeof esc === 'number' ? new THREE.Vector3(esc, esc, esc) : new THREE.Vector3(...esc);
    m4.compose(new THREE.Vector3(...pos), q.setFromEuler(e.set(rot[0], rot[1], rot[2])), s);
    g.applyMatrix4(m4);
    g.deleteAttribute('uv');
    // as normais da peça ficam: massas redondas (copas, pedras) sombreiam em 2 tons inteiros, caixas continuam chapadas
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const n = g.getAttribute('position').count;
    const cores = new Float32Array(n * 3);
    cor.set(hex); // converte sRGB → linear
    for (let i = 0; i < n; i++) cores.set([cor.r, cor.g, cor.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    this.pecas.push(g);
    return this;
  }
  caixa(l: number, a: number, p: number, hex: string, pos: [number, number, number], rot?: [number, number, number]): this {
    return this.por(new THREE.BoxGeometry(l, a, p), hex, pos, rot);
  }
  vazio(): boolean {
    return this.pecas.length === 0;
  }
  fechar(): THREE.BufferGeometry {
    const g = mergeGeometries(this.pecas, false)!;
    for (const p of this.pecas) p.dispose();
    this.pecas = [];
    g.computeBoundingSphere();
    return g;
  }
}

const cil = (rTopo: number, rBase: number, a: number, lados = 7) => new THREE.CylinderGeometry(rTopo, rBase, a, lados, 1);
/** massa arredondada (normais suaves: a sombra cel corta a massa inteira, não cada faceta) */
const ico = (r: number, _detalhe = 0) => new THREE.IcosahedronGeometry(r, 2);
const TORII = '#8e2a26';
const MADEIRA = '#2e2426';
const PAPEL = '#e9e2d0';
const PEDRA = ['#6f7186', '#5d5f74'];
const CORDA = '#b7a37a';

// ---------- árvores ----------
function arvoreFrondosa(v: number): Modelo {
  const m = new Molde();
  const folha = ['#3f6b52', '#325a4c', '#4f7d58'];
  m.por(cil(0.16, 0.3, 1.8, 8), '#2a2126', [0, 0.9, 0]);
  m.por(cil(0.07, 0.1, 0.8, 6), '#2a2126', [0.3, 1.55, 0.05], [0, 0, -0.9]);
  m.por(ico(1.1), folha[0], [0, 2.55, 0], [0.3 * v, v, 0], [1.15, 0.9, 1.1]);
  m.por(ico(0.8), folha[1], [-0.8, 2.1, 0.3], [0, v * 2, 0.2], [1, 0.85, 1]);
  m.por(ico(0.75), folha[2], [0.75, 2.95, -0.2], [0.4, v, 0], [1, 0.8, 1]);
  m.por(ico(0.55), folha[2], [0.15, 3.4, 0.35], [v, 0, 0]);
  m.por(ico(0.5), folha[1], [0.55, 2.0, 0.6], [v, 1, 0], [1, 0.8, 1]);
  return { geo: m.fechar(), sombra: 1.25, semContorno: true, macio: true };
}
function arvorePinheiro(v: number): Modelo {
  const m = new Molde();
  const folha = ['#1f4040', '#28504a', '#1a3538'];
  m.por(cil(0.13, 0.26, 1.5, 8), '#231c22', [0, 0.75, 0]);
  m.por(new THREE.ConeGeometry(1.2, 1.8, 10), folha[0], [0, 1.95, 0], [0, v, 0]);
  m.por(new THREE.ConeGeometry(0.95, 1.6, 10), folha[1], [0.05, 2.95, 0], [0, v + 0.4, 0.04]);
  m.por(new THREE.ConeGeometry(0.64, 1.5, 10), folha[2], [0, 3.95, 0.04], [0.04, v + 0.9, 0]);
  return { geo: m.fechar(), sombra: 1.1, semContorno: true, macio: true };
}
/** árvore morta com a corda: o Bosque dos Enforcados */
function arvoreEnforcado(): Modelo {
  const m = new Molde();
  const casca = '#231d26';
  m.por(cil(0.14, 0.32, 2.7, 8), casca, [0, 1.35, 0], [0.05, 0, 0.06]);
  m.por(cil(0.06, 0.12, 1.7, 6), casca, [0.7, 2.8, 0], [0, 0, -1.15]);
  m.por(cil(0.04, 0.09, 1.3, 6), casca, [-0.48, 2.95, 0.2], [0.3, 0, 0.8]);
  m.por(cil(0.03, 0.06, 0.9, 5), casca, [0.15, 3.4, -0.3], [-0.5, 0, 0.1]);
  m.por(cil(0.03, 0.05, 0.8, 5), casca, [1.28, 3.38, 0], [0, 0, -0.5]);
  m.por(cil(0.02, 0.04, 0.6, 5), casca, [-0.95, 3.5, 0.3], [0.2, 0, 1.2]);
  // corda e laço
  m.por(cil(0.022, 0.022, 0.9, 5), CORDA, [1.1, 2.5, 0]);
  m.por(new THREE.TorusGeometry(0.16, 0.025, 5, 10), CORDA, [1.1, 1.9, 0]);
  return { geo: m.fechar(), sombra: 0.8 };
}
/** corda shimenawa com papéis shide em volta de um tronco/pedra de raio r, na altura y */
function shimenawa(m: Molde, r: number, y: number, papeis = 4): void {
  m.por(new THREE.TorusGeometry(r, 0.045, 5, 14), CORDA, [0, y, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < papeis; i++) {
    const a = (i / papeis) * Math.PI * 2 + 0.5;
    const x = Math.cos(a) * (r + 0.05);
    const z = Math.sin(a) * (r + 0.05);
    // shide: papel dobrado em zigue-zague
    m.caixa(0.1, 0.12, 0.012, PAPEL, [x, y - 0.1, z], [0, -a + Math.PI / 2, 0]);
    m.caixa(0.1, 0.12, 0.012, PAPEL, [x + Math.sin(a) * 0.04, y - 0.21, z - Math.cos(a) * 0.04], [0, -a + Math.PI / 2, 0]);
    m.caixa(0.1, 0.12, 0.012, PAPEL, [x, y - 0.32, z], [0, -a + Math.PI / 2, 0]);
  }
}
/** árvore sagrada: tronco negro largo com shimenawa */
function arvoreSagrada(): Modelo {
  const m = new Molde();
  const folha = ['#1f4040', '#2a4f46', '#18343a'];
  m.por(cil(0.34, 0.5, 2.6, 9), '#1f1a22', [0, 1.3, 0]);
  m.por(cil(0.1, 0.16, 1.2, 6), '#1f1a22', [0.5, 2.6, 0.1], [0, 0, -0.8]);
  m.por(cil(0.09, 0.14, 1.1, 6), '#1f1a22', [-0.5, 2.7, -0.1], [0.2, 0, 0.8]);
  m.por(ico(1.35), folha[0], [0, 3.5, 0], [0, 0.4, 0], [1.2, 0.85, 1.15]);
  m.por(ico(0.95), folha[1], [-1.0, 3.0, 0.3], [0, 1, 0], [1, 0.8, 1]);
  m.por(ico(0.9), folha[2], [1.0, 3.3, -0.3], [0, 2, 0], [1, 0.8, 1]);
  m.por(ico(0.7), folha[1], [0.2, 4.3, 0.2]);
  shimenawa(m, 0.47, 1.25, 5);
  return { geo: m.fechar(), sombra: 1.5, macio: true };
}

function arbusto(): Modelo {
  const m = new Molde();
  m.por(ico(0.5), '#24463f', [0, 0.3, 0], [0.3, 0.2, 0], [1.2, 0.8, 1.1]);
  m.por(ico(0.36), '#2f5648', [0.42, 0.26, 0.2], [0.8, 1, 0], [1, 0.8, 1]);
  m.por(ico(0.3), '#1e3b39', [-0.4, 0.2, -0.15], [0, 2, 0.5], [1, 0.8, 1]);
  return { geo: m.fechar(), sombra: 0.7, semContorno: true, macio: true };
}

// ---------- pedras, jizo, ossos ----------
function pedra(v: number): Modelo {
  const m = new Molde();
  m.por(ico(0.62), PEDRA[v ? 1 : 0], [0, 0.32, 0], [0.4 + v, v * 2.1, 0.2], [1, 0.72, 0.9]);
  m.por(ico(0.3), '#55576c', [0.5, 0.16, 0.25], [v, 1, 0.5], [1, 0.7, 1]);
  if (v) m.por(ico(0.22), '#3f6b52', [-0.2, 0.62, 0.1], [0, 0, 0], [1.3, 0.35, 1.1]); // musgo
  return { geo: m.fechar(), sombra: 0.8, semContorno: true, macio: true };
}
/** jizo: monge de pedra com babador e gorro vermelhos. `e` = escala (o grande guarda a clareira) */
function jizo(e: number, grande: boolean): Modelo {
  const m = new Molde();
  const em = new Molde();
  const p1 = '#8a8a9c';
  const p2 = '#6f7084';
  const y0 = grande ? 0.4 : 0;
  const P = (v: [number, number, number]): [number, number, number] => [v[0] * e, v[1] * e + y0, v[2] * e];
  m.por(cil(0.34 * e, 0.38 * e, 0.14 * e, 10), p2, P([0, 0.07, 0]));
  m.por(cil(0.17 * e, 0.27 * e, 0.6 * e, 10), p1, P([0, 0.44, 0]));              // manto
  m.por(ico(0.19 * e), p1, P([0, 0.9, 0.01]), [0, 0, 0], [1, 1.05, 1]);           // cabeça
  m.por(ico(0.07 * e), p1, P([0, 0.58, 0.19]), [0, 0, 0], [1.3, 1, 0.8]);         // mãos postas
  // babador e gorro carmesim
  m.por(new THREE.ConeGeometry(0.25 * e, 0.3 * e, 8, 1, true, -1.2, 2.4), '#a3122a', P([0, 0.6, 0.04]), [Math.PI, Math.PI, 0]);
  m.por(new THREE.SphereGeometry(0.205 * e, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), '#a3122a', P([0, 0.92, 0.0]));
  // olhos fechados em traço
  for (const sx of [-1, 1]) m.caixa(0.06 * e, 0.012 * e, 0.01, '#2a2a38', P([sx * 0.07, 0.9, 0.185]));
  if (grande) {
    m.caixa(1.6, 0.4, 1.6, p2, [0, 0.2, 0]);
    shimenawa(m, 0.3 * e, y0 + 0.3 * e, 4);
    em.por(new THREE.IcosahedronGeometry(0.02 * e, 0), '#ff4a5a', P([-0.07, 0.9, 0.2]));
    em.por(new THREE.IcosahedronGeometry(0.02 * e, 0), '#ff4a5a', P([0.07, 0.9, 0.2]));
    return { geo: m.fechar(), emissivo: em.fechar(), sombra: 1.1 };
  }
  return { geo: m.fechar(), sombra: 0.5 };
}
/** restos: crânio, costelas e ossos longos */
function ossos(): Modelo {
  const m = new Molde();
  const o = '#d9d2bd';
  m.por(ico(0.2), o, [0, 0.2, 0], [0, 0.4, 0], [1, 1.05, 1.15]);
  m.caixa(0.2, 0.1, 0.14, o, [0.02, 0.08, 0.13], [0, 0.4, 0]);
  for (const sx of [-1, 1]) m.caixa(0.07, 0.07, 0.03, '#15131c', [sx * 0.075 + 0.07, 0.22, 0.19], [0, 0.4, 0]);
  m.por(cil(0.035, 0.035, 0.8, 6), o, [0.45, 0.05, -0.1], [0, 0.3, Math.PI / 2]);
  m.por(cil(0.03, 0.03, 0.6, 6), o, [-0.4, 0.04, 0.25], [0.3, 1.2, Math.PI / 2]);
  for (let i = 0; i < 4; i++) m.por(new THREE.TorusGeometry(0.2 - i * 0.02, 0.022, 4, 8, Math.PI), o, [-0.35 - i * 0.02, 0.0, -0.3 + i * 0.12], [0, 0.6, 0]);
  return { geo: m.fechar(), sombra: 0.6 };
}

// ---------- casa (minka: reboco claro, madeira negra, telha kawara, lanterna e ofuda na porta) ----------
function telhado(l: number, a: number, p: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-l / 2, 0);
  s.lineTo(l / 2, 0);
  s.lineTo(0, a);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: p, bevelEnabled: false });
  g.translate(0, 0, -p / 2);
  return g;
}
function casa(v: number): Modelo {
  const m = new Molde();
  const em = new Molde();
  const parede = v ? '#cfc8b6' : '#d9d2c0';
  const telha = v ? '#2a3a44' : '#2b3048';
  m.caixa(4.3, 0.3, 3.3, PEDRA[1], [0, 0.15, 0]);          // base de pedra
  m.caixa(4.6, 0.1, 0.7, '#4a3a34', [0, 0.35, 1.75]);      // engawa
  m.caixa(3.9, 2.1, 2.9, parede, [0, 1.35, 0]);            // corpo
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) m.caixa(0.16, 2.2, 0.16, MADEIRA, [sx * 1.92, 1.4, sz * 1.42]);
  m.caixa(4.0, 0.14, 0.12, MADEIRA, [0, 2.38, 1.46]);
  m.caixa(4.0, 0.12, 0.12, MADEIRA, [0, 0.42, 1.46]);
  // telhado em dois tempos: saia larga e baixa + cumeeira alta
  m.por(telhado(4.3, 0.6, 5.3), telha, [0, 2.4, 0], [0, Math.PI / 2, 0]);
  m.por(telhado(3.0, 1.45, 4.5), telha, [0, 2.75, 0], [0, Math.PI / 2, 0]);
  m.caixa(4.7, 0.16, 0.24, '#1b1e2c', [0, 4.2, 0]);
  for (const sx of [-1, 1]) m.caixa(0.2, 0.34, 0.3, '#1b1e2c', [sx * 2.35, 4.26, 0]);
  for (const sz of [-1, 1]) m.caixa(5.3, 0.08, 0.1, '#1b1e2c', [0, 2.42, sz * 2.12]); // beiral em traço
  // porta de correr com ofuda
  m.caixa(0.95, 1.6, 0.08, MADEIRA, [-0.95, 1.2, 1.47]);
  m.caixa(0.8, 1.42, 0.03, '#4a3d3a', [-0.95, 1.18, 1.52]);
  m.caixa(0.13, 0.42, 0.02, PAPEL, [-0.95, 1.5, 1.545], [0, 0, 0.06]);
  m.caixa(0.05, 0.26, 0.012, '#a3122a', [-0.95, 1.5, 1.556], [0, 0, 0.06]);
  m.caixa(0.11, 0.34, 0.02, PAPEL, [-0.62, 1.3, 1.545], [0, 0, -0.1]);
  m.caixa(0.04, 0.2, 0.012, '#a3122a', [-0.62, 1.3, 1.556], [0, 0, -0.1]);
  // shoji aceso
  m.caixa(1.3, 1.0, 0.08, MADEIRA, [0.95, 1.45, 1.46]);
  em.caixa(1.14, 0.84, 0.05, '#ffb85a', [0.95, 1.45, 1.49]);
  for (let i = -1; i <= 1; i++) m.caixa(0.035, 0.86, 0.06, MADEIRA, [0.95 + i * 0.29, 1.45, 1.52]);
  m.caixa(1.16, 0.035, 0.06, MADEIRA, [0.95, 1.45, 1.52]);
  // lanterna de papel pendurada no beiral
  m.por(cil(0.012, 0.012, 0.3, 4), '#15131c', [-0.1, 2.25, 1.9]);
  em.por(new THREE.SphereGeometry(0.19, 10, 8), '#ff7a3a', [-0.1, 1.95, 1.9], [0, 0, 0], [1, 1.25, 1]);
  m.por(cil(0.1, 0.1, 0.05, 8), '#15131c', [-0.1, 2.19, 1.9]);
  m.por(cil(0.1, 0.1, 0.05, 8), '#15131c', [-0.1, 1.71, 1.9]);
  return { geo: m.fechar(), emissivo: em.fechar(), sombra: 0, semContorno: true };
}

// ---------- peças menores ----------
function tocha(): Modelo {
  const m = new Molde();
  m.por(cil(0.05, 0.07, 1.5, 5), '#5d4037', [0, 0.75, 0]);
  m.por(cil(0.16, 0.08, 0.22, 6), '#4a4a58', [0, 1.55, 0]);
  m.por(cil(0.12, 0.14, 0.1, 6), '#3b3b47', [0, 0.05, 0]);
  return { geo: m.fechar(), chamas: [{ x: 0, y: 1.66, z: 0, tam: 1 }], sombra: 0.3 };
}
function placa(): Modelo {
  const m = new Molde();
  m.por(cil(0.05, 0.06, 1.15, 5), '#6b4a36', [0, 0.57, 0]);
  m.caixa(0.95, 0.52, 0.07, '#c9a26b', [0, 1.05, 0.05]);
  m.caixa(0.7, 0.05, 0.02, '#5d4037', [0, 1.16, 0.095]);
  m.caixa(0.55, 0.05, 0.02, '#5d4037', [-0.07, 1.04, 0.095]);
  m.caixa(0.62, 0.05, 0.02, '#5d4037', [-0.03, 0.92, 0.095]);
  return { geo: m.fechar(), sombra: 0.35 };
}
/** lanterna de papel num poste (vila): a única luz quente da rua */
function lanterna(): Modelo {
  const m = new Molde();
  const em = new Molde();
  m.por(cil(0.05, 0.065, 2.0, 6), MADEIRA, [0, 1.0, 0]);
  m.caixa(0.5, 0.06, 0.06, MADEIRA, [0.2, 1.9, 0]);
  m.por(cil(0.012, 0.012, 0.16, 4), '#15131c', [0.4, 1.8, 0]);
  em.por(new THREE.SphereGeometry(0.17, 10, 8), '#ff7a3a', [0.4, 1.52, 0], [0, 0, 0], [1, 1.3, 1]);
  m.por(cil(0.09, 0.09, 0.045, 8), '#15131c', [0.4, 1.74, 0]);
  m.por(cil(0.09, 0.09, 0.045, 8), '#15131c', [0.4, 1.3, 0]);
  m.caixa(0.09, 0.2, 0.01, PAPEL, [0.4, 1.14, 0]);
  m.por(cil(0.12, 0.15, 0.1, 6), PEDRA[1], [0, 0.05, 0]);
  return { geo: m.fechar(), emissivo: em.fechar(), sombra: 0.3 };
}
/** tōrō: lanterna de pedra com musgo (floresta) */
function toro(): Modelo {
  const m = new Molde();
  const em = new Molde();
  m.por(cil(0.3, 0.36, 0.16, 6), PEDRA[1], [0, 0.08, 0]);
  m.por(cil(0.11, 0.14, 0.85, 6), PEDRA[0], [0, 0.58, 0]);
  m.por(cil(0.3, 0.16, 0.14, 6), PEDRA[1], [0, 1.07, 0]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.caixa(0.06, 0.34, 0.06, PEDRA[0], [sx * 0.17, 1.3, sz * 0.17]);
  em.caixa(0.3, 0.26, 0.3, '#ffb85a', [0, 1.3, 0]);
  m.por(new THREE.ConeGeometry(0.46, 0.34, 6), PEDRA[1], [0, 1.64, 0]);
  m.por(ico(0.07), PEDRA[0], [0, 1.85, 0]);
  m.por(ico(0.16), '#3f6b52', [0.2, 1.56, 0.12], [0, 0, 0], [1.3, 0.4, 1.1]);
  return { geo: m.fechar(), emissivo: em.fechar(), sombra: 0.45 };
}
/** pilar de santuário abandonado: laca gasta, ofuda colados, corda de selo rompida */
function pilar(): Modelo {
  const m = new Molde();
  m.caixa(1.0, 0.3, 1.0, PEDRA[1], [0, 0.15, 0]);
  m.por(cil(0.32, 0.36, 2.3, 10), '#5e2a30', [0, 1.45, 0]);
  m.por(cil(0.37, 0.37, 0.3, 10), '#2a2228', [0, 0.5, 0]);
  m.caixa(1.1, 0.2, 1.1, '#2a2228', [0, 2.7, 0]);
  m.caixa(0.8, 0.16, 0.8, '#3a2e34', [0, 2.52, 0]);
  m.por(new THREE.TorusGeometry(0.36, 0.04, 5, 12, Math.PI * 1.5), CORDA, [0, 1.75, 0], [Math.PI / 2, 0, 0.6]);
  m.por(cil(0.03, 0.03, 0.5, 5), CORDA, [0.3, 1.5, 0.2], [0.2, 0, 0.1]); // ponta rompida
  for (const [a, y, r] of [[0.2, 1.55, 0.05], [2.3, 1.3, -0.12], [4.2, 1.7, 0.08], [1.2, 1.05, 0.1]]) {
    const x = Math.sin(a) * 0.36;
    const z = Math.cos(a) * 0.36;
    m.caixa(0.14, 0.4, 0.012, PAPEL, [x, y, z], [0, a, r]);
    m.caixa(0.05, 0.24, 0.006, '#a3122a', [x * 1.03, y, z * 1.03], [0, a, r]);
  }
  return { geo: m.fechar(), sombra: 0.75 };
}
function cristal(): Modelo {
  const m = new Molde();
  const em = new Molde();
  m.por(ico(0.42, 0), '#5d5a78', [0, 0.14, 0], [0.3, 0.5, 0], [1.2, 0.5, 1.1]);
  const lasca = () => new THREE.OctahedronGeometry(0.3, 0);
  em.por(lasca(), '#8a6cff', [0, 0.75, 0], [0, 0.4, 0.08], [0.85, 2.6, 0.85]);
  em.por(lasca(), '#5fd0ff', [0.3, 0.5, 0.1], [0.1, 0, -0.5], [0.6, 1.7, 0.6]);
  em.por(lasca(), '#b48cff', [-0.26, 0.42, -0.1], [-0.2, 0, 0.55], [0.5, 1.4, 0.5]);
  return { geo: m.fechar(), emissivo: em.fechar(), sombra: 0.6 };
}
function cerca(): Modelo {
  const m = new Molde();
  const pau = '#8a6a4a';
  for (const sx of [-0.42, 0.42]) m.por(cil(0.055, 0.065, 0.95, 5), '#6f5238', [sx, 0.475, 0]);
  m.caixa(1.02, 0.09, 0.06, pau, [0, 0.72, 0], [0, 0, 0.03]);
  m.caixa(1.02, 0.09, 0.06, pau, [0, 0.4, 0], [0, 0, -0.03]);
  return { geo: m.fechar(), sombra: 0, semContorno: true };
}
function fogueira(): Modelo {
  const m = new Molde();
  const em = new Molde();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.por(ico(0.17, 0), i % 2 ? '#8d8f9e' : '#7c7f92', [Math.cos(a) * 0.52, 0.09, Math.sin(a) * 0.52], [a, a * 2, 0], [1, 0.7, 1]);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    m.por(cil(0.06, 0.07, 0.8, 5), '#5d4037', [Math.cos(a) * 0.14, 0.26, Math.sin(a) * 0.14], [Math.cos(a) * -0.75, 0, Math.sin(a) * 0.75]);
  }
  em.por(cil(0.3, 0.36, 0.06, 7), '#ff7a2a', [0, 0.05, 0]); // brasas
  return { geo: m.fechar(), emissivo: em.fechar(), chamas: [{ x: 0, y: 0.25, z: 0, tam: 2.4 }], sombra: 0.8 };
}
/** torii gasto com shimenawa; `ruina` = laca descascada e viga partida (masmorra) */
function torii(ruina: boolean): Modelo {
  const m = new Molde();
  const em = new Molde();
  const laca = ruina ? '#5a2a30' : TORII;
  const escuro = '#1f1a22';
  for (const sx of [-1, 1]) {
    m.por(cil(0.14, 0.17, 2.75, 10), laca, [sx * 0.98, 1.375, 0], [0, 0, sx * 0.03]);
    m.por(cil(0.2, 0.22, 0.34, 10), escuro, [sx * 1.0, 0.17, 0]);
    em.caixa(0.05, 0.3, 0.02, '#8a6cff', [sx * 0.98, 1.0, 0.16]);          // selo aceso
  }
  m.caixa(2.5, 0.16, 0.2, laca, [0, 2.46, 0]);                              // nuki
  m.caixa(0.22, 0.3, 0.1, escuro, [0, 2.68, 0]);                            // placa
  m.caixa(ruina ? 2.2 : 3.2, 0.2, 0.34, laca, [ruina ? -0.5 : 0, 2.92, 0], [0, 0, ruina ? 0.03 : 0]); // kasagi
  m.caixa(ruina ? 2.3 : 3.4, 0.1, 0.42, escuro, [ruina ? -0.5 : 0, 3.07, 0], [0, 0, ruina ? 0.03 : 0]);
  if (!ruina) for (const sx of [-1, 1]) m.caixa(0.5, 0.1, 0.42, escuro, [sx * 1.85, 3.13, 0], [0, 0, sx * 0.28]); // pontas arrebitadas
  else m.caixa(1.0, 0.2, 0.34, laca, [1.5, 0.12, 0.5], [0, 0.5, 0.1]);     // pedaço caído
  // shide pendurados na viga (a corda é a própria nuki enrolada)
  m.por(cil(0.05, 0.05, 2.0, 6), CORDA, [0, 2.34, 0.04], [0, 0, Math.PI / 2]);
  for (const x of [-0.6, 0, 0.6]) {
    m.caixa(0.11, 0.13, 0.012, PAPEL, [x, 2.22, 0.05]);
    m.caixa(0.11, 0.13, 0.012, PAPEL, [x + 0.04, 2.1, 0.05]);
  }
  return { geo: m.fechar(), emissivo: em.fechar(), sombra: 0 };
}
/** corpo e tampa do baú (a tampa gira em torno da aresta de trás: origem da geometria na dobradiça) */
export function modeloBau(): { corpo: THREE.BufferGeometry; tampa: THREE.BufferGeometry; dobradica: THREE.Vector3 } {
  const c = new Molde();
  c.caixa(0.9, 0.42, 0.6, '#8a5a34', [0, 0.21, 0]);
  for (const sx of [-0.36, 0.36]) c.caixa(0.09, 0.44, 0.62, '#c9a04a', [sx, 0.21, 0]);
  c.caixa(0.14, 0.16, 0.04, '#c9a04a', [0, 0.36, 0.31]);
  const t = new Molde();
  t.caixa(0.92, 0.2, 0.62, '#9a6a3c', [0, 0.1, 0.3]);
  t.caixa(0.8, 0.08, 0.5, '#8a5a34', [0, 0.23, 0.3]);
  for (const sx of [-0.36, 0.36]) t.caixa(0.09, 0.22, 0.64, '#c9a04a', [sx, 0.1, 0.3]);
  return { corpo: c.fechar(), tampa: t.fechar(), dobradica: new THREE.Vector3(0, 0.42, -0.3) };
}

/** chama em gota (duas camadas: laranja por fora, amarelo por dentro); origem na base */
export function geoChama(): THREE.BufferGeometry {
  const m = new Molde();
  const perfil = (r: number, a: number) =>
    new THREE.LatheGeometry([[0.0, 0], [r * 0.8, a * 0.18], [r, a * 0.4], [r * 0.55, a * 0.72], [0, a]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
  m.por(perfil(0.13, 0.5), '#ff6a1f');
  m.por(perfil(0.075, 0.33), '#ffd45a', [0, 0.02, 0.0]);
  return m.fechar();
}

/** tufo de capim: 3 lâminas cruzadas; a cor vem do shader (y = 0 na base, 1 na ponta) */
export function geoCapim(): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + 0.3;
    const dx = Math.cos(a) * 0.09;
    const dz = Math.sin(a) * 0.09;
    const ox = Math.cos(a + 1.3) * 0.07 * (i - 1);
    const oz = Math.sin(a + 1.3) * 0.07 * (i - 1);
    const meio = 0.5;
    // base larga → meio → ponta
    pos.push(ox - dx, 0, oz - dz, ox + dx, 0, oz + dz, ox + dx * 0.6, meio, oz + dz * 0.6);
    pos.push(ox - dx, 0, oz - dz, ox + dx * 0.6, meio, oz + dz * 0.6, ox - dx * 0.6, meio, oz - dz * 0.6);
    pos.push(ox - dx * 0.6, meio, oz - dz * 0.6, ox + dx * 0.6, meio, oz + dz * 0.6, ox + dx * 0.2, 1, oz + dz * 0.2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Chave do modelo instanciado de um objeto (tipo + variante), conforme o tema da zona. */
export function chaveModelo(o: ObjetoZona, tema: TemaZona, indice: number): string | null {
  switch (o.tipo) {
    case 'arvore': {
      if (tema === 'vila') return `arvore-f${indice % 2}`;
      const v = indice % 7;
      return v === 4 ? 'arvore-e' : v === 6 ? 'arvore-s' : v >= 2 ? `arvore-f${v % 2}` : `arvore-p${v}`;
    }
    case 'pedra':
      if (tema === 'floresta' && indice % 3 === 0) return 'jizo';
      if (tema !== 'vila' && tema !== 'floresta' && indice % 2 === 0) return 'ossos';
      return `pedra-${indice % 2}`;
    case 'casa': return `casa-${indice % 2}`;
    case 'portal': return tema === 'vila' || tema === 'floresta' ? 'torii' : 'torii-ruina';
    case 'tocha': return tema === 'vila' ? 'lanterna' : tema === 'floresta' ? 'toro' : 'tocha';
    case 'bau': case 'npc': return null; // tratados à parte
    default: return o.tipo;
  }
}

export function criarModelo(chave: string): Modelo {
  switch (chave) {
    case 'arvore-f0': return arvoreFrondosa(0.3);
    case 'arvore-f1': return arvoreFrondosa(1.7);
    case 'arvore-p0': return arvorePinheiro(0.2);
    case 'arvore-p1': return arvorePinheiro(1.1);
    case 'arvore-e': return arvoreEnforcado();
    case 'arvore-s': return arvoreSagrada();
    case 'jizo': return jizo(1.25, false);
    case 'ossos': return ossos();
    case 'lanterna': return lanterna();
    case 'toro': return toro();
    case 'torii': return torii(false);
    case 'torii-ruina': return torii(true);
    case 'arbusto': return arbusto();
    case 'pedra-0': return pedra(0);
    case 'pedra-1': return pedra(1);
    case 'casa-0': return casa(0);
    case 'casa-1': return casa(1);
    case 'tocha': return tocha();
    case 'placa': return placa();
    case 'pilar': return pilar();
    case 'cristal': return cristal();
    case 'cerca': return cerca();
    case 'fogueira': return fogueira();
    case 'estatua': return jizo(2.3, true);
    case 'portal': return torii(false);
    default: return pedra(0);
  }
}
