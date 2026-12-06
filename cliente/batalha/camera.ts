// Diretor de câmera da batalha. Estilo Expedition 33: perto, baixa, levemente inclinada; sempre em deriva lenta.
// Um "plano" é uma função do tempo que devolve posição/olhar (trilho parametrizado por ator/alvo, lido ao vivo, então a câmera
// acompanha quem se move). Trocas de plano são cortes secos ou transições amortecidas; nunca fade.
// A câmera nunca desce abaixo do chão, não sai da arena e é empurrada para fora do corpo de qualquer personagem.
import * as THREE from 'three';
import type { CameraAnim } from '../../shared/tipos';
import { limitar, mix, sairCubico } from './util';

/** corpo visto pela câmera: `p` é a posição viva dos pés (rig.raiz.position) */
export interface Corpo {
  p: THREE.Vector3;
  altura: number;
  raio: number;
}

export interface Quadro {
  pos: THREE.Vector3;
  olhar: THREE.Vector3;
  fov?: number;
  roll?: number;
  /** mudar a chave dentro do mesmo plano força um corte seco (plano 'corte-seco') */
  chave?: number;
}
export type Plano = (t: number) => Quadro;

export interface DiretorCamera {
  camera: THREE.PerspectiveCamera;
  atualizar(dtReal: number): void;
  redimensionar(l: number, a: number): void;
  /** plano qualquer (abertura, cutscene, vitória) */
  plano(p: Plano, o?: { corte?: boolean; suavidade?: number }): void;
  /** plano geral: os dois lados em 3/4, por trás dos heróis */
  geral(corte?: boolean): void;
  /** comando: por cima do ombro do ator, olhando o lado oposto */
  comando(ator: Corpo, centroOposto: THREE.Vector3): void;
  /** escolha de alvo: enquadra os candidatos a partir do lado do ator */
  alvos(corpos: Corpo[], de: THREE.Vector3): void;
  /** os 7 trilhos de técnica */
  tecnica(tipo: CameraAnim, ator: Corpo, alvo: Corpo, dur: number, corte?: boolean): void;
  /** turno inimigo: por cima do ombro do herói alvo, olhando o atacante */
  defesa(defensor: Corpo, atacante: Corpo): void;
  /** corte seco de impacto no alvo */
  impacto(alvo: Corpo, ator: Corpo, i: number): void;
  /** close no rosto (anúncio, cutscene) */
  rosto(ator: Corpo, para: THREE.Vector3, o?: { dist?: number; baixo?: boolean; lado?: number }): void;
  tremer(forca: number): void;
  /** quem a câmera não pode atravessar */
  obstaculos(f: () => Corpo[]): void;
  /** meia-largura da formação (afasta o plano geral em grupos grandes) */
  amplitude(r: number): void;
  /** vetor "direita" da câmera no mundo */
  direita(alvo: THREE.Vector3): THREE.Vector3;
}

const RAIO_ARENA = 11.4;
const Y_MIN = 0.32;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** direção ator→alvo no plano do chão e o lado "do público" (sempre com z positivo: regra dos 180°) */
function eixos(a: THREE.Vector3, b: THREE.Vector3): { d: THREE.Vector3; lado: THREE.Vector3 } {
  const d = v3(b.x - a.x, 0, b.z - a.z);
  if (d.lengthSq() < 1e-4) d.set(a.x < 0 ? 1 : -1, 0, 0);
  d.normalize();
  const lado = v3(-d.z, 0, d.x);
  if (lado.z < 0) lado.multiplyScalar(-1);
  if (Math.abs(lado.z) < 0.2) lado.set(lado.x * 0.6, 0, 0.8).normalize();
  return { d, lado };
}
const em = (p: THREE.Vector3, y: number) => v3(p.x, y, p.z);

