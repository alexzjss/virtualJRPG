// Peças comuns aos três rigs: curvas, relógio de animação, efeitos por animação, materiais com rim, sombra de mancha e caches.
import * as THREE from 'three';
import { contorno, materialCel, TINTA } from '../nucleo/cel';
import type { AnimNome } from '../nucleo/contratos';

export const EM_LACO: ReadonlySet<AnimNome> = new Set<AnimNome>(['parado', 'andar', 'correr', 'guarda', 'caido']);

/** Duração (s) das animações de uma vez só. Igual nos três estilos, para a cena de batalha sincronizar golpes. */
export const DURACAO: Record<AnimNome, number> = {
  parado: 0, andar: 0, correr: 0, guarda: 0, caido: 0,
  ataque: 0.95, conjurar: 1.2, investida: 0.8, atingido: 0.5, aparar: 0.55, esquivar: 0.6, vitoria: 1.7, erguer: 0.9,
};
/** Tempo (s) da queda no começo do laço `caido`. */
export const TEMPO_QUEDA = 0.55;

// ---------- curvas ----------
export type Curva = (t: number) => number;
const c01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const curvas = {
  linear: (t: number) => c01(t),
  entra: (t: number) => c01(t) ** 3,
  sai: (t: number) => 1 - (1 - c01(t)) ** 3,
  suave: (t: number) => { const x = c01(t); return x * x * (3 - 2 * x); },
  /** sai rápido e passa do alvo antes de assentar (ultrapassagem) */
  volta: (t: number) => { const x = c01(t) - 1; const s = 1.9; return 1 + x * x * ((s + 1) * x + s); },
  /** recua antes de ir (antecipação embutida) */
  antecipa: (t: number) => { const x = c01(t); const s = 1.7; return x * x * ((s + 1) * x - s); },
  /** estalo: chega quase todo no primeiro terço (golpe) */
  estalo: (t: number) => 1 - (1 - c01(t)) ** 5,
  /** segura a pose anterior e troca de uma vez no fim (corte de animação limitada) */
  segura: (t: number) => (t >= 1 ? 1 : 0),
} satisfies Record<string, Curva>;

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const limitar = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

// ---------- relógio de animação ----------
/** Guarda a animação atual, o tempo e a Promise das animações de uma vez só. Igual para os três estilos. */
export class Animador {
  anim: AnimNome = 'parado';
  /** laço para onde as animações de uma vez só voltam */
  base: AnimNome = 'parado';
  t = 0;
  vel = 1;
  variante = 0;
  /** segundos desde a última troca (para a transição entre poses) */
  desdeTroca = 1;
  /** aumenta a cada troca: os rigs usam para tirar a foto da pose anterior */
  trocas = 0;
  private resolver: (() => void) | null = null;

  tocar(anim: AnimNome, opts?: { velocidade?: number; variante?: number }): Promise<void> {
    this.encerrar();
    this.anim = anim;
    this.t = 0;
    this.desdeTroca = 0;
    this.trocas++;
    this.vel = opts?.velocidade && opts.velocidade > 0 ? opts.velocidade : 1;
    this.variante = opts?.variante ?? 0;
    if (EM_LACO.has(anim)) {
      this.base = anim;
      return Promise.resolve();
    }
    return new Promise<void>((r) => { this.resolver = r; });
  }

  avancar(dt: number): void {
    this.t += dt * this.vel;
    this.desdeTroca += dt;
    if (EM_LACO.has(this.anim) || this.t < DURACAO[this.anim]) return;
    // fim de uma animação de uma vez só: volta ao laço de base (erguer sempre termina de pé)
    if (this.anim === 'erguer' && this.base === 'caido') this.base = 'parado';
    this.anim = this.base;
    this.t = this.base === 'caido' ? TEMPO_QUEDA + 1 : 0;
    this.vel = 1;
    this.desdeTroca = 0;
    this.trocas++;
    this.encerrar();
  }

  /** 0..1 nas animações de uma vez só; 0 nos laços */
  get fase(): number {
    const d = DURACAO[this.anim];
    return d > 0 ? Math.min(1, this.t / d) : 0;
  }

  encerrar(): void {
    const r = this.resolver;
    this.resolver = null;
    r?.();
  }
}

// ---------- efeitos por animação (iguais nos três estilos) ----------
export interface EfeitosAnim { branco: number; brilho: number; escuro: number; rastro: number }
export function efeitosAnim(anim: AnimNome, fase: number, t: number, s: EfeitosAnim): EfeitosAnim {
  s.branco = 0; s.brilho = 0; s.escuro = 0; s.rastro = 0;
  switch (anim) {
    case 'atingido':
      // piscar branco em quadros alternados no começo do recuo
      if (fase < 0.45) s.branco = Math.floor(fase * 22) % 2 === 0 ? 0.95 : 0.25;
      break;
    case 'aparar':
      if (fase > 0.12 && fase < 0.3) s.branco = 0.6;
      break;
    case 'conjurar':
      s.brilho = 0.55 * Math.sin(Math.PI * curvas.suave(fase)) ** 0.6 * (0.75 + 0.25 * Math.sin(t * 34));
      break;
    case 'vitoria':
      s.brilho = 0.15 * Math.sin(Math.PI * fase);
      break;
    case 'caido':
      s.escuro = 0.55 * curvas.suave(t / TEMPO_QUEDA);
      break;
    case 'erguer':
      s.escuro = 0.55 * (1 - curvas.suave(fase * 1.6));
      break;
    case 'ataque':
      s.rastro = fase > 0.3 && fase < 0.62 ? 1 : 0;
      break;
    case 'investida':
      s.rastro = fase > 0.2 && fase < 0.7 ? 1 : 0;
      break;
    case 'esquivar':
      s.rastro = fase > 0.1 && fase < 0.65 ? 1 : 0;
      break;
    default:
  }
  return s;
}

