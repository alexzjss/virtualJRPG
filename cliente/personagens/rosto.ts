// Rosto dos bonecos procedurais: atlas de expressões desenhado em canvas (anime, monstro, máscara, caveira).
import * as THREE from 'three';
import type { Aparencia, Traco } from './aparencias';
import { Cache, tom } from './comum';
import { luminancia } from './corpo';

// ---------- rosto (atlas de expressões em canvas) ----------
export const EXPRESSOES = ['neutro', 'serio', 'grito', 'dor', 'piscar', 'feliz'] as const;
export type Expressao = typeof EXPRESSOES[number];
export const CELULA = 256;

export function desenharRostoAnime(g: CanvasRenderingContext2D, e: Expressao, ap: Aparencia): void {
  const tinta = '#161a2c';
  const sobrancelha = luminancia(ap.cabelo) > 0.3 ? tom(ap.cabelo, -0.45) : tom(ap.cabelo, -0.2);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // sombra da franja na testa (corte duro, fria)
  if (ap.estiloCabelo !== 'nenhum') {
    g.fillStyle = 'rgba(64,72,140,0.32)';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(256, 0);
    g.lineTo(256, 70);
    for (let i = 7; i >= 0; i--) g.lineTo(i * 34 + 8, 62 + (i % 2 ? 22 : 0) + (i % 3 === 0 ? 8 : 0));
    g.lineTo(0, 70);
    g.closePath();
    g.fill();
  }
  const dramatico = e === 'serio' || e === 'grito';
  for (const s of [-1, 1]) {
    const ex = 128 + s * 50;
    const ey = 148;
    // sobrancelha afilada: grossa perto do nariz, fina na ponta; s = -1 é o olho à esquerda de quem vê
    const bravo = dramatico ? 1 : e === 'dor' ? -0.8 : e === 'feliz' ? -0.3 : 0.25;
    g.fillStyle = sobrancelha;
    g.beginPath();
    g.moveTo(ex - s * 26, ey - 43 + bravo * 13);
    g.quadraticCurveTo(ex, ey - 56 + bravo * 3, ex + s * 31, ey - 47 - bravo * 8);
    g.quadraticCurveTo(ex, ey - 47 + bravo * 3, ex - s * 25, ey - 33 + bravo * 13);
    g.closePath();
    g.fill();

    if (e === 'piscar' || e === 'feliz') {
      g.strokeStyle = tinta;
      g.lineWidth = 7;
      g.beginPath();
      const d = e === 'feliz' ? -1 : 1;
      g.moveTo(ex - 28, ey + 2 * d);
      g.quadraticCurveTo(ex, ey + 20 * d, ex + 28, ey + 2 * d);
      g.stroke();
      continue;
    }
    if (e === 'dor') {
      g.strokeStyle = tinta;
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(ex + s * 27, ey - 18);
      g.lineTo(ex - s * 18, ey);
      g.lineTo(ex + s * 27, ey + 18);
      g.stroke();
      continue;
    }
    const abertura = e === 'serio' ? 0.72 : e === 'grito' ? 0.9 : 1;
    const rx = 30;
    const ry = 33 * abertura;
    // esclera (topo mais reto, canto de fora mais alto) + íris recortada por ela
    g.save();
    g.beginPath();
    g.moveTo(ex - s * 27, ey + ry * 0.2);
    g.quadraticCurveTo(ex - s * 24, ey - ry * 0.85, ex, ey - ry);
    g.quadraticCurveTo(ex + s * 26, ey - ry * 1.02, ex + s * rx, ey - ry * 0.35);
    g.quadraticCurveTo(ex + s * 27, ey + ry * 0.95, ex, ey + ry);
    g.quadraticCurveTo(ex - s * 22, ey + ry * 0.95, ex - s * 27, ey + ry * 0.2);
    g.closePath();
    g.clip();
    g.fillStyle = '#f7f8ff';
    g.fillRect(ex - 36, ey - 40, 72, 80);
    const ix = ex - s * 1;
    const iy = ey + 2;
    const irx = e === 'grito' ? 15 : 21;
    const iry = e === 'grito' ? 21 : 28;
    const grad = g.createLinearGradient(0, iy - iry, 0, iy + iry);
    grad.addColorStop(0, tom(ap.olhos, -0.72));
    grad.addColorStop(0.45, tom(ap.olhos, -0.15));
    grad.addColorStop(0.46, ap.olhos);
    grad.addColorStop(1, tom(ap.olhos, 0.45));
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = tom(ap.olhos, -0.75);
    g.lineWidth = 3.5;
    g.stroke();
    g.fillStyle = '#0c0e18';
    g.beginPath();
    g.ellipse(ix, iy, irx * 0.4, iry * 0.46, 0, 0, Math.PI * 2);
    g.fill();
    // sombra da pálpebra (chapada)
    g.fillStyle = 'rgba(30,34,78,0.42)';
    g.fillRect(ex - 36, ey - 40, 72, 40 - ry + 13);
    // brilhos: grande em cima do lado da luz, pequeno embaixo do outro
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.ellipse(ix - 9, iy - 11, 7.5, 9, -0.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(ix + 9, iy + 13, 3.6, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // cílio de cima grosso com ponta para fora + dobra da pálpebra + cílio de baixo curto
    g.fillStyle = tinta;
    g.beginPath();
    g.moveTo(ex - s * 30, ey + ry * 0.12);
    g.quadraticCurveTo(ex - s * 26, ey - ry * 0.95, ex, ey - ry - 4);
    g.quadraticCurveTo(ex + s * 28, ey - ry * 1.12, ex + s * 40, ey - ry * 0.62);
    g.lineTo(ex + s * 33, ey - ry * 0.28);
    g.quadraticCurveTo(ex + s * 24, ey - ry * 0.86, ex, ey - ry + 5);
    g.quadraticCurveTo(ex - s * 20, ey - ry * 0.7, ex - s * 25, ey + ry * 0.2);
    g.closePath();
    g.fill();
    g.strokeStyle = tinta;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(ex - s * 14, ey - ry - 11);
    g.quadraticCurveTo(ex + s * 8, ey - ry - 15, ex + s * 26, ey - ry - 9);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(ex + s * 4, ey + ry + 1);
    g.quadraticCurveTo(ex + s * 20, ey + ry + 1, ex + s * 28, ey + ry * 0.55);
    g.stroke();
  }
  // nariz: um tique de tinta, sem sombra
  g.strokeStyle = 'rgba(110,60,60,0.8)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(129, 188);
  g.lineTo(134, 197);
  g.stroke();
  // boca
  g.strokeStyle = tinta;
  g.lineWidth = 3.5;
  g.beginPath();
  if (e === 'grito' || e === 'dor') {
    g.fillStyle = '#6e1a26';
    g.ellipse(128, 224, e === 'grito' ? 19 : 12, e === 'grito' ? 15 : 9, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.fillRect(115, 211, 26, 5);
  } else if (e === 'feliz') {
    g.fillStyle = '#6e1a26';
    g.moveTo(108, 214);
    g.quadraticCurveTo(128, 240, 148, 214);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (e === 'serio') {
    g.moveTo(112, 223);
    g.quadraticCurveTo(128, 217, 144, 223);
    g.stroke();
  } else {
    g.moveTo(117, 221);
    g.quadraticCurveTo(128, 224, 139, 220);
    g.stroke();
  }
  if (ap.cicatriz) {
    g.strokeStyle = 'rgba(160,70,70,0.9)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(50, 190); g.lineTo(118, 202);
    for (let i = 0; i < 5; i++) { g.moveTo(60 + i * 13, 184 + i * 2.4); g.lineTo(56 + i * 13, 201 + i * 2.4); }
    g.stroke();
  }
}

export function desenharRostoMonstro(g: CanvasRenderingContext2D, e: Expressao, ap: Aparencia): void {
  const tem = (t: Traco) => ap.tracos.includes(t);
  const olho = (ex: number, ey: number, s: number, k: number) => {
    const h = (e === 'piscar' ? 2 : e === 'dor' ? 6 : e === 'grito' ? 20 : 13) * k;
    // contorno de tinta em volta do olho aceso (desenho, não luz difusa)
    g.fillStyle = '#0b0d16';
    g.beginPath();
    g.moveTo(ex - s * 33 * k, ey + 12 * k);
    g.quadraticCurveTo(ex, ey - h * 1.2 - 7 * k, ex + s * 36 * k, ey - 23 * k);
    g.quadraticCurveTo(ex + s * 8 * k, ey + h + 6 * k, ex - s * 33 * k, ey + 12 * k);
    g.fill();
    g.fillStyle = ap.olhos;
    g.beginPath();
    g.moveTo(ex - s * 28 * k, ey + 10 * k);
    g.quadraticCurveTo(ex, ey - h * 1.2, ex + s * 30 * k, ey - 18 * k);
    g.quadraticCurveTo(ex + s * 6 * k, ey + h, ex - s * 28 * k, ey + 10 * k);
    g.fill();
    if (e !== 'piscar') {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(ex + s * 4 * k, ey - 3 * k, 8 * k, Math.max(2, h * 0.28), -s * 0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0b0d16';
      g.beginPath();
      g.ellipse(ex + s * 4 * k, ey - 3 * k, 2.2 * k, Math.max(1.5, h * 0.24), 0, 0, Math.PI * 2);
      g.fill();
    }
  };
  for (const s of [-1, 1]) {
    olho(128 + s * 46, 142, s, 1);
    if (tem('olhos')) {
      olho(128 + s * 26, 98, s, 0.55);
      olho(128 + s * 78, 104, s, 0.5);
      olho(128 + s * 70, 182, s, 0.45);
    }
  }
  if (tem('olhos')) olho(128, 64, 1, 0.5);
  const a = e === 'grito' ? 15 : e === 'dor' ? 9 : 4;
  if (tem('presas')) {
    // boca escura rasgada com dentes e duas presas subindo
    g.fillStyle = '#12090f';
    g.beginPath();
    g.moveTo(80, 206);
    g.quadraticCurveTo(128, 214 - a, 176, 206);
    g.quadraticCurveTo(128, 226 + a * 1.6, 80, 206);
    g.fill();
    g.fillStyle = '#f1ead8';
    for (let i = 0; i < 6; i++) {
      const x = 94 + i * 12;
      g.beginPath();
      g.moveTo(x, 207); g.lineTo(x + 9, 207); g.lineTo(x + 4.5, 216 + a * 0.4);
      g.fill();
    }
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + s * 44, 216); g.lineTo(128 + s * 30, 214); g.lineTo(128 + s * 41, 178);
      g.fill();
      g.strokeStyle = '#0b0d16';
      g.lineWidth = 2.5;
      g.stroke();
    }
  } else if (ap.chifres) {
    // boca rachada do colosso
    g.fillStyle = ap.olhos;
    g.beginPath();
    g.moveTo(92, 212);
    for (let i = 0; i <= 6; i++) g.lineTo(92 + i * 12, 212 - (i % 2 ? a : 0));
    for (let i = 6; i >= 0; i--) g.lineTo(92 + i * 12, 216 + (i % 2 ? 0 : a));
    g.closePath();
    g.fill();
  }
}

/** Máscara de nô rachada: papel velho, fendas escuras, marcas carmesim. */
export function desenharMascara(g: CanvasRenderingContext2D, e: Expressao, ap: Aparencia): void {
  g.fillStyle = ap.narizLongo ? '#a3122a' : '#e9e2d0';
  g.strokeStyle = '#141826';
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(128, 138, 92, 112, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // sombra chapada de um lado
  g.save();
  g.clip();
  g.fillStyle = 'rgba(52,60,130,0.3)';
  g.fillRect(150, 0, 110, 256);
  g.restore();
  const h = e === 'piscar' ? 2 : e === 'grito' ? 13 : 7;
  for (const s of [-1, 1]) {
    g.fillStyle = '#0b0d16';
    g.beginPath();
    g.moveTo(128 + s * 18, 132);
    g.quadraticCurveTo(128 + s * 44, 128 - h * 1.6, 128 + s * 72, 122);
    g.quadraticCurveTo(128 + s * 44, 128 + h, 128 + s * 18, 132);
    g.fill();
    if (e !== 'piscar') {
      g.fillStyle = ap.olhos;
      g.beginPath();
      g.arc(128 + s * 44, 127, 3.5 + h * 0.2, 0, Math.PI * 2);
      g.fill();
    }
    // sobrancelhas pintadas e marca carmesim
    g.fillStyle = ap.narizLongo ? '#f1ead8' : '#a3122a';
    g.beginPath();
    g.ellipse(128 + s * 44, 84, 17, 7, s * 0.25, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#0b0d16';
  g.beginPath();
  if (e === 'grito' || e === 'dor') g.ellipse(128, 206, 24, 12, 0, 0, Math.PI * 2);
  else { g.moveTo(98, 204); g.quadraticCurveTo(128, 196, 158, 204); g.quadraticCurveTo(128, 210, 98, 204); }
  g.fill();
  // rachadura
  g.strokeStyle = '#141826';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(176, 40); g.lineTo(166, 72); g.lineTo(180, 92); g.lineTo(170, 118);
  g.stroke();
}

/** Caveira: órbitas fundas com uma brasa, nariz em gota, fileira de dentes. */
export function desenharCaveira(g: CanvasRenderingContext2D, e: Expressao, ap: Aparencia): void {
  for (const s of [-1, 1]) {
    g.fillStyle = '#0b0d16';
    g.beginPath();
    g.ellipse(128 + s * 46, 140, 30, e === 'piscar' ? 22 : 27, s * 0.25, 0, Math.PI * 2);
    g.fill();
    if (e !== 'piscar') {
      g.fillStyle = ap.olhos;
      g.beginPath();
      g.arc(128 + s * 44, 144, e === 'grito' ? 9 : 5.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(128 + s * 44, 144, 2, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = '#0b0d16';
  g.beginPath();
  g.moveTo(128, 170); g.lineTo(140, 196); g.lineTo(128, 190); g.lineTo(116, 196);
  g.closePath();
  g.fill();
  const a = e === 'grito' ? 16 : e === 'dor' ? 9 : 2;
  g.fillRect(80, 212, 96, 8 + a);
  g.fillStyle = '#efe8d2';
  for (let i = 0; i < 8; i++) {
    g.fillRect(82 + i * 11.6, 206, 9.5, 9);
    g.fillRect(82 + i * 11.6, 217 + a, 9.5, 8);
  }
  g.strokeStyle = '#0b0d16';
  g.lineWidth = 2.5;
  g.strokeRect(80, 205, 96, 21 + a);
}

export const cacheRostos = new Cache<THREE.CanvasTexture>((t) => t.dispose());
export function criarAtlasRosto(ap: Aparencia): THREE.CanvasTexture {
  const tela = document.createElement('canvas');
  tela.width = CELULA * 3;
  tela.height = CELULA * 2;
  const g = tela.getContext('2d')!;
  EXPRESSOES.forEach((e, i) => {
    g.save();
    g.translate((i % 3) * CELULA, Math.floor(i / 3) * CELULA);
    g.beginPath();
    g.rect(0, 0, CELULA, CELULA);
    g.clip();
    if (ap.rosto === 'anime') desenharRostoAnime(g, e, ap);
    else if (ap.rosto === 'mascara') desenharMascara(g, e, ap);
    else if (ap.rosto === 'caveira') desenharCaveira(g, e, ap);
    else if (ap.rosto === 'monstro') desenharRostoMonstro(g, e, ap);
    g.restore();
  });
  const tex = new THREE.CanvasTexture(tela);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
