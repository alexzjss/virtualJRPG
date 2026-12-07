// Provedor FALSO: desenha silhuetas placeholder determinísticas, já no idioma visual do jogo (linha de tinta, cor chapada
// em 2 tons com sombra fria de corte duro, cabelo em mechas, capa), em cada pose/direção/quadro. Serve para testar o
// pipeline inteiro (recorte, pés, escala, atlas, manifesto, progresso) sem chave e sem custo. Varia de propósito a escala
// (±6%) e a posição (±3%) e, sem transparência, pinta fundo verde: o pós-processo precisa corrigir tudo isso.
import { criar, hex } from '../imagem';
import { codificarPng, type Imagem } from '../png';
import type { DicaQuadro, ImagemGerada, PedidoImagem, Provedor } from './tipos';

type P = [number, number];
interface Forma { parte: number; cor: string; caps?: [P, P, number][]; poli?: P[]; elipse?: [P, number, number] }

const PELE = '#f2d3b3';
const SOMBRA_FRIA = '#27345e';
const TINTA = '#14171f';

function misturar(a: string, b: string, t: number): [number, number, number] {
  const x = hex(a), y = hex(b);
  return [0, 1, 2].map((k) => Math.round(x[k] + (y[k] - x[k]) * t)) as [number, number, number];
}
function aHex(c: [number, number, number]): string {
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
function rng(s: number): () => number {
  let x = s >>> 0 || 1;
  return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Pose em ângulos (radianos, 0 = para baixo, + = para a frente) e deslocamentos, em "cabeças". */
interface Esqueleto { incl: number; agach: number; bF: [number, number]; bT: [number, number]; pF: [number, number]; pT: [number, number]; capa: number; cabelo: number; arma: number; deitado?: boolean; salto?: number }
const E = (incl: number, agach: number, bF: [number, number], bT: [number, number], pF: [number, number], pT: [number, number], capa = 0.2, cabelo = 0, arma = 0): Esqueleto =>
  ({ incl, agach, bF, bT, pF, pT, capa, cabelo, arma });

function esqueleto(pose: string, q: number): Esqueleto {
  switch (pose) {
    case 'andar': {
      const s = [0.45, 0.1, -0.45, -0.1][q % 4];
      return E(0.08, q % 2 ? 0.05 : 0.15, [-s * 0.9, -0.3], [s * 0.9, -0.3], [s, s < 0 ? 0.4 : 0.1], [-s, -s < 0 ? 0.4 : 0.1], 0.45, 0.3);
    }
    case 'ataque':
      return [
        E(-0.25, 0.5, [-1.3, -1.2], [0.6, -1], [0.35, 0.6], [-0.5, 0.5], 0.3, 0.2, -0.8),
        E(0.35, 0.35, [1.55, -0.05], [-0.9, -0.6], [0.7, 0.2], [-0.7, 0.3], 0.9, 0.8, 1.4),
        E(0.15, 0.25, [0.6, -0.3], [-0.4, -0.5], [0.5, 0.3], [-0.5, 0.3], 0.6, 0.4, 0.4),
      ][q % 3];
    case 'conjurar':
      return [
        E(0, 0.15, [0.4, -2.2], [-0.4, -2.2], [0.25, 0.1], [-0.25, 0.1], 0.35, 0.3),
        E(0.1, 0.2, [1.5, -0.1], [-0.6, -0.8], [0.4, 0.2], [-0.35, 0.2], 0.7, 0.9),
      ][q % 2];
    case 'atingido': return E(-0.45, 0.2, [-0.9, -0.2], [1.1, -0.4], [0.3, 0.3], [-0.35, 0.4], -0.4, -0.6);
    case 'aparar': return E(0.15, 0.55, [1.2, -1.6], [0.9, -1.8], [0.5, 0.7], [-0.6, 0.6], 0.3, 0.2, 1);
    case 'esquivar': { const e = E(-0.55, 0.35, [-0.8, -0.6], [0.9, -0.4], [-0.2, 0.9], [-0.9, 0.2], 0.9, 0.9); e.salto = 0.25; return e; }
    case 'caido': { const e = E(0, 0, [0.3, -0.2], [-0.2, -0.2], [0.05, 0.05], [-0.05, 0.1], 0.1, 0); e.deitado = true; return e; }
    case 'vitoria': return E(-0.05, 0, [0.15, -0.1], [-0.1, -0.1], [0.08, 0], [-0.08, 0], 0.5, 0.5, -0.2);
    default: return E(0, q % 2 ? 0.04 : 0, [0.5, -1.7], [0.35, -1.9], [0.25, 0.15], [-0.25, 0.15], q % 2 ? 0.12 : 0.22, q % 2 ? 0.1 : 0.25);
  }
}

/** Monta as formas do corpo em coordenadas de "cabeça" (origem nos pés, +y para cima, +x para a frente/direita). */
function corpo(dir: string, s: Esqueleto, cor: string): Forma[] {
  const roupa = aHex(misturar(cor, '#1a1d26', 0.55));
  const roupaClara = aHex(misturar(cor, '#e9e2d0', 0.15));
  const capa = aHex(misturar(cor, '#0b0d12', 0.72));
  const cabelo = aHex(misturar(cor, '#2a2d3a', 0.6));
  const lado = dir === 'perfil' ? 0 : 1; // frente/costas: membros afastados para os lados
  const fr = dir === 'perfil' ? 1 : 0.55; // quanto do "para a frente" vira deslocamento horizontal
  const quadril: P = [0, 3.4 - s.agach];
  const pescoco: P = [quadril[0] + Math.sin(s.incl) * 2.3, quadril[1] + Math.cos(s.incl) * 2.3];
  const cab: P = [pescoco[0] + Math.sin(s.incl) * 0.75, pescoco[1] + 0.75];
  const membro = (raiz: P, [a1, a2]: [number, number], l1: number, l2: number, sx: number): [P, P, P] => {
    const r: P = [raiz[0] + sx * 0.32 * lado, raiz[1]];
    const j: P = [r[0] + Math.sin(a1) * l1 * fr + sx * lado * Math.abs(Math.sin(a1)) * l1 * 0.35, r[1] - Math.cos(a1) * l1];
    const a = a1 + a2;
    const m: P = [j[0] + Math.sin(a) * l2 * fr + sx * lado * Math.abs(Math.sin(a)) * l2 * 0.3, j[1] - Math.cos(a) * l2];
    return [r, j, m];
  };
  const ombro: P = [pescoco[0] - Math.sin(s.incl) * 0.25, pescoco[1] - 0.25];
  const bF = membro(ombro, s.bF, 1.25, 1.15, 1);
  const bT = membro(ombro, s.bT, 1.25, 1.15, -1);
  const pF = membro(quadril, [s.pF[0], -s.pF[1]], 1.7, 1.7, 0.6);
  const pT = membro(quadril, [s.pT[0], -s.pT[1]], 1.7, 1.7, -0.6);
  // pés no chão: a perna mais baixa encosta em y = 0
  const capaPoli: P[] = [
    [ombro[0] - 0.75, ombro[1] + 0.1], [ombro[0] + 0.75 * lado + 0.1, ombro[1] + 0.1],
    [quadril[0] + 1.3 * lado + 0.2 - s.capa * 0.2, 1.1 + s.capa * 0.3], [quadril[0] - s.capa * 1.6 - 0.9, 0.9 + s.capa * 0.8],
  ];
  const tronco: P[] = [
    [ombro[0] - 0.72 * (lado ? 1 : 0.5), ombro[1] + 0.15], [ombro[0] + 0.72 * (lado ? 1 : 0.55), ombro[1] + 0.15],
    [quadril[0] + 0.55 * (lado ? 1 : 0.6), quadril[1] - 0.2], [quadril[0] - 0.55 * (lado ? 1 : 0.6), quadril[1] - 0.2],
  ];
  const mechas: P[] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const ang = Math.PI * (0.05 + (i / n) * 0.9);
    const r = i % 2 ? 0.72 : 1.05 + (i === 3 ? 0.2 : 0);
    const vento = -s.cabelo * 0.25 * (dir === 'perfil' ? 1 : 0.4);
    mechas.push([cab[0] + Math.cos(ang) * r * (dir === 'perfil' && i < 3 ? 1.25 : 1) + vento * (1 - i / n), cab[1] + 0.12 + Math.sin(ang) * r]);
  }
  mechas.push([cab[0] - 0.75, cab[1] - 0.45], [cab[0] + 0.75, cab[1] - 0.45]);
  if (dir === 'costas') mechas.push([cab[0] + 0.55, cab[1] - 0.75], [cab[0] - 0.55, cab[1] - 0.75]);
  const fz: Forma[] = [];
  const atras = dir !== 'costas';
  if (atras) fz.push({ parte: 1, cor: capa, poli: capaPoli });
  fz.push({ parte: 2, cor: roupa, caps: [[bT[0], bT[1], 0.26], [bT[1], bT[2], 0.22]] });
  fz.push({ parte: 3, cor: '#20222c', caps: [[pT[0], pT[1], 0.34], [pT[1], pT[2], 0.28]] });
  fz.push({ parte: 4, cor: '#20222c', caps: [[pF[0], pF[1], 0.34], [pF[1], pF[2], 0.28]] });
  fz.push({ parte: 5, cor: roupa, poli: tronco });
  fz.push({ parte: 6, cor: roupaClara, caps: [[[quadril[0] - 0.5, quadril[1] - 0.1], [quadril[0] + 0.5, quadril[1] - 0.1], 0.1]] });
  fz.push({ parte: 7, cor: PELE, elipse: [cab, 0.62, 0.72] });
  fz.push({ parte: 8, cor: cabelo, poli: mechas });
  if (!atras) fz.push({ parte: 1, cor: capa, poli: capaPoli });
  fz.push({ parte: 9, cor: roupa, caps: [[bF[0], bF[1], 0.27], [bF[1], bF[2], 0.23]] });
  fz.push({ parte: 10, cor: PELE, elipse: [bF[2], 0.24, 0.24] });
  if (s.arma) {
    const m = bF[2];
    const a = Math.atan2(bF[2][1] - bF[1][1], bF[2][0] - bF[1][0]) + s.arma * 0.3;
    fz.push({ parte: 11, cor: '#c9ccd6', caps: [[m, [m[0] + Math.cos(a) * 2.6, m[1] + Math.sin(a) * 2.6], 0.07]] });
  }
  if (dir === 'frente') {
    const yOlho = cab[1] - 0.05;
    fz.push({ parte: 12, cor: TINTA, elipse: [[cab[0] - 0.24, yOlho], 0.11, 0.15] }, { parte: 12, cor: TINTA, elipse: [[cab[0] + 0.24, yOlho], 0.11, 0.15] });
    fz.push({ parte: 13, cor: cor, elipse: [[cab[0] - 0.24, yOlho - 0.03], 0.06, 0.08] }, { parte: 13, cor: cor, elipse: [[cab[0] + 0.24, yOlho - 0.03], 0.06, 0.08] });
  } else if (dir === 'perfil') {
    fz.push({ parte: 12, cor: TINTA, elipse: [[cab[0] + 0.38, cab[1] - 0.05], 0.08, 0.14] });
  }
  // pé mais baixo em y = 0
  let menor = Infinity;
  for (const f of fz) for (const p of f.caps?.flatMap((c) => [c[0], c[1]]) ?? []) menor = Math.min(menor, p[1] - 0.3);
  const dy = -menor + (s.salto ?? 0);
  return fz.map((f) => ({
    ...f,
    caps: f.caps?.map(([a, b, r]) => [[a[0], a[1] + dy], [b[0], b[1] + dy], r]),
    poli: f.poli?.map(([x, y]) => [x, y + dy]),
    elipse: f.elipse ? [[f.elipse[0][0], f.elipse[0][1] + dy], f.elipse[1], f.elipse[2]] : undefined,
  }));
}

function dentroPoli(x: number, y: number, p: P[]): boolean {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  }
  return d;
}
function distSeg(x: number, y: number, a: P, b: P): number {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t);
}

