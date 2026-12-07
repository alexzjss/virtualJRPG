// Armas dos bonecos procedurais (também usadas pelo rig VRM).
import * as THREE from 'three';
import { tom } from './comum';
import { type Arma, type Oficina, type V3 } from './corpo';
import type { EstiloAtaque } from './poses';

// ---------- armas ----------
export interface ArmaMontada { direita: THREE.Group | null; esquerda: THREE.Group | null; ponta: THREE.Object3D }
/**
 * Monta a arma no referencial da mão pendente (origem no pulso, a mão desce em -Y, +Z para a frente).
 * `m` é o comprimento da mão. Devolve os grupos para prender em cada mão e o ponto da ponta.
 */
export function criarArma(of: Oficina, tipo: Arma, m = 0.08): ArmaMontada {
  const punho: V3 = [0, -m * 0.55, 0];
  const dir = new THREE.Group();
  dir.position.set(...punho);
  const ponta = new THREE.Object3D();
  const aco = of.mat('#dfe8ef', '#20262c');
  const escuro = of.mat('#23252e');
  switch (tipo) {
    case 'katana': {
      dir.rotation.x = -0.3;
      of.peca(new THREE.CylinderGeometry(0.014, 0.016, 0.24, 8).rotateX(Math.PI / 2), escuro, dir, [0, 0, 0.03], 0.006);
      of.peca(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 10).rotateX(Math.PI / 2), of.mat('#c8a85a'), dir, [0, 0, 0.155], 0.006);
      of.peca(new THREE.BoxGeometry(0.008, 0.032, 0.86), aco, dir, [0, 0.004, 0.59], 0.007);
      ponta.position.set(0, 0, 1.02);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'cajado': {
      dir.rotation.x = -0.6;
      of.peca(new THREE.CylinderGeometry(0.014, 0.018, 1.5, 8).rotateX(Math.PI / 2), of.mat('#5b4336'), dir, [0, 0, 0.2], 0.007);
      of.peca(new THREE.TorusGeometry(0.075, 0.012, 6, 14), of.mat('#c8a85a'), dir, [0, 0, 1.02], 0.006);
      of.peca(new THREE.SphereGeometry(0.05, 12, 10), of.mat(of.tema, of.tema), dir, [0, 0, 1.02], 0);
      ponta.position.set(0, 0, 1.02);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'clava': {
      // kanabō: cabo enfaixado, corpo que engrossa e cravos
      dir.rotation.x = -0.35;
      of.peca(new THREE.CylinderGeometry(0.02, 0.022, 0.32, 8).rotateX(Math.PI / 2), of.mat('#3a2a26'), dir, [0, 0, 0.04], 0.006);
      of.peca(new THREE.CylinderGeometry(0.085, 0.038, 0.86, 8).rotateX(Math.PI / 2), of.mat('#3b3d4c'), dir, [0, 0, 0.63], 0.011);
      const cravo = new THREE.ConeGeometry(0.02, 0.05, 4);
      for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 4; k++) {
          const az = (k / 4) * Math.PI * 2 + i * 0.6;
          const raio = 0.05 + i * 0.011;
          const c = of.peca(cravo, of.mat('#c9c4b4'), dir, [Math.cos(az) * raio, Math.sin(az) * raio, 0.42 + i * 0.17], 0);
          c.rotation.z = az - Math.PI / 2;
        }
      }
      of.peca(new THREE.TorusGeometry(0.03, 0.008, 5, 10), of.mat('#a3122a'), dir, [0, 0, -0.13], 0);
      ponta.position.set(0, 0, 1.06);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'naginata': {
      dir.rotation.x = -0.62;
      of.peca(new THREE.CylinderGeometry(0.015, 0.017, 1.9, 8).rotateX(Math.PI / 2), of.mat('#3a2422'), dir, [0, 0, 0.3], 0.007);
      of.peca(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8).rotateX(Math.PI / 2), of.mat('#c8a85a'), dir, [0, 0, 1.25], 0.005);
      const f = new THREE.Shape();
      f.moveTo(0, -0.022); f.lineTo(0.46, -0.03); f.quadraticCurveTo(0.6, -0.01, 0.66, 0.1);
      f.quadraticCurveTo(0.5, 0.05, 0.36, 0.035); f.lineTo(0, 0.022); f.closePath();
      const lamina = new THREE.ExtrudeGeometry(f, { depth: 0.01, bevelEnabled: false }).translate(0, 0, -0.005).rotateY(-Math.PI / 2);
      of.peca(lamina, aco, dir, [0, 0, 1.26], 0.007);
      ponta.position.set(0, 0.06, 1.88);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'revolver': {
      // cano paralelo ao antebraço (aponta para onde o braço aponta), acima do punho
      of.peca(new THREE.BoxGeometry(0.032, 0.06, 0.1), of.mat('#5b4336'), dir, [0, 0, 0.0], 0.007);
      of.peca(new THREE.CylinderGeometry(0.036, 0.036, 0.075, 8), escuro, dir, [0, -0.05, 0.06], 0.008);
      of.peca(new THREE.CylinderGeometry(0.019, 0.021, 0.24, 8), of.mat('#5a6272', '#12161c'), dir, [0, -0.19, 0.065], 0.008);
      of.peca(new THREE.BoxGeometry(0.012, 0.22, 0.02), escuro, dir, [0, -0.18, 0.09], 0);
      ponta.position.set(0, -0.32, 0.065);
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
    }
    case 'manoplas':
    case 'garras': {
      const esq = new THREE.Group();
      esq.position.set(...punho);
      for (const g of [dir, esq]) {
        if (tipo === 'manoplas') {
          of.peca(new THREE.BoxGeometry(0.105, 0.115, 0.11), of.mat('#8b93a3', '#161a22'), g, [0, 0, 0], 0.008);
          of.peca(new THREE.BoxGeometry(0.115, 0.03, 0.118), of.mat(of.tema, tom(of.tema, -0.6)), g, [0, -0.035, 0], 0.006);
          of.peca(new THREE.CylinderGeometry(0.058, 0.05, 0.08, 10), escuro, g, [0, 0.085, 0], 0.007);
        } else {
          for (let i = -1; i <= 1; i++) {
            const garra = of.peca(new THREE.ConeGeometry(0.013, 0.2, 5).rotateX(Math.PI), aco, g, [i * 0.028, -0.12, 0.02], 0.006);
            garra.rotation.x = -0.25;
          }
        }
      }
      ponta.position.set(0, tipo === 'garras' ? -0.22 : -0.06, tipo === 'garras' ? 0.07 : 0);
      dir.add(ponta);
      return { direita: dir, esquerda: esq, ponta };
    }
    default:
      dir.add(ponta);
      return { direita: dir, esquerda: null, ponta };
  }
}

export function estiloAtaqueDe(arma: Arma | undefined): EstiloAtaque {
  if (arma === 'revolver') return 'tiro';
  if (arma === 'katana' || arma === 'cajado' || arma === 'garras' || arma === 'clava' || arma === 'naginata') return 'corte';
  return 'soco';
}
