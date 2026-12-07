// Peças de efeito cel: rastro de lâmina, feixe, raio em zigue-zague, pilar, anel de choque, explosão chapada, círculo ritual,
// aura envolvente, selo/glifo, partículas grandes (estilhaços, gotas, cristais...), projétil e casca de domínio.
// Tudo tem tempo de vida e é removido/descartado ao fim; geometrias repetidas são compartilhadas.
import * as THREE from 'three';
import { emPassos, limitar, sairCubico, sairElastico, entrarCubico } from '../util';
import { chapado, corSombra, matFx, matTextura, texCirculo, texGlifo } from './materiais';
import { geoFita, matPintura, texFita, texFlor } from './tinta';
import { CORES_ELEMENTO } from '../../nucleo/cel';
import type { Elemento } from '../../../shared/tipos';

export type FormaParticula = 'gota' | 'cristal' | 'bolha' | 'lasca' | 'crescente' | 'espinho' | 'raioReto' | 'rocha';

interface Efeito {
  obj: THREE.Object3D;
  idade: number;
  dur: number;
  persistente?: boolean;
  tick?: (k: number, dt: number, camera: THREE.Camera, idade: number) => void;
  /** recursos só deste efeito */
  proprios: { dispose(): void }[];
}

export interface AuraViva {
  remover(): void;
}
export type FeixeVivo = AuraViva;
/** flores que brotam do chão: ficam de pé, sem girar */
const FLOR_RETA: ReadonlySet<string> = new Set(['kagutsuchi', 'aura', 'atlas', 'frio', 'susanoo']);
const corEl = (el: Elemento | string): string => CORES_ELEMENTO[el as Elemento] ?? CORES_ELEMENTO.fis;
/** passo de 12 quadros por segundo: os efeitos pintados andam "em dois" enquanto a câmera roda a 60 */
const em12 = (t: number): number => Math.floor(t * 12) / 12;

export interface Pecas {
  grupo: THREE.Group;
  atualizar(dt: number, camera: THREE.Camera): void;
  rastro(pos: THREE.Vector3, cor: string, o?: { tam?: number; rotY?: number; incl?: number; dur?: number; cor2?: string; larg?: number }): void;
  feixe(de: THREE.Vector3, para: THREE.Vector3, cor: string, o?: { larg?: number; dur?: number; cor2?: string }): void;
  raio(de: THREE.Vector3, para: THREE.Vector3, cor: string, o?: { larg?: number; dur?: number; ramos?: number; amp?: number }): void;
  pilar(pos: THREE.Vector3, cor: string, o?: { raio?: number; alt?: number; dur?: number; cor2?: string; dentes?: number }): void;
  anel(pos: THREE.Vector3, cor: string, o?: { raio?: number; dur?: number; vertical?: boolean; espessura?: number; sobe?: number; de?: number }): void;
  explosao(pos: THREE.Vector3, cor: string, o?: { tam?: number; dur?: number; dentes?: number; prof?: number; cor2?: string }): void;
  circulo(pos: THREE.Vector3, cor: string, o?: { raio?: number; dur?: number; glifo?: string }): void;
  selo(pos: THREE.Vector3, cor: string, glifo: string, o?: { tam?: number; dur?: number; sobe?: number }): void;
  particulas(pos: THREE.Vector3, cor: string, o: {
    n: number; forma: FormaParticula; raio?: number; vel?: number; velY?: number; grav?: number; tam?: number; dur?: number;
    giro?: number; modo?: 'encolhe' | 'estoura' | 'brota'; apontar?: boolean;
  }): void;
  projetil(de: THREE.Vector3, para: THREE.Vector3, cor: string, o?: { dur?: number; forma?: FormaParticula; tam?: number; arco?: number; giro?: number }): void;
  aura(seguir: () => THREE.Vector3, cor: string, o?: { raio?: number; alt?: number; dur?: number; cor2?: string }): AuraViva;
  casca(pos: THREE.Vector3, cor: string, o?: { de?: number; ate?: number; dur?: number }): void;
  // ----- pintura ukiyo-e (tinta.ts) -----
  /** fita pintada do elemento ao longo de pontos do mundo; com `normal` fica plana nesse plano, sem ela vira para a câmera */
  fita(pontos: THREE.Vector3[], el: Elemento | string, o?: { larg?: number; dur?: number; normal?: THREE.Vector3; cometa?: boolean; traco?: number; respingos?: boolean }): void;
  /** arco de corte pintado (mesma orientação do `rastro`) */
  arco(pos: THREE.Vector3, el: Elemento | string, o?: { tam?: number; rotY?: number; incl?: number; dur?: number; larg?: number; abertura?: number; inverso?: boolean }): void;
  /** feixe pintado vivo entre dois pontos lidos a cada quadro (Choque, raios longos) */
  feixeVivo(de: () => THREE.Vector3, para: () => THREE.Vector3, el: Elemento | string, o?: { larg?: number }): FeixeVivo;
  /** a forma em que o rastro floresce no impacto (onda, labareda, relâmpago ramificado...) */
  flor(pos: THREE.Vector3, el: Elemento | string, o?: { tam?: number; dur?: number }): void;
  /** respingos de tinta chapados */
  respingos(pos: THREE.Vector3, cor: string, o?: { n?: number; vel?: number; tam?: number; dur?: number; grav?: number }): void;
  /** traços subindo do chão (respiração, voto) */
  tracos(pos: THREE.Vector3, cor: string, o?: { n?: number; raio?: number; alt?: number; dur?: number }): void;
  limpar(): void;
  descartar(): void;
}

