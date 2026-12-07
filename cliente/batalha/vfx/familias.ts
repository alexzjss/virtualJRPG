// Efeitos por família de animação × elemento: três momentos de cada golpe (preparo, trajeto, impacto).
// Corte, soco, chute, investida, projétil, rajada, raio, onda e área usam a pintura ukiyo-e do elemento (fita com contorno de
// tinta que fica e se desfaz + a "flor" do impacto); as demais usam as peças cel, já com traço de tinta e a paleta do elemento.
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
  /** tamanho do rastro: 1 normal; cresce com o estágio da transformação e no último golpe */
  forca?: number;
}

const POEIRA = '#e9e2d0';
const acima = (p: THREE.Vector3, dy: number) => new THREE.Vector3(p.x, p.y + dy, p.z);
const centro = (alvos: PontoAlvo[]) => {
  const c = new THREE.Vector3();
  for (const a of alvos) c.add(a.chao);
  return alvos.length ? c.multiplyScalar(1 / alvos.length) : c;
};
/** caminho em arco entre dois pontos (nunca linha reta) */
const caminho = (de: THREE.Vector3, para: THREE.Vector3, arco: number, lado = 0): THREE.Vector3[] => {
  const d = new THREE.Vector3().subVectors(para, de);
  const perp = new THREE.Vector3(-d.z, 0, d.x).normalize();
  return [0, 0.25, 0.5, 0.75, 1].map((k) => new THREE.Vector3().lerpVectors(de, para, k).addScaledVector(perp, Math.sin(Math.PI * k) * lado).setY(de.y + (para.y - de.y) * k + Math.sin(Math.PI * k) * arco));
};
/** poeira em traço nos pés (derrapada, arranque) */
const poeira = (p: Pecas, pos: THREE.Vector3, e: number) => {
  p.explosao(acima(pos, 0.18), POEIRA, { tam: 0.55 * e, dentes: 6, prof: 0.28, cor2: '#8a90a8', dur: 0.3 });
  p.respingos(acima(pos, 0.1), POEIRA, { n: 3, vel: 1.6, tam: 0.1 * e, dur: 0.35 });
};

