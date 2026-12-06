// Materiais cel compartilhados (convenções: .devin/skills/cel-anime-3d).
// Sombra em faixas duras via gradientMap NearestFilter; contorno em casca invertida na cor-tinta.
import * as THREE from 'three';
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

/** Tinta dos contornos (azul-tinta escuro, nunca preto puro). */
export const TINTA = '#1c3038';

/** Mapa de gradiente em faixas duras para MeshToonMaterial (tons de cinza, sem faixa preta). */
export function gradienteCel(faixas = 3): THREE.DataTexture {
  const dados = new Uint8Array(faixas * 4);
  for (let i = 0; i < faixas; i++) {
    const v = Math.round(((i + 1) / faixas) * 255);
    dados.set([v, v, v, 255], i * 4);
  }
  const tex = new THREE.DataTexture(dados, faixas, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export function materialCel(
  cor: string,
  opts?: { emissivo?: string; transparente?: boolean; lados?: THREE.Side },
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color: cor,
    gradientMap: gradienteCel(),
    emissive: opts?.emissivo ?? '#000000',
    transparent: opts?.transparente ?? false,
    side: opts?.lados ?? THREE.FrontSide,
  });
}

/**
 * Contorno em casca invertida: filha da malha, BackSide, expandida pela normal no shader.
 * Para espessura constante em pixels (~2 px), o agente de personagens refina com o tamanho da tela.
 */
export function contorno(malha: THREE.Mesh, espessura = 0.02, cor = TINTA): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ color: cor, side: THREE.BackSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n\ttransformed += normalize(objectNormal) * ${espessura.toFixed(4)};`,
    );
  };
  const casca = new THREE.Mesh(malha.geometry, material);
  casca.name = 'contorno';
  casca.raycast = () => {};
  malha.add(casca);
  return casca;
}
