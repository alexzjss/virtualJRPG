// Reserva de tinta: personagem SEM manifesto nem sprites (yokai do bestiário) vira uma silhueta
// desenhada em canvas — massa de tinta quase preta tingida da cor-tema, bordas esfiapadas e olhos
// na cor-tema que brilham. `visual.tracos` muda a silhueta (chifres, máscara, cauda, asas, presas,
// chamas, cabelo-longo, ossos, muitos olhos). Tem que ler como yokai de anime sombrio, não placeholder.
import type { FormaCorpo, VisualPersonagem } from '../../../shared/tipos';
import { spriteDeCanvas, type QuadroResolvido, type PosesResolvidas, type Sprite } from './carregar';
import * as THREE from 'three';
import { Cache } from '../comum';

const W = 512;
const H = 640;

type Traco = NonNullable<VisualPersonagem['tracos']>[number];

const tem = (v: VisualPersonagem, t: Traco) => !!v.tracos?.includes(t);
const claroDo = (cor: string, k = 0.55): string => `#${new THREE.Color(cor).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;

interface Info { alturaPx: number; cabeca: { x: number; y: number; r: number }; olhos: { x: number; y: number; r: number }[] }

// ---------- formas de corpo (silhueta já com bordas rasgadas) ----------
function corpoHumanoide(g: CanvasRenderingContext2D, alt: number, chao: number): Info {
  const cx = W / 2;
  const topo = chao - alt;
  const cab = alt * 0.14;
  const ombro = alt * 0.34;
  const cint = alt * 0.15;
  const base = alt * 0.36;
  g.beginPath();
  g.moveTo(cx, topo);
  g.bezierCurveTo(cx + cab * 1.5, topo, cx + cab * 1.5, topo + cab * 2.3, cx + cab, topo + cab * 2.6);
  g.bezierCurveTo(cx + ombro, topo + cab * 2.7, cx + ombro * 1.1, topo + cab * 3.6, cx + ombro * 0.85, topo + cab * 4.6);
  g.bezierCurveTo(cx + ombro, topo + alt * 0.45, cx + ombro * 0.75, topo + alt * 0.58, cx + cint * 1.2, topo + alt * 0.62);
  g.bezierCurveTo(cx + cint, topo + alt * 0.74, cx + base, chao - alt * 0.09, cx + base, chao);
  // barra rasgada em tiras longas e pontudas (esfiapado de tinta)
  const tiras = 6;
  let x = cx + base;
  for (let i = 0; i <= tiras * 2; i++) {
    const nx = cx + base - (2 * base * i) / (tiras * 2);
    const y = i % 2 === 1 ? chao - alt * (0.05 + (i * 37 % 4) * 0.028) : chao;
    g.lineTo((x + nx) / 2, y);
    g.lineTo(nx, i % 2 === 1 ? chao - alt * 0.02 : chao);
    x = nx;
  }
  g.bezierCurveTo(cx - base, chao - alt * 0.09, cx - cint, topo + alt * 0.74, cx - cint * 1.2, topo + alt * 0.62);
  g.bezierCurveTo(cx - ombro * 0.75, topo + alt * 0.58, cx - ombro, topo + alt * 0.45, cx - ombro * 0.85, topo + cab * 4.6);
  g.bezierCurveTo(cx - ombro * 1.1, topo + cab * 3.6, cx - ombro, topo + cab * 2.7, cx - cab, topo + cab * 2.6);
  g.bezierCurveTo(cx - cab * 1.5, topo + cab * 2.3, cx - cab * 1.5, topo, cx, topo);
  g.closePath();
  g.fill();
  const cabeca = { x: cx, y: topo + cab * 1.3, r: cab };
  return { alturaPx: chao - topo, cabeca, olhos: [{ x: cx - cab * 0.42, y: cabeca.y, r: cab * 0.26 }, { x: cx + cab * 0.42, y: cabeca.y, r: cab * 0.26 }] };
}

function corpoBesta(g: CanvasRenderingContext2D, alt: number, chao: number): Info {
  const cx = W / 2;
  const l = alt * 0.66;
  const lombo = chao - alt * 0.52;
  const x0 = cx - l / 2;
  const x1 = cx + l / 2;
  g.beginPath();
  g.moveTo(x0, chao - alt * 0.18);
  g.bezierCurveTo(x0 - l * 0.16, chao - alt * 0.32, x0 - l * 0.08, lombo + alt * 0.08, x0 + l * 0.05, lombo);
  // lombo com pelos espetados (serrilha)
  const n = 7;
  for (let i = 1; i <= n; i++) {
    const px = x0 + l * 0.05 + ((x1 - l * 0.14) - (x0 + l * 0.05)) * (i / n);
    const py = lombo - alt * 0.10 - Math.sin(i * 2.7) * alt * 0.02;
    g.lineTo(px, py - alt * (0.05 + (i % 2) * 0.05));
  }
  g.lineTo(x1 - l * 0.12, lombo + alt * 0.04);
  // cabeça baixa, mandíbula aberta com presas angulosas
  g.bezierCurveTo(x1 + l * 0.02, lombo + alt * 0.04, x1 + l * 0.10, lombo + alt * 0.16, x1 + l * 0.05, lombo + alt * 0.26);
  g.lineTo(x1 + l * 0.15, lombo + alt * 0.30); // focinho
  g.lineTo(x1 + l * 0.10, lombo + alt * 0.33);
  g.lineTo(x1 + l * 0.13, lombo + alt * 0.37); // presa inferior
  g.lineTo(x1 - l * 0.02, lombo + alt * 0.36);
  g.bezierCurveTo(x1 - l * 0.06, chao - alt * 0.18, x1 - l * 0.10, chao - alt * 0.10, x1 - l * 0.10, chao);
  g.lineTo(x1 - l * 0.17, chao - alt * 0.15);
  g.lineTo(x1 - l * 0.23, chao);
  g.bezierCurveTo(cx + l * 0.1, chao - alt * 0.05, cx - l * 0.05, chao - alt * 0.04, x0 + l * 0.16, chao - alt * 0.10);
  g.lineTo(x0 + l * 0.10, chao);
  g.lineTo(x0 + l * 0.04, chao - alt * 0.14);
  g.closePath();
  g.fill();
  // cauda em chicote espetado
  g.beginPath();
  g.moveTo(x0 + l * 0.04, lombo + alt * 0.05);
  g.quadraticCurveTo(x0 - l * 0.32, lombo - alt * 0.02, x0 - l * 0.26, lombo - alt * 0.36);
  g.lineTo(x0 - l * 0.20, lombo - alt * 0.30);
  g.lineTo(x0 - l * 0.23, lombo - alt * 0.42);
  g.quadraticCurveTo(x0 - l * 0.10, lombo - alt * 0.18, x0 + l * 0.03, lombo + alt * 0.14);
  g.closePath();
  g.fill();
  const cabeca = { x: x1 + l * 0.05, y: lombo + alt * 0.22, r: alt * 0.075 };
  return { alturaPx: chao - (lombo - alt * 0.42), cabeca, olhos: [{ x: cabeca.x, y: cabeca.y, r: alt * 0.03 }] };
}

function corpoEspectro(g: CanvasRenderingContext2D, alt: number, chao: number): Info {
  const cx = W / 2;
  const topo = chao - alt;
  const larg = alt * 0.32;
  g.beginPath();
  g.moveTo(cx, topo);
  // capuz pontudo pendendo para a frente
  g.bezierCurveTo(cx + larg * 0.9, topo - alt * 0.02, cx + larg * 1.15, topo + alt * 0.14, cx + larg * 0.6, topo + alt * 0.26);
  g.bezierCurveTo(cx + larg * 1.2, topo + alt * 0.34, cx + larg * 1.15, topo + alt * 0.52, cx + larg * 0.9, topo + alt * 0.66);
  g.bezierCurveTo(cx + larg * 1.0, topo + alt * 0.8, cx + larg * 0.85, topo + alt * 0.9, cx + larg * 0.5, chao - alt * 0.08);
  // fendas longas que evaporam — tiras finas irregulares
  const fitas = 7;
  for (let i = 1; i <= fitas * 2; i++) {
    const x = cx + larg * 0.5 - (larg * 1.1 * i) / (fitas * 2);
    const caimento = alt * (0.03 + (i * 41 % 5) * 0.035);
    g.quadraticCurveTo(x + larg * 0.05, chao - caimento * 0.6, x, i % 2 === 1 ? chao - caimento : chao - alt * 0.01);
  }
  g.bezierCurveTo(cx - larg * 0.85, topo + alt * 0.9, cx - larg * 1.0, topo + alt * 0.8, cx - larg * 0.9, topo + alt * 0.66);
  g.bezierCurveTo(cx - larg * 1.15, topo + alt * 0.52, cx - larg * 1.2, topo + alt * 0.34, cx - larg * 0.6, topo + alt * 0.26);
  g.bezierCurveTo(cx - larg * 1.15, topo + alt * 0.14, cx - larg * 0.9, topo - alt * 0.02, cx, topo);
  g.closePath();
  g.fill();
  const cabeca = { x: cx, y: topo + alt * 0.20, r: larg * 0.55 };
  return { alturaPx: chao - topo, cabeca, olhos: [{ x: cx - larg * 0.3, y: cabeca.y, r: larg * 0.17 }, { x: cx + larg * 0.3, y: cabeca.y, r: larg * 0.17 }] };
}

function corpoColosso(g: CanvasRenderingContext2D, alt: number, chao: number): Info {
  const cx = W / 2;
  const topo = chao - alt;
  const larg = alt * 0.46;
  const cab = alt * 0.09;
  g.beginPath();
  g.moveTo(cx - cab * 1.6, topo + cab * 3.2);
  // ombros com saliências ósseas espetadas
  g.bezierCurveTo(cx - larg * 0.55, topo + cab * 1.6, cx - larg * 0.95, topo + alt * 0.14, cx - larg * 1.05, topo + alt * 0.30);
  g.lineTo(cx - larg * 1.14, topo + alt * 0.26);
  g.lineTo(cx - larg * 1.08, topo + alt * 0.36);
  g.bezierCurveTo(cx - larg * 1.12, topo + alt * 0.56, cx - larg * 0.92, topo + alt * 0.72, cx - larg * 0.82, chao - alt * 0.05);
  g.bezierCurveTo(cx - larg * 1.0, chao - alt * 0.015, cx - larg * 0.7, chao, cx - larg * 0.55, chao);
  g.lineTo(cx - larg * 0.42, chao - alt * 0.04);
  g.lineTo(cx + larg * 0.42, chao - alt * 0.04);
  g.lineTo(cx + larg * 0.55, chao);
  g.bezierCurveTo(cx + larg * 0.7, chao, cx + larg * 1.0, chao - alt * 0.015, cx + larg * 0.82, chao - alt * 0.05);
  g.bezierCurveTo(cx + larg * 0.92, topo + alt * 0.72, cx + larg * 1.12, topo + alt * 0.56, cx + larg * 1.08, topo + alt * 0.36);
  g.lineTo(cx + larg * 1.14, topo + alt * 0.26);
  g.lineTo(cx + larg * 1.05, topo + alt * 0.30);
  g.bezierCurveTo(cx + larg * 0.95, topo + alt * 0.14, cx + larg * 0.55, topo + cab * 1.6, cx + cab * 1.6, topo + cab * 3.2);
  g.bezierCurveTo(cx + cab * 1.3, topo + cab * 1.4, cx - cab * 1.3, topo + cab * 1.4, cx - cab * 1.6, topo + cab * 3.2);
  g.closePath();
  g.fill();
  const cabeca = { x: cx, y: topo + cab * 2.6, r: cab * 1.2 };
  return { alturaPx: chao - topo, cabeca, olhos: [{ x: cx - cab * 0.55, y: cabeca.y, r: cab * 0.28 }, { x: cx + cab * 0.55, y: cabeca.y, r: cab * 0.28 }] };
}

const CORPOS: Record<FormaCorpo, (g: CanvasRenderingContext2D, alt: number, chao: number) => Info> = {
  humanoide: corpoHumanoide, besta: corpoBesta, espectro: corpoEspectro, colosso: corpoColosso,
};

// ---------- traços (mudam a silhueta) ----------
function chifres(g: CanvasRenderingContext2D, c: Info['cabeca'], cor: string): void {
  g.fillStyle = cor;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(c.x + s * c.r * 0.55, c.y - c.r * 0.7);
    g.quadraticCurveTo(c.x + s * c.r * 1.5, c.y - c.r * 1.5, c.x + s * c.r * 0.95, c.y - c.r * 2.3);
    g.quadraticCurveTo(c.x + s * c.r * 0.95, c.y - c.r * 1.4, c.x + s * c.r * 0.15, c.y - c.r * 0.9);
    g.closePath();
    g.fill();
  }
}
function asas(g: CanvasRenderingContext2D, c: Info['cabeca'], alt: number, cor: string): void {
  g.fillStyle = cor;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(c.x + s * c.r, c.y + alt * 0.12);
    g.quadraticCurveTo(c.x + s * alt * 0.34, c.y - alt * 0.10, c.x + s * alt * 0.42, c.y + alt * 0.06);
    for (let i = 1; i <= 3; i++) {
      const px = c.x + s * alt * (0.42 - i * 0.09);
      g.lineTo(px + s * alt * 0.03, c.y + alt * (0.06 + i * 0.05));
      g.lineTo(px, c.y + alt * (0.10 + i * 0.04));
    }
    g.closePath();
    g.fill();
  }
}
function cabeloLongo(g: CanvasRenderingContext2D, c: Info['cabeca'], alt: number, cor: string, chao: number): void {
  g.fillStyle = cor;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x0 = c.x + s * c.r * (0.5 + i * 0.22);
      g.beginPath();
      g.moveTo(x0, c.y - c.r * 0.4);
      g.quadraticCurveTo(x0 + s * c.r * 0.5, c.y + alt * 0.2, x0 + s * c.r * (0.2 - i * 0.05), Math.min(chao - alt * 0.05, c.y + alt * (0.30 + i * 0.05)));
      g.lineTo(x0 - s * c.r * 0.12, Math.min(chao - alt * 0.08, c.y + alt * (0.28 + i * 0.04)));
      g.quadraticCurveTo(x0 + s * c.r * 0.3, c.y + alt * 0.18, x0 - s * c.r * 0.06, c.y - c.r * 0.2);
      g.closePath();
      g.fill();
    }
  }
}
function presas(g: CanvasRenderingContext2D, c: Info['cabeca'], papel: string): void {
  g.fillStyle = papel;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(c.x + s * c.r * 0.5, c.y + c.r * 0.75);
    g.lineTo(c.x + s * c.r * 0.38, c.y + c.r * 1.35);
    g.lineTo(c.x + s * c.r * 0.22, c.y + c.r * 0.75);
    g.closePath();
    g.fill();
  }
}
function cauda(g: CanvasRenderingContext2D, c: Info['cabeca'], alt: number, chao: number, cor: string): void {
  const x0 = W / 2 - alt * 0.2;
  g.fillStyle = cor;
  g.beginPath();
  g.moveTo(x0 + alt * 0.06, chao - alt * 0.42);
  g.quadraticCurveTo(x0 - alt * 0.35, chao - alt * 0.55, x0 - alt * 0.30, chao - alt * 0.85);
  g.quadraticCurveTo(x0 - alt * 0.28, chao - alt * 0.95, x0 - alt * 0.18, chao - alt * 0.9);
  g.quadraticCurveTo(x0 - alt * 0.22, chao - alt * 0.7, x0 - alt * 0.05, chao - alt * 0.5);
  g.lineTo(x0 + alt * 0.1, chao - alt * 0.34);
  g.closePath();
  g.fill();
}
function ossos(g: CanvasRenderingContext2D, c: Info['cabeca'], alt: number, papel: string): void {
  // costelas claras marcadas na massa de tinta
  g.strokeStyle = papel;
  g.lineWidth = Math.max(2, c.r * 0.16);
  for (let i = 0; i < 4; i++) {
    const y = c.y + c.r * 2 + i * alt * 0.07;
    g.beginPath();
    g.ellipse(c.x, y, c.r * (1.6 - i * 0.2), alt * 0.05, 0, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
  }
}
function chamas(g: CanvasRenderingContext2D, c: Info['cabeca'], alt: number, cor: string, chao: number): void {
  // línguas de fogo espetadas subindo pelo contorno
  g.fillStyle = cor;
  for (const [x0, y0, h, l] of [[W / 2 - alt * 0.34, chao - alt * 0.5, alt * 0.3, -1], [W / 2 + alt * 0.34, chao - alt * 0.55, alt * 0.26, 1], [W / 2, chao - alt * 0.92, alt * 0.2, 1]] as const) {
    g.beginPath();
    g.moveTo(x0 - l * 12, y0);
    g.quadraticCurveTo(x0 - l * 30, y0 - h * 0.5, x0, y0 - h);
    g.quadraticCurveTo(x0 + l * 18, y0 - h * 0.55, x0 + l * 12, y0);
    g.closePath();
    g.fill();
  }
}
function mascara(g: CanvasRenderingContext2D, c: Info['cabeca'], papel: string): { x: number; y: number; r: number }[] {
  // placa pálida de teatro no lugar do rosto; os olhos furam a máscara
  g.fillStyle = papel;
  g.beginPath();
  g.ellipse(c.x, c.y, c.r * 0.85, c.r * 1.05, 0, 0, Math.PI * 2);
  g.fill();
  return [];
}

/** Silhueta de tinta dark shounen + traços; devolve o sprite medido e os pivôs. */
function pintarYokai(visual: VisualPersonagem): { sprite: Sprite; alturaPx: number; pe: [number, number]; peito: [number, number]; mao: [number, number] } {
  const tela = document.createElement('canvas');
  tela.width = W;
  tela.height = H;
  const g = tela.getContext('2d')!;
  const escala = visual.escala ?? 1;
  const chao = H - 40;
  const alt = H * 0.80 * Math.min(1.2, escala);
  // corpo: tinta azul-noite com um resto da cor-tema (quase preto)
  const massa = `#${new THREE.Color('#0b0d14').lerp(new THREE.Color(visual.cor), 0.14).getHexString()}`;
  const detalhe = `#${new THREE.Color('#0b0d14').lerp(new THREE.Color(visual.cor), 0.30).getHexString()}`;

  // borda irregular: cópias deslocadas da mesma forma (riscado de pincel)
  for (const [dx, dy] of [[-5, 0], [5, 3], [0, -6], [2, 5], [-4, -3]] as const) {
    g.save();
    g.translate(dx, dy);
    CORPOS[visual.forma](g, alt, chao);
    g.restore();
  }
  g.fillStyle = '#07080e';
  for (const [dx, dy] of [[0, -3], [3, 2], [-3, 1]] as const) {
    g.save();
    g.translate(dx * 0.4, dy * 0.4);
    CORPOS[visual.forma](g, alt, chao);
    g.restore();
  }
  g.fillStyle = massa;
  const info = CORPOS[visual.forma](g, alt, chao);
  // traços por trás do rosto
  const papel = '#d9d2bd';
  if (tem(visual, 'asas')) { g.fillStyle = detalhe; asas(g, info.cabeca, alt, detalhe); }
  if (tem(visual, 'cauda')) cauda(g, info.cabeca, alt, chao, detalhe);
  if (tem(visual, 'chifres')) chifres(g, info.cabeca, detalhe);
  if (tem(visual, 'cabelo-longo')) cabeloLongo(g, info.cabeca, alt, detalhe, chao);
  if (tem(visual, 'chamas')) chamas(g, info.cabeca, alt, detalhe, chao);
  if (tem(visual, 'ossos')) ossos(g, info.cabeca, alt, papel);
  // raspas de tinta mais escura dentro da massa
  g.globalAlpha = 0.5;
  g.fillStyle = '#07080e';
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.ellipse(W / 2 + Math.sin(i * 2.3) * 40, chao - 30 - i * (info.alturaPx / 6), 55 - i * 6, 6, Math.sin(i) * 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // máscara pálida cobre o rosto (os olhos ficam por cima)
  if (tem(visual, 'mascara')) mascara(g, info.cabeca, papel);
  if (tem(visual, 'presas')) presas(g, info.cabeca, papel);
  // olhos: brilho na cor-tema (muitos olhos = fileira extra menor)
  const olhos = tem(visual, 'olhos')
    ? [...info.olhos, ...info.olhos.map((o) => ({ x: o.x * 0.98 + o.x * 0.02, y: o.y + o.r * 3.2, r: o.r * 0.7 }))]
    : info.olhos;
  for (const o of olhos) {
    const grad = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 3.2);
    grad.addColorStop(0, claroDo(visual.cor, 0.5));
    grad.addColorStop(0.4, visual.cor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(o.x, o.y, o.r * 3.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = claroDo(visual.cor, 0.85);
    g.beginPath();
    g.ellipse(o.x, o.y, o.r, o.r * 0.62, 0, 0, Math.PI * 2);
    g.fill();
  }
  const sprite = spriteDeCanvas(tela);
  const cx = W / 2;
  return {
    sprite,
    alturaPx: info.alturaPx,
    pe: [cx, chao],
    peito: [cx, chao - info.alturaPx * 0.55],
    mao: [cx + W * 0.14, chao - info.alturaPx * 0.5],
  };
}

interface Reserva {
  poses: PosesResolvidas;
  sprite: Sprite;
}
const cacheReserva = new Cache<Reserva>((r) => { r.sprite.tex.dispose(); r.sprite.sombra.dispose(); });

/** Silhueta de tinta para visual sem arte: 1 pose ('parado') nas 3 direções; o espelho vem do shader. */
export async function reservaDo(visual: VisualPersonagem): Promise<PosesResolvidas> {
  const tracos = (visual.tracos ?? []).join(',');
  const chave = `yokai:${visual.forma}:${visual.cor}:${(visual.escala ?? 1).toFixed(2)}:${tracos}`;
  const r = await cacheReserva.pegar(chave, async () => {
    const p = pintarYokai(visual);
    const quadro: QuadroResolvido = {
      sprite: p.sprite,
      rect: new THREE.Vector4(0, 0, 1, 1),
      pe: p.pe,
      alturaPx: p.alturaPx,
      proporcao: p.sprite.w / p.sprite.h,
      peito: p.peito,
      mao: p.mao,
      camadas: [],
    };
    const pd = { quadros: [quadro], fps: 0, laco: true };
    const poses: PosesResolvidas = new Map([
      ['parado' as const, new Map([['frente' as const, pd], ['perfil' as const, pd], ['costas' as const, pd]])],
    ]);
    return { poses, sprite: p.sprite };
  });
  return r.poses;
}
export const soltarReserva = (visual: VisualPersonagem): void =>
  cacheReserva.soltar(`yokai:${visual.forma}:${visual.cor}:${(visual.escala ?? 1).toFixed(2)}:${(visual.tracos ?? []).join(',')}`);