/** começo da antecipação; `dur` = tempo até o impacto */
export function fxPreparo(p: Pecas, fam: FamiliaAnim, g: DadosGolpe, dur: number): void {
  const s = estiloDe(g.el);
  const e = g.escalaAtor;
  switch (fam) {
    case 'corte': case 'soco': case 'chute': case 'agarrao': case 'investida':
      if (g.i === 0) p.anel(g.chaoAtor, s.cor, { raio: 1.1 * e, dur: 0.3 });
      break;
    case 'tiro':
      p.anel(g.mao, '#ffffff', { raio: 0.35, vertical: true, dur: Math.min(0.4, dur), espessura: 0.5 });
      break;
    case 'projetil': case 'rajada': case 'raio': case 'onda':
      p.anel(g.mao, s.cor, { raio: 0.7 * e, vertical: true, dur: Math.min(0.45, dur), espessura: 0.4 });
      p.tracos(g.chaoAtor, s.cor, { n: 5, raio: 0.7 * e, alt: 1.6 * e, dur: Math.min(0.5, dur) });
      break;
    case 'area':
      for (const a of g.alvos) p.circulo(a.chao, s.cor, { raio: 1.5 * a.escala, dur: dur + 0.35, glifo: s.glifo });
      p.tracos(g.chaoAtor, s.cor, { n: 7, raio: 1.0 * e, alt: 2.2 * e, dur: Math.min(0.6, dur) });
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
  const f = g.forca ?? 1;
  switch (fam) {
    case 'projetil':
      for (const a of g.alvos) p.fita(caminho(g.mao, a.peito, 0.45, 0.3), g.el, { larg: 0.95 * g.escalaAtor * f, cometa: true, traco: dur, dur: dur + 0.45 });
      break;
    case 'rajada':
      for (const a of g.alvos) {
        for (let i = 0; i < 3; i++) {
          const de = new THREE.Vector3(g.mao.x, g.mao.y + (i - 1) * 0.3, g.mao.z);
          p.fita(caminho(de, acima(a.peito, (i - 1) * 0.3), 0.2 + i * 0.25, (i - 1) * 0.9), g.el, { larg: 0.5 * f, cometa: true, traco: dur * (0.8 + i * 0.1), dur: dur + 0.35, respingos: i === 1 });
        }
      }
      break;
    case 'onda': {
      const de = new THREE.Vector3(g.chaoAtor.x, 0.75, g.chaoAtor.z);
      for (const a of g.alvos) p.fita(caminho(de, new THREE.Vector3(a.chao.x, 0.75, a.chao.z), 0.25, 0.5), g.el, { larg: 1.5 * g.escalaAtor * f, cometa: true, traco: dur, dur: dur + 0.5 });
      poeira(p, g.chaoAtor, g.escalaAtor);
      break;
    }
    case 'invocacao':
      for (const a of g.alvos) p.projetil(new THREE.Vector3(g.chaoAtor.x, 1.6, g.chaoAtor.z + 1.4), a.peito, s.cor, { dur, forma: 'cristal', tam: 0.7, arco: 1.3 });
      break;
    case 'tiro':
      p.explosao(g.mao, '#ffffff', { tam: 0.5, dentes: 6, prof: 0.7, dur: 0.1, cor2: s.cor });
      break;
    case 'corte': case 'soco': case 'chute': case 'agarrao':
      if (g.i === 0) poeira(p, g.chaoAtor, g.escalaAtor);
      break;
    case 'investida':
      poeira(p, g.chaoAtor, g.escalaAtor * 1.3);
      break;
  }
}

/** instante T do golpe */
export function fxImpacto(p: Pecas, fam: FamiliaAnim, g: DadosGolpe): void {
  const s = estiloDe(g.el);
  const sinal = g.i % 2 ? -1 : 1;
  const f = g.forca ?? 1;
  for (const a of g.alvos) {
    const e = a.escala;
    switch (fam) {
      case 'corte': {
        // cada golpe muda o lado e a inclinação do rastro; o risco branco é o fio da lâmina
        const incl = sinal * (0.55 + (g.i % 3) * 0.28);
        p.arco(a.peito, g.el, { tam: 1.55 * e * f, rotY: g.rotY, incl, larg: 0.55, inverso: sinal < 0, dur: 0.55 });
        p.rastro(a.peito, '#ffffff', { tam: 1.25 * e * f, rotY: g.rotY, incl, larg: 0.12, dur: 0.18 });
        p.flor(a.peito, g.el, { tam: 1.5 * e * f, dur: 0.5 });
        break;
      }
      case 'soco':
        p.explosao(a.peito, '#ffffff', { tam: 0.95 * e, dentes: 12, prof: 0.72, cor2: s.cor, dur: 0.17 });
        p.fita(caminho(g.mao, a.peito, 0.25, sinal * 0.5), g.el, { larg: 0.7 * e * f, dur: 0.45 });
        p.flor(a.peito, g.el, { tam: 1.9 * e * f, dur: 0.55 });
        p.anel(a.peito, s.cor, { raio: 1.5 * e, vertical: true, dur: 0.3 });
        break;
      case 'chute':
        p.arco(acima(a.peito, -0.15), g.el, { tam: 1.6 * e * f, rotY: g.rotY, incl: sinal * 1.2, larg: 0.7, inverso: sinal < 0, dur: 0.55 });
        p.explosao(a.peito, '#ffffff', { tam: 0.8 * e, dentes: 12, prof: 0.72, cor2: s.cor, dur: 0.17 });
        p.flor(a.peito, g.el, { tam: 2.0 * e * f, dur: 0.5 });
        break;
      case 'agarrao':
        p.anel(a.chao, s.cor, { raio: 2.6 * e, dur: 0.4, espessura: 0.4 });
        p.explosao(acima(a.chao, 0.5), '#ffffff', { tam: 1.5 * e, dentes: 10, cor2: s.cor });
        p.respingos(acima(a.chao, 0.3), POEIRA, { n: 8, vel: 4, tam: 0.16 * e, dur: 0.6 });
        p.flor(a.peito, g.el, { tam: 1.8 * e * f, dur: 0.55 });
        break;
      case 'investida':
        p.fita(caminho(acima(g.origem, 1.0 * g.escalaAtor), acima(a.peito, 0), 0.2, sinal * 0.35), g.el, { larg: 1.0 * g.escalaAtor * f, dur: 0.6 });
        p.rastro(a.peito, '#ffffff', { tam: 1.6 * e, rotY: g.rotY, incl: sinal * 0.3, larg: 0.12, dur: 0.18 });
        p.flor(a.peito, g.el, { tam: 2.0 * e * f, dur: 0.55 });
        break;
      case 'projetil':
        p.explosao(a.peito, '#ffffff', { tam: 1.2 * e, dentes: 9, cor2: s.cor, dur: 0.2 });
        p.flor(a.peito, g.el, { tam: 2.3 * e * f, dur: 0.6 });
        break;
      case 'rajada':
        p.flor(acima(a.peito, 0.25), g.el, { tam: 1.3 * e * f, dur: 0.4 });
        p.explosao(acima(a.peito, -0.3), '#ffffff', { tam: 0.6 * e, dentes: 6, dur: 0.22, cor2: s.cor });
        break;
      case 'raio':
        p.fita(caminho(g.mao, a.peito, 0.15, sinal * 0.25), g.el, { larg: 1.0 * g.escalaAtor * f, cometa: true, traco: 0.09, dur: 0.5 });
        if (g.el === 'indra') p.raio(acima(a.peito, 5), a.chao, s.cor, { larg: 0.3, ramos: 2, dur: 0.3 });
        p.explosao(a.peito, '#ffffff', { tam: 1.2 * e, dentes: 8, cor2: s.cor, dur: 0.2 });
        p.flor(a.peito, g.el, { tam: 2.1 * e * f, dur: 0.55 });
        break;
      case 'onda':
        p.anel(a.chao, s.cor, { raio: 2.8 * e, dur: 0.45, espessura: 0.35 });
        p.flor(acima(a.chao, 1.0 * e), g.el, { tam: 2.6 * e * f, dur: 0.6 });
        break;
      case 'area':
        p.pilar(a.chao, s.cor, { raio: 0.9 * e, alt: 5.5, dur: 0.6 });
        p.flor(a.peito, g.el, { tam: 3.0 * e * f, dur: 0.7 });
        break;
      case 'selo':
        p.selo(a.peito, s.cor, s.glifo, { tam: 1.5 * e, dur: 0.8 });
        p.anel(a.peito, s.cor, { raio: 1.4 * e, vertical: true, dur: 0.35 });
        p.respingos(a.peito, s.cor2, { n: 5, vel: 2.5, tam: 0.12 * e });
        break;
      case 'buff':
        p.anel(a.chao, s.cor, { raio: 1.1 * e, dur: 0.6, sobe: 1.8 * e, de: 0.8 });
        p.anel(a.chao, '#ffffff', { raio: 0.9 * e, dur: 0.45, sobe: 1.2 * e, de: 0.8 });
        p.tracos(a.chao, s.cor, { n: 6, raio: 0.6 * e, alt: 1.8 * e, dur: 0.5 });
        break;
      case 'cura':
        p.anel(a.chao, '#b8ffd0', { raio: 1.0 * e, dur: 0.7, sobe: 1.9 * e, de: 0.8 });
        p.anel(a.chao, s.cor, { raio: 1.2 * e, dur: 0.5, sobe: 1.0 * e, de: 0.8 });
        p.tracos(a.chao, '#ffffff', { n: 6, raio: 0.7 * e, alt: 1.6 * e, dur: 0.7 });
        p.selo(acima(a.peito, 0.9 * e), '#b8ffd0', '癒', { tam: 0.7 * e, dur: 0.6, sobe: 0.5 });
        break;
      case 'forma':
        p.pilar(a.chao, s.cor, { raio: 1.0 * e, alt: 6, dur: 0.7 });
        p.respingos(a.peito, s.cor2, { n: 8, vel: 5, tam: 0.16 * e, dur: 0.6 });
        p.anel(a.chao, '#ffffff', { raio: 3 * e, dur: 0.45 });
        p.flor(a.peito, g.el, { tam: 2.2 * e, dur: 0.6 });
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
        p.flor(a.peito, g.el, { tam: 1.9 * e, dur: 0.55 });
        break;
      case 'tiro':
        p.feixe(g.mao, a.peito, '#ffffff', { larg: 0.12, dur: 0.14, cor2: s.cor });
        p.explosao(a.peito, s.cor, { tam: 0.8 * e, dentes: 6, prof: 0.65, dur: 0.2 });
        p.respingos(a.peito, s.cor, { n: 4, vel: 3.5, tam: 0.1 });
        if (g.el !== 'fis') p.flor(a.peito, g.el, { tam: 1.1 * e, dur: 0.4 });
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
