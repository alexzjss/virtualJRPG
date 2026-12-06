// Modelos low-poly estilizados feitos por código. Cada modelo é UMA geometria facetada com cor por vértice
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
  /** sem contorno (peças muito finas) */
  semContorno?: boolean;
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
    g.deleteAttribute('normal');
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
    g.computeVertexNormals(); // sem índice → normais por face (facetado)
    g.computeBoundingSphere();
    return g;
  }
}

const cil = (rTopo: number, rBase: number, a: number, lados = 7) => new THREE.CylinderGeometry(rTopo, rBase, a, lados, 1);
const ico = (r: number, detalhe = 0) => new THREE.IcosahedronGeometry(r, detalhe);

// ---------- árvores ----------
function arvoreFrondosa(v: number): Modelo {
  const m = new Molde();
  const folha = ['#5fa84e', '#4c9447', '#78bd5a'];
  m.por(cil(0.16, 0.27, 1.7, 6), '#7a5236', [0, 0.85, 0]);
  m.por(cil(0.07, 0.1, 0.8, 5), '#7a5236', [0.3, 1.5, 0.05], [0, 0, -0.9]);
  m.por(ico(1.05, 1), folha[0], [0, 2.5, 0], [0.3 * v, v, 0], [1.1, 0.9, 1.1]);
  m.por(ico(0.75, 1), folha[1], [-0.75, 2.05, 0.3], [0, v * 2, 0.2], [1, 0.85, 1]);
  m.por(ico(0.7, 1), folha[2], [0.7, 2.9, -0.2], [0.4, v, 0], [1, 0.8, 1]);
  m.por(ico(0.55, 0), folha[2], [0.15, 3.35, 0.35], [v, 0, 0]);
  return { geo: m.fechar(), sombra: 1.25 };
}
function arvorePinheiro(v: number): Modelo {
  const m = new Molde();
  const folha = ['#2f5d55', '#3a6f5c', '#28504f'];
  m.por(cil(0.13, 0.24, 1.4, 6), '#4d3a35', [0, 0.7, 0]);
  m.por(new THREE.ConeGeometry(1.15, 1.7, 7), folha[0], [0, 1.9, 0], [0, v, 0]);
  m.por(new THREE.ConeGeometry(0.9, 1.5, 7), folha[1], [0, 2.9, 0], [0, v + 0.4, 0]);
  m.por(new THREE.ConeGeometry(0.62, 1.4, 7), folha[2], [0, 3.85, 0], [0, v + 0.9, 0]);
  return { geo: m.fechar(), sombra: 1.1 };
}
/** árvore morta com a corda: o Bosque dos Enforcados */
function arvoreEnforcado(): Modelo {
  const m = new Molde();
  const casca = '#4a3d44';
  m.por(cil(0.14, 0.3, 2.6, 6), casca, [0, 1.3, 0], [0.05, 0, 0.06]);
  m.por(cil(0.06, 0.12, 1.7, 5), casca, [0.7, 2.75, 0], [0, 0, -1.15]);
  m.por(cil(0.04, 0.09, 1.2, 5), casca, [-0.45, 2.9, 0.2], [0.3, 0, 0.8]);
  m.por(cil(0.03, 0.06, 0.8, 5), casca, [0.15, 3.3, -0.3], [-0.5, 0, 0.1]);
  m.por(cil(0.03, 0.05, 0.7, 5), casca, [1.25, 3.3, 0], [0, 0, -0.5]);
  // corda e laço
  m.por(cil(0.022, 0.022, 0.9, 4), '#b7a37a', [1.1, 2.5, 0]);
  m.por(new THREE.TorusGeometry(0.16, 0.025, 4, 8), '#b7a37a', [1.1, 1.9, 0]);
  return { geo: m.fechar(), sombra: 0.8 };
}

function arbusto(): Modelo {
  const m = new Molde();
  m.por(ico(0.5, 0), '#35604f', [0, 0.3, 0], [0.3, 0.2, 0], [1.2, 0.8, 1.1]);
  m.por(ico(0.36, 0), '#427258', [0.42, 0.26, 0.2], [0.8, 1, 0], [1, 0.8, 1]);
  m.por(ico(0.3, 0), '#2d5549', [-0.4, 0.2, -0.15], [0, 2, 0.5], [1, 0.8, 1]);
  return { geo: m.fechar(), sombra: 0.7 };
}

// ---------- pedras ----------
function pedra(v: number): Modelo {
  const m = new Molde();
  m.por(ico(0.62, 0), v ? '#8d8f9e' : '#9a9aa8', [0, 0.32, 0], [0.4 + v, v * 2.1, 0.2], [1, 0.72, 0.9]);
  m.por(ico(0.3, 0), '#7c7f92', [0.5, 0.16, 0.25], [v, 1, 0.5], [1, 0.7, 1]);
  if (v) m.por(ico(0.22, 0), '#6fa35a', [-0.2, 0.62, 0.1], [0, 0, 0], [1.3, 0.35, 1.1]); // musgo
  return { geo: m.fechar(), sombra: 0.8 };
}

