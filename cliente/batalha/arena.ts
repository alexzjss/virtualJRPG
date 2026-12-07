// Arena cel-shaded por tema (vila, floresta, masmorra, caverna, santuario, ruinas): chão, terreno externo, horizonte,
// adereços em volta (instanciados), céu em gradiente, luz e névoa. Também troca a paleta quando um Domínio fecha o campo
// e escurece o fundo nas cutscenes. Nada alto fica a menos de 12 m do centro: é a zona da câmera.
import * as THREE from 'three';
import { gradienteCel } from '../nucleo/cel';
import { criarModelo } from '../mundo/modelos';
import { descartarArvore, rngSemente } from './util';

export type TemaArena = 'vila' | 'floresta' | 'masmorra' | 'caverna' | 'santuario' | 'ruinas';
export const TEMAS_ARENA: TemaArena[] = ['floresta', 'vila', 'masmorra', 'caverna', 'santuario', 'ruinas'];

interface Paleta {
  ceu: [string, string, string]; // topo, horizonte, base
  nevoa: string;
  densidade: number;
  chao: string;
  mancha: string;
  fora: string;
  hemi: [string, string, number];
  sol: [string, number, [number, number, number]];
  fechado?: boolean; // sem horizonte de montanhas
  /** lua pintada no céu (temas abertos de noite) */
  lua?: boolean;
  /** quanto os adereços afundam na tinta da noite (0..1) */
  noite: number;
}

// Episódio noturno (skill atmosfera-dark-shounen): tinta azul-noite, luz quente pequena, horizonte em faixa de pintura.
const PALETAS: Record<TemaArena, Paleta> = {
  floresta: { ceu: ['#080b1e', '#2c3c74', '#0e1428'], nevoa: '#1a2444', densidade: 0.02, chao: '#31504c', mancha: '#233c40', fora: '#12222a', hemi: ['#a8b8ff', '#1a2238', 1.55], sol: ['#d8e0ff', 1.6, [6, 11, -5]], lua: true, noite: 0.62 },
  vila: { ceu: ['#141838', '#c2553a', '#241a30'], nevoa: '#3a2a46', densidade: 0.014, chao: '#5c4e54', mancha: '#463c46', fora: '#262436', hemi: ['#ffc8a8', '#2a2440', 1.5], sol: ['#ffb070', 1.6, [7, 5, -6]], noite: 0.4 },
  masmorra: { ceu: ['#07080f', '#151226', '#1c1830'], nevoa: '#121022', densidade: 0.028, chao: '#4a4862', mancha: '#383650', fora: '#181630', hemi: ['#a8b0f0', '#2a2450', 1.6], sol: ['#c8b8ff', 1.3, [3, 10, 4]], fechado: true, noite: 0.25 },
  caverna: { ceu: ['#050a10', '#0e2030', '#122a38'], nevoa: '#0c1c28', densidade: 0.026, chao: '#3c5662', mancha: '#2e4652', fora: '#142834', hemi: ['#9fe0f0', '#1a2a48', 1.6], sol: ['#b0f0ff', 1.2, [-4, 10, 3]], fechado: true, noite: 0.25 },
  santuario: { ceu: ['#1a1638', '#b03a2e', '#261426'], nevoa: '#3c2238', densidade: 0.015, chao: '#6c5e62', mancha: '#56484e', fora: '#2a2230', hemi: ['#ffc0a0', '#2c2040', 1.5], sol: ['#ff9a70', 1.6, [8, 5, -3]], noite: 0.4 },
  ruinas: { ceu: ['#0a0e22', '#3a4470', '#12162a'], nevoa: '#20284a', densidade: 0.022, chao: '#56586a', mancha: '#444658', fora: '#1a1e30', hemi: ['#b8c0f0', '#20243c', 1.5], sol: ['#dfe4ff', 1.5, [5, 10, -6]], lua: true, noite: 0.45 },
};

export interface Arena {
  grupo: THREE.Group;
  tema: TemaArena;
  atualizar(dt: number): void;
  /** Domínio: paleta de céu e chão vai para a cor dada (null devolve o tema) */
  dominio(cor: string | null): void;
  /** escurece o fundo (0..1) para cutscenes */
  escurecer(k: number): void;
  /** ápice: o cenário some e o fundo vira cor chapada com riscos de velocidade (null devolve o cenário) */
  chapar(cor: string | null): void;
  descartar(): void;
}

