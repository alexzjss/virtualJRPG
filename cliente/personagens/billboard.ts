// Rig billboard (HD-2D): plano que gira só em Y para a câmera, com os PNGs de frente/costas.
// Só há uma pose por lado: todas as animações são procedurais sobre o plano (squash/stretch, inclinação, deslize, fantasmas).
import * as THREE from 'three';
import { TINTA } from '../nucleo/cel';
import type { Ancora, AnimNome, Rig } from '../nucleo/contratos';
import type { VisualPersonagem } from '../../shared/tipos';
import { Animador, Cache, criarSombra, curvas, efeitosAnim, lerp, limitar, olharRaiz, TEMPO_QUEDA, yawMundo, type EfeitosAnim } from './comum';

// ---------- sprites (cache por URL) ----------
interface Sprite {
  tex: THREE.Texture;
  /** recorte em UV que contém a parte opaca + margem para o halo: u0, v0, u1, v1 */
  rect: THREE.Vector4;
  /** largura/altura do recorte, em pixels da imagem */
  proporcao: number;
  /** fração do recorte ocupada pela parte opaca, na vertical, e a margem de baixo */
  opacoV: number;
  margemV: number;
}

function medirAlfa(img: CanvasImageSource, w: number, h: number): { x0: number; y0: number; x1: number; y1: number } {
  const cheio = { x0: 0, y0: 0, x1: 1, y1: 1 };
  try {
    const ah = Math.min(256, h);
    const aw = Math.max(1, Math.round((w / h) * ah));
    const tela = document.createElement('canvas');
    tela.width = aw;
    tela.height = ah;
    const g = tela.getContext('2d', { willReadFrequently: true });
    if (!g) return cheio;
    g.drawImage(img, 0, 0, aw, ah);
    const d = g.getImageData(0, 0, aw, ah).data;
    let x0 = aw; let y0 = ah; let x1 = -1; let y1 = -1;
    for (let y = 0; y < ah; y++) {
      for (let x = 0; x < aw; x++) {
        if (d[(y * aw + x) * 4 + 3] > 48) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return cheio;
    return { x0: x0 / aw, y0: y0 / ah, x1: (x1 + 1) / aw, y1: (y1 + 1) / ah };
  } catch {
    return cheio; // canvas contaminado (imagem de outra origem): usa a imagem inteira
  }
}

const cacheSprites = new Cache<Sprite>((s) => s.tex.dispose());
const carregarSprite = (url: string): Promise<Sprite> => cacheSprites.pegar(url, async () => {
  const tex = await new THREE.TextureLoader().loadAsync(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.compartilhada = true;
  const img = tex.image as HTMLImageElement;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const b = medirAlfa(img, w, h);
  const margem = 0.02; // fração da altura da imagem, para o halo de tinta caber
  const mx = (margem * h) / w;
  const x0 = Math.max(0, b.x0 - mx); const x1 = Math.min(1, b.x1 + mx);
  const y0 = Math.max(0, b.y0 - margem); const y1 = Math.min(1, b.y1 + margem);
  return {
    tex,
    rect: new THREE.Vector4(x0, 1 - y1, x1, 1 - y0), // v cresce para cima (flipY)
    proporcao: ((x1 - x0) * w) / ((y1 - y0) * h),
    opacoV: (b.y1 - b.y0) / (y1 - y0),
    margemV: (y1 - b.y1) / (y1 - y0),
  };
});

// ---------- material ----------
const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMapa;
uniform vec4 uRect;
uniform vec2 uHalo;
uniform float uEspelho;
uniform vec3 uTinta;
uniform float uBranco;
uniform float uEscuro;
uniform vec3 uBrilho;
uniform vec3 uTingir;
uniform float uForca;
uniform float uFantasma;
uniform vec3 uCorFantasma;
uniform float uOpacidade;
varying vec2 vUv;
#include <common>
#include <lights_pars_begin>
void main() {
  vec2 uv = vUv;
  if ( uEspelho > 0.5 ) uv.x = 1.0 - uv.x;
  vec2 st = mix( uRect.xy, uRect.zw, uv );
  vec4 tx = texture2D( uMapa, st );
  // halo de tinta: maior alfa dos 8 vizinhos
  float viz = 0.0;
  viz = max( viz, texture2D( uMapa, st + vec2( uHalo.x, 0.0 ) ).a );
  viz = max( viz, texture2D( uMapa, st - vec2( uHalo.x, 0.0 ) ).a );
  viz = max( viz, texture2D( uMapa, st + vec2( 0.0, uHalo.y ) ).a );
  viz = max( viz, texture2D( uMapa, st - vec2( 0.0, uHalo.y ) ).a );
  viz = max( viz, texture2D( uMapa, st + uHalo * 0.7071 ).a );
  viz = max( viz, texture2D( uMapa, st - uHalo * 0.7071 ).a );
  viz = max( viz, texture2D( uMapa, st + vec2( uHalo.x, -uHalo.y ) * 0.7071 ).a );
  viz = max( viz, texture2D( uMapa, st + vec2( -uHalo.x, uHalo.y ) * 0.7071 ).a );
  // alphaTest: fora da arte e fora do halo não desenha
  if ( tx.a < 0.5 && viz < 0.5 ) discard;
  vec3 cor;
  if ( tx.a < 0.5 ) {
    cor = uTinta;
  } else {
    cor = tx.rgb;
    // luz em faixas (cel): normal falsa de cilindro, para o lado da luz clarear e o outro cair na sombra azulada
    float nx = ( vUv.x - 0.5 ) * 2.0;
    vec3 n = normalize( vec3( nx * 0.95, 0.3, 1.0 - 0.55 * abs( nx ) ) );
    float nl = 0.6;
    #if NUM_DIR_LIGHTS > 0
      nl = dot( n, directionalLights[ 0 ].direction );
    #endif
    float faixa = step( 0.02, nl ) * 0.55 + step( 0.5, nl ) * 0.45;
    cor *= mix( vec3( 0.6, 0.63, 0.88 ), vec3( 1.0 ), faixa );
    cor *= 1.0 + 0.1 * step( 0.5, nl );
  }
  cor = mix( cor, cor * vec3( 0.28, 0.3, 0.5 ), uEscuro );
  cor += uBrilho * ( 0.35 + 0.65 * smoothstep( 0.0, 0.6, 1.0 - vUv.y ) );
  cor = mix( cor, uTingir, uForca * 0.65 );
  cor = mix( cor, vec3( 1.0 ), uBranco );
  if ( uFantasma > 0.5 ) cor = uCorFantasma;
  gl_FragColor = vec4( cor, uOpacidade );
  #include <colorspace_fragment>
}`;

const GEO_PLANO = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
GEO_PLANO.userData.compartilhada = true;

function criarMaterial(fantasma: boolean, tema: THREE.Color): THREE.ShaderMaterial {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.lights,
    {
      uMapa: { value: null },
      uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uHalo: { value: new THREE.Vector2(0.004, 0.004) },
      uEspelho: { value: 0 },
      uTinta: { value: new THREE.Color(TINTA) },
      uBranco: { value: 0 },
      uEscuro: { value: 0 },
      uBrilho: { value: new THREE.Color(0, 0, 0) },
      uTingir: { value: new THREE.Color(0, 0, 0) },
      uForca: { value: 0 },
      uFantasma: { value: fantasma ? 1 : 0 },
      uCorFantasma: { value: tema.clone().lerp(new THREE.Color('#ffffff'), 0.35) },
      uOpacidade: { value: 1 },
    },
  ]);
  return new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, lights: true, side: THREE.DoubleSide,
    transparent: fantasma, depthWrite: !fantasma,
  });
}

// ---------- animação procedural do plano ----------
interface Quadro {
  /** deslocamento no referencial do personagem (m para 1,7 m): x = esquerda dele, y = cima, z = frente */
  x: number; y: number; z: number;
  /** inclinação (rad) na direção da frente dele e na direção da esquerda dele */
  inclina: number; inclinaLado: number;
  /** balanço absoluto (rad) */
  balanco: number;
  /** deitar (rad): 0 de pé, ~1,45 deitado */
  deita: number;
  sx: number; sy: number;
}
const trecho = (f: number, a: number, b: number) => limitar((f - a) / (b - a), 0, 1);
const { sai, estalo, suave, volta, entra } = curvas;

function amostrar(anim: AnimNome, t: number, f: number, variante: number, q: Quadro): void {
  q.x = 0; q.y = 0; q.z = 0; q.inclina = 0; q.inclinaLado = 0; q.balanco = 0; q.deita = 0; q.sx = 1; q.sy = 1;
  const estica = (k: number) => { q.sy = 1 + k; q.sx = 1 - k * 0.7; }; // k > 0 estica, k < 0 achata (conserva o volume a olho)
  switch (anim) {
    case 'parado':
      estica(0.018 * Math.sin(t * 2.2));
      break;
    case 'guarda':
      estica(-0.03 + 0.022 * Math.sin(t * 6.2));
      q.inclina = 0.05;
      break;
    case 'andar': {
      const p = t * 6.6;
      q.y = Math.abs(Math.sin(p)) * 0.045;
      q.balanco = 0.05 * Math.sin(p);
      q.inclina = 0.05;
      estica(0.02 * Math.cos(p * 2));
      break;
    }
    case 'correr': {
      const p = t * 11.5;
      q.y = Math.abs(Math.sin(p)) * 0.09;
      q.balanco = 0.06 * Math.sin(p);
      q.inclina = 0.2;
      estica(0.035 * Math.cos(p * 2));
      break;
    }
    case 'ataque': {
      // antecipação para trás → golpe com esticão → pose segurada → volta
      const a = sai(trecho(f, 0, 0.3));
      const g = estalo(trecho(f, 0.3, 0.4));
      const passa = sai(trecho(f, 0.4, 0.47)) * (1 - trecho(f, 0.47, 0.66));
      const v = suave(trecho(f, 0.66, 1));
      q.z = lerp(lerp(-0.16 * a, 0.5, g) + 0.07 * passa, 0, v);
      q.inclina = lerp(lerp(-0.2 * a, 0.3, g) + 0.05 * passa, 0, v);
      const k = lerp(lerp(0.07 * a, -0.1, g), 0, v);
      q.sy = 1 + k; q.sx = 1 - k * 1.6;
      if (variante % 2 === 1) q.y = 0.12 * Math.sin(Math.PI * trecho(f, 0.28, 0.5));
      break;
    }
    case 'investida': {
      const a = sai(trecho(f, 0, 0.2));
      const g = estalo(trecho(f, 0.2, 0.34));
      const v = suave(trecho(f, 0.62, 1));
      q.z = lerp(lerp(-0.16 * a, 0.95, g) + 0.12 * trecho(f, 0.34, 0.62), 0, v);
      q.inclina = lerp(lerp(-0.14 * a, 0.42, g), 0, v);
      const k = lerp(lerp(-0.1 * a, -0.08, g), 0, v);
      q.sy = 1 + k; q.sx = 1 - k * 1.8;
      q.y = 0.05 * Math.sin(Math.PI * trecho(f, 0.2, 0.62));
      break;
    }
    case 'atingido': {
      const g = estalo(trecho(f, 0, 0.16));
      const v = suave(trecho(f, 0.5, 1));
      q.z = lerp(-0.3 * g - 0.06 * trecho(f, 0.16, 0.5), 0, v);
      q.inclina = lerp(-0.3 * g, 0, v);
      q.x = f < 0.5 ? 0.035 * Math.sin(t * 70) : 0;
      estica(lerp(-0.06 * g, 0, v));
      break;
    }
    case 'aparar': {
      const g = estalo(trecho(f, 0, 0.14));
      const imp = estalo(trecho(f, 0.14, 0.26));
      const v = suave(trecho(f, 0.7, 1));
      q.z = lerp(-0.04 * g - 0.16 * imp * (1 - 0.6 * suave(trecho(f, 0.26, 0.7))), 0, v);
      q.inclina = lerp(0.1 * g - 0.18 * imp, 0, v);
      estica(lerp(-0.07 * g, 0, v));
      break;
    }
    case 'esquivar': {
      const lado = variante % 2 === 1 ? 1 : -1;
      const a = sai(trecho(f, 0, 0.12));
      const g = estalo(trecho(f, 0.12, 0.34));
      const v = suave(trecho(f, 0.68, 1));
      q.x = lerp(lado * 0.9 * g, 0, v);
      q.z = lerp(-0.15 * g, 0, v);
      q.inclinaLado = lerp(0.32 * lado * g, 0, v);
      const k = lerp(lerp(-0.1 * a, -0.06, g), 0, v);
      q.sy = 1 + k; q.sx = 1 - k * 2;
      break;
    }
    case 'conjurar': {
      const a = sai(trecho(f, 0, 0.24));
      const g = volta(trecho(f, 0.24, 0.4));
      const v = suave(trecho(f, 0.8, 1));
      q.y = lerp(0.12 * g, 0, v) + (f > 0.4 && f < 0.8 ? 0.012 * Math.sin(t * 9) : 0);
      estica(lerp(lerp(-0.09 * a, 0.07, g), 0, v));
      q.x = f > 0.4 && f < 0.8 ? 0.008 * Math.sin(t * 60) : 0;
      break;
    }
    case 'caido': {
      const k = Math.min(1, t / TEMPO_QUEDA);
      const cai = entra(trecho(k, 0.25, 0.8));
      q.deita = 1.45 * cai + 0.1 * Math.sin(Math.PI * trecho(k, 0.8, 1)) * -1;
      q.z = -0.3 * sai(trecho(k, 0, 0.4));
      q.inclina = -0.3 * sai(trecho(k, 0, 0.4)) * (1 - cai);
      q.y = 0.06 * Math.sin(Math.PI * trecho(k, 0.8, 1));
      break;
    }
    case 'erguer': {
      const v = suave(trecho(f, 0.1, 0.7));
      q.deita = 1.45 * (1 - v);
      q.z = -0.3 * (1 - suave(trecho(f, 0.3, 1)));
      estica(0.06 * Math.sin(Math.PI * trecho(f, 0.62, 1)));
      break;
    }
    case 'vitoria': {
      const a = sai(trecho(f, 0, 0.12));
      const sobe = estalo(trecho(f, 0.12, 0.26));
      const desce = entra(trecho(f, 0.26, 0.4));
      q.y = 0.4 * sobe * (1 - desce) + (f > 0.52 ? 0.035 * Math.abs(Math.sin(t * 7)) : 0);
      const pouso = Math.sin(Math.PI * trecho(f, 0.38, 0.54));
      estica(lerp(-0.1 * a, 0.1, sobe) * (1 - desce) - 0.1 * pouso + (f > 0.52 ? 0.03 : 0));
      break;
    }
  }
}

// ---------- o rig ----------
const _v = new THREE.Vector3();
const _c = new THREE.Vector3();

export async function criarBillboard(visual: VisualPersonagem): Promise<Rig> {
  if (!visual.sprites?.frente) throw new Error('billboard: visual sem sprites');
  const urlFrente = visual.sprites.frente;
  const urlCostas = visual.sprites.costas || urlFrente;
  const frente = await carregarSprite(urlFrente);
  let costas: Sprite;
  let chaveCostas = urlCostas;
  try {
    costas = await carregarSprite(urlCostas);
  } catch {
    costas = frente;
    chaveCostas = '';
  }

  const escala = visual.escala ?? 1;
  const altura = 1.7 * escala;
  const tema = new THREE.Color(visual.cor);
  const raiz = new THREE.Group();
  raiz.name = `rig:${visual.nome}`;
  const eixo = new THREE.Group();
  eixo.name = 'eixo';
  raiz.add(eixo);

  interface Camada { pivo: THREE.Group; malha: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> }
  const criarCamada = (fantasma: boolean): Camada => {
    const pivo = new THREE.Group();
    const malha = new THREE.Mesh(GEO_PLANO, criarMaterial(fantasma, tema));
    malha.userData.compartilhada = true;
    malha.frustumCulled = false;
    pivo.add(malha);
    eixo.add(pivo);
    return { pivo, malha };
  };
  const principal = criarCamada(false);
  const fantasmas = [criarCamada(true), criarCamada(true)];
  fantasmas.forEach((f, i) => { f.pivo.visible = false; f.malha.renderOrder = -1 - i; });
  const camadas = [principal, ...fantasmas];

  let largura = altura * 0.5;
  const usarSprite = (s: Sprite, espelho: boolean) => {
    // a parte opaca fica com `altura`; os pés (base opaca) na origem
    const alturaPlano = altura / s.opacoV;
    largura = alturaPlano * s.proporcao;
    for (const c of camadas) {
      c.malha.scale.set(largura, alturaPlano, 1);
      c.malha.position.y = -alturaPlano * s.margemV;
      const u = c.malha.material.uniforms;
      u.uMapa.value = s.tex;
      (u.uRect.value as THREE.Vector4).copy(s.rect);
      const esp = 0.011 * escala; // ~espessura do contorno em metros
      (u.uHalo.value as THREE.Vector2).set((esp / largura) * (s.rect.z - s.rect.x), (esp / alturaPlano) * (s.rect.w - s.rect.y));
      u.uEspelho.value = espelho ? 1 : 0;
    }
  };
  usarSprite(frente, false);

  const raioSombra = 0.3 * escala;
  const sombra = criarSombra(raioSombra);
  raiz.add(sombra);

  const anim = new Animador();
  const q: Quadro = { x: 0, y: 0, z: 0, inclina: 0, inclinaLado: 0, balanco: 0, deita: 0, sx: 1, sy: 1 };
  const qAnt: Quadro = { ...q };
  const qDe: Quadro = { ...q };
  let trocas = anim.trocas;
  const fx: EfeitosAnim = { branco: 0, brilho: 0, escuro: 0, rastro: 0 };
  let deFrente = true;
  let espelhado = false;
  let ladoTela = 1; // +1: virado para a direita da tela
  let ladoQueda = 1;
  let rastro = 0;
  const tinta = new THREE.Color();
  let forcaTinta = 0;
  let descartado = false;
  const CHAVES: (keyof Quadro)[] = ['x', 'y', 'z', 'inclina', 'inclinaLado', 'balanco', 'deita', 'sx', 'sy'];

  const rig: Rig = {
    raiz,
    altura,
    estilo: 'billboard',
    tocar(a, opts) {
      if (a === 'caido') ladoQueda = ladoTela;
      return anim.tocar(a, opts);
    },
    olharPara: (x, z) => olharRaiz(raiz, x, z),
    ancora(a: Ancora, alvo = new THREE.Vector3()) {
      const p = principal.pivo;
      const lado = ladoTela * (deFrente ? 1 : 0.6);
      switch (a) {
        case 'pe': return raiz.localToWorld(alvo.set(sombra.position.x, 0, sombra.position.z));
        case 'peito': alvo.set(0, altura * 0.62, 0.02); break;
        case 'cabeca': alvo.set(0, altura * 0.9, 0.02); break;
        case 'mao': alvo.set(lado * altura * 0.2, altura * 0.56, 0.03); break;
        case 'arma': alvo.set(lado * altura * 0.33, altura * 0.6, 0.03); break;
      }
      return p.localToWorld(alvo);
    },
    tingir(cor, forca = 1) {
      if (cor) { tinta.set(cor); forcaTinta = limitar(forca, 0, 1); } else forcaTinta = 0;
    },
    atualizar(dt, camera) {
      if (descartado) return;
      anim.avancar(dt);
      if (anim.trocas !== trocas) { trocas = anim.trocas; Object.assign(qDe, qAnt); }

      // ----- vira para a câmera (só em Y) e escolhe frente/costas + espelho -----
      const yaw = yawMundo(raiz);
      let rel = 0;
      if (camera) {
        raiz.getWorldPosition(_v);
        camera.getWorldPosition(_c);
        const paraCamera = Math.atan2(_c.x - _v.x, _c.z - _v.z);
        eixo.rotation.y = paraCamera - yaw;
        rel = Math.atan2(Math.sin(yaw - paraCamera), Math.cos(yaw - paraCamera));
        const abs = Math.abs(rel);
        // histerese para não ficar trocando na fronteira
        const novoFrente = deFrente ? abs < Math.PI / 2 + 0.14 : abs < Math.PI / 2 - 0.14;
        const s = Math.sin(rel); // > 0: virado para a direita da tela
        const novoEspelho = espelhado ? s > -0.16 : s > 0.16;
        if (Math.abs(s) > 0.16) ladoTela = s > 0 ? 1 : -1;
        if (novoFrente !== deFrente || novoEspelho !== espelhado) {
          deFrente = novoFrente;
          espelhado = novoEspelho;
          usarSprite(deFrente ? frente : costas, espelhado);
        }
      }

      // ----- animação procedural do plano -----
      amostrar(anim.anim, anim.t, anim.fase, anim.variante, q);
      const k = sai(anim.desdeTroca / 0.12);
      if (k < 1) for (const c of CHAVES) q[c] = lerp(qDe[c], q[c], k);
      Object.assign(qAnt, q);

      // deslocamento: do referencial do personagem para o do eixo (que olha para a câmera)
      const e = -eixo.rotation.y;
      const cs = Math.cos(e); const sn = Math.sin(e);
      const lx = q.x * escala; const lz = q.z * escala;
      const px = lx * cs + lz * sn;
      const pz = -lx * sn + lz * cs;
      // inclinação no plano da tela: para onde ele está virado (sen) e para a esquerda dele (cos)
      const sTela = Math.sin(rel); const cTela = Math.cos(rel);
      let giro = -q.inclina * (Math.abs(sTela) > 0.2 ? sTela : 0.2 * ladoTela) - q.inclinaLado * cTela + q.balanco;
      giro += q.deita * ladoQueda;
      const deitado = Math.min(1, Math.abs(q.deita) / 1.45);
      // frente/trás para a câmera não inclina no plano: vira squash/stretch
      const prof = q.inclina * (1 - Math.abs(sTela));
      const p = principal.pivo;
      p.position.set(px, q.y * escala + deitado * largura * 0.2, pz);
      p.rotation.z = giro;
      p.scale.set(q.sx * (1 + Math.abs(prof) * 0.25), q.sy * (1 - prof * 0.2), 1);

      // ----- efeitos: piscar branco, brilho, escurecer, tingir, fantasmas -----
      efeitosAnim(anim.anim, anim.fase, anim.t, fx);
      const u = principal.malha.material.uniforms;
      u.uBranco.value = fx.branco;
      u.uEscuro.value = fx.escuro;
      (u.uBrilho.value as THREE.Color).copy(tema).multiplyScalar(fx.brilho * 0.32);
      (u.uTingir.value as THREE.Color).copy(tinta);
      u.uForca.value = forcaTinta;

      rastro += ((fx.rastro > 0 ? 1 : 0) - rastro) * Math.min(1, dt * (fx.rastro > 0 ? 30 : 7));
      let alvoRastro: THREE.Object3D = p;
      fantasmas.forEach((f, i) => {
        const g = f.pivo;
        g.visible = rastro > 0.03;
        if (!g.visible) {
          g.position.copy(p.position); g.rotation.z = p.rotation.z; g.scale.copy(p.scale);
        } else {
          // cada fantasma persegue o anterior com atraso
          const a = Math.min(1, dt * 13);
          g.position.lerp(alvoRastro.position, a);
          g.rotation.z += (alvoRastro.rotation.z - g.rotation.z) * a;
          g.scale.lerp(alvoRastro.scale, a);
          g.position.z = alvoRastro.position.z - 0.012; // atrás do principal
        }
        f.malha.material.uniforms.uOpacidade.value = rastro * (i === 0 ? 0.5 : 0.28);
        alvoRastro = g;
      });

      // ----- sombra de mancha -----
      const alto = Math.max(0, q.y * escala);
      const ks = 1 / (1 + alto * 1.6);
      sombra.position.set(lx, 0.012, lz);
      const rs = raioSombra * (1 + deitado * 0.9) * ks;
      sombra.scale.set(rs, 1, rs * 0.62);
      sombra.material.opacity = 0.36 * ks;
    },
    descartar() {
      if (descartado) return;
      descartado = true;
      anim.encerrar();
      raiz.removeFromParent();
      for (const c of camadas) c.malha.material.dispose();
      sombra.material.dispose();
      cacheSprites.soltar(urlFrente);
      if (chaveCostas) cacheSprites.soltar(chaveCostas);
    },
  };
  rig.atualizar(0, null as unknown as THREE.Camera);
  return rig;
}
