// Materiais do diorama: cel com cor por vértice, contorno de espessura constante na tela e recorte pontilhado
// (dither) do que fica entre a câmera e o jogador. Um kit por cena: tudo é liberado em `descartar()`.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TINTA, materialCel } from '../nucleo/cel';

export interface UniformesMundo {
  /** ponto do jogador (peito) para o recorte de oclusão */
  uOclAlvo: { value: THREE.Vector3 };
  uOclRaio: { value: number };
  /** mapa de células andáveis (R=1 andável) e tamanho da grade, para as paredes revelarem o chão que tapam */
  uMapa: { value: THREE.Texture | null };
  uMapaTam: { value: THREE.Vector2 };
  /** 2·tan(fov/2)/alturaTela: metros por pixel a 1 m de distância (contorno com ~2 px) */
  uPxMetro: { value: number };
  uTempo: { value: number };
  /** tinta da luz ambiente para os shaders próprios (água, capim) */
  uLuz: { value: THREE.Color };
  /** força do reflexo da lua na água (0 = sem lua: dia e interiores) */
  uLua: { value: number };
}

const BAYER = /* glsl */ `
float oclBayer2(vec2 a) { a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float oclBayer4(vec2 a) { return oclBayer2(.5 * a) * .25 + oclBayer2(a); }
float oclBayer8(vec2 a) { return oclBayer4(.5 * a) * .25 + oclBayer2(a); }
`;

/** Injeta o recorte pontilhado num material embutido do three. `parede` > 0 liga também a revelação do chão tapado
 *  (1 = recorte total com borda pontilhada). */
