// Efeitos por família de animação × elemento: três momentos de cada golpe (preparo, trajeto, impacto).
// A coreografia (movimento dos Rigs e câmera) fica em ../coreografia.ts; aqui só as peças de efeito.
import * as THREE from 'three';
import type { Elemento, FamiliaAnim } from '../../../shared/tipos';
import { assinatura, estiloDe } from './elementos';
import type { Pecas } from './pecas';

export interface PontoAlvo {
  peito: THREE.Vector3;
  chao: THREE.Vector3;
  escala: number;
}
export interface DadosGolpe {
  el: Elemento;
  /** mão/arma do ator */
  mao: THREE.Vector3;
  chaoAtor: THREE.Vector3;
  /** de onde o ator partiu (casa) — para rastros de investida */
  origem: THREE.Vector3;
  escalaAtor: number;
  alvos: PontoAlvo[];
  /** índice da batida (alterna inclinações) */
  i: number;
  /** yaw do ator para o alvo */
  rotY: number;
}

const acima = (p: THREE.Vector3, dy: number) => new THREE.Vector3(p.x, p.y + dy, p.z);
const centro = (alvos: PontoAlvo[]) => {
  const c = new THREE.Vector3();
  for (const a of alvos) c.add(a.chao);
  return alvos.length ? c.multiplyScalar(1 / alvos.length) : c;
};

/** começo da antecipação; `dur` = tempo até o impacto */
export function fxPreparo(p: Pecas, fam: FamiliaAnim, g: DadosGolpe, dur: number): void {
  const s = estiloDe(g.el);
  const e = g.escalaAtor;
  switch (fam) {
    case 'corte': case 'soco': case 'chute': case 'agarrao': case 'investida':
      p.anel(g.chaoAtor, s.cor, { raio: 1.1 * e, dur: 0.3 });
      break;
    case 'tiro':
      p.anel(g.mao, '#ffffff', { raio: 0.35, vertical: true, dur: Math.min(0.4, dur), espessura: 0.5 });
      break;
    case 'projetil': case 'rajada': case 'raio': case 'onda':
      p.anel(g.mao, s.cor, { raio: 0.7 * e, vertical: true, dur: Math.min(0.45, dur), espessura: 0.4 });
      p.particulas(g.mao, s.cor, { n: 4, forma: s.forma, raio: 0.5, tam: 0.22 * e, giro: 8, dur: Math.min(0.5, dur) });
      break;
    case 'area':
      for (const a of g.alvos) p.circulo(a.chao, s.cor, { raio: 1.5 * a.escala, dur: dur + 0.35, glifo: s.glifo });
      p.anel(g.chaoAtor, s.cor, { raio: 1.4 * e, dur: 0.4 });
      break;
    case 'selo':
      for (const a of g.alvos) p.circulo(a.chao, s.cor, { raio: 1.1 * a.escala, dur: dur + 0.3, glifo: s.glifo });
      break;
    case 'ritual':
      p.circulo(g.chaoAtor, s.cor, { raio: 1.9 * e, dur: dur + 0.5, glifo: s.glifo });
      for (let i = 0; i < 3; i++) p.selo(new THREE.Vector3(g.chaoAtor.x + Math.cos(i * 2.1) * 1.3, 1.1 + i * 0.3, g.chaoAtor.z + Math.sin(i * 2.1) * 1.3), s.cor, s.glifo, { tam: 0.5, dur: dur + 0.2, sobe: 0.6 });
      break;
    case 'buff': case 'cura': case 'forma': {
      const pe = g.chaoAtor.clone();
      p.circulo(pe, s.cor, { raio: 1.2 * e, dur: dur + 0.3, glifo: s.glifo });
      p.aura(() => pe, s.cor, { raio: 0.6 * e, alt: 1.8 * e, dur: dur + 0.2 });
      break;
    }
    case 'dominio': {
      const pe = g.chaoAtor.clone();
      p.circulo(pe, s.cor, { raio: 3.2, dur: dur + 0.8, glifo: s.glifo });
      p.aura(() => pe, s.cor, { raio: 0.9 * e, alt: 3.2 * e, dur: dur + 0.4 });
      break;
    }
    case 'invocacao': {
      const lado = new THREE.Vector3(g.chaoAtor.x, 0, g.chaoAtor.z + 1.4);
      p.circulo(lado, s.cor, { raio: 1.2, dur: dur + 0.2, glifo: s.glifo });
      p.pilar(lado, s.cor, { raio: 0.5, alt: 3, dur: Math.max(0.3, dur) });
      break;
    }
  }
}

