// Materiais dos efeitos: shaders chapados de borda dura (2 tons + núcleo branco, recorte por discard, sem transparência suave),
// cores chapadas em cache e texturas de canvas (glifos e círculo ritual).
import * as THREE from 'three';
import { descartarTinta } from './tinta';

export type ModoFx = 'FAIXA' | 'RADIAL' | 'CHAMA' | 'GRADE';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uCor;
uniform vec3 uCor2;
uniform float uIni;
uniform float uFim;
uniform float uNucleo;
uniform float uDentes;
uniform float uProf;
uniform float uFuro;
uniform float uGiro;
uniform float uAfila;
uniform float uAlt;
uniform float uTempo;
varying vec2 vUv;
// traço de tinta na borda de toda peça (azul-noite quase preto, em linear)
const vec3 TINTA = vec3(0.0035, 0.004, 0.0065);
void main() {
  vec3 c = uCor;
#ifdef FAIXA
  // faixa: uv.x atravessa, uv.y corre ao longo; revela entre uIni e uFim e afila nas pontas
  float v = vUv.y;
  if (v < uIni || v > uFim) discard;
  float s = (v - uIni) / max(0.0001, uFim - uIni);
  float meia = 0.5 * min(1.0, sin(3.14159 * s) * uAfila);
  float d = abs(vUv.x - 0.5);
  if (d > meia) discard;
  float q = d / max(meia, 0.0001);
  c = q > 0.84 ? TINTA : (q < uNucleo ? vec3(1.0) : (q < 0.6 ? uCor : uCor2));
#endif
#ifdef RADIAL
  // disco/estrela/anel: borda serrilhada por uDentes, furo central por uFuro
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float dente = abs(fract(a / 6.28318 * uDentes + uGiro) - 0.5) * 2.0;
  float borda = 1.0 - uProf * dente;
  if (r > borda || r < uFuro * borda) discard;
  float q = r / borda;
  // traço proporcional à espessura: num anel fino a tinta é só um fio de cada lado
  float fx = (q - uFuro) / max(0.0001, 1.0 - uFuro);
  c = (fx > 0.86 || (uFuro > 0.0 && fx < 0.14)) ? TINTA : (q < uNucleo ? vec3(1.0) : (q < 0.66 ? uCor : uCor2));
#endif
#ifdef CHAMA
  // casca de chama em cilindro aberto: topo em dentes que andam em passos (animação "em dois")
  float tt = floor(uTempo * 10.0) / 10.0;
  float u = vUv.x * uDentes;
  float d1 = abs(fract(u + tt * 1.7) - 0.5) * 2.0;
  float d2 = abs(fract(u * 2.3 - tt * 2.9) - 0.5) * 2.0;
  float topo = uAlt * (0.16 + 0.62 * d1 * sqrt(d1) + 0.22 * d2);
  if (vUv.y > topo) discard;
  float q = vUv.y / max(topo, 0.0001);
  if (q > 0.3 && d2 > 0.8) discard;
  c = q > 0.88 ? TINTA : (q < uNucleo ? vec3(1.0) : (q < 0.56 ? uCor : uCor2));
#endif
#ifdef GRADE
  // casca de domínio: treliça de faixas duras
  float tt = floor(uTempo * 8.0) / 8.0;
  float a1 = step(0.5, fract(vUv.x * uDentes + tt * 0.3));
  float a2 = step(0.5, fract(vUv.y * uDentes * 0.5 - tt * 0.2));
  if (abs(a1 - a2) < 0.5 && fract(vUv.y * uDentes * 2.0) > uFuro) discard;
  c = a1 > 0.5 ? uCor : uCor2;
#endif
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export interface OpcoesFx {
  nucleo?: number;
  dentes?: number;
  prof?: number;
  furo?: number;
  afila?: number;
  lado?: THREE.Side;
}

/** sombra tingida de roxo/azul a partir da cor do efeito (nunca cinza) */
export function corSombra(cor: string): string {
  const c = new THREE.Color(cor);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  // tons quentes escurecem para o vermelho; os frios, para o azul/roxo
  const h = hsl.h < 0.2 ? (hsl.h - 0.05 + 1) % 1 : (hsl.h + 0.06) % 1;
  c.setHSL(h, Math.min(1, hsl.s * 1.15 + 0.1), hsl.l * 0.6);
  c.lerp(new THREE.Color('#5a1a8c'), 0.16);
  return `#${c.getHexString()}`;
}

export function matFx(modo: ModoFx, cor: string, cor2?: string, o: OpcoesFx = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines: { [modo]: '' },
    side: o.lado ?? THREE.DoubleSide,
    uniforms: {
      uCor: { value: new THREE.Color(cor) },
      uCor2: { value: new THREE.Color(cor2 ?? corSombra(cor)) },
      uIni: { value: 0 },
      uFim: { value: 1 },
      uNucleo: { value: o.nucleo ?? 0.3 },
      uDentes: { value: o.dentes ?? 9 },
      uProf: { value: o.prof ?? 0.45 },
      uFuro: { value: o.furo ?? 0 },
      uGiro: { value: 0 },
      uAfila: { value: o.afila ?? 1 },
      uAlt: { value: 1 },
      uTempo: { value: 0 },
    },
  });
}

