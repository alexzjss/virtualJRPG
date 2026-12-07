// Operações de imagem RGBA usadas no pós-processo dos sprites: recorte de fundo, caixa pelo alfa, escala com alfa
// pré-multiplicado, colagem, espelho e o contorno de tinta da silhueta. Tudo em memória, sem dependências.
import type { Imagem } from './png';

export function criar(l: number, a: number): Imagem {
  return { l, a, px: new Uint8ClampedArray(l * a * 4) };
}

export function hex(c: string): [number, number, number] {
  const n = parseInt(c.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Caixa [x, y, l, a] dos pixels com alfa > limiar; null se a imagem está vazia. */
export function caixaAlfa(img: Imagem, limiar = 16): [number, number, number, number] | null {
  let x0 = img.l, y0 = img.a, x1 = -1, y1 = -1;
  for (let y = 0; y < img.a; y++) {
    for (let x = 0; x < img.l; x++) {
      if (img.px[(y * img.l + x) * 4 + 3] > limiar) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

export function recortar(img: Imagem, [x, y, l, a]: [number, number, number, number]): Imagem {
  const out = criar(l, a);
  for (let j = 0; j < a; j++) {
    const sy = y + j;
    if (sy < 0 || sy >= img.a) continue;
    for (let i = 0; i < l; i++) {
      const sx = x + i;
      if (sx < 0 || sx >= img.l) continue;
      const s = (sy * img.l + sx) * 4, d = (j * l + i) * 4;
      out.px[d] = img.px[s]; out.px[d + 1] = img.px[s + 1]; out.px[d + 2] = img.px[s + 2]; out.px[d + 3] = img.px[s + 3];
    }
  }
  return out;
}

export function espelhar(img: Imagem): Imagem {
  const out = criar(img.l, img.a);
  for (let y = 0; y < img.a; y++) for (let x = 0; x < img.l; x++) {
    const s = (y * img.l + x) * 4, d = (y * img.l + (img.l - 1 - x)) * 4;
    for (let k = 0; k < 4; k++) out.px[d + k] = img.px[s + k];
  }
  return out;
}

/** Escala por um fator (redução por média de área com alfa pré-multiplicado; ampliação bilinear). */
export function escalar(img: Imagem, fator: number): Imagem {
  const l = Math.max(1, Math.round(img.l * fator)), a = Math.max(1, Math.round(img.a * fator));
  const out = criar(l, a);
  const inv = 1 / fator;
  const n = Math.max(1, Math.ceil(inv)); // amostras por eixo
  const p = img.px;
  const amostra = (x: number, y: number, acc: number[]): void => {
    // bilinear pré-multiplicado
    const x0 = Math.max(0, Math.min(img.l - 1, Math.floor(x))), y0 = Math.max(0, Math.min(img.a - 1, Math.floor(y)));
    const x1 = Math.min(img.l - 1, x0 + 1), y1 = Math.min(img.a - 1, y0 + 1);
    const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
    const pesos = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
    const idx = [(y0 * img.l + x0) * 4, (y0 * img.l + x1) * 4, (y1 * img.l + x0) * 4, (y1 * img.l + x1) * 4];
    for (let k = 0; k < 4; k++) {
      const w = pesos[k], o = idx[k], al = p[o + 3] / 255;
      acc[0] += p[o] * al * w; acc[1] += p[o + 1] * al * w; acc[2] += p[o + 2] * al * w; acc[3] += al * w;
    }
  };
  const acc = [0, 0, 0, 0];
  for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) {
    acc[0] = acc[1] = acc[2] = acc[3] = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      amostra((x + (i + 0.5) / n) * inv - 0.5, (y + (j + 0.5) / n) * inv - 0.5, acc);
    }
    const d = (y * l + x) * 4, al = acc[3] / (n * n);
    if (al > 0.001) {
      out.px[d] = acc[0] / acc[3]; out.px[d + 1] = acc[1] / acc[3]; out.px[d + 2] = acc[2] / acc[3];
    }
    out.px[d + 3] = al * 255;
  }
  return out;
}

/** Cola `src` em `dst` na posição (x, y) com composição "over". */
export function colar(dst: Imagem, src: Imagem, x: number, y: number): void {
  for (let j = 0; j < src.a; j++) {
    const dy = y + j;
    if (dy < 0 || dy >= dst.a) continue;
    for (let i = 0; i < src.l; i++) {
      const dx = x + i;
      if (dx < 0 || dx >= dst.l) continue;
      const s = (j * src.l + i) * 4, d = (dy * dst.l + dx) * 4;
      const as = src.px[s + 3] / 255;
      if (as <= 0) continue;
      const ad = dst.px[d + 3] / 255;
      const ao = as + ad * (1 - as);
      for (let k = 0; k < 3; k++) dst.px[d + k] = (src.px[s + k] * as + dst.px[d + k] * ad * (1 - as)) / ao;
      dst.px[d + 3] = ao * 255;
    }
  }
}

/** A imagem tem fundo opaco? (borda quase toda opaca) */
export function fundoOpaco(img: Imagem): boolean {
  let opacos = 0, total = 0;
  const ver = (x: number, y: number) => { total++; if (img.px[(y * img.l + x) * 4 + 3] > 200) opacos++; };
  for (let x = 0; x < img.l; x += 4) { ver(x, 0); ver(x, img.a - 1); }
  for (let y = 0; y < img.a; y += 4) { ver(0, y); ver(img.l - 1, y); }
  return opacos / total > 0.6;
}

/** Cor dominante da borda (mediana por canal). */
export function corDaBorda(img: Imagem): [number, number, number] {
  const r: number[] = [], g: number[] = [], b: number[] = [];
  const ver = (x: number, y: number) => { const o = (y * img.l + x) * 4; r.push(img.px[o]); g.push(img.px[o + 1]); b.push(img.px[o + 2]); };
  for (let x = 0; x < img.l; x += 3) { ver(x, 0); ver(x, img.a - 1); }
  for (let y = 0; y < img.a; y += 3) { ver(0, y); ver(img.l - 1, y); }
  const med = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1];
  return [med(r), med(g), med(b)];
}

/**
 * Recorte de fundo por inundação a partir da borda: tira o que está ligado à borda e é parecido com a cor de fundo
 * (chroma key verde pedido no prompt, ou o branco/cinza que a IA insistir em pôr). Pixels de transição ganham alfa parcial
 * e perdem o vazamento da cor-chave. O interior (mesmo da mesma cor) fica, porque não toca a borda.
 */
export function recortarFundo(img: Imagem, tol = 48, suave = 40): Imagem {
  const out: Imagem = { l: img.l, a: img.a, px: new Uint8ClampedArray(img.px) };
  const [br, bg, bb] = corDaBorda(img);
  const dist = (o: number) => Math.hypot(img.px[o] - br, img.px[o + 1] - bg, img.px[o + 2] - bb);
  const visto = new Uint8Array(img.l * img.a);
  const pilha: number[] = [];
  const pôr = (x: number, y: number) => { const i = y * img.l + x; if (!visto[i]) { visto[i] = 1; pilha.push(i); } };
  for (let x = 0; x < img.l; x++) { pôr(x, 0); pôr(x, img.a - 1); }
  for (let y = 0; y < img.a; y++) { pôr(0, y); pôr(img.l - 1, y); }
  const chave = bg > br + 60 && bg > bb + 60; // verde de chroma: tira vazamento
  while (pilha.length) {
    const i = pilha.pop()!;
    const o = i * 4;
    const d = img.px[o + 3] < 20 ? 0 : dist(o);
    if (d > tol + suave) continue;
    if (d <= tol) out.px[o + 3] = 0;
    else {
      const f = (d - tol) / suave;
      out.px[o + 3] = Math.min(out.px[o + 3], f * 255);
      if (chave) out.px[o + 1] = Math.min(out.px[o + 1], Math.max(out.px[o], out.px[o + 2]));
      continue; // a borda da figura não propaga
    }
    const x = i % img.l, y = (i / img.l) | 0;
    if (x > 0) pôr(x - 1, y);
    if (x < img.l - 1) pôr(x + 1, y);
    if (y > 0) pôr(x, y - 1);
    if (y < img.a - 1) pôr(x, y + 1);
  }
  if (chave) {
    // vazamento verde em toda a figura (cabelo fino, franjas): limita G ao maior de R e B onde G domina muito
    for (let o = 0; o < out.px.length; o += 4) {
      const r = out.px[o], g = out.px[o + 1], b = out.px[o + 2];
      if (g > 150 && g > r * 1.6 && g > b * 1.6) out.px[o + 1] = Math.max(r, b);
    }
  }
  return out;
}

/** Zera ruído de alfa baixo e remove ilhas pequenas (manchas soltas da IA), mantendo partes grandes como arma solta. */
export function limparIlhas(img: Imagem, alfaMin = 10, fracaoMin = 0.002): Imagem {
  const out: Imagem = { l: img.l, a: img.a, px: new Uint8ClampedArray(img.px) };
  const n = img.l * img.a;
  for (let i = 0; i < n; i++) if (out.px[i * 4 + 3] < alfaMin) out.px[i * 4 + 3] = 0;
  const rotulo = new Int32Array(n).fill(-1);
  const tamanhos: number[] = [];
  const pilha: number[] = [];
  for (let i = 0; i < n; i++) {
    if (rotulo[i] >= 0 || out.px[i * 4 + 3] === 0) continue;
    const r = tamanhos.length;
    let t = 0;
    rotulo[i] = r; pilha.push(i);
    while (pilha.length) {
      const k = pilha.pop()!;
      t++;
      const x = k % img.l, y = (k / img.l) | 0;
      for (const [dx, dy] of VIZ4) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= img.l || ny >= img.a) continue;
        const v = ny * img.l + nx;
        if (rotulo[v] < 0 && out.px[v * 4 + 3] > 0) { rotulo[v] = r; pilha.push(v); }
      }
    }
    tamanhos.push(t);
  }
  const maior = tamanhos.reduce((m, t) => Math.max(m, t), 0);
  const minimo = Math.max(maior * 0.01, n * fracaoMin * 0.1);
  for (let i = 0; i < n; i++) if (rotulo[i] >= 0 && tamanhos[rotulo[i]] < minimo) out.px[i * 4 + 3] = 0;
  return out;
}
const VIZ4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Contorno de tinta por fora da silhueta (mandamento 1 da skill arte-anime: linha mais grossa na silhueta que nos detalhes).
 * Dilata o alfa `raio` px e pinta o anel com a tinta, por baixo da figura.
 */
