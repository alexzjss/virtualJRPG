// Cena de batalha — placeholder: arena redonda, rigs em duas fileiras, respostas imediatas.
// O agente de animação substitui pela coreografia de verdade (câmera por técnica, cut-in, timing, VFX;
// convenções em .devin/skills/coreografia-combate).
import * as THREE from 'three';
import { materialCel } from '../nucleo/cel';
import type { CenaBatalha, Contexto, Rig } from '../nucleo/contratos';
import type { EstadoBatalha, RespostaTiming } from '../../shared/tipos';

export async function criarCenaBatalha(ctx: Contexto, estado: EstadoBatalha): Promise<CenaBatalha> {
  const cena = new THREE.Scene();
  cena.background = new THREE.Color('#1a2230');

  const chao = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.2, 40), materialCel('#3d4a5c'));
  chao.position.y = -0.1;
  cena.add(chao);
  cena.add(new THREE.HemisphereLight('#a0b8d8', '#28303c', 1.2));
  const sol = new THREE.DirectionalLight('#fff0d0', 1.4);
  sol.position.set(6, 12, 6);
  cena.add(sol);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  camera.position.set(0, 7, 13);
  camera.lookAt(0, 1, 0);

  const rigs = new Map<string, Rig>();
  const montar = async () => {
    for (const r of rigs.values()) r.descartar();
    rigs.clear();
    const herois = estado.combatentes.filter((c) => c.lado === 'herois');
    const inimigos = estado.combatentes.filter((c) => c.lado === 'inimigos');
    for (let i = 0; i < herois.length; i++) {
      const rig = await ctx.criarRig(herois[i].visual, ctx.estilo());
      rig.raiz.position.set(-3.5, 0, (i - (herois.length - 1) / 2) * 2.4);
      rig.olharPara(3.5, rig.raiz.position.z);
      cena.add(rig.raiz);
      rigs.set(herois[i].id, rig);
    }
    for (let i = 0; i < inimigos.length; i++) {
      const rig = await ctx.criarRig(inimigos[i].visual, ctx.estilo());
      rig.raiz.position.set(3.5, 0, (i - (inimigos.length - 1) / 2) * 2.4);
      rig.olharPara(-3.5, rig.raiz.position.z);
      cena.add(rig.raiz);
      rigs.set(inimigos[i].id, rig);
    }
  };
  await montar();

  return {
    cena,
    camera,
    atualizar(dt) {
      for (const r of rigs.values()) r.atualizar(dt, camera);
    },
    redimensionar(l, a) {
      camera.aspect = l / a;
      camera.updateProjectionMatrix();
    },
    async abrir() {},
    focarAtor(id) {
      const rig = rigs.get(id);
      const ancora = rig?.ancora('cabeca', new THREE.Vector3()) ?? new THREE.Vector3();
      return () => {
        const v = ancora.clone().project(camera);
        const tela = ctx.renderer.domElement;
        return { x: ((v.x + 1) / 2) * tela.clientWidth, y: ((1 - v.y) / 2) * tela.clientHeight };
      };
    },
    escolherAlvos(validos, todos) {
      return Promise.resolve(todos ? validos : validos.length ? [validos[0]] : null);
    },
    encenar() {
      // sem timing por enquanto: respostas vazias (motor trata como falha/nenhuma)
      return new Promise<RespostaTiming[]>((resolve) => setTimeout(() => resolve([]), 500));
    },
    async resultado() {},
    async fechar() {},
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
