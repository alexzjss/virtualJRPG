// Pós-processamento do diorama HD-2D com shaders próprios: profundidade de campo (fundo e primeiro plano),
// bloom só do que passa de 1.0 (emissivos em HDR) e vinheta azulada. Sem dependência do EffectComposer.
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG_BRILHO = /* glsl */ `
uniform sampler2D tCor; uniform float uLimiar;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tCor, vUv).rgb;
  float m = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uLimiar, uLimiar + 0.5, m), 1.0);
}`;

const FRAG_BORRAO = /* glsl */ `
uniform sampler2D tCor; uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tCor, vUv).rgb * 0.227;
  c += (texture2D(tCor, vUv + uDir * 1.385).rgb + texture2D(tCor, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture2D(tCor, vUv + uDir * 3.231).rgb + texture2D(tCor, vUv - uDir * 3.231).rgb) * 0.07;
  gl_FragColor = vec4(c, 1.0);
}`;

const FRAG_FINAL = /* glsl */ `
uniform sampler2D tCor, tProf, tBrilho;
uniform vec2 uPx; uniform float uPerto, uLonge, uFoco, uRaio, uBloom, uVinheta;
varying vec2 vUv;
float prof(vec2 uv) {
  float z = texture2D(tProf, uv).x * 2.0 - 1.0;
  return 2.0 * uPerto * uLonge / (uLonge + uPerto - z * (uLonge - uPerto));
}
// círculo de confusão 0..1: nítido numa faixa em volta do foco, borra para trás e (mais rápido) para a frente
float coc(float z) {
  float d = z - uFoco;
  return d > 0.0 ? clamp((d - 5.0) / 26.0, 0.0, 1.0) : clamp((-d - 3.5) / 7.0, 0.0, 1.0);
}
void main() {
  float z0 = prof(vUv);
  float c0 = coc(z0);
  vec3 soma = texture2D(tCor, vUv).rgb;
  float peso = 1.0;
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 14.0);
    float a = fi * 2.39996;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uRaio * uPx;
    float zi = prof(uv);
    float ci = coc(zi);
    // a amostra entra se o borrão dela alcança este pixel; o que está atrás só entra se este pixel também está borrado
    float w = step(r, ci) * (zi > z0 + 0.5 ? step(r, c0) : 1.0);
    soma += texture2D(tCor, uv).rgb * w;
    peso += w;
  }
  vec3 cor = soma / peso;
  cor += texture2D(tBrilho, vUv).rgb * uBloom;
  // vinheta de tinta azul-noite (sempre ligada) + sombras levemente puxadas para o índigo
  float v = smoothstep(0.36, 1.0, length((vUv - 0.5) * vec2(1.15, 1.3)) * 1.25);
  cor = mix(cor, cor * vec3(0.16, 0.16, 0.34), v * uVinheta);
  float lum = dot(cor, vec3(0.3, 0.6, 0.1));
  cor = mix(cor, cor * vec3(0.86, 0.9, 1.14), 1.0 - smoothstep(0.0, 0.35, lum));
  gl_FragColor = vec4(cor, 1.0);
  #include <colorspace_fragment>
}`;

export class PosProcesso {
  private alvo: THREE.WebGLRenderTarget;
  private brilhoA: THREE.WebGLRenderTarget;
  private brilhoB: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private cenaQuad = new THREE.Scene();
  private camQuad = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mBrilho: THREE.ShaderMaterial;
  private mBorrao: THREE.ShaderMaterial;
  private mFinal: THREE.ShaderMaterial;
  private tam = new THREE.Vector2();
  /** distância (m) da câmera ao ponto em foco: o jogador */
  foco = 20;

  constructor(renderer: THREE.WebGLRenderer) {
    const hdr = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    const tipo = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.alvo = new THREE.WebGLRenderTarget(4, 4, { type: tipo, samples: 4, depthBuffer: true });
    this.alvo.depthTexture = new THREE.DepthTexture(4, 4);
    const opt = { type: tipo, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.brilhoA = new THREE.WebGLRenderTarget(2, 2, opt);
    this.brilhoB = new THREE.WebGLRenderTarget(2, 2, opt);
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.mBrilho = mat(FRAG_BRILHO, { tCor: { value: this.alvo.texture }, uLimiar: { value: hdr ? 1.0 : 0.93 } });
    this.mBorrao = mat(FRAG_BORRAO, { tCor: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.mFinal = mat(FRAG_FINAL, {
      tCor: { value: this.alvo.texture }, tProf: { value: this.alvo.depthTexture }, tBrilho: { value: this.brilhoA.texture },
      uPx: { value: new THREE.Vector2() }, uPerto: { value: 0.1 }, uLonge: { value: 100 }, uFoco: { value: 20 },
      uRaio: { value: 6 }, uBloom: { value: 0.6 }, uVinheta: { value: 0.85 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mFinal);
    this.quad.frustumCulled = false;
    this.cenaQuad.add(this.quad);
  }

  private passe(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, destino: THREE.WebGLRenderTarget | null): void {
    this.quad.material = mat;
    renderer.setRenderTarget(destino);
    renderer.render(this.cenaQuad, this.camQuad);
  }

  renderizar(renderer: THREE.WebGLRenderer, cena: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    renderer.getDrawingBufferSize(this.tam);
    const l = Math.max(2, Math.floor(this.tam.x));
    const a = Math.max(2, Math.floor(this.tam.y));
    if (this.alvo.width !== l || this.alvo.height !== a) {
      this.alvo.setSize(l, a);
      this.brilhoA.setSize(Math.max(1, l >> 2), Math.max(1, a >> 2));
      this.brilhoB.setSize(Math.max(1, l >> 2), Math.max(1, a >> 2));
    }
    const destino = renderer.getRenderTarget();
    renderer.setRenderTarget(this.alvo);
    renderer.render(cena, camera);

    // bloom: extrai o que passa do limiar a 1/4 da resolução e borra em duas passadas separáveis (duas vezes)
    this.passe(renderer, this.mBrilho, this.brilhoA);
    const px = 1 / this.brilhoA.width;
    const py = 1 / this.brilhoA.height;
    for (const k of [1, 2]) {
      this.mBorrao.uniforms.tCor.value = this.brilhoA.texture;
      this.mBorrao.uniforms.uDir.value.set(px * k, 0);
      this.passe(renderer, this.mBorrao, this.brilhoB);
      this.mBorrao.uniforms.tCor.value = this.brilhoB.texture;
      this.mBorrao.uniforms.uDir.value.set(0, py * k);
      this.passe(renderer, this.mBorrao, this.brilhoA);
    }

    const u = this.mFinal.uniforms;
    u.uPx.value.set(1 / l, 1 / a);
    u.uPerto.value = camera.near;
    u.uLonge.value = camera.far;
    u.uFoco.value = this.foco;
    u.uRaio.value = Math.max(3, a / 150); // raio máximo do borrão ~ proporcional à tela
    this.passe(renderer, this.mFinal, destino);
  }

  descartar(): void {
    this.alvo.depthTexture?.dispose();
    this.alvo.dispose();
    this.brilhoA.dispose();
    this.brilhoB.dispose();
    this.mBrilho.dispose();
    this.mBorrao.dispose();
    this.mFinal.dispose();
    this.quad.geometry.dispose();
  }
}