/** lançamento: `dur` segundos antes do impacto */
export function fxTrajeto(p: Pecas, fam: FamiliaAnim, g: DadosGolpe, dur: number): void {
  const s = estiloDe(g.el);
  switch (fam) {
    case 'projetil':
      for (const a of g.alvos) p.projetil(g.mao, a.peito, s.cor, { dur, forma: s.forma, tam: 0.38 * g.escalaAtor, arco: 0.35, giro: 10 });
      break;
    case 'rajada':
      for (const a of g.alvos) {
        for (let i = 0; i < 3; i++) {
          const de = new THREE.Vector3(g.mao.x, g.mao.y + (i - 1) * 0.35, g.mao.z + (i - 1) * 0.5);
          p.projetil(de, acima(a.peito, (i - 1) * 0.25), i === 1 ? '#ffffff' : s.cor, { dur: dur * (0.8 + i * 0.1), forma: s.forma, tam: 0.2, arco: 0.2 + i * 0.3, giro: 12 });
        }
      }
      break;
    case 'onda':
      for (const a of g.alvos) p.projetil(new THREE.Vector3(g.chaoAtor.x, 0.7, g.chaoAtor.z), new THREE.Vector3(a.chao.x, 0.7, a.chao.z), s.cor, { dur, forma: 'crescente', tam: 0.9 * g.escalaAtor, giro: 0 });
      p.anel(g.chaoAtor, s.cor, { raio: 2, dur: 0.3 });
      break;
    case 'invocacao':
      for (const a of g.alvos) p.projetil(new THREE.Vector3(g.chaoAtor.x, 1.6, g.chaoAtor.z + 1.4), a.peito, s.cor, { dur, forma: 'cristal', tam: 0.7, arco: 1.3 });
      break;
    case 'tiro':
      p.explosao(g.mao, '#ffffff', { tam: 0.5, dentes: 6, prof: 0.7, dur: 0.1, cor2: s.cor });
      break;
    case 'investida':
      p.anel(g.chaoAtor, '#ffffff', { raio: 1.6, dur: 0.25 });
      break;
  }
}