const chapados = new Map<string, THREE.MeshBasicMaterial>();
/** cor chapada sem luz (em cache; descartada por `descartarMateriaisFx`) */
export function chapado(cor: string): THREE.MeshBasicMaterial {
  let m = chapados.get(cor);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide, fog: false });
    chapados.set(cor, m);
  }
  return m;
}

const texturas = new Map<string, THREE.CanvasTexture>();
function textura(chave: string, desenhar: (g: CanvasRenderingContext2D, t: number) => void): THREE.CanvasTexture {
  let tex = texturas.get(chave);
  if (!tex) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    if (g) desenhar(g, 256);
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    texturas.set(chave, tex);
  }
  return tex;
}

const FONTE_KANJI = '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", "MS Mincho", serif';

/** selo: kanji dentro de um aro duplo (branco; a cor vem do material) */
export function texGlifo(glifo: string): THREE.CanvasTexture {
  return textura(`g:${glifo}`, (g, t) => {
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(t / 2, t / 2, t * 0.44, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(t / 2, t / 2, t * 0.37, 0, Math.PI * 2);
    g.stroke();
    g.font = `900 ${glifo.length > 1 ? 84 : 138}px ${FONTE_KANJI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(glifo, t / 2, t / 2 + 6);
  });
}

/** círculo ritual de giz: aros, raios, polígono estrelado e glifos pequenos */
export function texCirculo(glifo = '呪'): THREE.CanvasTexture {
  return textura(`c:${glifo}`, (g, t) => {
    const c = t / 2;
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(c, c, t * 0.47, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 3;
    for (const r of [0.4, 0.27]) {
      g.beginPath();
      g.arc(c, c, t * r, 0, Math.PI * 2);
      g.stroke();
    }
    g.lineWidth = 4;
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i * 2 * Math.PI * 2) / 6 + Math.PI / 2;
      const x = c + Math.cos(a) * t * 0.4;
      const y = c + Math.sin(a) * t * 0.4;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
      const b = a + (Math.PI * 2) / 3;
      g.moveTo(c + Math.cos(a) * t * 0.4, c + Math.sin(a) * t * 0.4);
      g.lineTo(c + Math.cos(b) * t * 0.4, c + Math.sin(b) * t * 0.4);
    }
    g.stroke();
    g.font = `900 22px ${FONTE_KANJI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      g.save();
      g.translate(c + Math.cos(a) * t * 0.435, c + Math.sin(a) * t * 0.435);
      g.rotate(a + Math.PI / 2);
      g.fillText(i % 3 === 0 ? glifo : '|', 0, 0);
      g.restore();
    }
    g.font = `900 64px ${FONTE_KANJI}`;
    g.fillText(glifo, c, c + 3);
  });
}

/** material de textura recortada (borda dura por alphaTest) na cor dada */
export function matTextura(tex: THREE.Texture, cor: string): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map: tex, color: cor, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide, depthWrite: false, fog: false });
}

export function descartarMateriaisFx(): void {
  for (const m of chapados.values()) m.dispose();
  chapados.clear();
  for (const t of texturas.values()) t.dispose();
  texturas.clear();
  descartarTinta();
}
