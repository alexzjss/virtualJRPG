// Materiais cel compartilhados (convenções: .devin/skills/cel-anime-3d).
// Sombra em 2 tons de corte duro, tingida de frio (gradientMap NearestFilter); contorno em casca invertida na cor-tinta,
// com espessura constante em pixels.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Elemento } from '../../shared/tipos';

/** Cor fixa de cada elemento (paleta do skill cel-anime-3d). */
export const CORES_ELEMENTO: Record<Elemento, string> = {
  kagutsuchi: '#ff5a2a',
  susanoo: '#2a8cff',
  atlas: '#c9a04a',
  indra: '#f5c518',
  fuhaku: '#3ddc97',
  amaterasu: '#fff2b0',
  tsukuyomi: '#7a5cff',
  shukketsu: '#d1123f',
  hiruko: '#8fd400',
  aura: '#7fe3ff',
  oculto: '#9b2fd6',
  frio: '#bfe9ff',
  fis: '#e8e2d0',
};

/** Tinta dos contornos: azul-noite quase preto (lê sobre fundo noturno; a separação vem do filete de luz do personagem). */
export const TINTA = '#0b0d12';

/** Tom da sombra (linear) que multiplica a cor-base: azul-arroxeado, nunca cinza. */
export const SOMBRA_FRIA: [number, number, number] = [0.4, 0.44, 0.72];

const gradientes = new Map<number, THREE.DataTexture>();
/**
 * Mapa de gradiente para MeshToonMaterial. Padrão: 2 tons com corte duro (sombra fria + luz).
 * Com 3 faixas entra uma sombra funda antes da sombra. A textura é compartilhada (cache por nº de faixas).
 */
export function gradienteCel(faixas = 2): THREE.DataTexture {
  const pronto = gradientes.get(faixas);
  if (pronto) return pronto;
  const n = Math.max(2, faixas);
  const dados = new Uint8Array(n * 4);
  const [r, g, b] = SOMBRA_FRIA;
  for (let i = 0; i < n; i++) {
    // última faixa = luz cheia; as anteriores escurecem a partir da sombra fria
    const k = i === n - 1 ? -1 : 1 - 0.3 * (n - 2 - i);
    const cor = k < 0 ? [1, 1, 1] : [r * k, g * k, b * k];
    dados.set([Math.round(cor[0] * 255), Math.round(cor[1] * 255), Math.round(cor[2] * 255), 255], i * 4);
  }
  const tex = new THREE.DataTexture(dados, n, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  tex.userData.compartilhada = true;
  gradientes.set(faixas, tex);
  return tex;
}

let gradRosto: THREE.DataTexture | null = null;
/** Gradiente de rosto: a sombra só entra bem de costas para a luz (rosto de anime quase não tem sombra própria). */
export function gradienteRosto(): THREE.DataTexture {
  if (!gradRosto) {
    const [r, g, b] = SOMBRA_FRIA;
    const s = [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255), 255];
    const l = [255, 255, 255, 255];
    gradRosto = new THREE.DataTexture(new Uint8Array([...s, ...l, ...l, ...l, ...l]), 5, 1, THREE.RGBAFormat);
    gradRosto.magFilter = THREE.NearestFilter;
    gradRosto.minFilter = THREE.NearestFilter;
    gradRosto.needsUpdate = true;
    gradRosto.userData.compartilhada = true;
  }
  return gradRosto;
}

export function materialCel(
  cor: string,
  opts?: { emissivo?: string; transparente?: boolean; lados?: THREE.Side; mapa?: THREE.Texture },
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color: cor,
    map: opts?.mapa ?? null,
    gradientMap: gradienteCel(),
    emissive: opts?.emissivo ?? '#000000',
    transparent: opts?.transparente ?? false,
    side: opts?.lados ?? THREE.FrontSide,
  });
}

/**
 * GLSL do contorno com espessura constante na tela: depois de `#include <project_vertex>`, empurra o vértice
 * pela normal projetada, em pixels de uma tela de 900 linhas (escala junto com a resolução).
 * Limitado em metros para o traço não engolir personagens muito distantes.
 */
export const GLSL_CONTORNO_PX = (px: number, limiteM = 0.03) => /* glsl */ `
  {
    vec3 ctnN = normal;
    #ifdef USE_INSTANCING
      ctnN = mat3(instanceMatrix) * ctnN;
    #endif
    ctnN = normalize(normalMatrix * ctnN);
    vec2 ctnD = ctnN.xy;
    float ctnL = length(ctnD);
    ctnD = ctnL > 1e-4 ? ctnD / ctnL * smoothstep(0.0, 0.3, ctnL) : vec2(0.0);
    float ctnE = min(${(px * 2 / 900).toFixed(6)}, ${limiteM.toFixed(4)} * projectionMatrix[1][1] / max(gl_Position.w, 1e-3));
    float ctnAspecto = projectionMatrix[1][1] / projectionMatrix[0][0];
    gl_Position.xy += ctnD * vec2(ctnE / ctnAspecto, ctnE) * gl_Position.w;
  }`;

const matsContorno = new Map<string, THREE.MeshBasicMaterial>();
/** Material de contorno (casca invertida, espessura em pixels). Compartilhado por espessura e cor: não descarte. */
export function materialContorno(px = 2.2, cor = TINTA): THREE.MeshBasicMaterial {
  const chave = `${px.toFixed(2)}|${cor}`;
  let material = matsContorno.get(chave);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color: cor, side: THREE.BackSide });
    material.userData.compartilhada = true;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${GLSL_CONTORNO_PX(px)}`);
    };
    material.customProgramCacheKey = () => `contorno-px-${px.toFixed(2)}`;
    matsContorno.set(chave, material);
  }
  return material;
}

const suaves = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Cópia da geometria com normais suavizadas (vértices soldados): a casca do contorno não abre nas quinas. */
export function geoContornoSuave(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  let s = suaves.get(geo);
  if (!s) {
    const so = new THREE.BufferGeometry();
    so.setAttribute('position', geo.getAttribute('position').clone());
    if (geo.index) so.setIndex(geo.index.clone());
    s = mergeVertices(so, 1e-4);
    s.computeVertexNormals();
    so.dispose();
    suaves.set(geo, s);
    geo.addEventListener('dispose', () => { s!.dispose(); suaves.delete(geo); });
  }
  return s;
}

/**
 * Contorno em casca invertida: filha da malha, BackSide, com espessura constante na tela (`px` numa tela de 900 linhas).
 * Mais grosso na silhueta (2 a 2,6 px) e fino em detalhes internos (1,2 a 1,6 px).
 */
export function contorno(malha: THREE.Mesh, px = 2.2, cor = TINTA): THREE.Mesh {
  // compatibilidade: valores pequenos eram metros (0,02 m ≈ 2,6 px)
  const esp = px < 0.2 ? Math.min(2.6, Math.max(1.1, px * 210)) : px;
  const casca = new THREE.Mesh(geoContornoSuave(malha.geometry), materialContorno(esp, cor));
  casca.name = 'contorno';
  casca.raycast = () => {};
  casca.userData.compartilhada = true;
  malha.add(casca);
  return casca;
}