function geoArco(abertura: number, largura: number, segs = 20): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= segs; j++) {
    const a = -abertura / 2 + (abertura * j) / segs;
    for (const [r, u] of [[1 - largura / 2, 0], [1 + largura / 2, 1]] as const) {
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      uv.push(u, j / segs);
    }
    if (j < segs) {
      const b = j * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** tira reta ao longo de +Z (0..1), uv.x atravessa, uv.y corre */
function geoTira(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  return g;
}

function geoCrescente(): THREE.BufferGeometry {
  const f = new THREE.Shape();
  f.absarc(0, 0, 0.5, -Math.PI * 0.42, Math.PI * 0.42, false);
  f.absarc(-0.22, 0, 0.5, Math.PI * 0.33, -Math.PI * 0.33, true);
  return new THREE.ShapeGeometry(f, 10);
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

export function criarPecas(): Pecas {
  const grupo = new THREE.Group();
  grupo.name = 'vfx';
  let efeitos: Efeito[] = [];
  const geos = new Map<string, THREE.BufferGeometry>();
  const geo = (chave: string, criar: () => THREE.BufferGeometry): THREE.BufferGeometry => {
    let g = geos.get(chave);
    if (!g) geos.set(chave, (g = criar()));
    return g;
  };
  const quad = () => geo('quad', () => new THREE.PlaneGeometry(2, 2));
  const tira = () => geo('tira', geoTira);
  const cilindro = () => geo('cil', () => new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0));
  const forma = (f: FormaParticula): THREE.BufferGeometry =>
    geo(`f:${f}`, () => {
      switch (f) {
        case 'gota': return new THREE.ConeGeometry(0.32, 1.1, 6).translate(0, 0.25, 0);
        case 'cristal': return new THREE.OctahedronGeometry(0.5).scale(0.55, 1.5, 0.55).translate(0, 0.6, 0);
        case 'bolha': return new THREE.IcosahedronGeometry(0.5, 1);
        case 'lasca': return new THREE.TetrahedronGeometry(0.5);
        case 'crescente': return geoCrescente();
        case 'espinho': return new THREE.ConeGeometry(0.16, 1, 5).translate(0, 0.5, 0);
        case 'raioReto': return new THREE.BoxGeometry(0.07, 1, 0.07).translate(0, 0.5, 0);
        case 'rocha': return new THREE.CylinderGeometry(0.28, 0.45, 1, 5).translate(0, 0.5, 0);
      }
    });

  const por = (e: Omit<Efeito, 'idade' | 'proprios'> & { proprios?: { dispose(): void }[] }): Efeito => {
    const ef: Efeito = { idade: 0, proprios: [], ...e };
    grupo.add(ef.obj);
    efeitos.push(ef);
    ef.tick?.(0, 0, cameraAtual, 0);
    return ef;
  };
  const tirar = (ef: Efeito) => {
    ef.obj.removeFromParent();
    for (const p of ef.proprios) p.dispose();
  };
  let cameraAtual: THREE.Camera = new THREE.PerspectiveCamera();

  const pecas: Pecas = {
    grupo,
    atualizar(dt, camera) {
      cameraAtual = camera;
      const vivos: Efeito[] = [];
      for (const ef of efeitos) {
        ef.idade += dt;
        const k = ef.idade / ef.dur;
        if (!ef.persistente && k >= 1) {
          tirar(ef);
          continue;
        }
        ef.tick?.(ef.persistente ? k : limitar(k), dt, camera, ef.idade);
        vivos.push(ef);
      }
      efeitos = vivos;
    },

    rastro(pos, cor, o = {}) {
      const mat = matFx('FAIXA', cor, o.cor2, { nucleo: 0.34, afila: 1.15 });
      const m = new THREE.Mesh(geo(`arco:${o.larg ?? 0.5}`, () => geoArco(2.5, o.larg ?? 0.5)), mat);
      m.position.copy(pos);
      m.rotation.set(0, o.rotY ?? 0, 0);
      m.rotateZ(o.incl ?? 0);
      m.scale.setScalar(o.tam ?? 1.4);
      por({
        obj: m, dur: o.dur ?? 0.24, proprios: [mat],
        tick: (k) => {
          mat.uniforms.uFim.value = k < 0.45 ? sairCubico(k / 0.45) : 1;
          mat.uniforms.uIni.value = k < 0.45 ? 0 : emPassos((k - 0.45) / 0.55, 5);
        },
      });
    },

    feixe(de, para, cor, o = {}) {
      const mat = matFx('FAIXA', cor, o.cor2, { nucleo: 0.4, afila: 7 });
      const g = new THREE.Group();
      g.position.copy(de);
      g.lookAt(para);
      const comp = de.distanceTo(para);
      const larg = o.larg ?? 0.3;
      for (let i = 0; i < 2; i++) {
        const m = new THREE.Mesh(tira(), mat);
        m.rotation.z = (i * Math.PI) / 2;
        g.add(m);
      }
      por({
        obj: g, dur: o.dur ?? 0.25, proprios: [mat],
        tick: (k) => {
          mat.uniforms.uFim.value = Math.min(1, k * 5);
          mat.uniforms.uIni.value = k < 0.55 ? 0 : (k - 0.55) / 0.45;
          const l = larg * (k < 0.55 ? 1 : 1 - emPassos((k - 0.55) / 0.45, 4) * 0.7);
          g.scale.set(l, l, comp);
        },
      });
    },

    raio(de, para, cor, o = {}) {
      const segs = 7;
      const larg = o.larg ?? 0.28;
      const amp = o.amp ?? Math.min(0.7, de.distanceTo(para) * 0.14);
      const nPontos = segs + 1;
      const posicoes = new Float32Array(2 * nPontos * 2 * 3);
      const uv: number[] = [];
      const idx: number[] = [];
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < nPontos; i++) {
          uv.push(0, i / segs, 1, i / segs);
          if (i < segs) {
            const b = (r * nPontos + i) * 2;
            idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(posicoes, 3);
      g.setAttribute('position', attr);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const dir = _a.copy(para).sub(de).normalize().clone();
      const p1 = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? _b.set(1, 0, 0) : _b.set(0, 1, 0)).normalize();
      const p2 = new THREE.Vector3().crossVectors(dir, p1).normalize();
      const meio: THREE.Vector3[] = [];
      const gerar = () => {
        meio.length = 0;
        for (let i = 0; i < nPontos; i++) {
          const p = new THREE.Vector3().lerpVectors(de, para, i / segs);
          if (i > 0 && i < segs) {
            p.addScaledVector(p1, (i % 2 ? 1 : -1) * amp * (0.5 + Math.random() * 0.5));
            p.addScaledVector(p2, (Math.random() - 0.5) * amp);
          }
          meio.push(p);
        }
        for (let r = 0; r < 2; r++) {
          const perp = r === 0 ? p1 : p2;
          for (let i = 0; i < nPontos; i++) {
            const b = (r * nPontos + i) * 2 * 3;
            _c.copy(meio[i]).addScaledVector(perp, -larg / 2).toArray(posicoes, b);
            _c.copy(meio[i]).addScaledVector(perp, larg / 2).toArray(posicoes, b + 3);
          }
        }
        attr.needsUpdate = true;
      };
      gerar();
      const mat = matFx('FAIXA', cor, undefined, { nucleo: 0.45, afila: 9 });
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      let passo = 0;
      por({
        obj: m, dur: o.dur ?? 0.3, proprios: [mat, g],
        tick: (k) => {
          const pa = Math.floor(k * 4);
          if (pa !== passo) {
            passo = pa;
            gerar(); // tremula em passos, não a cada quadro
          }
          mat.uniforms.uFim.value = Math.min(1, k * 8);
          mat.uniforms.uIni.value = k < 0.7 ? 0 : (k - 0.7) / 0.3;
        },
      });
      // ramificações saindo de pontos do tronco
      for (let i = 0; i < (o.ramos ?? 0); i++) {
        const origem = meio[2 + Math.floor(Math.random() * (segs - 3))].clone();
        const fim = origem.clone().addScaledVector(dir, 0.6 + Math.random() * 0.8)
          .addScaledVector(p1, (Math.random() - 0.5) * 2.4).addScaledVector(p2, (Math.random() - 0.5) * 2.4);
        pecas.raio(origem, fim, cor, { larg: larg * 0.55, dur: (o.dur ?? 0.3) * 0.8, amp: amp * 0.5 });
      }
    },

    pilar(pos, cor, o = {}) {
      const mat = matFx('CHAMA', cor, o.cor2, { nucleo: 0.22, dentes: o.dentes ?? 5 });
      const m = new THREE.Mesh(cilindro(), mat);
      m.position.copy(pos);
      const raio = o.raio ?? 0.6;
      const alt = o.alt ?? 4;
      por({
        obj: m, dur: o.dur ?? 0.5, proprios: [mat],
        tick: (k, _dt, _cam, idade) => {
          const r = raio * (k < 0.6 ? 1 : 1 - emPassos((k - 0.6) / 0.4, 5));
          m.scale.set(Math.max(0.001, r), alt * sairElastico(Math.min(1, k / 0.3)), Math.max(0.001, r));
          mat.uniforms.uTempo.value = idade + 3;
        },
      });
    },

    anel(pos, cor, o = {}) {
      const mat = matFx('RADIAL', cor, undefined, { nucleo: 0, prof: 0, furo: 0.7 });
      const m = new THREE.Mesh(quad(), mat);
      m.position.copy(pos);
      if (!o.vertical) m.rotation.x = -Math.PI / 2;
      const raio = o.raio ?? 2;
      const de = o.de ?? 0.15;
      const esp = o.espessura ?? 0.3;
      const y0 = pos.y;
      por({
        obj: m, dur: o.dur ?? 0.4, proprios: [mat],
        tick: (k, _dt, cam) => {
          if (o.vertical) m.quaternion.copy(cam.quaternion);
          m.scale.setScalar(raio * (de + (1 - de) * sairCubico(k)));
          mat.uniforms.uFuro.value = 1 - esp * (1 - emPassos(k, 6));
          m.position.y = y0 + (o.sobe ?? 0) * k;
        },
      });
    },

    explosao(pos, cor, o = {}) {
      const mat = matFx('RADIAL', cor, o.cor2, { nucleo: 0.38, dentes: o.dentes ?? 9, prof: o.prof ?? 0.45 });
      const m = new THREE.Mesh(quad(), mat);
      m.position.copy(pos);
      m.renderOrder = 2;
      const tam = o.tam ?? 1.2;
      por({
        obj: m, dur: o.dur ?? 0.3, proprios: [mat],
        tick: (k, _dt, cam, idade) => {
          m.quaternion.copy(cam.quaternion);
          m.scale.setScalar(tam * (0.4 + 0.6 * sairElastico(Math.min(1, k / 0.35))));
          mat.uniforms.uFuro.value = k < 0.4 ? 0 : 0.25 + emPassos((k - 0.4) / 0.6, 4) * 0.75;
          mat.uniforms.uGiro.value = Math.floor(idade * 14) * 0.13;
        },
      });
    },

    circulo(pos, cor, o = {}) {
      const mat = matTextura(texCirculo(o.glifo), cor);
      const m = new THREE.Mesh(quad(), mat);
      m.position.set(pos.x, 0.05, pos.z);
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
      const raio = o.raio ?? 2;
      por({
        obj: m, dur: o.dur ?? 1.2, proprios: [mat],
        tick: (k, dt) => {
          const s = k < 0.15 ? sairElastico(k / 0.15) : k > 0.85 ? 1 - emPassos((k - 0.85) / 0.15, 4) : 1;
          m.scale.setScalar(Math.max(0.001, raio * s));
          m.rotation.z += dt * 1.1;
        },
      });
    },

    selo(pos, cor, glifo, o = {}) {
      const mat = matTextura(texGlifo(glifo), cor);
      const m = new THREE.Mesh(quad(), mat);
      m.position.copy(pos);
      m.renderOrder = 3;
      const tam = (o.tam ?? 1.2) / 2;
      const y0 = pos.y;
      por({
        obj: m, dur: o.dur ?? 0.7, proprios: [mat],
        tick: (k, _dt, cam) => {
          m.quaternion.copy(cam.quaternion);
          const s = k < 0.25 ? 2.6 - 1.6 * entrarCubico(k / 0.25) : 1;
          const fecha = k > 0.85 ? 1 - emPassos((k - 0.85) / 0.15, 3) : 1;
          m.scale.set(Math.max(0.001, tam * s * fecha), tam * s, 1);
          m.position.y = y0 + (o.sobe ?? 0) * k;
        },
      });
    },

    particulas(pos, cor, o) {
      const g = new THREE.Group();
      g.position.copy(pos);
      const mat = chapado(cor);
      const geom = forma(o.forma);
      const tam = o.tam ?? 0.3;
      const grav = o.grav ?? 0;
      const modo = o.modo ?? 'encolhe';
      const itens: { m: THREE.Mesh; v: THREE.Vector3; giro: THREE.Vector3; s: number; atraso: number }[] = [];
      for (let i = 0; i < o.n; i++) {
        const a = (i / o.n) * Math.PI * 2 + Math.random() * 0.8;
        const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const m = new THREE.Mesh(geom, mat);
        m.position.copy(dir).multiplyScalar((o.raio ?? 0.2) * (0.4 + Math.random() * 0.6));
        const v = dir.clone().multiplyScalar((o.vel ?? 0) * (0.6 + Math.random() * 0.6));
        v.y = (o.velY ?? 0) * (0.6 + Math.random() * 0.7);
        if (o.apontar) {
          const alvo = v.lengthSq() > 0.0001 ? v.clone().normalize() : dir;
          m.quaternion.setFromUnitVectors(_a.set(0, 1, 0), alvo);
        } else if (modo === 'brota') {
          m.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5);
        } else {
          m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        }
        const giro = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(o.giro ?? 0);
        itens.push({ m, v, giro, s: tam * (0.7 + Math.random() * 0.6), atraso: modo === 'brota' ? (i / o.n) * 0.25 : 0 });
        g.add(m);
      }
      por({
        obj: g, dur: o.dur ?? 0.5,
        tick: (k, dt) => {
          for (const it of itens) {
            it.v.y -= grav * dt;
            it.m.position.addScaledVector(it.v, dt);
            if (grav > 0 && it.m.position.y + pos.y < 0.02) {
              it.m.position.y = 0.02 - pos.y;
              it.v.set(0, 0, 0);
            }
            if (o.giro) {
              it.m.rotation.x += it.giro.x * dt;
              it.m.rotation.y += it.giro.y * dt;
              it.m.rotation.z += it.giro.z * dt;
            }
            let s = 1;
            if (modo === 'encolhe') s = k < 0.5 ? 1 : 1 - emPassos((k - 0.5) / 0.5, 5);
            else if (modo === 'estoura') s = k < 0.8 ? 0.25 + 0.75 * sairCubico(k / 0.8) : 1.25 * (k < 0.9 ? 1 : 0);
            if (modo === 'brota') {
              const kk = limitar((k - it.atraso) / (1 - it.atraso));
              const sy = kk < 0.25 ? sairElastico(kk / 0.25) : kk > 0.75 ? 1 - emPassos((kk - 0.75) / 0.25, 4) : 1;
              it.m.scale.set(it.s * 0.6, Math.max(0.001, it.s * sy), it.s * 0.6);
            } else {
              it.m.scale.setScalar(Math.max(0.001, it.s * s));
            }
          }
        },
      });
    },

    projetil(de, para, cor, o = {}) {
      const g = new THREE.Group();
      const tam = o.tam ?? 0.35;
      const cabeca = new THREE.Mesh(forma(o.forma ?? 'bolha'), chapado(cor));
      cabeca.scale.setScalar(tam * 2);
      if (o.forma && o.forma !== 'bolha' && o.forma !== 'lasca' && o.forma !== 'crescente') cabeca.rotation.x = Math.PI / 2; // ponta para a frente
      const nucleo = new THREE.Mesh(forma('bolha'), chapado('#ffffff'));
      nucleo.scale.setScalar(tam * 0.9);
      const mat = matFx('FAIXA', cor, undefined, { nucleo: 0.35, afila: 2.2 });
      const cauda = new THREE.Group();
      for (let i = 0; i < 2; i++) {
        const t = new THREE.Mesh(tira(), mat);
        t.rotation.z = (i * Math.PI) / 2;
        cauda.add(t);
      }
      cauda.rotation.y = Math.PI; // para trás
      g.add(cabeca, nucleo, cauda);
      const dist = de.distanceTo(para);
      por({
        obj: g, dur: o.dur ?? 0.3, proprios: [mat],
        tick: (k, dt) => {
          g.position.lerpVectors(de, para, k);
          g.position.y += (o.arco ?? 0) * Math.sin(Math.PI * k);
          _a.lerpVectors(de, para, Math.min(1, k + 0.05));
          _a.y += (o.arco ?? 0) * Math.sin(Math.PI * Math.min(1, k + 0.05));
          if (_a.distanceToSquared(g.position) > 1e-6) g.lookAt(_a);
          if (o.giro) cabeca.rotation.z += o.giro * dt;
          cauda.scale.set(tam * 1.6, tam * 1.6, Math.min(dist * k, 1.8 + tam * 2));
        },
      });
    },

    aura(seguir, cor, o = {}) {
      const g = new THREE.Group();
      const cor2 = o.cor2 ?? corSombra(cor);
      // duas cascas só de face interna (a chama aparece atrás do corpo, sem tapar o personagem) + uma barra baixa à frente
      const cascas = [
        { mat: matFx('CHAMA', cor, cor2, { nucleo: 0.16, dentes: 7, lado: THREE.BackSide }), r: 1, a: 1 },
        { mat: matFx('CHAMA', cor2, cor, { nucleo: 0, dentes: 5, lado: THREE.BackSide }), r: 1.35, a: 0.78 },
        { mat: matFx('CHAMA', cor, cor2, { nucleo: 0.3, dentes: 9 }), r: 1.12, a: 0.26 },
      ];
      const mats = cascas.map((c) => c.mat);
      const raio = o.raio ?? 0.7;
      const alt = o.alt ?? 2.3;
      cascas.forEach((c, i) => {
        const m = new THREE.Mesh(cilindro(), c.mat);
        m.scale.set(raio * c.r, alt * c.a, raio * c.r);
        m.rotation.y = i * 1.3;
        g.add(m);
      });
      let saindo = -1;
      const ef = por({
        obj: g, dur: o.dur ?? 1, persistente: o.dur === undefined, proprios: mats,
        tick: (k, _dt, _cam, idade) => {
          g.position.copy(seguir());
          g.position.y = 0.02;
          let a = Math.min(1, idade / 0.25);
          if (o.dur !== undefined && k > 0.8) a = Math.min(a, 1 - (k - 0.8) / 0.2);
          if (saindo >= 0) a = Math.min(a, 1 - (idade - saindo) / 0.25);
          mats.forEach((mat, i) => {
            mat.uniforms.uAlt.value = Math.max(0, sairCubico(Math.max(0, a)));
            mat.uniforms.uTempo.value = idade * (1 + i * 0.4) + i * 5;
          });
          if (saindo >= 0 && idade - saindo > 0.25) {
            ef.persistente = false;
            ef.dur = 0.0001;
          }
        },
      });
      return {
        remover() {
          if (saindo < 0) saindo = ef.idade;
        },
      };
    },

    casca(pos, cor, o = {}) {
      const mat = matFx('GRADE', cor, undefined, { dentes: 14, furo: 0.35 });
      const m = new THREE.Mesh(geo('esfera', () => new THREE.SphereGeometry(1, 28, 16)), mat);
      m.position.copy(pos);
      const de = o.de ?? 30;
      const ate = o.ate ?? 13;
      por({
        obj: m, dur: o.dur ?? 1.1, proprios: [mat],
        tick: (k, _dt, _cam, idade) => {
          m.scale.setScalar(de + (ate - de) * sairCubico(k));
          m.rotation.y = idade * 0.6;
          mat.uniforms.uTempo.value = idade;
          mat.uniforms.uFuro.value = 0.35 + 0.65 * (k < 0.7 ? 0 : emPassos((k - 0.7) / 0.3, 4));
        },
      });
    },

    fita(pontos, el, o = {}) {
      if (pontos.length < 2) return;
      const mat = matPintura(texFita(el), o.normal ? 'plana' : 'virada');
      const f = geoFita(pontos, o.normal);
      const larg = o.larg ?? 0.7;
      mat.uniforms.uLarg.value = larg;
      mat.uniforms.uRep.value = Math.max(0.5, f.comprimento / (larg * 4));
      mat.uniforms.uCometa.value = o.cometa ? 1 : 0;
      const m = new THREE.Mesh(f.geo, mat);
      m.frustumCulled = false;
      m.renderOrder = 2;
      const traco = o.traco ?? 0.12;
      const dur = o.dur ?? 0.55;
      let respingou = o.respingos === false;
      por({
        obj: m, dur, proprios: [mat, f.geo],
        tick: (_k, _dt, _cam, idade) => {
          const t = em12(idade);
          mat.uniforms.uFim.value = Math.min(1, (t + 1 / 12) / traco);
          mat.uniforms.uRola.value = t * 1.5;
          // fica 0,3–0,5 s e se desfaz em manchas e respingos
          const kd = (t / dur - 0.62) / 0.38;
          mat.uniforms.uDesfaz.value = kd > 0 ? kd : 0;
          mat.uniforms.uIni.value = kd > 0 ? kd * 0.45 : 0;
          if (kd > 0 && !respingou) {
            respingou = true;
            pecas.respingos(pontos[pontos.length - 1], corEl(el), { n: 4, vel: 2.4, tam: larg * 0.22 });
            pecas.respingos(pontos[Math.floor(pontos.length / 2)], corEl(el), { n: 3, vel: 1.8, tam: larg * 0.18 });
          }
        },
      });
    },

    arco(pos, el, o = {}) {
      const tam = o.tam ?? 1.4;
      const ab = o.abertura ?? 2.5;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, o.rotY ?? 0, 0))
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), o.incl ?? 0));
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= 8; j++) {
        const a = (-ab / 2 + (ab * j) / 8) * (o.inverso ? -1 : 1);
        pts.push(new THREE.Vector3(Math.sin(a) * tam, 0, Math.cos(a) * tam).applyQuaternion(q).add(pos));
      }
      pecas.fita(pts, el, { larg: (o.larg ?? 0.5) * tam, normal: new THREE.Vector3(0, 1, 0).applyQuaternion(q), dur: o.dur ?? 0.5 });
    },

    feixeVivo(de, para, el, o = {}) {
      const mat = matPintura(texFita(el), 'virada');
      const larg = o.larg ?? 0.9;
      mat.uniforms.uLarg.value = larg;
      mat.uniforms.uCometa.value = 1;
      const pts = [de().clone(), de().clone(), para().clone()];
      const f = geoFita(pts);
      const m = new THREE.Mesh(f.geo, mat);
      m.frustumCulled = false;
      m.renderOrder = 2;
      let saindo = -1;
      const ef = por({
        obj: m, dur: 1, persistente: true, proprios: [mat, f.geo],
        tick: (_k, _dt, _cam, idade) => {
          const t = em12(idade);
          pts[0].copy(de());
          pts[2].copy(para());
          pts[1].lerpVectors(pts[0], pts[2], 0.5);
          pts[1].y += 0.14 * Math.sin(t * 23);
          f.atualizar(pts);
          mat.uniforms.uRep.value = Math.max(0.5, f.comprimento / (larg * 4));
          mat.uniforms.uRola.value = t * 2.6;
          mat.uniforms.uFim.value = Math.min(1, (t + 1 / 12) / 0.2);
          if (saindo >= 0) {
            const kd = (idade - saindo) / 0.3;
            mat.uniforms.uDesfaz.value = Math.min(1, em12(kd));
            if (kd >= 1) {
              ef.persistente = false;
              ef.dur = 0.0001;
            }
          }
        },
      });
      return {
        remover() {
          if (saindo < 0) saindo = ef.idade;
        },
      };
    },

    flor(pos, el, o = {}) {
      const mat = matPintura(texFlor(el), false);
      const m = new THREE.Mesh(quad(), mat);
      m.renderOrder = 3;
      const tam = (o.tam ?? 1.8) / 2;
      const dur = o.dur ?? 0.6;
      const reta = FLOR_RETA.has(el);
      const rot = reta ? 0 : (Math.random() - 0.5) * 1.2;
      por({
        obj: m, dur, proprios: [mat],
        tick: (_k, _dt, cam, idade) => {
          const q = Math.floor(idade * 12);
          m.position.copy(pos);
          if (reta) m.position.y = Math.max(pos.y, tam * 0.72); // a base da pintura assenta no chão
          m.quaternion.copy(cam.quaternion);
          m.rotateZ(rot + (q % 2 ? 0.035 : -0.035));
          // estala em 2 quadros e depois "ferve" como desenho refeito a cada passo
          m.scale.setScalar(tam * (q === 0 ? 0.5 : q === 1 ? 1.2 : 1 + (q % 2 ? 0.03 : 0)));
          const kd = (q / 12 / dur - 0.6) / 0.4;
          mat.uniforms.uDesfaz.value = kd > 0 ? kd : 0;
        },
      });
    },

    respingos(pos, cor, o = {}) {
      const n = o.n ?? 6;
      const mat = matFx('RADIAL', cor, undefined, { nucleo: 0, dentes: 5, prof: 0.3 });
      const g = new THREE.Group();
      const grav = o.grav ?? 9;
      const itens: { m: THREE.Mesh; v: THREE.Vector3; s: number }[] = [];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const vel = (o.vel ?? 3) * (0.5 + Math.random());
        const m = new THREE.Mesh(quad(), mat);
        itens.push({ m, v: new THREE.Vector3(Math.cos(a) * vel, vel * (0.5 + Math.random()), Math.sin(a) * vel), s: (o.tam ?? 0.14) * (0.6 + Math.random() * 0.8) });
        g.add(m);
      }
      por({
        obj: g, dur: o.dur ?? 0.5, proprios: [mat],
        tick: (k, _dt, cam, idade) => {
          const t = em12(idade);
          for (const it of itens) {
            it.m.position.set(pos.x + it.v.x * t, Math.max(0.03, pos.y + it.v.y * t - 0.5 * grav * t * t), pos.z + it.v.z * t);
            it.m.quaternion.copy(cam.quaternion);
            it.m.scale.setScalar(Math.max(0.001, it.s * (k < 0.5 ? 1 : 1 - emPassos((k - 0.5) / 0.5, 4))));
          }
        },
      });
    },

    tracos(pos, cor, o = {}) {
      const n = o.n ?? 7;
      const raio = o.raio ?? 0.8;
      const alt = o.alt ?? 2.2;
      const dur = o.dur ?? 0.5;
      const mat = matFx('FAIXA', cor, undefined, { nucleo: 0.3, afila: 1.4 });
      const g = new THREE.Group();
      g.position.set(pos.x, 0.02, pos.z);
      const hastes: THREE.Group[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
        const h = new THREE.Group();
        h.position.set(Math.cos(a) * raio * (0.6 + Math.random() * 0.5), 0, Math.sin(a) * raio * (0.6 + Math.random() * 0.5));
        const m = new THREE.Mesh(tira(), mat);
        m.rotation.x = -Math.PI / 2;
        m.scale.set(0.05 + Math.random() * 0.07, 1, alt * (0.6 + Math.random() * 0.6));
        h.add(m);
        g.add(h);
        hastes.push(h);
      }
      por({
        obj: g, dur, proprios: [mat],
        tick: (k, _dt, cam) => {
          const kk = em12(k * dur) / dur;
          mat.uniforms.uFim.value = Math.min(1, kk * 2.2 + 0.2);
          mat.uniforms.uIni.value = Math.max(0, kk * 1.7 - 0.7);
          for (const h of hastes) h.rotation.y = Math.atan2(cam.position.x - (g.position.x + h.position.x), cam.position.z - (g.position.z + h.position.z));
        },
      });
    },

    limpar() {
      for (const ef of efeitos) tirar(ef);
      efeitos = [];
    },
    descartar() {
      pecas.limpar();
      for (const g of geos.values()) g.dispose();
      geos.clear();
      grupo.removeFromParent();
    },
  };
  return pecas;
}
