// Um personagem no mapa (jogador, seguidor, NPC ou inimigo): guarda posição/direção, cuida do Rig atrás de
// `ctx.criarRig` (recriado na troca de estilo) e da sombra de mancha no chão.
import * as THREE from 'three';
import type { AnimNome, Contexto, Rig } from '../nucleo/contratos';
import type { VisualPersonagem } from '../../shared/tipos';

type AnimLaco = 'parado' | 'andar' | 'correr';

export class Boneco {
  x = 0;
  y = 0;
  z = 0;
  /** direção para onde olha (yaw; 0 = +Z) */
  dir = 0;
  visivel = true;
  rig: Rig | null = null;
  private dirVis = 0;
  private anim: AnimLaco = 'parado';
  private ocupado = false;
  private pedido = 0;
  private morto = false;
  private sombra: THREE.Mesh;

  constructor(readonly visual: VisualPersonagem, private pai: THREE.Object3D, geoSombra: THREE.BufferGeometry, matSombra: THREE.Material) {
    this.sombra = new THREE.Mesh(geoSombra, matSombra);
    this.sombra.scale.setScalar(0.42 * (visual.escala ?? 1) * (visual.forma === 'colosso' ? 1.5 : visual.forma === 'besta' ? 1.3 : 1));
    this.sombra.renderOrder = 1;
    pai.add(this.sombra);
  }

  get altura(): number {
    return this.rig?.altura ?? 1.7 * (this.visual.escala ?? 1);
  }

  /** cria (ou recria, no estilo atual) o rig */
  async montar(ctx: Contexto): Promise<void> {
    const pedido = ++this.pedido;
    const novo = await ctx.criarRig(this.visual, ctx.estilo());
    if (this.morto || pedido !== this.pedido) {
      novo.descartar();
      return;
    }
    this.rig?.descartar();
    this.rig = novo;
    if (novo.estilo !== 'billboard') {
      novo.raiz.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = true;
      });
    }
    this.pai.add(novo.raiz);
    this.dirVis = this.dir;
    this.ocupado = false;
    void novo.tocar(this.anim);
  }

  /** animação em laço (ignora se igual à atual ou se um golpe está tocando) */
  animar(a: AnimLaco): void {
    if (a === this.anim) return;
    this.anim = a;
    if (!this.ocupado) void this.rig?.tocar(a);
  }

  /** toca uma animação de uma vez só e volta ao laço atual */
  golpe(a: AnimNome = 'ataque'): void {
    const rig = this.rig;
    if (!rig) return;
    this.ocupado = true;
    void rig.tocar(a).then(() => {
      if (this.rig !== rig) return;
      this.ocupado = false;
      void rig.tocar(this.anim);
    });
  }

  olhar(x: number, z: number): void {
    if (Math.hypot(x - this.x, z - this.z) > 1e-3) this.dir = Math.atan2(x - this.x, z - this.z);
  }

  atualizar(dt: number, camera: THREE.Camera): void {
    let dif = this.dir - this.dirVis;
    dif = Math.atan2(Math.sin(dif), Math.cos(dif));
    this.dirVis += dif * Math.min(1, dt * 14);
    this.sombra.visible = this.visivel;
    this.sombra.position.set(this.x, this.y + 0.03, this.z);
    const rig = this.rig;
    if (!rig) return;
    rig.raiz.visible = this.visivel;
    rig.raiz.position.set(this.x, this.y, this.z);
    rig.olharPara(this.x + Math.sin(this.dirVis), this.z + Math.cos(this.dirVis));
    if (this.visivel) rig.atualizar(dt, camera);
  }

  descartar(): void {
    this.morto = true;
    this.rig?.descartar();
    this.rig = null;
    this.sombra.removeFromParent();
  }
}
