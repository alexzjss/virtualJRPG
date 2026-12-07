// Forma-assinatura de cada um dos 13 elementos (skill coreografia-combate), composta com as peças de `pecas.ts`.
import * as THREE from 'three';
import { CORES_ELEMENTO } from '../../nucleo/cel';
import type { Elemento } from '../../../shared/tipos';
import { corSombra } from './materiais';
import type { FormaParticula, Pecas } from './pecas';

export interface EstiloElemento {
  cor: string;
  cor2: string;
  /** kanji do selo/círculo e do cut-in quando a técnica não traz um */
  glifo: string;
  /** forma do projétil e das partículas */
  forma: FormaParticula;
  /** som do impacto: fx/el-<elemento> (skill audio-jogo) */
  som: string;
}

const def = (el: Elemento, glifo: string, forma: FormaParticula, _somAntigo: string, cor2?: string): EstiloElemento => ({
  cor: CORES_ELEMENTO[el],
  cor2: cor2 ?? corSombra(CORES_ELEMENTO[el]),
  glifo,
  forma,
  som: `fx/el-${el}`,
});

export const ESTILOS: Record<Elemento, EstiloElemento> = {
  fis: def('fis', '撃', 'lasca', 'fx/hit', '#8a7fb5'),
  aura: def('aura', '念', 'bolha', 'fx/pulso'),
  oculto: def('oculto', '呪', 'crescente', 'fx/sombra', '#2a1050'),
  frio: def('frio', '氷', 'cristal', 'fx/estalo', '#5a8fd8'),
  kagutsuchi: def('kagutsuchi', '火', 'gota', 'fx/golpe-fogo', '#b3122e'),
  susanoo: def('susanoo', '嵐', 'bolha', 'fx/golpe-agua', '#1a3fa8'),
  atlas: def('atlas', '岩', 'rocha', 'fx/pedra', '#6a4a3a'),
  indra: def('indra', '雷', 'raioReto', 'fx/golpe-raio', '#f08a1c'),
  fuhaku: def('fuhaku', '風', 'crescente', 'fx/rajada', '#1a8f8a'),
  amaterasu: def('amaterasu', '光', 'raioReto', 'fx/luz', '#f5b83a'),
  tsukuyomi: def('tsukuyomi', '月', 'crescente', 'fx/golpe-sombra', '#2a1a6a'),
  shukketsu: def('shukketsu', '血', 'espinho', 'fx/rasgo', '#6a0828'),
  hiruko: def('hiruko', '蛭', 'bolha', 'fx/bolhas', '#3a7a1a'),
};

