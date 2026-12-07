// Terreno do diorama a partir da grade: chão com variação por tema, paredes/rochas extrudadas, degraus, ponte,
// água chapada animada e capim alto instanciado que balança.
import * as THREE from 'three';
import type { ZonaDef } from '../../shared/tipos';
import { acaso2, alturaChao, celula, tamanhoZona } from '../../shared/zonas';
import { NEVOA, type KitMateriais } from './materiais';
import { geoCapim } from './modelos';

interface Paleta {
  chao: string[]; caminho: string[]; capim: string[]; degrau: string[];
  paredeTopo: string[]; paredeLado: string[]; terra: string; fundo: string;
  agua: [string, string, string, string]; // fundo, raso, brilho, espuma
  capimBase: string; capimPonta: string;
}
const PALETAS: Record<string, Paleta> = {
  vila: {
    chao: ['#6f9460', '#648a5a', '#7a9d66'], caminho: ['#b3a184', '#a8967b', '#bcab8e'], capim: ['#5f8654', '#587e50', '#68905a'],
    degrau: ['#b9b6c4', '#aeabba'], paredeTopo: ['#5f7f5a', '#567553', '#688862'], paredeLado: ['#6f6a74', '#625e6a'],
    terra: '#5f4d48', fundo: '#3a3038', agua: ['#2f5f8a', '#4a80a8', '#a6cfe6', '#e6f4fb'], capimBase: '#3f6b48', capimPonta: '#86b06a',
  },
  floresta: {
    chao: ['#4a6f58', '#426652', '#54795e'], caminho: ['#7d7260', '#736958', '#877c68'], capim: ['#3f654f', '#395d49', '#476e55'],
    degrau: ['#9a98ac', '#8c8aa0'], paredeTopo: ['#2a4a44', '#25423e', '#30524a'], paredeLado: ['#34303a', '#2c2934'],
    terra: '#5a4a44', fundo: '#3a3038', agua: ['#2f6f8a', '#4a93a8', '#a6dfe0', '#e6fbf7'], capimBase: '#2f6148', capimPonta: '#8fc46a',
  },
  masmorra: {
    chao: ['#6c6783', '#625d79', '#77728e'], caminho: ['#817b98', '#77718e', '#8a84a1'], capim: ['#565a70', '#50546a', '#5d6178'],
    degrau: ['#8f89ab', '#837d9f'], paredeTopo: ['#35314a', '#2f2b43', '#3b3752'], paredeLado: ['#57516f', '#4d4865'],
    terra: '#3b3650', fundo: '#221f33', agua: ['#27406e', '#3a5f96', '#8fb7ea', '#d9ecff'], capimBase: '#3b4a5e', capimPonta: '#7a94a8',
  },
};
export function paletaDoTema(tema: string): Paleta {
  if (tema === 'vila' || tema === 'floresta') return PALETAS[tema];
  return PALETAS.masmorra;
}

/** ruído suave (bilinear sobre acaso2) em [0,1) */
function ruido(x: number, z: number, escala: number, semente: number): number {
  const fx = x / escala;
  const fz = z / escala;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = acaso2(ix, iz, semente);
  const b = acaso2(ix + 1, iz, semente);
  const c = acaso2(ix, iz + 1, semente);
  const d = acaso2(ix + 1, iz + 1, semente);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** acumulador de quads coloridos (sem índice → facetado) */
class Malha {
  pos: number[] = [];
  cor: number[] = [];
  uv: number[] = [];
  private c = new THREE.Color();
  quad(a: number[], b: number[], c: number[], d: number[], hex: string, tom = 1): void {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    // uv em metros de mundo (a textura de pinceladas atravessa as células e quebra a grade)
    for (const v of [a, b, c, a, c, d]) this.uv.push((v[0] + v[1] * 0.37) * 0.085, (v[2] + v[1] * 0.61) * 0.085);
    this.c.set(hex).multiplyScalar(tom);
    for (let i = 0; i < 6; i++) this.cor.push(this.c.r, this.c.g, this.c.b);
  }
  topo(x0: number, z0: number, x1: number, z1: number, y: number, hex: string, tom = 1): void {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, tom);
  }
  /** face lateral de uma célula: dir 0=+x 1=-x 2=+z 3=-z */
  lado(dir: number, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, hex: string, tom = 1): void {
    if (dir === 0) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], hex, tom);
    else if (dir === 1) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], hex, tom);
    else if (dir === 2) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], hex, tom);
    else this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], hex, tom);
  }
  caixa(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string): void {
    this.topo(x0, z0, x1, z1, y1, hex);
    for (let d = 0; d < 4; d++) this.lado(d, x0, z0, x1, z1, y0, y1, hex);
  }
  fechar(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.cor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return g;
  }
}

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const ANDA = '.,=^';