export function contornoTinta(img: Imagem, raio: number, tinta = '#14171f'): Imagem {
  if (raio <= 0) return img;
  const [tr, tg, tb] = hex(tinta);
  const out = criar(img.l, img.a);
  const lim = Math.ceil(raio);
  const desloc: [number, number, number][] = [];
  for (let dy = -lim; dy <= lim; dy++) for (let dx = -lim; dx <= lim; dx++) {
    const d = Math.hypot(dx, dy);
    if (d <= raio + 0.5) desloc.push([dx, dy, d <= raio ? 1 : raio + 0.5 - d]);
  }
  // rejeição rápida: dilatação quadrada separável; só a borda calcula o disco
  const { l: L, a: A } = img;
  const linhaMax = new Uint8Array(L * A);
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
    let m = 0;
    for (let dx = -lim; dx <= lim; dx++) { const nx = x + dx; if (nx >= 0 && nx < L) { const v = img.px[(y * L + nx) * 4 + 3]; if (v > m) m = v; } }
    linhaMax[y * L + x] = m;
  }
  for (let y = 0; y < img.a; y++) for (let x = 0; x < img.l; x++) {
    let m = 0;
    const proprio = img.px[(y * L + x) * 4 + 3];
    if (proprio === 255) { const o = (y * L + x) * 4; out.px[o] = tr; out.px[o + 1] = tg; out.px[o + 2] = tb; out.px[o + 3] = 255; continue; }
    let quad = 0;
    for (let dy = -lim; dy <= lim; dy++) { const ny = y + dy; if (ny >= 0 && ny < A && linhaMax[ny * L + x] > quad) quad = linhaMax[ny * L + x]; }
    if (quad === 0) continue;
    for (const [dx, dy, w] of desloc) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= img.l || ny >= img.a) continue;
      const a = img.px[(ny * img.l + nx) * 4 + 3] * w;
      if (a > m) { m = a; if (m >= 255) break; }
    }
    const o = (y * img.l + x) * 4;
    out.px[o] = tr; out.px[o + 1] = tg; out.px[o + 2] = tb; out.px[o + 3] = m;
  }
  colar(out, img, 0, 0);
  return out;
}

/** Diferença média por pixel (0..1) entre duas imagens do mesmo tamanho (testes; achar quadros repetidos). */
export function diferenca(p: Imagem, q: Imagem): number {
  if (p.l !== q.l || p.a !== q.a) return 1;
  let s = 0;
  for (let i = 0; i < p.px.length; i++) s += Math.abs(p.px[i] - q.px[i]);
  return s / (p.px.length * 255);
}