export function criarDiretorCamera(): DiretorCamera {
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 400);
  let aspecto = 16 / 9;
  let planoAtual: Plano = () => ({ pos: v3(-6.8, 2.5, 7.2), olhar: v3(0.8, 0.9, -0.3) });
  let tPlano = 0;
  let tempo = Math.random() * 20;
  let cortar = true;
  let suavidade = 5;
  let chave: number | undefined;
  let tremor = 0;
  let meiaLargura = 3;
  let pegarObstaculos: () => Corpo[] = () => [];

  const pos = v3(-6.8, 2.5, 7.2);
  const olhar = v3(0.8, 0.9, -0.3);
  let fov = 36;
  let roll = 0;
  const final = v3();

  const definir = (p: Plano, o?: { corte?: boolean; suavidade?: number }) => {
    planoAtual = p;
    tPlano = 0;
    cortar = o?.corte ?? true;
    suavidade = o?.suavidade ?? 5;
    chave = undefined;
  };

  /** aplica chão, arena e corpos a uma posição de câmera */
  const restringir = (p: THREE.Vector3) => {
    if (p.y < Y_MIN) p.y = Y_MIN;
    const r = Math.hypot(p.x, p.z);
    if (r > RAIO_ARENA) {
      p.x *= RAIO_ARENA / r;
      p.z *= RAIO_ARENA / r;
    }
    for (const c of pegarObstaculos()) {
      if (p.y > c.altura + 0.35) continue;
      const dx = p.x - c.p.x;
      const dz = p.z - c.p.z;
      const dist = Math.hypot(dx, dz);
      const min = c.raio + 0.45;
      if (dist < min) {
        // empurra para fora do cilindro do corpo (se estiver bem no eixo, sai pelo lado do público)
        const k = dist < 1e-3 ? 0 : min / dist;
        if (k === 0) p.z += min;
        else {
          p.x = c.p.x + dx * k;
          p.z = c.p.z + dz * k;
        }
      }
    }
  };

  const dir: DiretorCamera = {
    camera,
    atualizar(dt) {
      tempo += dt;
      tPlano += dt;
      const q = planoAtual(tPlano);
      if (q.chave !== chave) {
        if (chave !== undefined) cortar = true;
        chave = q.chave;
      }
      const alvoFov = q.fov ?? 36;
      const alvoRoll = q.roll ?? 0;
      if (cortar) {
        pos.copy(q.pos);
        olhar.copy(q.olhar);
        fov = alvoFov;
        roll = alvoRoll;
        cortar = false;
      } else {
        const k = 1 - Math.exp(-dt * suavidade);
        pos.lerp(q.pos, k);
        olhar.lerp(q.olhar, k);
        fov = mix(fov, alvoFov, k);
        roll = mix(roll, alvoRoll, k);
      }
      // deriva lenta constante + tremor que decai
      final.set(
        pos.x + Math.sin(tempo * 0.23) * 0.14 + Math.sin(tempo * 0.71) * 0.03,
        pos.y + Math.sin(tempo * 0.31 + 1.3) * 0.07,
        pos.z + Math.cos(tempo * 0.19) * 0.14,
      );
      if (tremor > 0.002) {
        final.x += (Math.random() - 0.5) * tremor;
        final.y += (Math.random() - 0.5) * tremor * 0.8;
        final.z += (Math.random() - 0.5) * tremor;
        tremor *= Math.exp(-dt * 9);
      } else tremor = 0;
      restringir(final);
      camera.position.copy(final);
      camera.lookAt(olhar.x, Math.max(0.1, olhar.y), olhar.z);
      if (Math.abs(roll) > 1e-4) camera.rotateZ(roll + Math.sin(tempo * 0.4) * 0.006);
      // telas estreitas: abre o campo para caber a formação
      const fovFinal = limitar(fov * (aspecto < 1.5 ? 1.5 / aspecto : 1), 15, 95);
      if (Math.abs(camera.fov - fovFinal) > 0.01) {
        camera.fov = fovFinal;
        camera.updateProjectionMatrix();
      }
    },
    redimensionar(l, a) {
      aspecto = l / Math.max(1, a);
      camera.aspect = aspecto;
      camera.updateProjectionMatrix();
    },
    plano: definir,

    geral(corte = false) {
      definir((t) => {
        const f = Math.max(1, meiaLargura / 3.2);
        const vai = Math.sin(t * 0.17) * 0.5;
        return { pos: v3(-6.6 * f + vai, 2.3 + 0.5 * (f - 1), 7.0 * f), olhar: v3(0.9, 0.95, -0.4), fov: 36, roll: 0 };
      }, { corte, suavidade: 3 });
    },

    comando(ator, centroOposto) {
      definir((t) => {
        const { d, lado } = eixos(ator.p, centroOposto);
        const e = Math.max(1, ator.altura / 1.7);
        const p = em(ator.p, ator.altura * 0.98 + 0.15).addScaledVector(d, -2.5 * e).addScaledVector(lado, 0.95 * e);
        p.y += Math.sin(t * 0.5) * 0.04;
        const o = em(centroOposto, 0.95).lerp(em(ator.p, ator.altura * 0.8), 0.22);
        return { pos: p, olhar: o, fov: 42, roll: -0.025 };
      }, { corte: false, suavidade: 6 });
    },

    alvos(corpos, de) {
      definir(() => {
        const c = v3();
        let maior = 1.7;
        for (const x of corpos) {
          c.add(x.p);
          maior = Math.max(maior, x.altura);
        }
        if (corpos.length) c.multiplyScalar(1 / corpos.length);
        let espalha = 0;
        for (const x of corpos) espalha = Math.max(espalha, Math.hypot(x.p.x - c.x, x.p.z - c.z));
        const { d, lado } = eixos(de, c);
        const p = em(c, 1.5 + maior * 0.2).addScaledVector(d, -(4.2 + espalha * 0.9 + (maior - 1.7))).addScaledVector(lado, 1.5);
        return { pos: p, olhar: em(c, maior * 0.5), fov: 40, roll: 0.02 };
      }, { corte: false, suavidade: 6 });
    },

    tecnica(tipo, ator, alvo, dur, corte = true) {
      const D = Math.max(0.6, dur);
      definir((t) => {
        const k = limitar(t / D);
        const a = ator.p;
        const b = alvo.p;
        const { d, lado } = eixos(a, b);
        const ea = Math.max(1, ator.altura / 1.7);
        const meio = v3((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        switch (tipo) {
          case 'ombro':
            return {
              pos: em(a, ator.altura * 0.95 + 0.1).addScaledVector(d, -(2.5 - 0.5 * k) * ea).addScaledVector(lado, 0.9 * ea),
              olhar: em(b, alvo.altura * 0.55).lerp(em(a, ator.altura * 0.85), 0.15),
              fov: 40, roll: -0.04,
            };
          case 'lateral':
            return {
              pos: em(meio, 0.85).addScaledVector(lado, dist * 0.7 + 3.4 - 0.7 * k).addScaledVector(d, -0.6 + 1.2 * k),
              olhar: em(meio, 1.0), fov: 36, roll: 0.05,
            };
          case 'orbita': {
            const ang0 = Math.atan2(lado.z, lado.x);
            const ang = ang0 + (k - 0.5) * 1.9;
            return {
              pos: v3(a.x + Math.cos(ang) * 3.1 * ea, 0.7 + 0.6 * k, a.z + Math.sin(ang) * 3.1 * ea),
              olhar: em(a, ator.altura * 0.6), fov: 38, roll: -0.07,
            };
          }
          case 'aproximacao': {
            const kk = sairCubico(k);
            const p0 = em(a, 1.3).addScaledVector(d, 3.8).addScaledVector(lado, 1.6);
            const p1 = em(a, ator.altura * 0.78).addScaledVector(d, 1.7 * ea).addScaledVector(lado, 0.55);
            return { pos: p0.lerp(p1, kk), olhar: em(a, ator.altura * 0.8), fov: mix(42, 30, kk), roll: 0.05 };
          }
          case 'aerea':
            return {
              pos: em(meio, 7.8 - 2.6 * k).addScaledVector(lado, 3.6).addScaledVector(d, -1),
              olhar: em(meio, 0.4), fov: 40, roll: 0.03 * (1 - k),
            };
          case 'corte-seco': {
            const i = Math.min(2, Math.floor(k * 3));
            if (i === 0) return { chave: 0, pos: em(a, 0.45).addScaledVector(d, 1.8 * ea).addScaledVector(lado, 0.9), olhar: em(a, ator.altura * 0.82), fov: 34, roll: 0.1 };
            if (i === 1) return { chave: 1, pos: em(b, 0.6).addScaledVector(d, -2.4).addScaledVector(lado, -0.9), olhar: em(b, alvo.altura * 0.6), fov: 36, roll: -0.08 };
            return { chave: 2, pos: em(meio, 0.7).addScaledVector(lado, dist * 0.7 + 3), olhar: em(meio, 1), fov: 36, roll: 0.04 };
          }
          default: { // travelling
            const kk = k * 0.8;
            return {
              pos: v3(mix(a.x, b.x, kk), 1.1, mix(a.z, b.z, kk)).addScaledVector(lado, 3.5),
              olhar: v3(mix(a.x, b.x, kk + 0.12), 1.0, mix(a.z, b.z, kk + 0.12)), fov: 36, roll: 0.04,
            };
          }
        }
      }, { corte, suavidade: 7 });
    },

    defesa(defensor, atacante) {
      definir(() => {
        const { d, lado } = eixos(defensor.p, atacante.p);
        const e = Math.max(1, defensor.altura / 1.7);
        return {
          pos: em(defensor.p, defensor.altura * 0.98 + 0.45).addScaledVector(d, -2.9 * e).addScaledVector(lado, 1.55 * e),
          olhar: em(atacante.p, atacante.altura * 0.5).lerp(em(defensor.p, defensor.altura * 0.75), 0.2),
          fov: 44, roll: 0.03,
        };
      }, { corte: true, suavidade: 6 });
    },

    impacto(alvo, ator, i) {
      // posição fixada no instante do corte (o alvo pode ser arremessado depois)
      const { d, lado } = eixos(ator.p, alvo.p);
      const e = Math.max(1, alvo.altura / 1.7);
      const b = alvo.p.clone();
      // escolhe o lado com mais folga: vizinhos de formação não podem tapar o plano
      const folga = (sinal: number) => {
        const c = em(b, 0).addScaledVector(lado, 2.8 * e * sinal).addScaledVector(d, -0.6 * e);
        let min = 99;
        for (const o of pegarObstaculos()) {
          if (o === alvo || o === ator) continue;
          // distância do vizinho ao segmento câmera→alvo
          const ax = b.x - c.x;
          const az = b.z - c.z;
          const t = limitar(((o.p.x - c.x) * ax + (o.p.z - c.z) * az) / (ax * ax + az * az));
          min = Math.min(min, Math.hypot(o.p.x - (c.x + ax * t), o.p.z - (c.z + az * t)) - o.raio);
        }
        return min;
      };
      if (folga(1) < 1.2 && folga(-1) > folga(1)) lado.multiplyScalar(-1);
      // sempre pelo lado do público: quem ataca de perto nunca fica entre a câmera e o alvo
      const meio = em(b, 0).addScaledVector(d, -0.55 * e);
      const variantes: Quadro[] = [
        { pos: em(meio, 0.6).addScaledVector(lado, 3.0 * e), olhar: em(meio, alvo.altura * 0.55).lerp(em(b, alvo.altura * 0.55), 0.5), fov: 36, roll: 0.12 },
        { pos: em(b, 1.05).addScaledVector(lado, 2.7 * e).addScaledVector(d, -1.7 * e), olhar: em(b, alvo.altura * 0.5), fov: 34, roll: -0.1 },
        { pos: em(b, 2.5).addScaledVector(lado, 2.4 * e).addScaledVector(d, 0.9 * e), olhar: em(b, alvo.altura * 0.4), fov: 38, roll: 0.06 },
      ];
      const q = variantes[i % variantes.length];
      const base = q.pos.clone();
      definir((t) => ({ ...q, pos: base.clone().addScaledVector(lado, -Math.min(0.25, t * 0.25)) }), { corte: true });
    },

    rosto(ator, para, o = {}) {
      definir((t) => {
        const { d, lado } = eixos(ator.p, para);
        const e = Math.max(1, ator.altura / 1.7);
        const dist = (o.dist ?? 1.9) * e;
        return {
          pos: em(ator.p, o.baixo ? 0.5 : ator.altura * 0.8).addScaledVector(d, dist - Math.min(0.3, t * 0.3)).addScaledVector(lado, (o.lado ?? 0.8) * e),
          olhar: em(ator.p, ator.altura * 0.84), fov: 32, roll: o.baixo ? 0.1 : 0.04,
        };
      }, { corte: true });
    },

    tremer(forca) {
      tremor = Math.max(tremor, forca);
    },
    obstaculos(f) {
      pegarObstaculos = f;
    },
    amplitude(r) {
      meiaLargura = r;
    },
    direita(alvo) {
      return alvo.set(1, 0, 0).applyQuaternion(camera.quaternion);
    },
  };
  dir.geral(true);
  return dir;
}
