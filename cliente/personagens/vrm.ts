// Rig VRM: modelo anime real (.vrm) carregado com GLTFLoader + VRMLoaderPlugin.
// As animações são as mesmas poses do boneco procedural, aplicadas nos ossos humanoides normalizados.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';
import type { Ancora, AnimNome, Rig } from '../nucleo/contratos';
import type { VisualPersonagem } from '../../shared/tipos';
import { Animador, Cache, criarSombra, curvas, descartarArvore, efeitosAnim, limitar, olharRaiz, type EfeitosAnim } from './comum';
import { amostrarHumanoide, copiarPose, JUNTAS, misturarPose, novaPose, type Junta } from './poses';
import { criarArma, estiloAtaqueDe, Oficina } from './procedural';

/** Modelo usado quando o visual não traz `vrm` (só para humanoides). Veja public/modelos/CREDITOS.md. */
export const VRM_PADRAO = '/modelos/padrao.vrm';

// o arquivo é baixado uma vez por URL; cada rig faz o próprio parse (um VRM não pode ser clonado com segurança)
const cacheArquivos = new Cache<ArrayBuffer>(() => {});
const baixar = (url: string): Promise<ArrayBuffer> => cacheArquivos.pegar(url, async () => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`vrm: ${url} → HTTP ${r.status}`);
  const dados = await r.arrayBuffer();
  // o servidor de desenvolvimento devolve index.html para arquivo inexistente: confere a assinatura glTF binária
  const assinatura = new Uint8Array(dados, 0, Math.min(4, dados.byteLength));
  if (String.fromCharCode(...assinatura) !== 'glTF') throw new Error(`vrm: ${url} não é um .vrm/.glb`);
  return dados;
});

const OSSO: Record<Junta, VRMHumanBoneName[]> = {
  quadril: ['hips'], coluna: ['spine'], peito: ['chest', 'upperChest'], pescoco: ['neck'], cabeca: ['head'],
  bracoE: ['leftUpperArm'], anteE: ['leftLowerArm'], maoE: ['leftHand'],
  bracoD: ['rightUpperArm'], anteD: ['rightLowerArm'], maoD: ['rightHand'],
  coxaE: ['leftUpperLeg'], pernaE: ['leftLowerLeg'], peE: ['leftFoot'],
  coxaD: ['rightUpperLeg'], pernaD: ['rightLowerLeg'], peD: ['rightFoot'],
};
const DEDOS = ['Index', 'Middle', 'Ring', 'Little'] as const;
const FALANGES = ['Proximal', 'Intermediate', 'Distal'] as const;

// As poses assumem braços pendentes (-Y); o VRM repousa em T. Estas rotações levam o braço em T para baixo.
const BAIXA_E = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
const BAIXA_D = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
const BAIXA_E_INV = BAIXA_E.clone().invert();
const BAIXA_D_INV = BAIXA_D.clone().invert();

const EXPR: Partial<Record<AnimNome, string>> = {
  ataque: 'angry', investida: 'angry', conjurar: 'angry', atingido: 'sad', caido: 'blink', vitoria: 'happy',
};
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _cor = new THREE.Color();
const BRANCO = new THREE.Color('#ffffff');

interface MatTingivel { mat: THREE.Material & { emissive: THREE.Color; emissiveIntensity: number }; base: THREE.Color; intensidade: number }

