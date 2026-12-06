// Utilidades da cena de batalha: easings, RNG com semente, relógio de cena (tempo com escala, hitstop e teto real) e projeção em tela.
import * as THREE from 'three';

export const limitar = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const sairCubico = (k: number): number => 1 - Math.pow(1 - k, 3);
export const entrarCubico = (k: number): number => k * k * k;
export const entrarSairCubico = (k: number): number => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
/** ease-out com ultrapassagem (snap de anime) */
export const sairElastico = (k: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};
/** quantiza em n passos (animação "em dois") */
export const emPassos = (k: number, n: number): number => Math.floor(k * n) / n;

/** RNG determinístico (mulberry32) */
export function rngSemente(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tarefa {
  restante: number;
  dur: number;
  real: boolean;
  f?: (k: number, dt: number) => void;
  resolver: () => void;
  teto: ReturnType<typeof setTimeout>;
  feita: boolean;
}

/**
 * Relógio da cena. Tudo que a batalha espera passa por aqui: o tempo anda com o laço (`avancar`), respeita câmera lenta e
 * hitstop, e toda espera tem um teto em tempo real (setTimeout) para a Promise resolver mesmo com a aba em segundo plano.
 */
export interface Relogio {
  /** tempo de cena em segundos (com escala e hitstop) */
  readonly t: number;
  /** câmera lenta: 1 = normal */
  escala: number;
  /** avança com o dt real do laço; devolve o dt de cena */
  avancar(dtReal: number): number;
  /** espera em tempo de cena (ou real, se `real`) */
  esperar(seg: number, real?: boolean): Promise<void>;
  /** espera até o tempo de cena `t` */
  esperarAte(t: number): Promise<void>;
  /** chama f(k 0..1) a cada quadro durante `dur` segundos de cena */
  animar(dur: number, f: (k: number, dt: number) => void, real?: boolean): Promise<void>;
  /** congela o tempo de cena por alguns ms reais */
  hitstop(ms: number): void;
  /** ms reais de hitstop que ainda faltam */
  congelado(): number;
  /** tempo de cena correspondente a um instante real (performance.now()) */
  cenaEm(tempoMs: number): number;
  /** resolve tudo que estiver pendente (descartar) */
  encerrar(): void;
}

export function criarRelogio(): Relogio {
  let t = 0;
  let gelo = 0; // s reais
  let ultimoQuadro = performance.now();
  let tarefas: Tarefa[] = [];
  let encerrado = false;

  const concluir = (ta: Tarefa) => {
    if (ta.feita) return;
    ta.feita = true;
    clearTimeout(ta.teto);
    try {
      ta.f?.(1, 0);
    } catch (e) {
      console.error(e);
    }
    ta.resolver();
  };

  const criar = (dur: number, real: boolean, f?: (k: number, dt: number) => void): Promise<void> =>
    new Promise<void>((resolver) => {
      if (encerrado || !(dur > 0)) {
        try {
          f?.(1, 0);
        } catch (e) {
          console.error(e);
        }
        resolver();
        return;
      }
      const ta: Tarefa = {
        restante: dur,
        dur,
        real,
        f,
        resolver,
        feita: false,
        // teto real: cobre câmera lenta, hitstop e aba em segundo plano
        teto: setTimeout(() => {
          tarefas = tarefas.filter((x) => x !== ta);
          concluir(ta);
        }, dur * 1000 * 3.5 + 1200),
      };
      tarefas.push(ta);
    });

  const rel: Relogio = {
    get t() {
      return t;
    },
    escala: 1,
    avancar(dtReal) {
      ultimoQuadro = performance.now();
      let dt = dtReal * rel.escala;
      if (gelo > 0) {
        gelo -= dtReal;
        dt = 0;
      }
      t += dt;
      const lista = tarefas;
      for (const ta of lista) {
        if (ta.feita) continue;
        const passo = ta.real ? dtReal : dt;
        ta.restante -= passo;
        if (ta.restante <= 0) {
          concluir(ta);
        } else if (ta.f) {
          try {
            ta.f(1 - ta.restante / ta.dur, passo);
          } catch (e) {
            console.error(e);
            concluir(ta);
          }
        }
      }
      tarefas = tarefas.filter((x) => !x.feita);
      return dt;
    },
    esperar: (seg, real = false) => criar(seg, real),
    esperarAte: (alvo) => criar(alvo - t, false),
    animar: (dur, f, real = false) => criar(dur, real, f),
    hitstop(ms) {
      gelo = Math.max(gelo, ms / 1000);
    },
    congelado: () => Math.max(0, gelo) * 1000,
    cenaEm(tempoMs) {
      if (gelo > 0) return t;
      const d = limitar((tempoMs - ultimoQuadro) / 1000, -0.05, 0.05);
      return t + d * rel.escala;
    },
    encerrar() {
      encerrado = true;
      const lista = tarefas;
      tarefas = [];
      for (const ta of lista) concluir(ta);
    },
  };
  return rel;
}

const _v = new THREE.Vector3();
/** projeta um ponto do mundo em coordenadas de tela (pixels do cliente) */
export function paraTela(p: THREE.Vector3, camera: THREE.Camera, canvas: HTMLCanvasElement): { x: number; y: number; frente: boolean } {
  _v.copy(p).project(camera);
  const r = canvas.getBoundingClientRect();
  const l = r.width || canvas.clientWidth || window.innerWidth;
  const a = r.height || canvas.clientHeight || window.innerHeight;
  return { x: r.left + ((_v.x + 1) / 2) * l, y: r.top + ((1 - _v.y) / 2) * a, frente: _v.z < 1 };
}

/** corre uma Promise com teto em tempo real; nunca rejeita */
export function comTeto<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolver) => {
    const id = setTimeout(() => resolver(undefined), ms);
    p.then(
      (v) => {
        clearTimeout(id);
        resolver(v);
      },
      () => {
        clearTimeout(id);
        resolver(undefined);
      },
    );
  });
}

/** descarta geometrias e materiais de uma árvore (texturas inclusive) */
export function descartarArvore(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      const comMapa = x as THREE.Material & { map?: THREE.Texture | null; gradientMap?: THREE.Texture | null };
      comMapa.map?.dispose();
      comMapa.gradientMap?.dispose();
      x.dispose();
    }
  });
  obj.removeFromParent();
}
