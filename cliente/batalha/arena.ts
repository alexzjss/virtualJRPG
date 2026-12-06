// Arena cel-shaded por tema (vila, floresta, masmorra, caverna, santuario, ruinas): chão, terreno externo, horizonte,
// adereços em volta (instanciados), céu em gradiente, luz e névoa. Também troca a paleta quando um Domínio fecha o campo
// e escurece o fundo nas cutscenes. Nada alto fica a menos de 12 m do centro: é a zona da câmera.
import * as THREE from 'three';
import { gradienteCel } from '../nucleo/cel';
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
}

const PALETAS: Record<TemaArena, Paleta> = {
  floresta: { ceu: ['#3f7fc4', '#bfe3d0', '#e9f2c9'], nevoa: '#a9d6c2', densidade: 0.016, chao: '#74b560', mancha: '#5c9e54', fora: '#3f7d4d', hemi: ['#d8f0ff', '#4a6a58', 1.25], sol: ['#fff3d0', 1.5, [6, 11, 5]] },
  vila: { ceu: ['#4a8fd8', '#f7dcae', '#ffe9c4'], nevoa: '#f0d8b0', densidade: 0.012, chao: '#cdb48c', mancha: '#b89c74', fora: '#86b266', hemi: ['#fff0d8', '#6a5a70', 1.25], sol: ['#ffe2b0', 1.6, [-7, 9, 6]] },
  masmorra: { ceu: ['#0d0f1c', '#1c1830', '#2a2140'], nevoa: '#191528', densidade: 0.026, chao: '#56546e', mancha: '#454360', fora: '#22203a', hemi: ['#a8b0f0', '#3a3060', 1.7], sol: ['#c8b8ff', 1.4, [3, 10, 4]], fechado: true },
  caverna: { ceu: ['#081018', '#12283a', '#1a3a4a'], nevoa: '#0f2230', densidade: 0.024, chao: '#46626e', mancha: '#38525e', fora: '#1a3040', hemi: ['#9fe0f0', '#2a3a58', 1.7], sol: ['#b0f0ff', 1.3, [-4, 10, 3]], fechado: true },
  santuario: { ceu: ['#e88a4a', '#ffd6a0', '#fff1d6'], nevoa: '#ffd9b0', densidade: 0.014, chao: '#ddd4c4', mancha: '#c8bca8', fora: '#93b274', hemi: ['#ffe8d0', '#7a5a78', 1.3], sol: ['#ffc890', 1.6, [8, 7, -3]] },
  ruinas: { ceu: ['#6b7fa8', '#c9c2d4', '#e6dccf'], nevoa: '#b4b0c4', densidade: 0.02, chao: '#a09a8a', mancha: '#8a8474', fora: '#6f7a5a', hemi: ['#e0e0f0', '#5a5470', 1.2], sol: ['#fff0e0', 1.3, [-5, 10, -4]] },
};

export interface Arena {
  grupo: THREE.Group;
  tema: TemaArena;
  atualizar(dt: number): void;
  /** Domínio: paleta de céu e chão vai para a cor dada (null devolve o tema) */
  dominio(cor: string | null): void;
  /** escurece o fundo (0..1) para cutscenes */
  escurecer(k: number): void;
  descartar(): void;
}