const mistura = (a: string, b: string, k: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;

/** céu pintado (equirretangular 1024×512): degradê em faixas, nuvens de pincel, lua, estrelas e serras em camadas chapadas */
function pintarCeu(pal: Paleta, rnd: () => number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const g = cv.getContext('2d');
  if (g) {
    const H = 256; // linha do horizonte
    // faixas de pintura: do horizonte ao zênite, passos duros com borda de pincel
    const faixas = 9;
    g.fillStyle = pal.ceu[0];
    g.fillRect(0, 0, 1024, H);
    for (let i = faixas - 1; i >= 0; i--) {
      const k = i / (faixas - 1);
      const y = H - Math.pow(k, 1.6) * 215;
      g.fillStyle = mistura(pal.ceu[1], pal.ceu[0], Math.pow(k, 0.7));
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= 1024; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i * 2.1) * 3 + (rnd() - 0.5) * 3);
      g.lineTo(1024, H);
      g.fill();
    }
    g.fillStyle = pal.ceu[2];
    g.fillRect(0, H, 1024, 256);
    if (!pal.fechado) {
      // estrelas
      g.fillStyle = '#e9e2d0';
      for (let i = 0; i < 150; i++) {
        const r = rnd() < 0.12 ? 1.6 : 0.8;
        g.fillRect(rnd() * 1024, rnd() * 170, r, r);
      }
      // lua grande com dois halos chapados (na direção do plano geral)
      if (pal.lua) {
        const lx = 648;
        const ly = 196;
        for (const [r, a] of [[58, 0.1], [42, 0.16]] as const) {
          g.fillStyle = `rgba(207, 216, 255, ${a})`;
          g.beginPath();
          g.arc(lx, ly, r, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#eef0ff';
        g.beginPath();
        g.arc(lx, ly, 27, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#c9cff0';
        for (const [dx, dy, r] of [[-8, -6, 6], [9, 5, 8], [-3, 12, 4]] as const) {
          g.beginPath();
          g.arc(lx + dx, ly + dy, r, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        // sol baixo atrás das serras: disco carmesim cortado pelo horizonte
        g.fillStyle = mistura(pal.ceu[1], '#ffd08a', 0.55);
        g.beginPath();
        g.arc(648, 250, 34, 0, Math.PI * 2);
        g.fill();
      }
      // nuvens de pincel: manchas alongadas com a barriga escura
      for (let i = 0; i < 16; i++) {
        const x = rnd() * 1024;
        const y = 120 + rnd() * 110;
        const l = 60 + rnd() * 120;
        const claro = mistura(pal.ceu[1], '#e9e2d0', 0.18 + rnd() * 0.14);
        const escuro = mistura(pal.ceu[0], pal.ceu[1], 0.35);
        for (const dx of [-1024, 0, 1024]) {
          g.fillStyle = escuro;
          g.beginPath();
          g.ellipse(x + dx, y + 4, l, 7 + rnd() * 3, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = claro;
          g.beginPath();
          g.ellipse(x + dx - l * 0.1, y, l * 0.8, 4, 0, 0, Math.PI * 2);
          g.ellipse(x + dx + l * 0.3, y - 3, l * 0.4, 3, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      // serras em três camadas chapadas (a mais distante quase da cor do céu)
      for (let c = 0; c < 3; c++) {
        g.fillStyle = mistura(pal.fora, pal.ceu[1], 0.55 - c * 0.22);
        g.beginPath();
        g.moveTo(0, H + 4);
        const base = H - 34 + c * 13;
        const fase = rnd() * 9;
        for (let x = 0; x <= 1024; x += 8) {
          const u = (x / 1024) * Math.PI * 2;
          const y = base - Math.abs(Math.sin(u * (3 + c * 2) + fase)) * (26 - c * 6) - Math.abs(Math.sin(u * (11 + c * 6) + fase * 2)) * (9 - c * 2);
          g.lineTo(x, y);
        }
        g.lineTo(1024, H + 4);
        g.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

const CHAPA_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// fundo de ápice: cor chapada escura com riscos horizontais que correm em passos de 12 qps
const CHAPA_FRAG = /* glsl */ `
uniform vec3 uCor;
uniform float uTempo;
varying vec3 vDir;
void main() {
  float a = atan(vDir.z, vDir.x) / 6.28318;
  float linha = floor(vDir.y * 54.0);
  float h = fract(sin(linha * 91.7) * 43758.5453);
  float tt = floor(uTempo * 12.0) / 12.0;
  float pos = fract(a * (4.0 + h * 5.0) + tt * (1.2 + h * 2.4) + h * 7.0);
  float risco = step(0.6, h) * step(pos, 0.16 + 0.34 * h);
  vec3 c = mix(uCor * 0.13 + vec3(0.003, 0.004, 0.01), uCor, risco);
  if (risco > 0.5 && fract(h * 13.0) > 0.78) c = vec3(0.82, 0.78, 0.66);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function criarArena(cena: THREE.Scene, cenario: string): Arena {
  const tema: TemaArena = (TEMAS_ARENA as string[]).includes(cenario) ? (cenario as TemaArena) : 'floresta';
  const pal = PALETAS[tema];
  const rnd = rngSemente(tema.length * 7919 + tema.charCodeAt(0) * 31);
  const grupo = new THREE.Group();
  grupo.name = `arena:${tema}`;
  cena.add(grupo);
  /** chão e adereços: somem quando o fundo vira cor chapada */
  const cenarioG = new THREE.Group();
  grupo.add(cenarioG);

  const grad = gradienteCel();
  const mats = new Map<string, THREE.MeshBasicMaterial>();
  const TINTA_NOITE = new THREE.Color('#10142a');
  /** adereços do fundo: massas de cor chapada, sem luz e sem linha (pintura de fundo); a névoa separa as camadas */
  const cel = (cor: string, emissivo?: string): THREE.MeshBasicMaterial => {
    const chave = `${cor}|${emissivo ?? ''}`;
    let m = mats.get(chave);
    if (!m) {
      // os adereços afundam na tinta da noite; só o que emite luz fica quente
      const c = new THREE.Color(cor);
      if (!emissivo) c.lerp(TINTA_NOITE, pal.noite);
      m = new THREE.MeshBasicMaterial({ color: emissivo ? c.lerp(new THREE.Color(emissivo), 0.35) : c });
      mats.set(chave, m);
    }
    return m;
  };

  // ---------- céu pintado, névoa, luz ----------
  const texCeu = pintarCeu(pal, rnd);
  const matCeu = new THREE.MeshBasicMaterial({ map: texCeu, side: THREE.BackSide, depthWrite: false, fog: false });
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 16), matCeu);
  ceu.renderOrder = -10;
  grupo.add(ceu);
  const matChapa = new THREE.ShaderMaterial({
    vertexShader: CHAPA_VERT, fragmentShader: CHAPA_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uCor: { value: new THREE.Color('#ffffff') }, uTempo: { value: 0 } },
  });
  const chapa = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), matChapa);
  chapa.renderOrder = -9;
  chapa.visible = false;
  grupo.add(chapa);
  const nevoa = new THREE.FogExp2(pal.nevoa, pal.densidade);
  cena.fog = nevoa;
  cena.background = new THREE.Color(pal.ceu[1]);
  const hemi = new THREE.HemisphereLight(pal.hemi[0], pal.hemi[1], pal.hemi[2]);
  const sol = new THREE.DirectionalLight(pal.sol[0], pal.sol[1]);
  sol.position.set(...pal.sol[2]);
  grupo.add(hemi, sol);

  // ---------- chão ----------
  const matChao = new THREE.MeshToonMaterial({ color: pal.chao, gradientMap: grad });
  const matMancha = new THREE.MeshToonMaterial({ color: pal.mancha, gradientMap: grad });
  const matFora = new THREE.MeshToonMaterial({ color: pal.fora, gradientMap: grad });
  const chao = new THREE.Mesh(new THREE.CircleGeometry(13, 56), matChao);
  chao.rotation.x = -Math.PI / 2;
  const fora = new THREE.Mesh(new THREE.CircleGeometry(170, 40), matFora);
  fora.rotation.x = -Math.PI / 2;
  fora.position.y = -0.03;
  const borda = new THREE.Mesh(new THREE.RingGeometry(12.75, 13.05, 56), matMancha);
  borda.rotation.x = -Math.PI / 2;
  borda.position.y = 0.012;
  cenarioG.add(chao, fora, borda);

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  interface T { x: number; y?: number; z: number; sx: number; sy?: number; sz?: number; ry?: number; rx?: number; rz?: number }
  /** instancia uma geometria em várias transformações */
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, ts: T[]): THREE.InstancedMesh => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, ts.length));
    im.count = ts.length;
    ts.forEach((t, i) => {
      _q.setFromEuler(_e.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0));
      _m.compose(new THREE.Vector3(t.x, t.y ?? 0, t.z), _q, new THREE.Vector3(t.sx, t.sy ?? t.sx, t.sz ?? t.sx));
      im.setMatrixAt(i, _m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    cenarioG.add(im);
    return im;
  };
  /** n pontos num anel [r0, r1] */
  const anel = (n: number, r0: number, r1: number): { x: number; z: number; a: number; r: number }[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + rnd() * ((Math.PI * 2) / n) * 0.8;
      const r = r0 + rnd() * (r1 - r0);
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, a, r };
    });

  // adereços reaproveitam os modelos pintados do mundo (massas de cor por vértice, sem contorno):
  // um material chapado só, levemente afundado na tinta da noite como os props `cel()`
  const matPintado = new THREE.MeshBasicMaterial({ vertexColors: true });
  matPintado.color.set(mistura('#ffffff', '#6a74a0', pal.noite * 0.4));
  const geos = new Map<string, THREE.BufferGeometry>();
  const instModelo = (chave: string, ts: T[]) => {
    let g = geos.get(chave);
    if (!g) {
      g = criarModelo(chave).geo;
      geos.set(chave, g);
    }
    return inst(g, matPintado, ts);
  };

  // manchas chapadas no chão (dão textura sem ruído)
  const disco = new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2);
  inst(disco, matMancha, anel(16, 1.5, 11.5).map((p) => ({ x: p.x, y: 0.008, z: p.z, sx: 0.5 + rnd() * 1.2, sy: 1, sz: 0.3 + rnd() * 0.8, ry: rnd() * 6 })));

  // ---------- geometrias-base (origem na base) ----------
  const cone = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
  const cil = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
  const caixa = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const pedra = new THREE.IcosahedronGeometry(1, 0).translate(0, 0.45, 0);
  const telhado = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  const cristal = new THREE.OctahedronGeometry(1).scale(0.5, 1.4, 0.5).translate(0, 1, 0);
  const tochas: THREE.PointLight[] = [];

  // horizonte: nos temas abertos as serras estão pintadas no céu; nos fechados, um paredão
  if (pal.fechado) {
    inst(caixa, cel(pal.fora), anel(22, 26, 27).map((p) => ({ x: p.x, z: p.z, sx: 9, sy: 16 + rnd() * 5, sz: 3, ry: -p.a + Math.PI / 2 })));
  }
  // pedras baixas dentro da arena (não tapam a câmera)
  inst(pedra, cel(pal.mancha), anel(9, 7.5, 12).map((p) => ({ x: p.x, z: p.z, sx: 0.18 + rnd() * 0.22, sy: 0.12 + rnd() * 0.14, ry: rnd() * 6 })));

  /** lanterna de pedra/papel: a única luz quente da cena */
  const lanternas = (pts: { x: number; z: number }[], alt: number, comLuz: number[]) => {
    inst(caixa, cel('#8a8478'), pts.map((p) => ({ x: p.x, z: p.z, sx: 0.3, sy: alt, sz: 0.3 })));
    inst(caixa, cel('#ffd9a0', '#ff9a3a'), pts.map((p) => ({ x: p.x, y: alt, z: p.z, sx: 0.46, sy: 0.4, sz: 0.46 })));
    inst(telhado, cel('#3a3440'), pts.map((p) => ({ x: p.x, y: alt + 0.4, z: p.z, sx: 0.5, sy: 0.26, sz: 0.5 })));
    for (const i of comLuz) {
      const l = new THREE.PointLight('#ff9a4a', 22, 13, 1.7);
      l.position.set(pts[i].x * 0.93, alt + 0.4, pts[i].z * 0.93);
      grupo.add(l);
      tochas.push(l);
    }
  };
  switch (tema) {
    case 'floresta': {
      lanternas([2.2, 4.4, 0.4].map((a) => ({ x: Math.cos(a) * 12.4, z: Math.sin(a) * 12.4 })), 1.2, [0, 1]);
      // árvores: os mesmos modelos pintados do mundo (frondosas, pinheiros, enforcado, sagrada)
      const arv = [...anel(22, 13.5, 19), ...anel(30, 20, 34)];
      const chaveArv = (i: number) => { const v = i % 7; return v === 4 ? 'arvore-e' : v === 6 ? 'arvore-s' : v >= 2 ? `arvore-f${v % 2}` : `arvore-p${v}`; };
      const porChave = new Map<string, T[]>();
      arv.forEach((p, i) => {
        const c = chaveArv(i);
        const lista = porChave.get(c) ?? [];
        lista.push({ x: p.x, z: p.z, sx: 1.1 + rnd() * 0.7, ry: rnd() * 6 });
        porChave.set(c, lista);
      });
      for (const [c, ts] of porChave) instModelo(c, ts);
      // arbustos e pedras pintados em volta do círculo de luta
      instModelo('arbusto', anel(14, 12.3, 15).map((p) => ({ x: p.x, z: p.z, sx: 1.1 + rnd() * 0.9, ry: rnd() * 6 })));
      instModelo(`pedra-${Math.floor(rnd() * 2)}`, anel(6, 12.4, 14.5).map((p) => ({ x: p.x, z: p.z, sx: 0.7 + rnd() * 0.6, ry: rnd() * 6 })));
      inst(cone, cel('#8fd060'), anel(26, 5, 12.5).map((p) => ({ x: p.x, z: p.z, sx: 0.07, sy: 0.22 + rnd() * 0.18 })));
      break;
    }
    case 'vila': {
      const casas = anel(9, 17, 23);
      inst(caixa, cel('#f0e2c4'), casas.map((p) => ({ x: p.x, z: p.z, sx: 4.2, sy: 3 + (p.r % 1) * 1.5, sz: 3.6, ry: -p.a })));
      inst(telhado, cel('#c0503a'), casas.map((p) => ({ x: p.x, y: 3 + (p.r % 1) * 1.5, z: p.z, sx: 3.6, sy: 2.1, sz: 3.6, ry: -p.a })));
      inst(caixa, cel('#8a6a4a'), anel(34, 12.6, 12.7).filter((_, i) => i % 6 !== 0).map((p) => ({ x: p.x, z: p.z, sx: 0.14, sy: 0.9, sz: 0.14 })));
      inst(cil, cel('#9a7048'), anel(7, 12.9, 14.5).map((p) => ({ x: p.x, z: p.z, sx: 0.4, sy: 0.85 })));
      lanternas([2.0, 4.2, 5.6].map((a) => ({ x: Math.cos(a) * 12.5, z: Math.sin(a) * 12.5 })), 1.9, [0, 1]);
      instModelo('arvore-f0', anel(5, 15, 26).map((p) => ({ x: p.x, z: p.z, sx: 1.0 + rnd() * 0.5, ry: rnd() * 6 })));
      instModelo('arvore-f1', anel(4, 16, 27).map((p) => ({ x: p.x, z: p.z, sx: 1.0 + rnd() * 0.5, ry: rnd() * 6 })));
      break;
    }
    case 'masmorra': {
      const pil = anel(10, 13.2, 13.4);
      inst(cil, cel('#6a6888'), pil.map((p) => ({ x: p.x, z: p.z, sx: 0.6, sy: 9 })));
      inst(caixa, cel('#7a78a0'), pil.map((p) => ({ x: p.x, z: p.z, sx: 1.6, sy: 0.7, sz: 1.6, ry: -p.a })));
      inst(cone, cel('#ff9a3a', '#ff7a1a'), pil.map((p) => ({ x: p.x * 0.94, y: 2.6, z: p.z * 0.94, sx: 0.16, sy: 0.5 })));
      inst(caixa, cel('#3a3852'), anel(14, 15, 22).map((p) => ({ x: p.x, z: p.z, sx: 1.5 + rnd() * 2, sy: 0.6 + rnd() * 2.4, sz: 1.5 + rnd() * 2, ry: rnd() * 3 })));
      for (const i of [1, 6]) {
        const l = new THREE.PointLight('#ff8a3a', 30, 16, 1.6);
        l.position.set(pil[i].x * 0.9, 2.9, pil[i].z * 0.9);
        grupo.add(l);
        tochas.push(l);
      }
      break;
    }
    case 'caverna': {
      inst(cone, cel('#3a5866'), anel(26, 12.8, 22).map((p) => ({ x: p.x, z: p.z, sx: 0.5 + rnd() * 1.1, sy: 1.5 + rnd() * 4.5 })));
      inst(cone, cel('#2c4654'), anel(22, 3, 22).map((p) => ({ x: p.x, y: 13, z: p.z, sx: 0.6 + rnd() * 1.2, sy: 2 + rnd() * 5, rx: Math.PI })));
      const cr = anel(12, 12.6, 17);
      inst(cristal, cel('#7fe3ff', '#3ac8ff'), cr.map((p) => ({ x: p.x, z: p.z, sx: 0.5 + rnd() * 0.8, rz: (rnd() - 0.5) * 0.7, ry: rnd() * 6 })));
      inst(cristal, cel('#c8f4ff', '#7fe3ff'), anel(8, 8, 12.4).map((p) => ({ x: p.x, z: p.z, sx: 0.14 + rnd() * 0.12, rz: (rnd() - 0.5) * 0.8 })));
      for (const i of [2, 8]) {
        const l = new THREE.PointLight('#5ad8ff', 26, 15, 1.6);
        l.position.set(cr[i].x * 0.9, 1.6, cr[i].z * 0.9);
        grupo.add(l);
        tochas.push(l);
      }
      break;
    }
    case 'santuario': {
      const portais = [0.5, 2.6, 4.7].map((a) => ({ x: Math.cos(a) * 14.5, z: Math.sin(a) * 14.5, a }));
      const postes: T[] = [];
      const vigas: T[] = [];
      for (const p of portais) {
        const tx = -Math.sin(p.a);
        const tz = Math.cos(p.a);
        for (const s of [-1, 1]) postes.push({ x: p.x + tx * 2 * s, z: p.z + tz * 2 * s, sx: 0.28, sy: 5 });
        vigas.push({ x: p.x, y: 4.9, z: p.z, sx: 6, sy: 0.42, sz: 0.5, ry: -p.a + Math.PI / 2 }, { x: p.x, y: 4.0, z: p.z, sx: 4.8, sy: 0.3, sz: 0.36, ry: -p.a + Math.PI / 2 });
      }
      inst(cil, cel('#c8402a'), postes);
      inst(caixa, cel('#c8402a'), vigas);
      const lant = anel(10, 12.8, 13.4);
      inst(caixa, cel('#b8b0a0'), lant.map((p) => ({ x: p.x, z: p.z, sx: 0.36, sy: 1.1, sz: 0.36, ry: rnd() })));
      inst(caixa, cel('#ffe9a0', '#ffc860'), lant.map((p) => ({ x: p.x, y: 1.1, z: p.z, sx: 0.5, sy: 0.4, sz: 0.5 })));
      for (const i of [2, 7]) {
        const l = new THREE.PointLight('#ff9a4a', 22, 13, 1.7);
        l.position.set(lant[i].x * 0.93, 1.5, lant[i].z * 0.93);
        grupo.add(l);
        tochas.push(l);
      }
      // cerejeiras: copas pintadas de rosa sobre troncos escuros (não há modelo de sakura no mundo)
      instModelo('arvore-f0', anel(14, 16, 28).map((p) => ({ x: p.x, z: p.z, sx: 1.1 + rnd() * 0.6, ry: rnd() * 6 })));
      break;
    }
    case 'ruinas': {
      const col = anel(14, 12.9, 18);
      inst(cil, cel('#c0b8a8'), col.map((p) => ({ x: p.x, z: p.z, sx: 0.55, sy: 1.2 + rnd() * 5 })));
      inst(caixa, cel('#a8a090'), col.map((p) => ({ x: p.x, z: p.z, sx: 1.5, sy: 0.4, sz: 1.5, ry: rnd() })));
      inst(cil, cel('#b0a898'), anel(6, 13.5, 20).map((p) => ({ x: p.x, y: 0.5, z: p.z, sx: 0.5, sy: 3.4, rz: Math.PI / 2, ry: rnd() * 6 })));
      inst(caixa, cel('#989080'), anel(20, 12.6, 24).map((p) => ({ x: p.x, z: p.z, sx: 0.5 + rnd() * 1.4, sy: 0.3 + rnd() * 0.9, sz: 0.5 + rnd() * 1.2, ry: rnd() * 6, rz: (rnd() - 0.5) * 0.4 })));
      inst(pedra, cel('#7a9a5a'), anel(10, 13, 22).map((p) => ({ x: p.x, z: p.z, sx: 0.8 + rnd() * 0.6, sy: 0.5 })));
      break;
    }
  }

  // ---------- paleta viva: tema ↔ Domínio, e escurecimento de cutscene ----------
  const cor = (s: string) => new THREE.Color(s);
  const base = {
    topo: cor(pal.ceu[0]), horizonte: cor(pal.ceu[1]), baseCeu: cor(pal.ceu[2]), nevoa: cor(pal.nevoa),
    chao: cor(pal.chao), mancha: cor(pal.mancha), fora: cor(pal.fora),
  };
  let alvoDom: typeof base | null = null;
  let domAtivo = false;
  let kDom = 0; // 0 = tema, 1 = domínio
  let escuro = 0;
  let escuroAlvo = 0;
  const intensHemi = pal.hemi[2];
  const intensSol = pal.sol[1];
  const intensTochas = tochas.map((t) => t.intensity);
  const tmp = new THREE.Color();
  let tempo = 0;

  const aplicar = () => {
    const d = alvoDom ?? base;
    const k = kDom;
    // o céu é pintura: o Domínio o tinge e a cutscene o apaga
    matCeu.color.setRGB(1, 1, 1).lerp(tmp.copy(d.horizonte).multiplyScalar(1.6), k * 0.85).multiplyScalar(1 - 0.8 * escuro);
    nevoa.color.copy(base.nevoa).lerp(d.nevoa, k).multiplyScalar(1 - 0.8 * escuro);
    matChao.color.copy(base.chao).lerp(d.chao, k);
    matMancha.color.copy(base.mancha).lerp(d.mancha, k);
    matFora.color.copy(base.fora).lerp(d.fora, k);
    hemi.intensity = intensHemi * (1 - 0.45 * escuro);
    sol.intensity = intensSol * (1 - 0.3 * escuro);
  };

  return {
    grupo,
    tema,
    atualizar(dt) {
      tempo += dt;
      const alvoK = domAtivo ? 1 : 0;
      let mudou = false;
      if (Math.abs(kDom - alvoK) > 0.001) {
        kDom += Math.sign(alvoK - kDom) * Math.min(Math.abs(alvoK - kDom), dt / 0.7);
        mudou = true;
      }
      if (Math.abs(escuro - escuroAlvo) > 0.001) {
        escuro += Math.sign(escuroAlvo - escuro) * Math.min(Math.abs(escuroAlvo - escuro), dt / 0.3);
        mudou = true;
      }
      if (mudou) aplicar();
      if (chapa.visible) matChapa.uniforms.uTempo.value = tempo;
      // tochas e cristais tremulam em passos
      tochas.forEach((t, i) => {
        t.intensity = intensTochas[i] * (0.85 + 0.15 * Math.sin(Math.floor(tempo * 9) * 1.7 + i * 2)) * (1 - 0.5 * escuro);
      });
    },
    dominio(c) {
      if (!c) {
        domAtivo = false; // a paleta do domínio fica guardada até a mistura voltar a 0
        return;
      }
      domAtivo = true;
      tmp.set(c);
      alvoDom = {
        topo: tmp.clone().multiplyScalar(0.12).lerp(cor('#0a0618'), 0.5),
        horizonte: tmp.clone().lerp(cor('#1a1030'), 0.25),
        baseCeu: tmp.clone().multiplyScalar(0.3),
        nevoa: tmp.clone().lerp(cor('#120a24'), 0.6),
        chao: tmp.clone().lerp(cor('#1a1230'), 0.62),
        mancha: tmp.clone().lerp(cor('#0e0a20'), 0.45),
        fora: tmp.clone().lerp(cor('#0a0618'), 0.8),
      };
      if (kDom > 0.99) kDom = 0.4; // troca de domínio: repinta com transição curta
      aplicar();
    },
    chapar(c) {
      chapa.visible = !!c;
      cenarioG.visible = !c;
      if (c) (matChapa.uniforms.uCor.value as THREE.Color).set(c);
    },
    escurecer(k) {
      escuroAlvo = Math.min(1, Math.max(0, k));
    },
    descartar() {
      cena.fog = null;
      for (const m of mats.values()) m.dispose();
      for (const g of geos.values()) g.dispose();
      matPintado.dispose();
      matChao.dispose();
      matMancha.dispose();
      matFora.dispose();
      texCeu.dispose();
      descartarArvore(grupo);
      grad.dispose();
    },
  };
}