// ---------- materiais ----------
/** Uniforme de rim compartilhado por todos os materiais de um rig (cor-tema). */
export interface Rim { value: THREE.Color }

/**
 * materialCel + filete de luz de contorno: faixa dura, fria (luar) com um pouco da cor-tema, só na borda voltada para a luz
 * principal. É o que separa o personagem de tinta escura do fundo noturno. `rim` preto desliga o filete.
 */
export function materialCelRim(cor: string, rim: Rim, opts?: { emissivo?: string; lados?: THREE.Side; mapa?: THREE.Texture }): THREE.MeshToonMaterial {
  const m = materialCel(cor, opts);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = rim;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace(
        '#include <opaque_fragment>',
        `{
		vec3 rimN = normalize( normal );
		float rimV = 1.0 - saturate( dot( rimN, normalize( vViewPosition ) ) );
		#if NUM_DIR_LIGHTS > 0
			vec3 rimL = directionalLights[ 0 ].direction;
		#else
			vec3 rimL = normalize( vec3( -0.5, 0.6, 0.3 ) );
		#endif
		float rimM = step( 0.66, rimV ) * step( 0.18, dot( rimN, rimL ) ) * step( 0.001, uRim.r + uRim.g + uRim.b );
		outgoingLight = mix( outgoingLight, mix( vec3( 0.8, 0.88, 1.0 ), uRim, 0.22 ), rimM * 0.9 );
	}
	#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'cel-rim-2';
  return m;
}

/**
 * Contorno de tinta do personagem: casca invertida com espessura constante na tela (ver `contorno` em nucleo/cel.ts).
 * `espessura` segue em "metros nominais" por compatibilidade (0,011 ≈ 3,8 px de silhueta; 0,006 ≈ 2,1 px de detalhe).
 */
export function contornoTinta(malha: THREE.Mesh, espessura = 0.011, cor = TINTA): THREE.Mesh {
  return contorno(malha, limitar(espessura * 345, 1.9, 4.2), cor);
}

const GEO_SOMBRA = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
/** Sombra de mancha no chão (elipse chapada azul-tinta). A geometria é compartilhada; o material é de cada rig. */
export function criarSombra(raio: number): THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial> {
  const mat = new THREE.MeshBasicMaterial({ color: '#141c3a', transparent: true, opacity: 0.36, depthWrite: false });
  const m = new THREE.Mesh(GEO_SOMBRA, mat);
  m.name = 'sombra';
  m.scale.set(raio, 1, raio * 0.62);
  m.position.y = 0.012;
  m.renderOrder = -1;
  m.raycast = () => {};
  m.userData.compartilhada = true;
  return m;
}

/** Libera geometria, material e texturas de tudo abaixo de `obj` (pula o que estiver marcado como compartilhado). */
export function descartarArvore(obj: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (!m.userData.compartilhada && !m.geometry.userData.compartilhada) geos.add(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) if (!mat.userData.compartilhada) mats.add(mat);
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((mat) => {
    for (const v of Object.values(mat as unknown as Record<string, unknown>)) {
      const tex = v as THREE.Texture | null;
      if (tex && tex.isTexture && !tex.userData.compartilhada) tex.dispose();
    }
    mat.dispose();
  });
}

// ---------- cache com contagem de uso ----------
export class Cache<T> {
  private itens = new Map<string, { valor: Promise<T>; usos: number }>();
  constructor(private liberar: (v: T) => void) {}

  pegar(chave: string, criar: () => Promise<T>): Promise<T> {
    let item = this.itens.get(chave);
    if (!item) {
      item = { valor: criar(), usos: 0 };
      this.itens.set(chave, item);
      // falhou ao criar: não deixa o erro preso no cache
      item.valor.catch(() => { if (this.itens.get(chave) === item) this.itens.delete(chave); });
    }
    item.usos++;
    return item.valor;
  }

  soltar(chave: string): void {
    const item = this.itens.get(chave);
    if (!item) return;
    item.usos--;
    if (item.usos > 0) return;
    this.itens.delete(chave);
    item.valor.then(this.liberar, () => {});
  }
}

// ---------- utilidades ----------
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
/** Yaw (rad) de um objeto no mundo: direção para onde aponta o +Z local. */
export function yawMundo(obj: THREE.Object3D): number {
  obj.getWorldQuaternion(_q);
  _v.set(0, 0, 1).applyQuaternion(_q);
  return Math.atan2(_v.x, _v.z);
}

/** Clareia (k > 0) ou escurece (k < 0) uma cor #hex; devolve #hex. */
export function tom(cor: string, k: number): string {
  const c = new THREE.Color(cor);
  if (k >= 0) c.lerp(new THREE.Color('#ffffff'), k);
  else c.lerp(new THREE.Color('#0d1024'), -k);
  return `#${c.getHexString()}`;
}

export function olharRaiz(raiz: THREE.Object3D, x: number, z: number): void {
  const dx = x - raiz.position.x;
  const dz = z - raiz.position.z;
  if (dx * dx + dz * dz > 1e-8) raiz.rotation.y = Math.atan2(dx, dz);
}