/** Rasteriza as formas: id de parte por pixel, cor chapada, sombra fria de corte duro, brilho no cabelo e linha interna. */
function desenhar(img: Imagem, formas: Forma[], ox: number, oy: number, esc: number, deitado: boolean, espelho = false): void {
  const { l, a } = img;
  const parte = new Int16Array(l * a).fill(-1);
  const corDe: string[] = [];
  const paraTela = (p: P): P => {
    let [x, y] = p;
    if (deitado) [x, y] = [3.4 - y, x * 0.35 + 0.55];
    if (espelho) x = -x;
    return [ox + x * esc, oy - y * esc];
  };
  formas.forEach((f, k) => {
    corDe[k] = f.cor;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const pts: P[] = [];
    const caps = f.caps?.map(([p, q, r]) => [paraTela(p), paraTela(q), r * esc] as [P, P, number]);
    const poli = f.poli?.map(paraTela);
    const el = f.elipse ? { c: paraTela(f.elipse[0]), rx: f.elipse[1] * esc, ry: f.elipse[2] * esc } : undefined;
    if (deitado && el) [el.rx, el.ry] = [el.ry, el.rx];
    for (const c of caps ?? []) pts.push([c[0][0] - c[2], c[0][1] - c[2]], [c[0][0] + c[2], c[0][1] + c[2]], [c[1][0] - c[2], c[1][1] - c[2]], [c[1][0] + c[2], c[1][1] + c[2]]);
    for (const p of poli ?? []) pts.push(p);
    if (el) pts.push([el.c[0] - el.rx, el.c[1] - el.ry], [el.c[0] + el.rx, el.c[1] + el.ry]);
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(a - 1, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(l - 1, Math.ceil(x1)); x++) {
        let dentro = false;
        if (caps) dentro = caps.some(([p, q, r]) => distSeg(x, y, p, q) <= r);
        if (!dentro && poli) dentro = dentroPoli(x, y, poli);
        if (!dentro && el) dentro = ((x - el.c[0]) / el.rx) ** 2 + ((y - el.c[1]) / el.ry) ** 2 <= 1;
        if (dentro) parte[y * l + x] = k;
      }
    }
  });
  const k = Math.max(2, Math.round(esc * 0.14)); // largura da faixa de sombra (luz do alto à esquerda)
  const linha = Math.max(1, Math.round(esc * 0.03));
  for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) {
    const i = y * l + x;
    const p = parte[i];
    if (p < 0) continue;
    const o = i * 4;
    const mesma = (dx: number, dy: number) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < l && ny < a && formas[parte[ny * l + nx]]?.parte === formas[p].parte;
    };
    let c = hex(corDe[p]);
    const ehCabelo = formas[p].parte === 8;
    if (!mesma(-k, -k) && formas[p].parte !== 12) c = misturar(corDe[p], SOMBRA_FRIA, 0.45); // sombra de corte duro e fria
    else if (ehCabelo && !mesma(k, k) && !mesma(0, Math.round(k * 1.6))) c = misturar(corDe[p], '#e9e2d0', 0.35); // faixa de brilho
    // linha interna fina entre partes diferentes
    if (!mesma(linha, 0) || !mesma(0, linha)) {
      const vx = parte[y * l + Math.min(l - 1, x + linha)], vy = parte[Math.min(a - 1, y + linha) * l + x];
      if ((vx >= 0 && formas[vx].parte !== formas[p].parte) || (vy >= 0 && formas[vy].parte !== formas[p].parte)) c = hex(TINTA);
    }
    img.px[o] = c[0]; img.px[o + 1] = c[1]; img.px[o + 2] = c[2]; img.px[o + 3] = 255;
  }
}