export interface Enfeite { chave: string; x: number; y: number; z: number; rot: number; escala: number }
export interface Terreno {
  grupo: THREE.Group;
  /** árvores e pedras de enfeite sobre as paredes (o módulo de objetos instancia junto) */
  enfeites: Enfeite[];
  /** célula de ponte? (o piso fica 0,1 m acima) */
  ponte(x: number, z: number): boolean;
  definirJogador(x: number, z: number): void;
  descartar(): void;
}

export function criarTerreno(zona: ZonaDef, kit: KitMateriais): Terreno {
  const { largura, profundidade } = tamanhoZona(zona);
  const pal = paletaDoTema(zona.tema);
  const sem = zona.semente ?? zona.id.length * 31;
  const cel = (cx: number, cz: number) => celula(zona, cx + 0.5, cz + 0.5);

  // ponte: '=' que, seguindo por '=' num eixo, encontra água dos dois lados em até 3 passos
  const ehPonte = (cx: number, cz: number): boolean => {
    if (cel(cx, cz) !== '=') return false;
    const busca = (dx: number, dz: number) => {
      for (let k = 1; k <= 3; k++) {
        const c = cel(cx + dx * k, cz + dz * k);
        if (c === '~') return true;
        if (c !== '=') return false;
      }
      return false;
    };
    return (busca(1, 0) && busca(-1, 0)) || (busca(0, 1) && busca(0, -1));
  };
  const eixoPonte = (cx: number, cz: number): 'x' | 'z' => {
    // tábuas atravessadas ao sentido de quem anda: a água fica nas pontas do eixo perpendicular
    let agua = false;
    for (let k = 1; k <= 3 && !agua; k++) agua = cel(cx, cz + k) === '~' || cel(cx, cz - k) === '~';
    return agua ? 'x' : 'z';
  };

  const perto = (cx: number, cz: number, r: number): boolean => {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (ANDA.includes(cel(cx + dx, cz + dz)) || cel(cx + dx, cz + dz) === '~') return true;
    return false;
  };
  const alturaParede = (cx: number, cz: number): number => {
    const n = ruido(cx + 0.5, cz + 0.5, 3.2, sem + 5);
    if (zona.tema === 'vila') return 1.0 + Math.round(n * 3) * 0.5 + (perto(cx, cz, 1) ? 0 : 0.5);
    if (zona.tema === 'floresta') return 0.45 + Math.round(n * 2) * 0.3;
    return perto(cx, cz, 1) ? 2.2 : 2.5;
  };
  /** altura da superfície de cada célula */
  const topo = (cx: number, cz: number): number => {
    const c = cel(cx, cz);
    if (c === ' ') return -2.6;
    if (c === '~') return -0.7;
    if (c === '#') return alturaParede(cx, cz);
    if (ehPonte(cx, cz)) return 0.1;
    return alturaChao(zona, cx + 0.5, cz + 0.5);
  };

  const chao = new Malha();
  const parede = new Malha();
  const aguaPos: number[] = [];
  const aguaMargem: number[] = [];
  const enfeites: Enfeite[] = [];
  const capins: { x: number; z: number; e: number; r: number }[] = [];
  const mapa = new Uint8Array(largura * profundidade);
  const escolha = (lista: string[], n: number) => lista[Math.min(lista.length - 1, Math.floor(n * lista.length))];

  for (let cz = 0; cz < profundidade; cz++) {
    for (let cx = 0; cx < largura; cx++) {
      const c = cel(cx, cz);
      if (c === ' ') continue;
      const y = topo(cx, cz);
      if (c !== '#') mapa[cz * largura + cx] = 255;

      if (c === '~') {
        const yA = -0.18;
        const quina = (vx: number, vz: number) => {
          // margem = 1 se alguma das 4 células em volta da quina não é água
          for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (cel(vx + ox, vz + oz) !== '~') return 1;
          return 0;
        };
        const v = [[cx, cz + 1], [cx + 1, cz + 1], [cx + 1, cz], [cx, cz]];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          aguaPos.push(v[i][0], yA, v[i][1]);
          aguaMargem.push(quina(v[i][0], v[i][1]));
        }
        continue;
      }

      const malha = c === '#' ? parede : chao;
      // --- tampo ---
      if (c === '#') {
        const n = ruido(cx + 0.5, cz + 0.5, 2.1, sem + 9);
        malha.topo(cx, cz, cx + 1, cz + 1, y, escolha(pal.paredeTopo, n), 0.94 + acaso2(cx, cz, sem) * 0.12);
        const beira = perto(cx, cz, 2);
        const a = acaso2(cx, cz, sem + 3);
        if (zona.tema === 'floresta') {
          const colado = perto(cx, cz, 1);
          const ex = cx + 0.2 + acaso2(cx, cz, sem + 6) * 0.6;
          const ez = cz + 0.2 + acaso2(cx, cz, sem + 7) * 0.6;
          if (colado) {
            // junto da trilha só moita baixa, para não tapar o caminho
            if (a < 0.55) enfeites.push({ chave: 'arbusto', x: ex, y: y - 0.05, z: ez, rot: a * 40, escala: 0.8 + acaso2(cx, cz, sem + 8) * 0.6 });
          } else if (a < (beira ? 0.5 : 0.3)) {
            const v = Math.floor(acaso2(cx, cz, sem + 4) * 5);
            const chave = v === 4 ? 'arvore-e' : v >= 2 ? `arvore-p${v % 2}` : `arvore-f${v}`;
            enfeites.push({ chave, x: ex, y, z: ez, rot: a * 40, escala: 0.8 + acaso2(cx, cz, sem + 8) * 0.55 });
          }
        } else if (zona.tema === 'vila') {
          if (a < 0.1) enfeites.push({ chave: a < 0.05 ? 'arvore-f0' : 'pedra-1', x: cx + 0.5, y, z: cz + 0.5, rot: a * 90, escala: 0.8 + a * 4 });
        } else if (beira && a < 0.03) {
          enfeites.push({ chave: 'pedra-0', x: cx + 0.5, y, z: cz + 0.5, rot: a * 90, escala: 0.7 });
        }
      } else if (ehPonte(cx, cz)) {
        const tabuas = ['#a57c54', '#93704a', '#b38a60'];
        const eixo = eixoPonte(cx, cz);
        for (let k = 0; k < 4; k++) {
          const hex = tabuas[Math.floor(acaso2(cx * 4 + k, cz, sem) * 3)];
          if (eixo === 'x') chao.topo(cx + k / 4 + 0.012, cz, cx + (k + 1) / 4 - 0.012, cz + 1, y, hex);
          else chao.topo(cx, cz + k / 4 + 0.012, cx + 1, cz + (k + 1) / 4 - 0.012, y, hex);
        }
        chao.topo(cx, cz, cx + 1, cz + 1, y - 0.03, '#5d4037');
        // guarda-corpo nas beiras que dão para a água
        DIRS.forEach(([dx, dz], d) => {
          if (cel(cx + dx, cz + dz) !== '~') return;
          const e = 0.07;
          const x0 = dx > 0 ? cx + 1 - e : cx;
          const x1 = dx < 0 ? cx + e : cx + 1;
          const z0 = dz > 0 ? cz + 1 - e : cz;
          const z1 = dz < 0 ? cz + e : cz + 1;
          parede.caixa(x0, y + 0.55, z0, x1, y + 0.66, z1, '#8a6a4a');
          const px = d < 2 ? (x0 + x1) / 2 : cx + 0.5;
          const pz = d < 2 ? cz + 0.5 : (z0 + z1) / 2;
          parede.caixa(px - 0.06, y - 0.4, pz - 0.06, px + 0.06, y + 0.75, pz + 0.06, '#6f5238');
        });
      } else {
        // 2×2 subquads com manchas orgânicas de cor
        const lista = c === ',' ? pal.capim : c === '=' ? pal.caminho : c === '^' ? pal.degrau : pal.chao;
        const lajota = zona.tema !== 'vila' && zona.tema !== 'floresta';
        for (let j = 0; j < 2; j++) {
          for (let i = 0; i < 2; i++) {
            const x0 = cx + i / 2;
            const z0 = cz + j / 2;
            const n = lajota || c === '^'
              ? acaso2(cx, cz, sem + 11)
              : ruido(x0 + 0.25, z0 + 0.25, c === '=' ? 1.6 : 3.4, sem + 13) * 0.86 + ruido(x0 + 0.25, z0 + 0.25, 0.9, sem + 17) * 0.14;
            chao.topo(x0, z0, x0 + 0.5, z0 + 0.5, y, escolha(lista, n));
          }
        }
        if (c === ',') {
          for (let k = 0; k < 7; k++) {
            capins.push({
              x: cx + acaso2(cx * 7 + k, cz, sem + 21), z: cz + acaso2(cx, cz * 7 + k, sem + 22),
              e: 0.55 + acaso2(cx + k, cz - k, sem + 23) * 0.5, r: acaso2(cx - k, cz + k, sem + 24) * 6.28,
            });
          }
        }
      }
      // --- laterais onde o vizinho é mais baixo ---
      DIRS.forEach(([dx, dz], d) => {
        const yv = topo(cx + dx, cz + dz);
        if (yv >= y - 0.01) return;
        const viz = cel(cx + dx, cz + dz);
        if (c === '#') {
          const lado = escolha(pal.paredeLado, acaso2(cx, cz, sem + 31));
          const base = viz === ' ' ? -2.6 : yv;
          if (y - base > 0.25) {
            parede.lado(d, cx, cz, cx + 1, cz + 1, base, y - 0.08, lado);
            parede.lado(d, cx, cz, cx + 1, cz + 1, y - 0.08, y, pal.paredeTopo[0], 0.55); // filete de tinta no alto
          } else parede.lado(d, cx, cz, cx + 1, cz + 1, base, y, lado);
        } else if (c === '^') {
          chao.lado(d, cx, cz, cx + 1, cz + 1, Math.max(yv, 0), y, pal.degrau[1], 0.8);
          if (yv < 0) chao.lado(d, cx, cz, cx + 1, cz + 1, yv, 0, viz === ' ' ? pal.fundo : pal.terra);
        } else {
          chao.lado(d, cx, cz, cx + 1, cz + 1, yv, y, viz === ' ' ? pal.fundo : pal.terra);
        }
      });
    }
  }

  const grupo = new THREE.Group();
  grupo.name = 'terreno';
  const descartaveis: { dispose(): void }[] = [];

  const mChao = new THREE.Mesh(chao.fechar(), kit.chao);
  mChao.receiveShadow = true;
  const mParede = new THREE.Mesh(parede.fechar(), kit.parede);
  mParede.receiveShadow = true;
  mParede.castShadow = true;
  grupo.add(mChao, mParede);
  descartaveis.push(mChao.geometry, mParede.geometry);

  // mapa de células andáveis para as paredes revelarem o chão
  const tex = new THREE.DataTexture(mapa, largura, profundidade, THREE.RedFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  kit.u.uMapa.value?.dispose();
  kit.u.uMapa.value = tex;
  kit.u.uMapaTam.value.set(largura, profundidade);

  // --- água ---
  const uJogador = { value: new THREE.Vector3() };
  if (aguaPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(aguaPos, 3));
    g.setAttribute('margem', new THREE.Float32BufferAttribute(aguaMargem, 1));
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uTempo: kit.u.uTempo, uLuz: kit.u.uLuz, uLua: kit.u.uLua, uJogador,
        uFundo: { value: new THREE.Color(pal.agua[0]) }, uRaso: { value: new THREE.Color(pal.agua[1]) },
        uBrilho: { value: new THREE.Color(pal.agua[2]) }, uEspuma: { value: new THREE.Color(pal.agua[3]) },
      },
      vertexShader: /* glsl */ `
        attribute float margem;
        varying vec2 vP; varying float vMargem;
        ${NEVOA.parsV}
        void main() {
          vP = position.xz; vMargem = margem;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          ${NEVOA.v}
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTempo, uLua; uniform vec3 uLuz, uFundo, uRaso, uBrilho, uEspuma, uJogador;
        varying vec2 vP; varying float vMargem;
        ${NEVOA.parsF}
        void main() {
          float t = uTempo;
          float o1 = sin(vP.x * 1.1 + sin(vP.y * 0.8 + t * 0.7) * 1.3 + t * 0.5);
          float o2 = sin(vP.y * 1.7 - t * 0.9 + sin(vP.x * 1.3 + t * 0.3) * 0.8);
          float n = o1 * 0.5 + o2 * 0.5;
          vec3 c = mix(uFundo, uRaso, step(0.05, n));
          c = mix(c, uBrilho, step(0.86, n));
          float esp = vMargem + 0.13 * sin(t * 1.4 + vP.x * 3.1 + vP.y * 2.7);
          c = mix(c, uEspuma, step(0.87, esp));
          c *= uLuz;
          // lua refletida: disco de papel partido pelas ondas, sempre um pouco à frente e à direita de quem anda
          vec2 dl = vP - (uJogador.xz + vec2(4.5, -4.0));
          float lua = step(length(dl * vec2(1.0, 0.8)) + n * 0.55, 1.7) * step(-0.35, sin(vP.y * 7.0 + n * 3.0 - t * 0.8));
          c = mix(c, vec3(0.91, 0.89, 0.82), lua * uLua);
          gl_FragColor = vec4(c, 1.0);
          ${NEVOA.f}
        }`,
    });
    grupo.add(new THREE.Mesh(g, mat));
    descartaveis.push(g, mat);
  }

  // --- capim alto ---
  if (capins.length) {
    const g = geoCapim();
    const mat = new THREE.ShaderMaterial({
      fog: true,
      side: THREE.DoubleSide,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uTempo: kit.u.uTempo, uLuz: kit.u.uLuz, uJogador,
        uBase: { value: new THREE.Color(pal.capimBase) }, uPonta: { value: new THREE.Color(pal.capimPonta) },
      },
      vertexShader: /* glsl */ `
        uniform float uTempo; uniform vec3 uJogador;
        varying float vAlt; varying float vTom;
        ${NEVOA.parsV}
        void main() {
          vAlt = position.y;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vec3 raiz = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vTom = fract(sin(dot(raiz.xz, vec2(12.9898, 78.233))) * 43758.5453);
          float dobra = position.y * position.y;
          // vento em rajadas
          float v = sin(uTempo * 1.7 + raiz.x * 0.6 + raiz.z * 0.45) + 0.5 * sin(uTempo * 3.1 + raiz.x * 1.7);
          w.x += v * 0.11 * dobra;
          w.z += cos(uTempo * 1.3 + raiz.z * 0.8) * 0.06 * dobra;
          // quem passa deita o capim
          vec2 d = raiz.xz - uJogador.xz;
          float perto = 1.0 - smoothstep(0.2, 1.0, length(d));
          w.xz += normalize(d + 1e-4) * perto * 0.4 * dobra;
          w.y -= perto * 0.25 * dobra;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          ${NEVOA.v}
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLuz, uBase, uPonta;
        varying float vAlt; varying float vTom;
        ${NEVOA.parsF}
        void main() {
          float faixa = step(0.38, vAlt) * 0.5 + step(0.78, vAlt) * 0.5;
          vec3 c = mix(uBase, uPonta, faixa) * (0.9 + 0.2 * vTom);
          gl_FragColor = vec4(c * uLuz, 1.0);
          ${NEVOA.f}
        }`,
    });
    const inst = new THREE.InstancedMesh(g, mat, capins.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const eixoY = new THREE.Vector3(0, 1, 0);
    capins.forEach((cp, i) => {
      m.compose(new THREE.Vector3(cp.x, 0, cp.z), q.setFromAxisAngle(eixoY, cp.r), new THREE.Vector3(1.2, cp.e, 1.2));
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    grupo.add(inst);
    descartaveis.push(g, mat, inst);
  }

  return {
    grupo,
    enfeites,
    ponte: (x, z) => ehPonte(Math.floor(x), Math.floor(z)),
    definirJogador(x, z) {
      uJogador.value.set(x, 0, z);
    },
    descartar() {
      grupo.removeFromParent();
      for (const d of descartaveis) d.dispose();
    },
  };
}