const CEU_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// gradiente em três faixas com transição dura entre elas (cel) e leve mistura dentro de cada uma
const CEU_FRAG = /* glsl */ `
uniform vec3 uTopo;
uniform vec3 uHorizonte;
uniform vec3 uBase;
uniform float uEscuro;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 c = h < 0.0 ? uBase : mix(uHorizonte, uTopo, smoothstep(0.0, 0.55, h));
  float faixas = floor(clamp(h, 0.0, 1.0) * 9.0) / 9.0;
  c = h < 0.0 ? c : mix(c, mix(uHorizonte, uTopo, smoothstep(0.0, 0.55, faixas)), 0.6);
  c *= (1.0 - 0.8 * uEscuro);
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

  const grad = gradienteCel();
  const mats = new Map<string, THREE.MeshToonMaterial>();
  const cel = (cor: string, emissivo?: string): THREE.MeshToonMaterial => {
    const chave = `${cor}|${emissivo ?? ''}`;
    let m = mats.get(chave);
    if (!m) {
      m = new THREE.MeshToonMaterial({ color: cor, gradientMap: grad, emissive: emissivo ?? '#000000', emissiveIntensity: emissivo ? 0.9 : 1 });
      mats.set(chave, m);
    }
    return m;
  };

  // ---------- céu, névoa, luz ----------
  const matCeu = new THREE.ShaderMaterial({
    vertexShader: CEU_VERT, fragmentShader: CEU_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTopo: { value: new THREE.Color(pal.ceu[0]) }, uHorizonte: { value: new THREE.Color(pal.ceu[1]) },
      uBase: { value: new THREE.Color(pal.ceu[2]) }, uEscuro: { value: 0 },
    },
  });
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 12), matCeu);
  ceu.renderOrder = -10;
  grupo.add(ceu);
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
  grupo.add(chao, fora, borda);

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
    grupo.add(im);
    return im;
  };
  /** n pontos num anel [r0, r1] */
  const anel = (n: number, r0: number, r1: number): { x: number; z: number; a: number; r: number }[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + rnd() * ((Math.PI * 2) / n) * 0.8;
      const r = r0 + rnd() * (r1 - r0);
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, a, r };
    });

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

  // horizonte: silhuetas chapadas de montanha (temas abertos) ou paredão (temas fechados)
  if (!pal.fechado) {
    const corMonte = `#${new THREE.Color(pal.fora).lerp(new THREE.Color(pal.ceu[1]), 0.55).getHexString()}`;
    inst(cone, new THREE.MeshBasicMaterial({ color: corMonte }), anel(18, 62, 86).map((p) => ({ x: p.x, z: p.z, sx: 16 + rnd() * 16, sy: 12 + rnd() * 20 })));
  } else {
    inst(caixa, cel(pal.fora), anel(22, 26, 27).map((p) => ({ x: p.x, z: p.z, sx: 9, sy: 16 + rnd() * 5, sz: 3, ry: -p.a + Math.PI / 2 })));
  }
  // pedras baixas dentro da arena (não tapam a câmera)
  inst(pedra, cel(pal.mancha), anel(9, 7.5, 12).map((p) => ({ x: p.x, z: p.z, sx: 0.18 + rnd() * 0.22, sy: 0.12 + rnd() * 0.14, ry: rnd() * 6 })));

  switch (tema) {
    case 'floresta': {
      const arv = [...anel(22, 13.5, 19), ...anel(30, 20, 34)];
      inst(cil, cel('#6a4a3a'), arv.map((p) => ({ x: p.x, z: p.z, sx: 0.28 + rnd() * 0.15, sy: 2.2 + rnd() * 1.2 })));
      inst(cone, cel('#3f8f4a'), arv.map((p) => ({ x: p.x, y: 1.6, z: p.z, sx: 1.9 + rnd() * 0.9, sy: 3.4 + rnd() * 1.6 })));
      inst(cone, cel('#5cb85a'), arv.map((p) => ({ x: p.x, y: 3.6, z: p.z, sx: 1.3 + rnd() * 0.5, sy: 2.6 + rnd() * 1.2 })));
      inst(pedra, cel('#4a9a4e'), anel(18, 12.3, 15).map((p) => ({ x: p.x, z: p.z, sx: 0.7 + rnd() * 0.6, sy: 0.5 + rnd() * 0.4 })));
      inst(cone, cel('#8fd060'), anel(26, 5, 12.5).map((p) => ({ x: p.x, z: p.z, sx: 0.07, sy: 0.22 + rnd() * 0.18 })));
      break;
    }
    case 'vila': {
      const casas = anel(9, 17, 23);
      inst(caixa, cel('#f0e2c4'), casas.map((p) => ({ x: p.x, z: p.z, sx: 4.2, sy: 3 + (p.r % 1) * 1.5, sz: 3.6, ry: -p.a })));
      inst(telhado, cel('#c0503a'), casas.map((p) => ({ x: p.x, y: 3 + (p.r % 1) * 1.5, z: p.z, sx: 3.6, sy: 2.1, sz: 3.6, ry: -p.a })));
      inst(caixa, cel('#8a6a4a'), anel(34, 12.6, 12.7).filter((_, i) => i % 6 !== 0).map((p) => ({ x: p.x, z: p.z, sx: 0.14, sy: 0.9, sz: 0.14 })));
      inst(cil, cel('#9a7048'), anel(7, 12.9, 14.5).map((p) => ({ x: p.x, z: p.z, sx: 0.4, sy: 0.85 })));
      const arv = anel(8, 15, 26);
      inst(cil, cel('#6a4a3a'), arv.map((p) => ({ x: p.x, z: p.z, sx: 0.3, sy: 2.4 })));
      inst(pedra, cel('#6fb85c'), arv.map((p) => ({ x: p.x, y: 2.2, z: p.z, sx: 1.9, sy: 1.7 })));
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
      const arv = anel(14, 16, 28);
      inst(cil, cel('#5a4038'), arv.map((p) => ({ x: p.x, z: p.z, sx: 0.3, sy: 2.6 })));
      inst(pedra, cel('#ffb0c8'), arv.map((p) => ({ x: p.x, y: 2.3, z: p.z, sx: 2.3, sy: 1.7 })));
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
    (matCeu.uniforms.uTopo.value as THREE.Color).copy(base.topo).lerp(d.topo, k);
    (matCeu.uniforms.uHorizonte.value as THREE.Color).copy(base.horizonte).lerp(d.horizonte, k);
    (matCeu.uniforms.uBase.value as THREE.Color).copy(base.baseCeu).lerp(d.baseCeu, k);
    matCeu.uniforms.uEscuro.value = escuro;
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
    escurecer(k) {
      escuroAlvo = Math.min(1, Math.max(0, k));
    },
    descartar() {
      cena.fog = null;
      for (const m of mats.values()) m.dispose();
      matChao.dispose();
      matMancha.dispose();
      matFora.dispose();
      descartarArvore(grupo);
      grad.dispose();
    },
  };
}