/** Contorno de 2 px por fora (a tinta grossa da silhueta), direto no quadro. */
function contornar(img: Imagem, r: number): void {
  const { l, a, px } = img;
  const alfa = new Uint8Array(l * a);
  for (let i = 0; i < l * a; i++) alfa[i] = px[i * 4 + 3];
  const t = hex(TINTA);
  for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) {
    const i = y * l + x;
    if (alfa[i]) continue;
    let perto = false;
    for (let dy = -r; dy <= r && !perto; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < l && ny < a && alfa[ny * l + nx] && dx * dx + dy * dy <= r * r) { perto = true; break; }
    }
    if (perto) { px[i * 4] = t[0]; px[i * 4 + 1] = t[1]; px[i * 4 + 2] = t[2]; px[i * 4 + 3] = 255; }
  }
}

export function desenharFalso(l: number, a: number, dica: DicaQuadro, transparente: boolean, semente: number): Imagem {
  const img = criar(l, a);
  const r = rng(semente);
  const cor = dica.cor ?? '#8c1c2c';
  const variar = dica.tipo === 'quadro' || dica.tipo === 'camada';
  const escala = (variar ? 0.94 + r() * 0.12 : 1) * (a * 0.8) / 7.4;
  const ox = l / 2 + (variar ? (r() - 0.5) * 0.06 * l : 0);
  const oy = a * 0.95 + (variar ? (r() - 0.5) * 0.04 * a : 0);
  if (dica.tipo === 'ficha') {
    const esc = (a * 0.8) / 7.4;
    (['frente', 'perfil', 'costas'] as const).forEach((d, i) => desenhar(img, corpo(d, esqueleto('parado', 0), cor), l * (0.18 + i * 0.32), a * 0.95, esc, false));
  } else if (dica.tipo === 'retrato') {
    desenhar(img, corpo('perfil', esqueleto('parado', 0), cor), l * 0.5, a * 2.05, a / 3.2, false);
  } else {
    const s = esqueleto(dica.pose ?? 'parado', dica.quadro ?? 0);
    let formas = corpo(dica.dir ?? 'frente', s, cor);
    if (dica.tipo === 'camada') formas = formas.filter((f) => f.parte === (dica.parte === 'cabelo' ? 8 : dica.parte === 'arma' ? 11 : 1));
    desenhar(img, formas, ox, oy, escala, !!s.deitado);
  }
  contornar(img, Math.max(2, Math.round(a / 400)));
  if (!transparente) {
    for (let o = 0; o < img.px.length; o += 4) {
      if (img.px[o + 3] === 0) { img.px[o] = 0; img.px[o + 1] = 255; img.px[o + 2] = 0; img.px[o + 3] = 255; }
    }
  }
  return img;
}

export function criarFalso(opcoes: { transparente?: boolean; atrasoMs?: number; /** fração do tamanho pedido (padrão 0,5) */ fator?: number } = {}): Provedor {
  const nativo = opcoes.transparente ?? false;
  return {
    nome: 'falso',
    transparenteNativo: nativo,
    custoEstimado: () => 0,
    async gerar(p: PedidoImagem): Promise<ImagemGerada> {
      if (opcoes.atrasoMs) await new Promise((ok) => setTimeout(ok, opcoes.atrasoMs));
      // escala menor para o teste ser rápido: o pipeline reamostra tudo para o tamanho do quadro
      const f = opcoes.fator ?? 0.5;
      const l = Math.round(p.largura * f), a = Math.round(p.altura * f);
      const img = desenharFalso(l, a, p.dica, nativo && p.transparente, p.semente);
      return { png: codificarPng(img), custoUsd: 0, comAlfa: nativo && p.transparente, modelo: 'falso' };
    },
  };
}
