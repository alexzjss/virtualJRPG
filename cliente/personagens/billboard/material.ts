// Material do billboard: contorno de tinta por halo de alfa (sempre #1c3038, sem rim vazando),
// sombra que segue a forma via campo de distância da borda (gerado por textura em carregar.ts),
// rim light fino na cor-tema DENTRO da silhueta no lado da luz, tingir/fantasma.
import * as THREE from 'three';
import { TINTA } from '../../nucleo/cel';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

// uSombra = campo de distância: 0 na borda/fora da silhueta → ~0,5 no fundo do corpo (em st do recorte)
const FRAG = /* glsl */ `
uniform sampler2D uMapa;
uniform sampler2D uSombra;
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
  if ( tx.a < 0.5 && viz < 0.5 ) discard;
  vec3 cor;
  if ( tx.a < 0.5 ) {
    cor = uTinta; // o contorno é SÓ tinta: nenhum efeito entra no halo
  } else {
    cor = tx.rgb;
    // franja: pixels de AA na borda puxam para a tinta (sem aureola branca nem tema vazando)
    cor = mix( uTinta, cor, smoothstep( 0.55, 0.9, tx.a ) );
    // lado da luz no espaço da tela (a direção da luz já vem em view space)
    float luzX = -0.7;
    #if NUM_DIR_LIGHTS > 0
      luzX = directionalLights[ 0 ].direction.x;
    #endif
    float df = texture2D( uSombra, st ).r; // 0 = borda
    // sombra que segue a forma: faixa dura junto à borda do lado escuro, fria azul/roxa
    float ladoEscuro = ( vUv.x - 0.5 ) * sign( luzX ) < 0.0 ? 1.0 : 0.0;
    float sombra = step( df, 0.30 ) * ladoEscuro;
    cor *= mix( vec3( 1.0 ), vec3( 0.52, 0.56, 0.86 ), sombra * 0.8 );
    // segundo degrau bem fino e mais fundo, só na beirada (dá o corte de 2 tons)
    cor *= mix( vec3( 1.0 ), vec3( 0.40, 0.43, 0.72 ), step( df, 0.10 ) * ladoEscuro );
    // rim light: faixa FINA dentro da silhueta no lado da luz, na cor-tema
    float rim = step( df, 0.12 ) * ( 1.0 - ladoEscuro );
    cor += uBrilho * rim * 1.4;
    // brilho de conjuração só dentro da silhueta (nunca no halo)
    cor += uBrilho * step( 0.02, df ) * ( 0.30 + 0.4 * smoothstep( 0.0, 0.6, 1.0 - vUv.y ) );
  }
  cor = mix( cor, cor * vec3( 0.28, 0.3, 0.5 ), uEscuro * step( 0.5, tx.a ) );
  cor = mix( cor, uTingir, uForca * 0.65 * step( 0.5, tx.a ) );
  cor = mix( cor, vec3( 1.0 ), uBranco * step( 0.5, tx.a ) );
  if ( uFantasma > 0.5 ) cor = uCorFantasma;
  gl_FragColor = vec4( cor, uOpacidade );
  #include <colorspace_fragment>
}`;

export const GEO_PLANO = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
GEO_PLANO.userData.compartilhada = true;

/** Uniformes do material do plano do corpo (para o rig escrever por fora). */
export interface MaterialSprite extends THREE.ShaderMaterial {
  uniforms: {
    uMapa: { value: THREE.Texture | null };
    uSombra: { value: THREE.Texture | null };
    uRect: { value: THREE.Vector4 };
    uHalo: { value: THREE.Vector2 };
    uEspelho: { value: number };
    uBranco: { value: number };
    uEscuro: { value: number };
    uBrilho: { value: THREE.Color };
    uTingir: { value: THREE.Color };
    uForca: { value: number };
    uOpacidade: { value: number };
  } & Record<string, { value: unknown }>;
}

// campo de distância vazio (silhueta toda lit) usado quando a textura não tem mapa de forma
let _sombraVazia: THREE.Texture | null = null;
export function sombraVazia(): THREE.Texture {
  if (!_sombraVazia) {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    c.getContext('2d')!.fillStyle = '#808080';
    c.getContext('2d')!.fillRect(0, 0, 4, 4);
    _sombraVazia = new THREE.CanvasTexture(c);
    _sombraVazia.userData.compartilhada = true;
  }
  return _sombraVazia;
}

export function criarMaterial(fantasma: boolean, tema: THREE.Color): MaterialSprite {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.lights,
    {
      uMapa: { value: null },
      uSombra: { value: null },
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
  const m = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, lights: true, side: THREE.DoubleSide,
    transparent: fantasma, depthWrite: !fantasma,
  }) as MaterialSprite;
  m.uniforms.uSombra.value = sombraVazia();
  return m;
}