/** instante T do golpe */
export function fxImpacto(p: Pecas, fam: FamiliaAnim, g: DadosGolpe): void {
  const s = estiloDe(g.el);
  const sinal = g.i % 2 ? -1 : 1;
  for (const a of g.alvos) {
    const e = a.escala;
    switch (fam) {
      case 'corte':
        p.rastro(a.peito, s.cor, { tam: 1.5 * e, rotY: g.rotY, incl: sinal * (0.6 + (g.i % 3) * 0.25), dur: 0.26 });
        p.rastro(a.peito, '#ffffff', { tam: 1.2 * e, rotY: g.rotY, incl: sinal * (0.6 + (g.i % 3) * 0.25), larg: 0.2, dur: 0.2 });
        assinatura(p, g.el, a.peito, 0.75 * e);
        break;
      case 'soco':
        p.explosao(a.peito, '#ffffff', { tam: 1.2 * e, dentes: 8, prof: 0.55, cor2: s.cor, dur: 0.24 });
        p.anel(a.peito, s.cor, { raio: 1.5 * e, vertical: true, dur: 0.3 });
        assinatura(p, g.el, a.peito, 0.7 * e);
        break;
      case 'chute':
        p.rastro(acima(a.peito, -0.2), s.cor, { tam: 1.6 * e, rotY: g.rotY, incl: sinal * 1.25, larg: 0.65, dur: 0.26 });
        p.explosao(a.peito, s.cor, { tam: 1.1 * e, dentes: 7 });
        assinatura(p, g.el, a.peito, 0.7 * e);
        break;
      case 'agarrao':
        p.anel(a.chao, s.cor, { raio: 2.6 * e, dur: 0.4, espessura: 0.4 });
        p.explosao(acima(a.chao, 0.5), '#ffffff', { tam: 1.5 * e, dentes: 10, cor2: s.cor });
        p.particulas(a.chao, s.cor2, { n: 8, forma: 'lasca', vel: 4, velY: 5, grav: 14, tam: 0.3 * e, giro: 10, dur: 0.7 });
        assinatura(p, g.el, a.peito, 0.8 * e);
        break;
      case 'investida':
        p.feixe(acima(g.origem, 1), a.peito, s.cor, { larg: 0.8 * g.escalaAtor, dur: 0.3 });
        p.rastro(a.peito, '#ffffff', { tam: 1.7 * e, rotY: g.rotY, incl: sinal * 0.3, dur: 0.24 });
        p.explosao(a.peito, s.cor, { tam: 1.4 * e, dentes: 8 });
        assinatura(p, g.el, a.peito, 0.8 * e);
        break;
      case 'projetil':
        p.explosao(a.peito, s.cor, { tam: 1.3 * e, dentes: 9 });
        assinatura(p, g.el, a.peito, 0.95 * e);
        break;
      case 'rajada':
        p.explosao(acima(a.peito, 0.3), s.cor, { tam: 0.8 * e, dentes: 7, dur: 0.2 });
        p.explosao(acima(a.peito, -0.3), '#ffffff', { tam: 0.6 * e, dentes: 6, dur: 0.26, cor2: s.cor });
        assinatura(p, g.el, a.peito, 0.7 * e);
        break;
      case 'raio':
        if (g.el === 'indra') p.raio(g.mao, a.peito, s.cor, { larg: 0.4, ramos: 3, dur: 0.34 });
        else p.feixe(g.mao, a.peito, s.cor, { larg: 0.7 * g.escalaAtor, dur: 0.36 });
        p.explosao(a.peito, '#ffffff', { tam: 1.2 * e, dentes: 8, cor2: s.cor });
        assinatura(p, g.el, a.peito, 0.9 * e);
        break;
      case 'onda':
        p.anel(a.chao, s.cor, { raio: 2.8 * e, dur: 0.45, espessura: 0.35 });
        p.pilar(a.chao, s.cor, { raio: 1.0 * e, alt: 1.8 * e, dur: 0.4, dentes: 8 });
        assinatura(p, g.el, a.peito, 0.9 * e);
        break;
      case 'area':
        p.pilar(a.chao, s.cor, { raio: 0.9 * e, alt: 5.5, dur: 0.6 });
        p.explosao(a.peito, '#ffffff', { tam: 1.6 * e, dentes: 10, cor2: s.cor });
        assinatura(p, g.el, a.peito, 1.15 * e);
        break;
      case 'selo':
        p.selo(a.peito, s.cor, s.glifo, { tam: 1.5 * e, dur: 0.8 });
        p.anel(a.peito, s.cor, { raio: 1.4 * e, vertical: true, dur: 0.35 });
        p.particulas(a.peito, s.cor2, { n: 5, forma: s.forma, vel: 2.5, velY: 1, tam: 0.22 * e, giro: 8, dur: 0.45 });
        break;
      case 'buff':
        p.anel(a.chao, s.cor, { raio: 1.1 * e, dur: 0.6, sobe: 1.8 * e, de: 0.8 });
        p.anel(a.chao, '#ffffff', { raio: 0.9 * e, dur: 0.45, sobe: 1.2 * e, de: 0.8 });
        p.particulas(a.chao, s.cor, { n: 6, forma: 'raioReto', raio: 0.6 * e, velY: 3.5, tam: 0.7 * e, dur: 0.5 });
        break;
      case 'cura':
        p.anel(a.chao, '#b8ffd0', { raio: 1.0 * e, dur: 0.7, sobe: 1.9 * e, de: 0.8 });
        p.anel(a.chao, s.cor, { raio: 1.2 * e, dur: 0.5, sobe: 1.0 * e, de: 0.8 });
        p.particulas(a.chao, '#ffffff', { n: 6, forma: 'gota', raio: 0.7 * e, velY: 2.6, tam: 0.3 * e, dur: 0.7, apontar: true });
        p.selo(acima(a.peito, 0.9 * e), '#b8ffd0', '癒', { tam: 0.7 * e, dur: 0.6, sobe: 0.5 });
        break;
      case 'forma':
        p.pilar(a.chao, s.cor, { raio: 1.0 * e, alt: 6, dur: 0.7 });
        p.particulas(a.peito, s.cor2, { n: 8, forma: 'lasca', vel: 5, velY: 3, grav: 6, tam: 0.3 * e, giro: 10, dur: 0.6 });
        p.anel(a.chao, '#ffffff', { raio: 3 * e, dur: 0.45 });
        assinatura(p, g.el, a.peito, 0.85 * e);
        break;
      case 'ritual':
        p.pilar(a.chao, s.cor2, { raio: 0.8 * e, alt: 5, dur: 0.65, cor2: s.cor, dentes: 4 });
        p.selo(a.peito, s.cor, s.glifo, { tam: 1.3 * e, dur: 0.7 });
        assinatura(p, g.el, a.peito, 0.9 * e);
        break;
      case 'dominio':
        assinatura(p, g.el, a.peito, 0.8 * e);
        break;
      case 'invocacao':
        p.explosao(a.peito, s.cor, { tam: 1.7 * e, dentes: 10 });
        p.rastro(a.peito, '#ffffff', { tam: 1.6 * e, rotY: g.rotY, incl: sinal * 0.9, dur: 0.26 });
        assinatura(p, g.el, a.peito, 1.05 * e);
        break;
      case 'tiro':
        p.feixe(g.mao, a.peito, '#ffffff', { larg: 0.12, dur: 0.14, cor2: s.cor });
        p.explosao(a.peito, s.cor, { tam: 0.8 * e, dentes: 6, prof: 0.65, dur: 0.2 });
        p.particulas(a.peito, s.cor, { n: 4, forma: 'lasca', vel: 4, velY: 2, grav: 9, tam: 0.18, giro: 12, dur: 0.35 });
        if (g.el !== 'fis') assinatura(p, g.el, a.peito, 0.6 * e);
        break;
    }
  }
  if (fam === 'dominio') {
    p.casca(new THREE.Vector3(0, 0, 0), s.cor, { de: 34, ate: 13.5, dur: 1.2 });
    p.anel(g.chaoAtor, s.cor, { raio: 12, dur: 0.9, espessura: 0.2 });
    p.pilar(g.chaoAtor, s.cor, { raio: 1.1, alt: 8, dur: 0.8 });
  }
  if (fam === 'area' && g.alvos.length > 1) p.anel(centro(g.alvos), s.cor, { raio: 5, dur: 0.5, espessura: 0.25 });
}