export function aplicarOclusao(mat: THREE.Material, u: UniformesMundo, parede: number, extraVertex = ''): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOclAlvo = u.uOclAlvo;
    shader.uniforms.uOclRaio = u.uOclRaio;
    shader.uniforms.uMapa = u.uMapa;
    shader.uniforms.uMapaTam = u.uMapaTam;
    shader.uniforms.uPxMetro = u.uPxMetro;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOclPos;\nuniform float uPxMetro;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 oclP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          oclP = instanceMatrix * oclP;
        #endif
        vOclPos = (modelMatrix * oclP).xyz;
        ${extraVertex}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vOclPos;
        uniform vec3 uOclAlvo;
        uniform float uOclRaio;
        uniform sampler2D uMapa;
        uniform vec2 uMapaTam;
        ${BAYER}`,
      )
      .replace(
        'void main() {',
        `void main() {
        {
          float oclF = 0.0;
          vec3 oclEixo = uOclAlvo - cameraPosition;
          float oclComp = length(oclEixo);
          oclEixo /= oclComp;
          vec3 oclRel = vOclPos - cameraPosition;
          float oclT = dot(oclRel, oclEixo);
          float oclLado = length(oclRel - oclEixo * oclT);
          if (uOclRaio > 0.0) {
            oclF = smoothstep(uOclRaio, uOclRaio * 0.5, oclLado) * smoothstep(oclComp - 0.7, oclComp - 1.6, oclT);
          }
          ${parede > 0 ? `
          if (vOclPos.y > 0.35 && cameraPosition.y > vOclPos.y + 0.5) {
            float k = cameraPosition.y / (cameraPosition.y - vOclPos.y);
            vec3 chao = cameraPosition + oclRel * k;
            float anda = texture2D(uMapa, chao.xz / uMapaTam).r;
            oclF = max(oclF, smoothstep(0.35, 0.75, anda) * ${parede.toFixed(2)} * smoothstep(0.35, 0.7, vOclPos.y));
          }` : ''}
          if (oclF * 1.02 > oclBayer8(gl_FragCoord.xy) + 0.03) discard;
        }`,
      );
  };
  mat.customProgramCacheKey = () => `mundo-ocl-${parede}-${extraVertex.length}`;
}

const EXPANDE_CONTORNO = /* glsl */ `
  {
    vec3 ctnN = normal;
    #ifdef USE_INSTANCING
      ctnN = mat3(instanceMatrix) * ctnN;
    #endif
    ctnN = normalize(normalMatrix * ctnN);
    mvPosition.xyz += ctnN * (2.0 * uPxMetro * max(1.0, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }`;

export interface KitMateriais {
  u: UniformesMundo;
  /** cel com cor por vértice, para objetos (recorte só em volta do jogador) */
  cel: THREE.MeshToonMaterial;
  /** cel com cor por vértice, para paredes e rochas (revela o chão que taparia) */
  parede: THREE.MeshToonMaterial;
  /** árvores e pedras de enfeite sobre as paredes: somem por inteiro onde tapariam chão andável */
  celEnfeite: THREE.MeshToonMaterial;
  contornoEnfeite: THREE.MeshBasicMaterial;
  /** chão: cel com cor por vértice, sem recorte */
  chao: THREE.MeshToonMaterial;
  /** contorno em casca invertida (~2 px na tela) */
  contorno: THREE.MeshBasicMaterial;
  /** emissivo chapado em HDR (acende o bloom); cor por vértice */
  emissivo: THREE.MeshBasicMaterial;
  /** geometria de contorno (normais suavizadas) de uma geometria facetada; em cache */
  geoContorno(geo: THREE.BufferGeometry): THREE.BufferGeometry;
  descartar(): void;
}

/** rng determinístico pequeno para as texturas pintadas */
export function rngPintura(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Textura de pinceladas (quase branca, multiplica a cor): manchas largas de guache claras e frias, que se repetem sem emenda. */
export function texturaPinceladas(): THREE.CanvasTexture {
  const T = 512;
  const c = document.createElement('canvas');
  c.width = c.height = T;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e4e4e4';
  g.fillRect(0, 0, T, T);
  const rng = rngPintura(77);
  for (let i = 0; i < 150; i++) {
    const x = rng() * T;
    const y = rng() * T;
    const l = 40 + rng() * 110;
    const a = 7 + rng() * 16;
    const rot = (rng() - 0.5) * 0.9;
    const claro = rng() < 0.5;
    g.fillStyle = claro ? `rgba(255,255,255,${0.2 + rng() * 0.25})` : `rgba(96,104,170,${0.1 + rng() * 0.14})`;
    for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) {
      g.save();
      g.translate(x + ox, y + oy);
      g.rotate(rot);
      g.beginPath();
      // pincelada: gorda no começo, afinando, com a borda de cima irregular
      g.moveTo(-l / 2, 0);
      g.quadraticCurveTo(-l / 4, -a, l / 6, -a * 0.7);
      g.lineTo(l / 2, -a * 0.1);
      g.quadraticCurveTo(l / 5, a * 0.8, -l / 3, a * 0.6);
      g.closePath();
      g.fill();
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function criarMateriais(): KitMateriais {
  const u: UniformesMundo = {
    uOclAlvo: { value: new THREE.Vector3() },
    uOclRaio: { value: 1.25 },
    uMapa: { value: null },
    uMapaTam: { value: new THREE.Vector2(1, 1) },
    uPxMetro: { value: 0.0006 },
    uTempo: { value: 0 },
    uLuz: { value: new THREE.Color('#ffffff') },
    uLua: { value: 0 },
  };
  const base = () => {
    const m = materialCel('#ffffff');
    m.vertexColors = true;
    return m;
  };
  const cel = base();
  aplicarOclusao(cel, u, 0);
  const parede = base();
  aplicarOclusao(parede, u, 1);
  const celEnfeite = base();
  aplicarOclusao(celEnfeite, u, 1);
  const contornoEnfeite = new THREE.MeshBasicMaterial({ color: TINTA, side: THREE.BackSide });
  aplicarOclusao(contornoEnfeite, u, 1, EXPANDE_CONTORNO);
  // chão e paredes levam a textura de pinceladas (uv em metros de mundo): superfícies pintadas, não ladrilhos
  const pinceladas = texturaPinceladas();
  parede.map = pinceladas;
  const chao = base();
  chao.map = pinceladas;
  const contorno = new THREE.MeshBasicMaterial({ color: TINTA, side: THREE.BackSide });
  aplicarOclusao(contorno, u, 0, EXPANDE_CONTORNO);
  const emissivo = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  emissivo.color.setScalar(2.2);
  aplicarOclusao(emissivo, u, 0);

  const suaves = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  return {
    u, cel, parede, celEnfeite, contornoEnfeite, chao, contorno, emissivo,
    geoContorno(geo) {
      let s = suaves.get(geo);
      if (!s) {
        const so = new THREE.BufferGeometry();
        so.setAttribute('position', geo.getAttribute('position').clone());
        s = mergeVertices(so, 1e-3);
        s.computeVertexNormals();
        so.dispose();
        suaves.set(geo, s);
      }
      return s;
    },
    descartar() {
      for (const m of [cel, parede, celEnfeite, contornoEnfeite, chao, contorno, emissivo]) {
        (m as THREE.MeshToonMaterial).gradientMap?.dispose();
        m.dispose();
      }
      pinceladas.dispose();
      for (const g of suaves.values()) g.dispose();
      suaves.clear();
      u.uMapa.value?.dispose();
    },
  };
}

/** Pedaços de GLSL de névoa + espaço de cor para os ShaderMaterial próprios (água, capim, portal). */
export const NEVOA = {
  parsV: '#include <fog_pars_vertex>',
  v: '#include <fog_vertex>',
  parsF: '#include <common>\n#include <fog_pars_fragment>',
  f: '#include <fog_fragment>\n#include <colorspace_fragment>',
};
