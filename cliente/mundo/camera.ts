// Câmera diorama HD-2D: perspectiva de FOV baixo, inclinada ~35°, olhando de lado; segue o alvo com zona morta e
// suavização; zoom em 3 níveis (roda) e giro em passos de 45° (arrastar com o botão direito).
import * as THREE from 'three';

const INCLINACAO = THREE.MathUtils.degToRad(35);
const DISTANCIAS = [11.5, 16, 24];
const PASSO = Math.PI / 4;

export class CameraDiorama {
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 220);
  private foco = new THREE.Vector3();
  private alvoFoco = new THREE.Vector3();
  private passos = 0;
  private yaw = 0;
  private nivel = 1;
  private dist = DISTANCIAS[1];
  private arrasto = 0;
  private arrastando = false;
  private soltar: (() => void)[] = [];

  constructor(el: HTMLElement) {
    const baixo = (e: PointerEvent) => {
      if (e.button !== 2) return;
      this.arrastando = true;
      this.arrasto = 0;
    };
    const move = (e: PointerEvent) => {
      if (!this.arrastando) return;
      this.arrasto += e.movementX;
      if (Math.abs(this.arrasto) > 70) {
        this.girar(this.arrasto > 0 ? -1 : 1);
        this.arrasto = 0;
      }
    };
    const cima = (e: PointerEvent) => {
      if (e.button === 2) this.arrastando = false;
    };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', baixo);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', cima);
    el.addEventListener('contextmenu', menu);
    this.soltar.push(
      () => el.removeEventListener('pointerdown', baixo),
      () => window.removeEventListener('pointermove', move),
      () => window.removeEventListener('pointerup', cima),
      () => el.removeEventListener('contextmenu', menu),
    );
  }

  /** gira em passos de 45° (positivo = anti-horário visto de cima) */
  girar(passos: number): void {
    this.passos += passos;
  }
  /** roda do mouse: >0 afasta, <0 aproxima */
  zoom(delta: number): void {
    this.nivel = THREE.MathUtils.clamp(this.nivel + Math.sign(delta), 0, DISTANCIAS.length - 1);
  }
  get distancia(): number {
    return this.dist;
  }
  /** vetores de movimento no chão relativos à câmera */
  frente(alvo: THREE.Vector3): THREE.Vector3 {
    return alvo.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
  direita(alvo: THREE.Vector3): THREE.Vector3 {
    return alvo.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** coloca a câmera direto no alvo (troca de zona, teleporte) */
  saltar(x: number, y: number, z: number): void {
    this.foco.set(x, y, z);
    this.alvoFoco.copy(this.foco);
    this.posicionar();
  }

  atualizar(dt: number, x: number, y: number, z: number): void {
    this.yaw += (this.passos * PASSO - this.yaw) * Math.min(1, dt * 9);
    this.dist += (DISTANCIAS[this.nivel] - this.dist) * Math.min(1, dt * 7);

    // zona morta no referencial da câmera: só persegue quando o alvo sai do retângulo
    const dx = x - this.alvoFoco.x;
    const dz = z - this.alvoFoco.z;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const lado = dx * c - dz * s;
    const fundo = dx * s + dz * c;
    const exLado = lado - THREE.MathUtils.clamp(lado, -1.1, 1.1);
    const exFundo = fundo - THREE.MathUtils.clamp(fundo, -0.7, 0.7);
    this.alvoFoco.x += exLado * c + exFundo * s;
    this.alvoFoco.z += -exLado * s + exFundo * c;
    this.alvoFoco.y = y;
    this.foco.lerp(this.alvoFoco, 1 - Math.exp(-dt * 6));
    this.posicionar();
  }

  private posicionar(): void {
    const ch = Math.cos(INCLINACAO) * this.dist;
    this.camera.position.set(
      this.foco.x + Math.sin(this.yaw) * ch,
      this.foco.y + 1 + Math.sin(INCLINACAO) * this.dist,
      this.foco.z + Math.cos(this.yaw) * ch,
    );
    this.camera.lookAt(this.foco.x, this.foco.y + 1, this.foco.z);
  }

  redimensionar(l: number, a: number): void {
    this.camera.aspect = l / Math.max(1, a);
    this.camera.updateProjectionMatrix();
  }
  descartar(): void {
    for (const f of this.soltar) f();
    this.soltar = [];
  }
}
