// Ponto de entrada dos personagens: o ÚNICO rig é o billboard HD-2D (billboard/).
// Nunca rejeita: sem manifesto nem sprites cai na silhueta de tinta de reserva e, no pior caso, num boneco mínimo.
import * as THREE from 'three';
import { materialCel } from '../nucleo/cel';
import type { CriarRig, Rig } from '../nucleo/contratos';
import type { VisualPersonagem } from '../../shared/tipos';
import { Animador, contornoTinta, criarSombra, descartarArvore, olharRaiz } from './comum';

export { DURACAO as DURACAO_ANIM } from './comum';
export { VISUAIS_YOKAI } from './yokai';

/** Último recurso: cápsula + cabeça, sem nada que possa falhar. */
function criarMinimo(visual: VisualPersonagem): Rig {
  const escala = visual.escala ?? 1;
  const altura = 1.7 * escala;
  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;
  const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.24 * escala, altura * 0.48, 4, 12), materialCel(visual.cor));
  corpo.position.y = altura * 0.48;
  contornoTinta(corpo, 0.02);
  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.19 * escala, 16, 12), materialCel('#f2d3b3'));
  cabeca.position.y = altura * 0.88;
  contornoTinta(cabeca, 0.02);
  raiz.add(corpo, cabeca, criarSombra(0.3 * escala));
  const anim = new Animador();
  let t = 0;
  return {
    raiz,
    altura,
    estilo: 'billboard',
    tocar: (a, opts) => anim.tocar(a, opts),
    olharPara: (x, z) => olharRaiz(raiz, x, z),
    ancora(a, alvo = new THREE.Vector3()) {
      const h = { pe: 0, peito: 0.6, cabeca: 0.88, mao: 0.5, arma: 0.55 }[a] * altura;
      return raiz.localToWorld(alvo.set(a === 'mao' || a === 'arma' ? -0.3 * escala : 0, h, a === 'arma' ? 0.3 * escala : 0));
    },
    tingir(cor, forca = 1) {
      for (const m of [corpo, cabeca]) {
        const mat = m.material as THREE.MeshToonMaterial;
        mat.emissive.set(cor ?? '#000000');
        mat.emissiveIntensity = cor ? forca : 1;
      }
    },
    atualizar(dt) {
      t += dt;
      anim.avancar(dt);
      const andando = anim.anim === 'andar' || anim.anim === 'correr';
      corpo.rotation.z = andando ? Math.sin(t * 8) * 0.08 : 0;
      corpo.rotation.x = anim.anim === 'caido' ? -1.4 : anim.anim === 'ataque' ? Math.sin(anim.fase * Math.PI) * 0.4 : 0;
    },
    descartar() {
      anim.encerrar();
      raiz.removeFromParent();
      descartarArvore(raiz);
    },
  };
}

export const criarRig: CriarRig = async (visual) => {
  try {
    return await (await import('./billboard')).criarBillboard(visual);
  } catch (erro) {
    console.warn(`[personagens] ${visual.nome}: billboard indisponível (${erro instanceof Error ? erro.message : String(erro)})`);
  }
  return criarMinimo(visual);
};