export async function criarVrm(visual: VisualPersonagem): Promise<Rig> {
  if (!visual.vrm && visual.forma !== 'humanoide') throw new Error('vrm: o modelo padrão só serve para humanoides');
  const url = visual.vrm ?? VRM_PADRAO;
  const dados = await baixar(url);
  let vrm: VRM;
  try {
    const carregador = new GLTFLoader();
    carregador.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = await carregador.parseAsync(dados, url.slice(0, url.lastIndexOf('/') + 1));
    vrm = gltf.userData.vrm as VRM;
    if (!vrm?.humanoid) throw new Error(`vrm: ${url} não tem humanoide VRM`);
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
  } catch (erro) {
    cacheArquivos.soltar(url);
    throw erro;
  }
  const v0 = vrm.meta?.metaVersion === '0';
  if (v0) VRMUtils.rotateVRM0(vrm); // VRM 0.x olha para -Z: vira para +Z
  vrm.scene.traverse((o) => { o.frustumCulled = false; });

  // ----- escala: altura do modelo → 1,7 m × escala, pés na origem -----
  const escala = visual.escala ?? 1;
  const altura = 1.7 * escala;
  vrm.scene.updateWorldMatrix(true, true);
  const caixa = new THREE.Box3().setFromObject(vrm.scene);
  const h = vrm.humanoid;
  const no = (n: VRMHumanBoneName) => h.getNormalizedBoneNode(n);
  let alturaModelo = caixa.max.y - caixa.min.y;
  let chao = caixa.min.y;
  if (!(alturaModelo > 0.2) || !Number.isFinite(alturaModelo)) {
    // caixa inválida: estima pela cabeça (o osso fica a ~85% da altura)
    alturaModelo = (no('head')?.getWorldPosition(_v).y ?? 1.4) / 0.85;
    chao = 0;
  }
  const s = altura / alturaModelo;
  vrm.scene.scale.setScalar(s);
  vrm.scene.position.y = -chao * s;

  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  raiz.add(corpo);
  corpo.add(vrm.scene);
  const raioSombra = 0.32 * escala;
  const sombra = criarSombra(raioSombra);
  raiz.add(sombra);

  // ----- ossos -----
  const J = {} as Record<Junta, THREE.Object3D | null>;
  for (const j of JUNTAS) J[j] = OSSO[j].map(no).find((o) => o) ?? null;
  const quadril = J.quadril;
  if (!quadril) throw new Error('vrm: modelo sem osso hips');
  const quadrilY = quadril.position.y;
  const pes = [J.peE, J.peD].filter((o): o is THREE.Object3D => !!o);
  raiz.updateWorldMatrix(true, true);
  let tornozelo = 0.08;
  if (pes.length) tornozelo = Math.min(...pes.map((p) => corpo.worldToLocal(p.getWorldPosition(new THREE.Vector3())).y));
  const dedos: { o: THREE.Object3D; sinal: number }[] = [];
  for (const [lado, sinal] of [['left', -1], ['right', 1]] as const) {
    for (const d of DEDOS) for (const f of FALANGES) {
      const o = no(`${lado}${d}${f}` as VRMHumanBoneName);
      if (o) dedos.push({ o, sinal });
    }
  }

  // ----- cor-tema só no rim; guarda o emissivo original para tingir -----
  const tema = new THREE.Color(visual.cor);
  const tingiveis: MatTingivel[] = [];
  const vistos = new Set<THREE.Material>();
  vrm.scene.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh) return;
    for (const mat of Array.isArray(malha.material) ? malha.material : [malha.material]) {
      if (vistos.has(mat)) continue;
      vistos.add(mat);
      const m = mat as unknown as Record<string, unknown>;
      if (m.isMToonMaterial && !m.isOutline) {
        (m.parametricRimColorFactor as THREE.Color).copy(tema).multiplyScalar(0.7);
        m.parametricRimFresnelPowerFactor = 3.5;
        m.parametricRimLiftFactor = 0;
        m.rimLightingMixFactor = 0.4;
      }
      const em = m.emissive as THREE.Color | undefined;
      if (em?.isColor && !m.isOutline) {
        const t = mat as MatTingivel['mat'];
        tingiveis.push({ mat: t, base: em.clone(), intensidade: t.emissiveIntensity ?? 1 });
      }
    }
  });

  // ----- arma procedural na mão direita + pontos de âncora -----
  const of = new Oficina(visual.cor);
  const fixar = (pai: THREE.Object3D | null, baixa: THREE.Quaternion): THREE.Group => {
    // referencial da "mão pendente" do boneco procedural dentro do osso em T, em metros do mundo
    const g = new THREE.Group();
    g.quaternion.copy(baixa);
    if (v0) g.quaternion.set(-g.quaternion.x, g.quaternion.y, -g.quaternion.z, g.quaternion.w);
    g.scale.setScalar(escala / s);
    (pai ?? corpo).add(g);
    return g;
  };
  const maoD = fixar(J.maoD, BAIXA_D_INV);
  const arma = criarArma(of, visual.arma ?? 'nenhuma');
  if (arma.direita) maoD.add(arma.direita);
  if (arma.esquerda) fixar(J.maoE, BAIXA_E_INV).add(arma.esquerda);
  const pontoMao = new THREE.Object3D();
  pontoMao.position.set(0, -0.045, 0);
  maoD.add(pontoMao);
  const pontoCabeca = new THREE.Object3D();
  pontoCabeca.position.y = 0.09 / s * escala;
  (J.cabeca ?? corpo).add(pontoCabeca);
  const pontoPeito: THREE.Object3D = J.peito ?? J.coluna ?? quadril;
  const ancoras: Record<Exclude<Ancora, 'pe'>, THREE.Object3D> = { peito: pontoPeito, cabeca: pontoCabeca, mao: pontoMao, arma: arma.ponta };
  const armado = !!visual.arma && visual.arma !== 'nenhuma' && visual.arma !== 'garras';

  const anim = new Animador();
  let trocas = anim.trocas;
  const poseDe = novaPose();
  const poseAlvo = novaPose();
  const pose = novaPose();
  const ataque = estiloAtaqueDe(visual.arma);
  const fx: EfeitosAnim = { branco: 0, brilho: 0, escuro: 0, rastro: 0 };
  const tinta = new THREE.Color();
  let forcaTinta = 0;
  let relogio = 0;
  let exprAtual = '';
  let descartado = false;

  const girar = (j: Junta, baixa?: THREE.Quaternion, baixaInv?: THREE.Quaternion, pai = false) => {
    const o = J[j];
    if (!o) return;
    const r = pose.c[j];
    _q.setFromEuler(_e.set(r[0], r[1], r[2]));
    if (baixa && baixaInv) {
      // braço: pose ∘ baixa; antebraço e mão: a mesma rotação expressa no referencial em T
      if (pai) _q.multiply(baixa); else _q.premultiply(baixaInv).multiply(baixa);
    }
    if (v0) _q.set(-_q.x, _q.y, -_q.z, _q.w);
    o.quaternion.copy(_q);
  };

  const rig: Rig = {
    raiz,
    altura,
    estilo: 'vrm',
    tocar: (a, opts) => anim.tocar(a, opts),
    olharPara: (x, z) => olharRaiz(raiz, x, z),
    ancora(a: Ancora, alvo = new THREE.Vector3()) {
      if (a === 'pe') return raiz.localToWorld(alvo.set(corpo.position.x, 0, corpo.position.z));
      return ancoras[a].getWorldPosition(alvo);
    },
    tingir(cor, forca = 1) {
      if (cor) { tinta.set(cor); forcaTinta = limitar(forca, 0, 1); } else forcaTinta = 0;
    },
    atualizar(dt) {
      if (descartado) return;
      relogio += dt;
      anim.avancar(dt);
      if (anim.trocas !== trocas) { trocas = anim.trocas; copiarPose(pose, poseDe); }
      amostrarHumanoide(anim.anim, anim.t, anim.fase, anim.variante, ataque, poseAlvo);
      misturarPose(poseDe, poseAlvo, curvas.sai(anim.desdeTroca / 0.14), pose);

      for (const j of ['quadril', 'coluna', 'peito', 'pescoco', 'cabeca', 'coxaE', 'pernaE', 'peE', 'coxaD', 'pernaD', 'peD'] as const) girar(j);
      girar('bracoE', BAIXA_E, BAIXA_E_INV, true); girar('anteE', BAIXA_E, BAIXA_E_INV); girar('maoE', BAIXA_E, BAIXA_E_INV);
      girar('bracoD', BAIXA_D, BAIXA_D_INV, true); girar('anteD', BAIXA_D, BAIXA_D_INV); girar('maoD', BAIXA_D, BAIXA_D_INV);
      // dedos: punho fechado em combate, mão relaxada parado
      const fechar = armado || (anim.anim !== 'parado' && anim.anim !== 'andar' && anim.anim !== 'caido') ? 1.1 : 0.3;
      for (const d of dedos) d.o.rotation.z = d.sinal * fechar * (v0 ? -1 : 1);

      const p = pose.c.pos; const r = pose.c.rot;
      corpo.position.set(p[0] * escala, p[1] * escala, p[2] * escala);
      corpo.rotation.set(r[0], r[1], r[2]);
      // pés no chão: mede o pé mais baixo no referencial do corpo e ajusta o quadril
      quadril.position.y = quadrilY;
      if (pes.length && pose.solto < 0.999) {
        corpo.updateWorldMatrix(true, true);
        let min = Infinity;
        for (const pe of pes) {
          const y = corpo.worldToLocal(pe.getWorldPosition(_v)).y;
          if (y < min) min = y;
        }
        quadril.position.y = quadrilY + ((tornozelo - min) * (1 - pose.solto)) / s;
      }

      // expressões do próprio modelo
      const em = vrm.expressionManager;
      if (em) {
        let e = EXPR[anim.anim] ?? '';
        if ((anim.anim === 'ataque' || anim.anim === 'investida' || anim.anim === 'conjurar') && anim.fase < 0.22) e = '';
        if (e !== exprAtual) {
          if (exprAtual) em.setValue(exprAtual, 0);
          exprAtual = e;
        }
        if (e) em.setValue(e, 1);
        const grita = anim.anim === 'ataque' && anim.fase > 0.28 && anim.fase < 0.66;
        em.setValue('aa', grita ? 0.9 : 0);
        if (e !== 'blink') em.setValue('blink', !e && relogio % 3.4 < 0.12 ? 1 : 0);
      }
      vrm.update(dt);

      efeitosAnim(anim.anim, anim.fase, anim.t, fx);
      for (const t of tingiveis) {
        t.mat.emissive.copy(t.base);
        t.mat.emissiveIntensity = t.intensidade;
        const extra = forcaTinta > 0 || fx.brilho > 0 || fx.branco > 0;
        if (!extra) continue;
        t.mat.emissive.multiplyScalar(t.intensidade);
        t.mat.emissiveIntensity = 1;
        if (forcaTinta > 0) t.mat.emissive.add(_cor.copy(tinta).multiplyScalar(forcaTinta * 0.8));
        if (fx.brilho > 0) t.mat.emissive.add(_cor.copy(tema).multiplyScalar(fx.brilho * 0.32));
        if (fx.branco > 0) t.mat.emissive.lerp(BRANCO, fx.branco);
      }
      for (const m of of.mats) {
        m.emissive.copy(m.userData.emissivoBase as THREE.Color);
        if (fx.branco > 0) m.emissive.lerp(BRANCO, fx.branco);
      }

      const alto = Math.max(0, corpo.position.y);
      const k = 1 / (1 + alto * 1.6);
      sombra.position.set(corpo.position.x, 0.012, corpo.position.z);
      sombra.scale.set(raioSombra * k, 1, raioSombra * 0.62 * k);
      sombra.material.opacity = 0.36 * k;
    },
    descartar() {
      if (descartado) return;
      descartado = true;
      anim.encerrar();
      raiz.removeFromParent();
      // a arma e a sombra são nossas; o resto é do VRM
      if (arma.direita) { arma.direita.removeFromParent(); descartarArvore(arma.direita); }
      if (arma.esquerda) { arma.esquerda.removeFromParent(); descartarArvore(arma.esquerda); }
      sombra.material.dispose();
      VRMUtils.deepDispose(vrm.scene);
      cacheArquivos.soltar(url);
    },
  };
  rig.atualizar(0, null as unknown as THREE.Camera);
  return rig;
}
