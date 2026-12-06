// Cena de mundo — placeholder: chão plano do tamanho da grade, rigs parados, câmera diorama fixa.
// O agente de mundo substitui pelo diorama HD-2D de verdade (movimento, objetos, inimigos, interação).
import * as THREE from 'three';
import { materialCel } from '../nucleo/cel';
import type { CenaMundo, Contexto, DadosMundo, Rig } from '../nucleo/contratos';
import type { VisualPersonagem } from '../../shared/tipos';

const VISUAL_PADRAO: VisualPersonagem = { nome: '?', cor: '#8a8f98', forma: 'humanoide' };

export async function criarCenaMundo(ctx: Contexto, d: DadosMundo): Promise<CenaMundo> {
  const cena = new THREE.Scene();
  cena.background = new THREE.Color('#a8d8f0');

  const largura = Math.max(...d.zona.grade.map((l) => l.length), 1);
  const profundidade = d.zona.grade.length;
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(largura, profundidade), materialCel('#86a860'));
  chao.rotation.x = -Math.PI / 2;
  chao.position.set(largura / 2, 0, profundidade / 2);
  cena.add(chao);

  cena.add(new THREE.HemisphereLight('#cfe8ff', '#4a5a3a', 1.1));
  const sol = new THREE.DirectionalLight('#fff2d0', 1.6);
  sol.position.set(10, 18, 8);
  cena.add(sol);

  // diorama: perspectiva com FOV baixo, inclinada, olhando de lado
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  camera.position.set(largura / 2, profundidade * 0.9, profundidade * 1.2);
  camera.lookAt(largura / 2, 0, profundidade / 2);

  const rigs = new Map<string, Rig>();
  const montar = async () => {
    for (const r of rigs.values()) r.descartar();
    rigs.clear();
    for (const p of d.posicoes) {
      const ficha = d.fichas.find((f) => f.id === p.id);
      const rig = await ctx.criarRig(ficha?.visual ?? { ...VISUAL_PADRAO, nome: p.id }, ctx.estilo());
      rig.raiz.position.set(p.x, 0, p.z);
      rig.raiz.rotation.y = p.dir;
      cena.add(rig.raiz);
      rigs.set(p.id, rig);
    }
    for (const i of d.inimigos) {
      const visual = ctx.motor.inimigo(i.def)?.visual ?? { ...VISUAL_PADRAO, nome: i.id, cor: '#b0483a' };
      const rig = await ctx.criarRig(visual, ctx.estilo());
      rig.raiz.position.set(i.x, 0, i.z);
      cena.add(rig.raiz);
      rigs.set(i.id, rig);
    }
  };
  await montar();

  let pausado = false;
  return {
    cena,
    camera,
    atualizar(dt) {
      if (pausado) return;
      for (const r of rigs.values()) r.atualizar(dt, camera);
    },
    redimensionar(l, a) {
      camera.aspect = l / a;
      camera.updateProjectionMatrix();
    },
    sincronizar(posicoes, inimigos) {
      for (const p of posicoes) {
        const rig = rigs.get(p.id);
        if (rig) {
          rig.raiz.position.set(p.x, 0, p.z);
          rig.raiz.rotation.y = p.dir;
        }
      }
      for (const i of inimigos) rigs.get(i.id)?.raiz.position.set(i.x, 0, i.z);
    },
    pausar(p) {
      pausado = p;
    },
    async trocarEstilo() {
      await montar();
    },
    descartar() {
      for (const r of rigs.values()) r.descartar();
      rigs.clear();
      chao.geometry.dispose();
      (chao.material as THREE.Material).dispose();
    },
  };
}