export function estiloDe(el: Elemento | string): EstiloElemento {
  return ESTILOS[el as Elemento] ?? ESTILOS.fis;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ale = (a: number) => (Math.random() - 0.5) * 2 * a;

/**
 * Forma-assinatura do elemento num ponto (altura do peito do alvo). `e` escala o conjunto; `chao` é o ponto nos pés.
 * Poucos elementos grandes, cada elemento com uma silhueta diferente.
 */
export function assinatura(p: Pecas, el: Elemento, pos: THREE.Vector3, e = 1): void {
  const s = estiloDe(el);
  const chao = v(pos.x, 0.02, pos.z);
  switch (el) {
    case 'indra': // raio em zigue-zague com ramificação
      p.raio(v(pos.x + ale(1.2), pos.y + 5 * e, pos.z + ale(1.2)), chao, s.cor, { larg: 0.34 * e, ramos: 2, dur: 0.32 });
      p.raio(v(pos.x - 1.4 * e, pos.y + ale(0.4), pos.z + ale(0.6)), v(pos.x + 1.4 * e, pos.y + ale(0.4), pos.z + ale(0.6)), '#ffffff', { larg: 0.14 * e, dur: 0.2 });
      p.explosao(pos, s.cor, { tam: 1.1 * e, dentes: 7, prof: 0.6, dur: 0.22 });
      break;
    case 'fuhaku': // fitas e lâminas finas
      for (let i = 0; i < 3; i++) p.rastro(v(pos.x, pos.y + (i - 1) * 0.45 * e, pos.z), i === 1 ? '#ffffff' : s.cor, { tam: (1.1 + i * 0.25) * e, rotY: i * 2.1 + ale(0.5), incl: ale(0.7), larg: 0.22, dur: 0.3 + i * 0.05 });
      p.particulas(pos, s.cor, { n: 5, forma: 'crescente', vel: 5, velY: 0.6, tam: 0.5 * e, giro: 9, dur: 0.4 });
      break;
    case 'kagutsuchi': // gotas de fogo que sobem
      p.particulas(chao, s.cor, { n: 7, forma: 'gota', raio: 0.7 * e, velY: 3.4, vel: 0.5, grav: -1.5, tam: 0.75 * e, dur: 0.6, modo: 'encolhe', apontar: true });
      p.particulas(chao, '#ffd23a', { n: 4, forma: 'gota', raio: 0.35 * e, velY: 4.4, tam: 0.45 * e, dur: 0.45, apontar: true });
      p.explosao(pos, s.cor, { tam: 1.3 * e, dentes: 6, prof: 0.5, cor2: s.cor2 });
      break;
    case 'susanoo': // arcos de água e respingos
      p.rastro(pos, s.cor, { tam: 1.5 * e, rotY: ale(3), incl: 1.2, larg: 0.7, dur: 0.36 });
      p.rastro(pos, '#bfe6ff', { tam: 1.1 * e, rotY: ale(3), incl: -1.0, larg: 0.5, dur: 0.3 });
      p.particulas(pos, s.cor, { n: 8, forma: 'bolha', vel: 3.2, velY: 4, grav: 13, tam: 0.26 * e, dur: 0.6 });
      p.anel(chao, '#bfe6ff', { raio: 1.8 * e, dur: 0.4 });
      break;
    case 'atlas': // pilares de rocha e lascas
      p.particulas(chao, s.cor, { n: 4, forma: 'rocha', raio: 0.9 * e, tam: 1.5 * e, dur: 0.7, modo: 'brota' });
      p.particulas(pos, s.cor2, { n: 7, forma: 'lasca', vel: 4, velY: 4.5, grav: 14, tam: 0.34 * e, giro: 10, dur: 0.7 });
      p.anel(chao, s.cor, { raio: 2 * e, dur: 0.35, espessura: 0.4 });
      break;
    case 'amaterasu': // raios retos e anéis
      p.particulas(pos, '#ffffff', { n: 9, forma: 'raioReto', vel: 5, velY: 1.2, raio: 0.3, tam: 1.3 * e, dur: 0.34, apontar: true });
      p.anel(pos, s.cor, { raio: 1.5 * e, vertical: true, dur: 0.35, espessura: 0.22 });
      p.anel(pos, s.cor2, { raio: 2.3 * e, vertical: true, dur: 0.5, espessura: 0.12 });
      break;
    case 'tsukuyomi': // crescentes e véu de sombra
      p.pilar(chao, '#1a1040', { raio: 0.95 * e, alt: 2.6 * e, dur: 0.6, cor2: s.cor, dentes: 4 });
      p.particulas(pos, s.cor, { n: 2, forma: 'crescente', raio: 0.1, tam: 2.0 * e, giro: 7, dur: 0.5, modo: 'estoura' });
      p.rastro(pos, '#e6dcff', { tam: 1.5 * e, rotY: ale(3), incl: 0.9, larg: 0.35, dur: 0.3 });
      break;
    case 'shukketsu': // fios e espinhos
      p.particulas(chao, s.cor, { n: 6, forma: 'espinho', raio: 0.8 * e, tam: 1.7 * e, dur: 0.6, modo: 'brota' });
      for (let i = 0; i < 4; i++) p.feixe(pos, v(pos.x + ale(2.2) * e, pos.y + ale(1.6) * e + 0.6, pos.z + ale(2.2) * e), i % 2 ? s.cor : s.cor2, { larg: 0.07, dur: 0.4 });
      break;
    case 'hiruko': // bolhas e tentáculos
      p.particulas(pos, s.cor, { n: 6, forma: 'bolha', raio: 0.8 * e, velY: 1, tam: 0.6 * e, dur: 0.5, modo: 'estoura' });
      p.particulas(chao, s.cor2, { n: 4, forma: 'espinho', raio: 0.7 * e, tam: 2.2 * e, dur: 0.65, modo: 'brota' });
      p.particulas(pos, '#d8ff6a', { n: 3, forma: 'bolha', raio: 0.4 * e, velY: 2, tam: 0.3 * e, dur: 0.4, modo: 'estoura' });
      break;
    case 'aura': { // chama fluida envolvendo o corpo
      const fixo = chao.clone();
      p.aura(() => fixo, s.cor, { raio: 0.75 * e, alt: 2.6 * e, dur: 0.55 });
      p.anel(chao, '#ffffff', { raio: 1.6 * e, dur: 0.35 });
      break;
    }
    case 'oculto': // círculo de giz e glifos
      p.circulo(chao, '#e9dcff', { raio: 1.5 * e, dur: 0.7, glifo: s.glifo });
      for (let i = 0; i < 3; i++) p.selo(v(pos.x + ale(0.9) * e, pos.y + ale(0.5), pos.z + ale(0.9) * e), s.cor, ['呪', '禁', '縛'][i], { tam: 0.6 * e, dur: 0.6, sobe: 0.8 });
      break;
    case 'frio': // cristais
      p.particulas(chao, s.cor, { n: 6, forma: 'cristal', raio: 0.75 * e, tam: 0.95 * e, dur: 0.75, modo: 'brota' });
      p.particulas(pos, '#ffffff', { n: 6, forma: 'lasca', vel: 3.5, velY: 2.5, grav: 9, tam: 0.22 * e, giro: 8, dur: 0.5 });
      break;
    default: // fis: estrela de impacto, lascas e poeira
      p.explosao(pos, '#ffffff', { tam: 1.0 * e, dentes: 8, prof: 0.55, cor2: s.cor, dur: 0.22 });
      p.particulas(pos, s.cor, { n: 5, forma: 'lasca', vel: 4.5, velY: 2.5, grav: 10, tam: 0.2 * e, giro: 12, dur: 0.4 });
      p.anel(chao, s.cor, { raio: 1.2 * e, dur: 0.3 });
  }
}