// ---------- casa ----------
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
  const parede = v ? '#e6d9bd' : '#efe4cc';
  const madeira = '#5d4037';
  const telha = v ? '#3f5873' : '#a8483c';
  m.caixa(4.1, 0.35, 3.1, '#8a8791', [0, 0.175, 0]);       // base de pedra
  m.caixa(3.9, 2.2, 2.9, parede, [0, 1.45, 0]);            // corpo
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.caixa(0.18, 2.3, 0.18, madeira, [sx * 1.92, 1.45, sz * 1.42]);
  m.caixa(4.0, 0.16, 0.12, madeira, [0, 2.5, 1.46]);
  m.caixa(4.0, 0.16, 0.12, madeira, [0, 1.5, 1.46]);
  m.por(telhado(3.5, 1.5, 4.5), telha, [0, 2.55, 0], [0, Math.PI / 2, 0]); // cumeeira ao longo de x
  m.caixa(4.5, 0.12, 0.2, madeira, [0, 4.05, 0]);
  m.caixa(0.85, 1.45, 0.1, madeira, [-0.9, 1.07, 1.47]);   // porta
  m.caixa(0.08, 0.08, 0.06, '#d8b45a', [-0.62, 1.05, 1.54]);
  m.caixa(1.0, 0.8, 0.1, madeira, [0.85, 1.6, 1.46]);      // moldura da janela
  em.caixa(0.8, 0.6, 0.06, '#ffc861', [0.85, 1.6, 1.5]);   // luz da janela
  m.caixa(0.06, 0.62, 0.08, madeira, [0.85, 1.6, 1.53]);
  m.caixa(0.82, 0.06, 0.08, madeira, [0.85, 1.6, 1.53]);
  m.caixa(0.5, 1.3, 0.5, '#8a8791', [1.2, 3.6, -0.5]);     // chaminé
  m.caixa(0.62, 0.14, 0.62, '#6f6c78', [1.2, 4.3, -0.5]);
  return { geo: m.fechar(), emissivo: em.fechar(), sombra: 0 };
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
function pilar(): Modelo {
  const m = new Molde();
  m.caixa(1.0, 0.3, 1.0, '#6d6884', [0, 0.15, 0]);
  m.por(cil(0.34, 0.38, 2.3, 8), '#8580a0', [0, 1.45, 0]);
  m.caixa(0.95, 0.28, 0.95, '#6d6884', [0, 2.74, 0]);
  m.por(cil(0.4, 0.4, 0.08, 8), '#5a5672', [0, 0.9, 0]);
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
  return { geo: m.fechar(), sombra: 0 };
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
function estatua(): Modelo {
  const m = new Molde();
  const em = new Molde();
  const p1 = '#9a98ac';
  const p2 = '#83819a';
  m.caixa(1.4, 0.45, 1.4, p2, [0, 0.225, 0]);
  m.caixa(1.15, 0.2, 1.15, p1, [0, 0.55, 0]);
  m.por(cil(0.3, 0.52, 1.75, 7), p1, [0, 1.52, 0]);                      // manto
  m.por(cil(0.42, 0.36, 0.3, 7), p2, [0, 2.4, 0]);                       // ombros
  m.por(ico(0.24, 1), p1, [0, 2.72, 0.03]);                              // cabeça
  m.por(new THREE.ConeGeometry(0.34, 0.62, 6), p2, [0, 2.9, -0.06], [-0.25, 0, 0]); // capuz
  m.caixa(0.1, 1.9, 0.05, '#b9b7c8', [0, 1.6, 0.42]);                    // espada apontada para baixo
  m.caixa(0.5, 0.09, 0.08, p2, [0, 2.2, 0.42]);
  m.caixa(0.13, 0.36, 0.13, p2, [0, 2.42, 0.42]);
  m.por(ico(0.2, 0), '#6fa35a', [-0.42, 0.62, 0.38], [0, 0, 0], [1.4, 0.4, 1.2]); // musgo
  m.por(ico(0.16, 0), '#6fa35a', [0.3, 2.42, -0.2], [0, 0, 0], [1.3, 0.4, 1.2]);
  // corda no pescoço: o juramento quebrado
  m.por(new THREE.TorusGeometry(0.25, 0.03, 4, 8), '#b7a37a', [0, 2.52, 0], [Math.PI / 2, 0, 0]);
  em.por(ico(0.035, 0), '#ff4a5a', [-0.08, 2.74, 0.24]);                 // olhos em brasa
  em.por(ico(0.035, 0), '#ff4a5a', [0.08, 2.74, 0.24]);
  return { geo: m.fechar(), emissivo: em.fechar(), sombra: 1.1 };
}
function arcoPortal(): Modelo {
  const m = new Molde();
  const em = new Molde();
  const p1 = '#77738f';
  const p2 = '#625e7a';
  for (const sx of [-1, 1]) {
    m.caixa(0.42, 1.6, 0.46, p1, [sx * 0.95, 0.8, 0]);
    m.caixa(0.52, 0.2, 0.56, p2, [sx * 0.95, 0.1, 0]);
    em.caixa(0.08, 0.5, 0.02, '#8a6cff', [sx * 0.95, 0.95, 0.24]);       // runas
  }
  const arco = new THREE.TorusGeometry(0.95, 0.22, 4, 8, Math.PI);
  m.por(arco, p1, [0, 1.6, 0]);
  m.caixa(0.36, 0.42, 0.5, p2, [0, 2.6, 0]);                              // pedra-chave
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
      const v = indice % 5;
      return v === 4 ? 'arvore-e' : v >= 2 ? `arvore-f${v % 2}` : `arvore-p${v}`;
    }
    case 'pedra': return `pedra-${indice % 2}`;
    case 'casa': return `casa-${indice % 2}`;
    case 'portal': return 'portal';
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
    case 'estatua': return estatua();
    case 'portal': return arcoPortal();
    default: return pedra(0);
  }
}
