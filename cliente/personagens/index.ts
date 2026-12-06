// criarRig provisório: cápsula + cabeça em materialCel, para as cenas já montarem.
// O agente 3D anime substitui pelos três rigs de verdade (billboard / procedural / vrm).
import * as THREE from 'three';
import { contorno, materialCel } from '../nucleo/cel';
import type { AnimNome, CriarRig, Rig } from '../nucleo/contratos';

const EM_LACO: ReadonlySet<AnimNome> = new Set(['parado', 'andar', 'correr', 'guarda', 'caido']);

export const criarRig: CriarRig = async (visual, estilo) => {
  const escala = visual.escala ?? 1;
  const altura = 1.7 * escala;
  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;

  const corpo = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.26 * escala, altura * 0.5, 4, 12),
    materialCel(visual.cor),
  );
  corpo.position.y = altura * 0.5;
  contorno(corpo);
  raiz.add(corpo);

  const cabeca = new THREE.Mesh(
    new THREE.SphereGeometry(0.2 * escala, 16, 12),
    materialCel(visual.pele ?? '#f2d3b3'),
  );
  cabeca.position.y = altura * 0.88;
  contorno(cabeca);
  raiz.add(cabeca);

  let anim: AnimNome = 'parado';
  return {
    raiz,
    altura,
    estilo,
    tocar(a) {
      anim = a;
      // em laço resolve na hora; as demais fingem ~400 ms de animação
      return EM_LACO.has(a) ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, 400));
    },
    olharPara(x, z) {
      raiz.rotation.y = Math.atan2(x - raiz.position.x, z - raiz.position.z);
    },
    ancora(a, alvo = new THREE.Vector3()) {
      const h = { pe: 0, peito: 0.55, cabeca: 0.9, mao: 0.45, arma: 0.5 }[a] * altura;
      const lado = a === 'mao' || a === 'arma' ? 0.32 * escala : 0;
      alvo.set(lado, h, 0);
      return raiz.localToWorld(alvo);
    },
    tingir(cor, forca = 1) {
      for (const malha of [corpo, cabeca]) {
        const mat = malha.material as THREE.MeshToonMaterial;
        mat.emissive.set(cor ?? '#000000');
        if (cor) mat.emissiveIntensity = forca;
      }
    },
    atualizar() {
      // balanço sutil ao andar/correr, só para a cena não ficar morta
      const andando = anim === 'andar' || anim === 'correr';
      corpo.rotation.z = andando ? Math.sin(performance.now() / 130) * 0.08 : 0;
    },
    descartar() {
      raiz.removeFromParent();
      corpo.geometry.dispose();
      cabeca.geometry.dispose();
      (corpo.material as THREE.Material).dispose();
      (cabeca.material as THREE.Material).dispose();
    },
  } satisfies Rig;
};
