// Ponto de entrada dos personagens: os três rigs atrás de `criarRig`.
//   billboard  → billboard.ts  (HD-2D com os PNGs de frente/costas)
//   procedural → procedural.ts (boneco cel-shaded gerado por código; 4 formas de corpo)
//   vrm        → vrm.ts        (modelo anime real .vrm; padrão em /modelos/padrao.vrm)
// Nunca rejeita: se o estilo pedido não puder ser montado para o visual, cai para procedural e, por fim, para um boneco mínimo.
import * as THREE from 'three';
import { materialCel } from '../nucleo/cel';
import type { CriarRig, Rig } from '../nucleo/contratos';
import type { EstiloRig, VisualPersonagem } from '../../shared/tipos';
import { Animador, contornoTinta, criarSombra, descartarArvore, olharRaiz } from './comum';

export { DURACAO as DURACAO_ANIM } from './comum';

/** Último recurso: cápsula + cabeça, sem nada que possa falhar. */
function criarMinimo(visual: VisualPersonagem): Rig {
  const escala = visual.escala ?? 1;
  const altura = 1.7 * escala;
  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;
  const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.24 * escala, altura * 0.48, 4, 12), materialCel(visual.cor));
  corpo.position.y = altura * 0.48;
  contornoTinta(corpo, 0.02);
  const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.19 * escala, 16, 12), materialCel(visual.pele ?? '#f2d3b3'));
  cabeca.position.y = altura * 0.88;
  contornoTinta(cabeca, 0.02);
  raiz.add(corpo, cabeca, criarSombra(0.3 * escala));
  const anim = new Animador();
  let t = 0;
  return {
    raiz,
    altura,
    estilo: 'procedural',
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

async function tentar(visual: VisualPersonagem, estilo: EstiloRig): Promise<Rig> {
  // import dinâmico: three-vrm e o GLTFLoader só entram no pacote de quem usa o estilo
  if (estilo === 'billboard') return (await import('./billboard')).criarBillboard(visual);
  if (estilo === 'vrm') return (await import('./vrm')).criarVrm(visual);
  return (await import('./procedural')).criarProcedural(visual);
}

export const criarRig: CriarRig = async (visual, estilo) => {
  const ordem: EstiloRig[] = estilo === 'procedural' ? ['procedural'] : [estilo, 'procedural'];
  for (const e of ordem) {
    try {
      return await tentar(visual, e);
    } catch (erro) {
      console.warn(`[personagens] ${visual.nome}: estilo "${e}" indisponível (${erro instanceof Error ? erro.message : String(erro)})`);
    }
  }
  return criarMinimo(visual);
};
