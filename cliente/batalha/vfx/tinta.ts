// Pintura ukiyo-e dos 13 elementos (skill animacao-kimetsu): texturas geradas em canvas no primeiro uso (sem arquivos),
// uma FITA ladrilhável por elemento (512×128: corpo em 2 tons + miolo claro + contorno de tinta irregular) e uma FLOR
// (256²: a forma em que o rastro "floresce" no impacto). O material recorta por limiar (sem transparência suave),
// rola a textura e se desfaz em manchas; quem anima passa o tempo em passos de 12 qps.
import * as THREE from 'three';
import { CORES_ELEMENTO } from '../../nucleo/cel';
import type { Elemento } from '../../../shared/tipos';

export const TINTA = '#0b0d12';
const PAPEL = '#e9e2d0';
const L = 512;
const A = 128;
const FONTE_KANJI = '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", "MS Mincho", serif';

type G = CanvasRenderingContext2D;
type Borda = 'lingua' | 'garra' | 'zig' | 'onda' | 'bloco' | 'cristal' | 'pincel' | 'gota' | 'bolha';

/** ruído determinístico 0..1 */
const h1 = (i: number, s = 0): number => {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** traça uma borda de dentes de x=-w a L+w na linha `y`; saliências para `dir` (-1 sobe, +1 desce). Periódica em L. */
function tracarBorda(g: G, forma: Borda, y: number, amp: number, n: number, dir: number, semente: number): void {
  const w = L / n;
  g.moveTo(-w, y);
  for (let i = -1; i <= n; i++) {
    const x = i * w;
    const a = dir * amp * (0.55 + 0.45 * h1((i + n) % n, semente));
    switch (forma) {
      case 'lingua':
        g.quadraticCurveTo(x - w * 0.05, y + a * 0.6, x + w * 0.15, y + a);
        g.quadraticCurveTo(x + w * 0.45, y + a * 0.35, x + w, y);
        break;
      case 'garra':
        g.quadraticCurveTo(x + w * 0.05, y + a, x + w * 0.35, y + a);
        g.lineTo(x + w * 0.25, y + a * 0.6);
        g.lineTo(x + w * 0.47, y + a * 0.8);
        g.lineTo(x + w * 0.43, y + a * 0.42);
        g.lineTo(x + w * 0.64, y + a * 0.62);
        g.lineTo(x + w * 0.62, y + a * 0.24);
        g.quadraticCurveTo(x + w * 0.85, y + a * 0.3, x + w, y);
        break;
      case 'zig':
        g.lineTo(x + w * 0.3, y + a);
        g.lineTo(x + w * 0.45, y + a * 0.3);
        g.lineTo(x + w * 0.75, y + a * 0.8);
        g.lineTo(x + w, y);
        break;
      case 'onda':
        g.quadraticCurveTo(x + w * 0.25, y + a, x + w * 0.5, y + a * 0.5);
        g.quadraticCurveTo(x + w * 0.75, y, x + w, y);
        break;
      case 'bloco':
        g.lineTo(x + w * 0.1, y + a);
        g.lineTo(x + w * 0.7, y + a * 0.85);
        g.lineTo(x + w * 0.76, y + a * 0.2);
        g.lineTo(x + w, y);
        break;
      case 'cristal':
        g.lineTo(x + w * 0.35, y + a);
        g.lineTo(x + w * 0.55, y + a * 0.2);
        g.lineTo(x + w * 0.75, y + a * 0.6);
        g.lineTo(x + w * 0.9, y + a * 0.1);
        g.lineTo(x + w, y);
        break;
      case 'pincel':
        g.lineTo(x + w * 0.22, y + a * 0.5);
        g.lineTo(x + w * 0.3, y + a * 0.1);
        g.lineTo(x + w * 0.66, y + a * 0.7);
        g.lineTo(x + w * 0.74, y + a * 0.15);
        g.lineTo(x + w, y);
        break;
      case 'gota':
        g.quadraticCurveTo(x + w * 0.5, y + a * 0.25, x + w * 0.6, y + a);
        g.quadraticCurveTo(x + w * 0.75, y + a * 0.3, x + w, y);
        break;
      case 'bolha':
        g.quadraticCurveTo(x + w * 0.08, y + a, x + w * 0.5, y + a);
        g.quadraticCurveTo(x + w * 0.92, y + a, x + w, y);
        break;
    }
  }
}

interface DefFita {
  topo: [Borda, number, number];
  base: [Borda, number, number];
  /** borda clara por fora do corpo (espuma, geada) */
  orla?: string;
  claro: string;
  detalhe?: (g: G, cor: string, cor2: string) => void;
}

/** polilinha periódica em zigue-zague pelo meio da fita */
function zigue(g: G, y: number, amp: number, passo: number, dx = 0, dy = 0): void {
  g.beginPath();
  for (let i = -1, x = -passo; x <= L + passo; i++, x += passo) {
    const yy = y + (i % 2 ? amp : -amp) * (0.5 + 0.5 * h1((i + 64) % (L / passo), 9)) + dy;
    if (i === -1) g.moveTo(x + dx, yy);
    else g.lineTo(x + dx, yy);
  }
}

const FITAS: Record<Elemento, DefFita> = {
  indra: {
    topo: ['zig', 8, 30], base: ['zig', 8, 26], claro: '#fff7c0',
    detalhe: (g) => {
      g.lineJoin = 'miter';
      g.strokeStyle = TINTA;
      g.lineWidth = 11;
      zigue(g, 66, 20, 32, 5, 6);
      g.stroke();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 7;
      zigue(g, 66, 20, 32);
      g.stroke();
    },
  },
  fuhaku: {
    topo: ['onda', 4, 30], base: ['lingua', 8, 22], claro: '#d8ffe9',
    detalhe: (g, _c, cor2) => {
      g.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const cx = 64 + k * 128;
        const cy = 62 + (k % 2 ? 8 : -6);
        for (const [cor, lw] of [[cor2, 8], ['#ffffff', 4]] as const) {
          g.strokeStyle = cor;
          g.lineWidth = lw;
          g.beginPath();
          for (let i = 0; i <= 40; i++) {
            const a = (i / 40) * Math.PI * 4.2;
            const r = 3 + (i / 40) * 24;
            const x = cx + Math.cos(a) * r;
            const y = cy + Math.sin(a) * r * 0.8;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.lineTo(cx + 70, cy - 8);
          g.stroke();
        }
      }
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      for (let k = 0; k < 8; k++) {
        g.beginPath();
        g.moveTo(k * 64 + 8, 34 + (k % 3) * 4);
        g.lineTo(k * 64 + 44, 32 + (k % 3) * 4);
        g.stroke();
      }
    },
  },
  hiruko: {
    topo: ['bolha', 8, 26], base: ['gota', 8, 30], claro: '#d8ff6a',
    detalhe: (g) => {
      // veias escuras ramificadas
      g.strokeStyle = '#1f4a10';
      g.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const x = k * 128 + 10;
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(x, 70);
        g.quadraticCurveTo(x + 40, 50, x + 78, 68);
        g.quadraticCurveTo(x + 100, 80, x + 128, 70);
        g.stroke();
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x + 40, 58);
        g.lineTo(x + 58, 36);
        g.moveTo(x + 80, 68);
        g.lineTo(x + 96, 96);
        g.moveTo(x + 20, 66);
        g.lineTo(x + 30, 90);
        g.stroke();
      }
      // bolhas claras com contorno
      for (let k = 0; k < 9; k++) {
        const x = (k * 57 + 20) % L;
        const y = 44 + h1(k, 3) * 44;
        const r = 5 + h1(k, 5) * 7;
        for (const dx of [-L, 0, L]) {
          g.beginPath();
          g.arc(x + dx, y, r, 0, Math.PI * 2);
          g.fillStyle = '#d8ff6a';
          g.fill();
          g.lineWidth = 3;
          g.strokeStyle = TINTA;
          g.stroke();
          g.beginPath();
          g.arc(x + dx - r * 0.3, y - r * 0.3, r * 0.25, 0, Math.PI * 2);
          g.fillStyle = '#ffffff';
          g.fill();
        }
      }
    },
  },
  kagutsuchi: {
    topo: ['lingua', 8, 32], base: ['lingua', 4, 26], claro: '#ffd23a',
    detalhe: (g) => {
      g.fillStyle = '#fff7c0';
      g.beginPath();
      tracarBorda(g, 'lingua', 62, 10, 8, -1, 4);
      g.lineTo(L + 64, 72);
      g.lineTo(-64, 72);
      g.fill();
    },
  },
  susanoo: {
    topo: ['garra', 4, 32], base: ['onda', 8, 20], orla: '#ffffff', claro: '#bfe6ff',
    detalhe: (g, _c, cor2) => {
      // linhas de corrente de Hokusai
      g.lineCap = 'round';
      for (let j = 0; j < 3; j++) {
        g.strokeStyle = j === 1 ? '#ffffff' : cor2;
        g.lineWidth = j === 1 ? 3 : 4;
        g.beginPath();
        tracarBorda(g, 'onda', 54 + j * 12, 9, 4, j % 2 ? 1 : -1, 6 + j);
        g.stroke();
      }
    },
  },
  atlas: {
    topo: ['bloco', 8, 28], base: ['bloco', 4, 24], claro: '#f0d48a',
    detalhe: (g) => {
      g.strokeStyle = TINTA;
      g.lineWidth = 3;
      g.lineJoin = 'miter';
      for (let k = 0; k < 8; k++) {
        const x = k * 64 + 12;
        g.beginPath();
        g.moveTo(x, 22);
        g.lineTo(x + 10, 50);
        g.lineTo(x - 4, 72);
        g.lineTo(x + 8, 108);
        g.stroke();
        g.beginPath();
        g.moveTo(x + 10, 50);
        g.lineTo(x + 40, 44);
        g.stroke();
      }
    },
  },
  amaterasu: {
    topo: ['cristal', 8, 28], base: ['cristal', 8, 26], claro: '#ffffff',
    detalhe: (g) => {
      // raios finos e discos de ouro
      g.fillStyle = '#f5b83a';
      for (let k = 0; k < 16; k++) {
        const x = k * 32;
        g.beginPath();
        g.moveTo(x, 64);
        g.lineTo(x + 30, 30 + (k % 2) * 60);
        g.lineTo(x + 22, 64);
        g.fill();
      }
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.arc(k * 128 + 70, 64, 11, 0, Math.PI * 2);
        g.fillStyle = '#ffffff';
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = '#c8802a';
        g.stroke();
      }
    },
  },
  tsukuyomi: {
    topo: ['onda', 8, 26], base: ['lingua', 8, 28], claro: '#b8a8ff',
    detalhe: (g, cor) => {
      for (let k = 0; k < 4; k++) {
        const x = k * 128 + 60;
        g.beginPath();
        g.arc(x, 62, 22, 0, Math.PI * 2);
        g.fillStyle = '#f0eaff';
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = TINTA;
        g.stroke();
        g.beginPath();
        g.arc(x + 12, 56, 19, 0, Math.PI * 2);
        g.fillStyle = cor;
        g.fill();
      }
    },
  },
  shukketsu: {
    topo: ['gota', 8, 22], base: ['gota', 8, 34], claro: '#ff6a7a',
    detalhe: (g) => {
      // pinceladas de caligrafia: fusos escuros e um fio claro
      g.fillStyle = '#5a0618';
      for (let k = 0; k < 6; k++) {
        const x = (k * 86) % L;
        const y = 50 + h1(k, 2) * 30;
        for (const dx of [-L, 0, L]) {
          g.beginPath();
          g.moveTo(x + dx, y);
          g.quadraticCurveTo(x + dx + 40, y - 9, x + dx + 92, y + 3);
          g.quadraticCurveTo(x + dx + 40, y + 7, x + dx, y);
          g.fill();
        }
      }
      g.strokeStyle = '#ffd0d0';
      g.lineWidth = 2.5;
      g.beginPath();
      tracarBorda(g, 'onda', 52, 6, 4, -1, 8);
      g.stroke();
    },
  },
  frio: {
    topo: ['cristal', 8, 30], base: ['cristal', 8, 28], orla: '#ffffff', claro: '#ffffff',
    detalhe: (g) => {
      g.strokeStyle = '#3a6ab8';
      g.lineWidth = 2.5;
      for (let k = 0; k < 16; k++) {
        const x = k * 32;
        g.beginPath();
        g.moveTo(x + 10, 18);
        g.lineTo(x + 22, 64);
        g.lineTo(x + 6, 112);
        g.moveTo(x + 22, 64);
        g.lineTo(x + 54, 60);
        g.stroke();
      }
    },
  },
  aura: {
    topo: ['lingua', 8, 30], base: ['lingua', 8, 24], claro: '#e8fbff',
    detalhe: (g) => {
      g.fillStyle = '#ffffff';
      g.beginPath();
      tracarBorda(g, 'lingua', 60, 9, 8, -1, 5);
      g.lineTo(L + 64, 70);
      g.lineTo(-64, 70);
      g.fill();
    },
  },
  oculto: {
    topo: ['pincel', 8, 22], base: ['gota', 8, 30], claro: '#5a1a8c',
    detalhe: (g) => {
      g.font = `900 34px ${FONTE_KANJI}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 5;
      g.strokeStyle = TINTA;
      g.fillStyle = '#eadcff';
      '呪禁縛封'.split('').forEach((c, k) => {
        g.strokeText(c, k * 128 + 64, 66);
        g.fillText(c, k * 128 + 64, 66);
      });
      g.setLineDash([10, 8]);
      g.lineWidth = 3;
      g.strokeStyle = '#eadcff';
      for (const y of [42, 90]) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(L, y);
        g.stroke();
      }
      g.setLineDash([]);
    },
  },
  fis: {
    topo: ['pincel', 16, 16], base: ['pincel', 16, 18], claro: '#ffffff',
    detalhe: (g) => {
      // pincel seco: falhas horizontais abertas no corpo
      g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 14; k++) {
        const x = (k * 91) % L;
        const y = 40 + h1(k, 1) * 50;
        const c = 30 + h1(k, 2) * 60;
        for (const dx of [-L, 0, L]) g.fillRect(x + dx, y, c, 2.5);
      }
      g.globalCompositeOperation = 'source-atop';
    },
  },
};

function sombraDe(cor: string): string {
  const c = new THREE.Color(cor);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h < 0.2 ? (hsl.h + 0.95) % 1 : (hsl.h + 0.06) % 1, Math.min(1, hsl.s * 1.1 + 0.1), hsl.l * 0.55);
  c.lerp(new THREE.Color('#3a1a7a'), 0.2);
  return `#${c.getHexString()}`;
}

function desenharFita(g: G, el: Elemento): void {
  const d = FITAS[el];
  const cor = CORES_ELEMENTO[el];
  const cor2 = sombraDe(cor);
  const yT = 48;
  const yB = 80;
  const corpo = (dy: number, k: number) => {
    g.beginPath();
    tracarBorda(g, d.topo[0], yT + dy, d.topo[2] * k, d.topo[1], -1, 1);
    g.lineTo(L + 80, 64);
    g.lineTo(-80, 64);
    g.fill();
    g.beginPath();
    tracarBorda(g, d.base[0], yB, d.base[2], d.base[1], 1, 2);
    g.lineTo(L + 80, 63);
    g.lineTo(-80, 63);
    g.fill();
  };
  if (d.orla) {
    g.fillStyle = d.orla;
    corpo(0, 1);
    g.fillStyle = cor;
    g.globalCompositeOperation = 'source-atop';
    corpo(13, 0.7);
  } else {
    g.fillStyle = cor;
    corpo(0, 1);
  }
  // 2 tons + miolo claro, pintados só por dentro do corpo
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = cor2;
  g.beginPath();
  tracarBorda(g, d.base[0], 82, 9, d.base[1], -1, 3);
  g.lineTo(L + 80, A);
  g.lineTo(-80, A);
  g.fill();
  g.fillStyle = d.claro;
  g.beginPath();
  tracarBorda(g, d.topo[0], 58, 7, d.topo[1], -1, 4);
  g.lineTo(L + 80, 70);
  g.lineTo(-80, 70);
  g.fill();
  d.detalhe?.(g, cor, cor2);
  // contorno de tinta nas duas bordas
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = TINTA;
  g.lineWidth = 6;
  g.lineJoin = 'round';
  g.beginPath();
  tracarBorda(g, d.topo[0], yT, d.topo[2], d.topo[1], -1, 1);
  g.stroke();
  g.beginPath();
  tracarBorda(g, d.base[0], yB, d.base[2], d.base[1], 1, 2);
  g.stroke();
}

// ---------- flores (a forma do impacto) ----------
const pintar = (g: G, cor: string, lw = 7): void => {
  g.fillStyle = cor;
  g.fill();
  if (lw > 0) {
    g.lineWidth = lw;
    g.strokeStyle = TINTA;
    g.lineJoin = 'round';
    g.stroke();
  }
};
/** curva polar fechada r(θ) */
function polar(g: G, cx: number, cy: number, r: (a: number) => number, n = 72): void {
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r(a);
    if (i === 0) g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    else g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}
function estrela(g: G, cx: number, cy: number, n: number, r1: number, r2: number, sem = 0): void {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? r2 : r1 * (0.7 + 0.3 * h1(i, sem));
    if (i === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}
/** gota/língua apontada no ângulo `a` (0 = para cima) */
function lingua(g: G, cx: number, cy: number, a: number, comp: number, larg: number): void {
  g.save();
  g.translate(cx, cy);
  g.rotate(a);
  g.beginPath();
  g.moveTo(-larg / 2, 0);
  g.quadraticCurveTo(-larg * 0.75, -comp * 0.55, larg * 0.15, -comp);
  g.quadraticCurveTo(larg * 0.2, -comp * 0.5, larg / 2, 0);
  g.closePath();
  g.restore();
}

function desenharFlor(g: G, el: Elemento): void {
  const cor = CORES_ELEMENTO[el];
  const cor2 = sombraDe(cor);
  const c = 128;
  switch (el) {
    case 'indra': {
      // relâmpago ramificado: braços em zigue-zague a partir do centro
      const bracos: [number, number][][] = [];
      for (let b = 0; b < 6; b++) {
        const a0 = (b / 6) * Math.PI * 2 + 0.3;
        const pts: [number, number][] = [[c, c]];
        for (let i = 1; i <= 4; i++) {
          const r = i * 27 + h1(b, i) * 8;
          const a = a0 + (i % 2 ? 0.32 : -0.24) * (0.6 + h1(b * 7, i));
          pts.push([c + Math.cos(a) * r, c + Math.sin(a) * r]);
        }
        bracos.push(pts);
        if (b % 2 === 0) bracos.push([pts[2], [pts[2][0] + Math.cos(a0 + 1) * 34, pts[2][1] + Math.sin(a0 + 1) * 34], [pts[2][0] + Math.cos(a0 + 0.5) * 58, pts[2][1] + Math.sin(a0 + 0.5) * 58]]);
      }
      g.lineJoin = 'miter';
      for (const [corT, lw] of [[TINTA, 17], [cor, 10], ['#ffffff', 4]] as const) {
        g.strokeStyle = corT;
        g.lineWidth = lw;
        for (const pts of bracos) {
          g.beginPath();
          pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.stroke();
        }
      }
      estrela(g, c, c, 7, 34, 14, 3);
      pintar(g, '#ffffff', 5);
      break;
    }
    case 'kagutsuchi':
    case 'aura': {
      const claro = el === 'aura' ? '#ffffff' : '#ffd23a';
      const angs = [-1.0, -0.5, 0, 0.5, 1.0];
      angs.forEach((a, i) => {
        lingua(g, c + a * 34, 214, a * 0.55, 150 + (i % 2 ? 30 : 0) - Math.abs(a) * 40, 64);
        pintar(g, i % 2 ? cor : cor2, 7);
      });
      angs.forEach((a, i) => {
        lingua(g, c + a * 34, 214, a * 0.55, 92 + (i % 2 ? 20 : 0) - Math.abs(a) * 26, 36);
        pintar(g, claro, 0);
      });
      lingua(g, c, 214, 0, 54, 26);
      pintar(g, '#ffffff', 0);
      break;
    }
    case 'susanoo': {
      // crista da Grande Onda: orla branca de garras por fora, corpo azul por dentro, gotas soltas
      const onda = (r0: number) => (a: number) => {
        const cima = Math.sin(a) < 0.25;
        const garra = Math.pow(Math.abs(Math.sin(a * 6.5)), 0.6);
        return r0 * (cima ? 0.78 + 0.3 * garra : 0.62);
      };
      polar(g, c, c + 18, onda(104), 120);
      pintar(g, '#ffffff', 7);
      polar(g, c, c + 30, (a) => 80 * (Math.sin(a) < 0.25 ? 0.86 + 0.12 * Math.sin(a * 6.5) : 0.72));
      pintar(g, cor, 5);
      polar(g, c + 6, c + 56, (a) => 34 * (1 + 0.12 * Math.sin(a * 4)));
      pintar(g, '#1a3fa8', 0);
      g.strokeStyle = '#bfe6ff';
      g.lineWidth = 4;
      for (const r of [56, 68]) {
        g.beginPath();
        g.arc(c, c + 34, r, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      }
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(30 + i * 40, 22 + h1(i, 4) * 26, 6 + h1(i, 1) * 5, 0, Math.PI * 2);
        pintar(g, '#ffffff', 4);
      }
      break;
    }
    case 'fuhaku': {
      const espiral = (dx: number, dy: number) => {
        g.beginPath();
        for (let i = 0; i <= 70; i++) {
          const a = (i / 70) * Math.PI * 4.6;
          const r = 8 + (i / 70) * 96;
          const x = c + dx + Math.cos(a) * r;
          const y = c + dy + Math.sin(a) * r;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
      };
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (const [corT, lw, dx] of [[TINTA, 30, 0], [cor, 20, 0], [cor2, 7, 5], ['#ffffff', 5, -4]] as const) {
        g.strokeStyle = corT;
        g.lineWidth = lw;
        espiral(dx, dx);
        g.stroke();
      }
      break;
    }
    case 'hiruko': {
      polar(g, c, c, (a) => 96 * (1 + 0.14 * Math.sin(a * 5) + 0.09 * Math.sin(a * 9 + 1)));
      pintar(g, cor2, 8);
      polar(g, c - 4, c - 6, (a) => 68 * (1 + 0.16 * Math.sin(a * 5 + 0.4) + 0.08 * Math.sin(a * 11)));
      pintar(g, cor, 0);
      g.strokeStyle = '#1f4a10';
      g.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + 0.4;
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(c, c);
        g.quadraticCurveTo(c + Math.cos(a + 0.5) * 50, c + Math.sin(a + 0.5) * 50, c + Math.cos(a) * 92, c + Math.sin(a) * 92);
        g.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9;
        const r = 30 + h1(i, 2) * 60;
        const rb = 9 + h1(i, 6) * 12;
        g.beginPath();
        g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, rb, 0, Math.PI * 2);
        pintar(g, '#d8ff6a', 4);
        g.beginPath();
        g.arc(c + Math.cos(a) * r - rb * 0.3, c + Math.sin(a) * r - rb * 0.3, rb * 0.28, 0, Math.PI * 2);
        pintar(g, '#ffffff', 0);
      }
      break;
    }
    case 'atlas':
    case 'frio': {
      // lascas/cristais em leque, cada um com uma face clara e uma escura
      const frio = el === 'frio';
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (i - 3) * 0.42;
        const comp = (i % 2 ? 84 : 112) - Math.abs(i - 3) * 6;
        const larg = frio ? 20 : 30;
        const bx = c + (i - 3) * 14;
        const by = 196;
        const px = bx + Math.cos(a) * comp;
        const py = by + Math.sin(a) * comp;
        const nx = -Math.sin(a) * larg;
        const ny = Math.cos(a) * larg;
        const mx = bx + Math.cos(a) * comp * (frio ? 0.55 : 0.8);
        const my = by + Math.sin(a) * comp * (frio ? 0.55 : 0.8);
        g.beginPath();
        g.moveTo(bx - nx * 0.6, by - ny * 0.6);
        g.lineTo(mx - nx, my - ny);
        g.lineTo(px, py);
        g.lineTo(mx + nx, my + ny);
        g.lineTo(bx + nx * 0.6, by + ny * 0.6);
        g.closePath();
        pintar(g, cor, 6);
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(px, py);
        g.lineTo(mx + nx, my + ny);
        g.lineTo(bx + nx * 0.6, by + ny * 0.6);
        g.closePath();
        pintar(g, frio ? '#ffffff' : cor2, 0);
      }
      g.beginPath();
      g.ellipse(c, 204, 92, 20, 0, 0, Math.PI * 2);
      pintar(g, frio ? '#5a8fd8' : cor2, 6);
      break;
    }
    case 'amaterasu': {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const comp = i % 2 ? 84 : 118;
        g.beginPath();
        g.moveTo(c + Math.cos(a - 0.17) * 50, c + Math.sin(a - 0.17) * 50);
        g.lineTo(c + Math.cos(a) * comp, c + Math.sin(a) * comp);
        g.lineTo(c + Math.cos(a + 0.17) * 50, c + Math.sin(a + 0.17) * 50);
        g.closePath();
        pintar(g, i % 2 ? '#f5b83a' : cor, 3);
      }
      polar(g, c, c, () => 50);
      pintar(g, '#f5b83a', 6);
      polar(g, c, c, () => 32);
      pintar(g, '#ffffff', 0);
      break;
    }
    case 'tsukuyomi': {
      polar(g, c, c + 8, (a) => 104 * (1 + 0.1 * Math.sin(a * 6) + 0.06 * Math.sin(a * 13)));
      pintar(g, '#2a1a6a', 7);
      polar(g, c, c + 14, (a) => 80 * (1 + 0.1 * Math.sin(a * 5 + 1)));
      pintar(g, cor, 0);
      g.beginPath();
      g.arc(c, c, 70, Math.PI * 0.3, Math.PI * 1.7);
      g.arc(c + 34, c, 56, Math.PI * 1.55, Math.PI * 0.45, true);
      g.closePath();
      pintar(g, '#f0eaff', 6);
      break;
    }
    case 'shukketsu': {
      estrela(g, c, c, 11, 118, 40, 5);
      pintar(g, cor, 8);
      estrela(g, c, c, 9, 70, 26, 8);
      pintar(g, '#5a0618', 0);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.93 + 0.2;
        g.beginPath();
        g.arc(c + Math.cos(a) * (92 + h1(i, 1) * 22), c + Math.sin(a) * (92 + h1(i, 1) * 22), 5 + h1(i, 3) * 6, 0, Math.PI * 2);
        pintar(g, cor, 4);
      }
      break;
    }
    case 'oculto': {
      g.strokeStyle = TINTA;
      g.lineWidth = 16;
      g.beginPath();
      g.arc(c, c, 100, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#eadcff';
      g.lineWidth = 8;
      g.stroke();
      g.lineWidth = 3;
      g.setLineDash([12, 9]);
      g.beginPath();
      g.arc(c, c, 82, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      estrela(g, c, c, 6, 80, 40, 0);
      pintar(g, '#3a1060', 5);
      g.font = `900 92px ${FONTE_KANJI}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 9;
      g.strokeStyle = TINTA;
      g.strokeText('呪', c, c + 6);
      g.fillStyle = cor;
      g.fillText('呪', c, c + 6);
      break;
    }
    default: {
      // físico: estrela de impacto em pincel com riscos
      estrela(g, c, c, 10, 118, 44, 1);
      pintar(g, '#ffffff', 8);
      estrela(g, c, c, 8, 62, 26, 2);
      pintar(g, PAPEL, 0);
      g.strokeStyle = TINTA;
      g.lineWidth = 5;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.4;
        g.beginPath();
        g.moveTo(c + Math.cos(a) * 20, c + Math.sin(a) * 20);
        g.lineTo(c + Math.cos(a) * 48, c + Math.sin(a) * 48);
        g.stroke();
      }
    }
  }
}

// ---------- cache de texturas ----------
const texturas = new Map<string, THREE.CanvasTexture>();
function tex(chave: string, l: number, a: number, desenhar: (g: G) => void, repetir: boolean): THREE.CanvasTexture {
  let t = texturas.get(chave);
  if (!t) {
    const cv = document.createElement('canvas');
    cv.width = l;
    cv.height = a;
    const g = cv.getContext('2d');
    if (g) desenhar(g);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    if (repetir) t.wrapS = THREE.RepeatWrapping;
    texturas.set(chave, t);
  }
  return t;
}
const elem = (el: Elemento | string): Elemento => (el in FITAS ? (el as Elemento) : 'fis');
export const texFita = (el: Elemento | string): THREE.CanvasTexture => tex(`fita:${elem(el)}`, L, A, (g) => desenharFita(g, elem(el)), true);
export const texFlor = (el: Elemento | string): THREE.CanvasTexture => tex(`flor:${elem(el)}`, 256, 256, (g) => desenharFlor(g, elem(el)), false);
export function descartarTinta(): void {
  for (const t of texturas.values()) t.dispose();
  texturas.clear();
}

// ---------- material ----------
const VERT = /* glsl */ `
#ifdef FITA
attribute vec3 aLado;
attribute vec2 aS;
uniform float uLarg;
uniform float uCometa;
#endif
uniform float uIni;
uniform float uFim;
varying vec2 vUv;
void main() {
#ifdef FITA
  // a largura segue a janela revelada: ponta fina, meio grosso (ou cometa: cabeça grossa, cauda fina)
  float loc = clamp((aS.x - uIni) / max(0.0001, uFim - uIni), 0.0, 1.0);
  float fuso = pow(max(0.0, sin(3.14159 * loc)), 0.55);
  float cometa = pow(loc, 0.7) * (1.0 - 0.75 * smoothstep(0.86, 1.0, loc));
  float perfil = mix(fuso, cometa, uCometa);
  #ifdef VIRADA
  vec3 lado = normalize(cross(aLado, cameraPosition - position));
  #else
  vec3 lado = aLado;
  #endif
  vec3 p = position + lado * aS.y * uLarg * 0.5 * max(perfil, 0.02);
  vUv = vec2(aS.x, aS.y * 0.5 + 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
#else
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#endif
}`;
const FRAG = /* glsl */ `
uniform sampler2D uMapa;
uniform float uIni;
uniform float uFim;
uniform float uRola;
uniform float uRep;
uniform float uDesfaz;
varying vec2 vUv;
void main() {
#ifdef FITA
  if (vUv.x < uIni || vUv.x > uFim) discard;
  vec2 uv = vec2(vUv.x * uRep - uRola, vUv.y);
  vec2 cel = floor(vec2(vUv.x * uRep * 12.0, vUv.y * 4.0));
#else
  vec2 uv = vUv;
  vec2 cel = floor(vUv * 9.0);
#endif
  vec4 t = texture2D(uMapa, uv);
  if (t.a < 0.5) discard;
  // desfaz em manchas de tinta (células inteiras somem), nunca em transparência
  if (uDesfaz > 0.0 && fract(sin(dot(cel, vec2(12.9898, 78.233))) * 43758.5453) < uDesfaz) discard;
  gl_FragColor = vec4(t.rgb / max(t.a, 0.001), 1.0);
  #include <colorspace_fragment>
}`;

export function matPintura(mapa: THREE.Texture, fita: false | 'plana' | 'virada'): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (fita) defines.FITA = '';
  if (fita === 'virada') defines.VIRADA = '';
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines, side: THREE.DoubleSide,
    uniforms: {
      uMapa: { value: mapa }, uIni: { value: 0 }, uFim: { value: 1 }, uRola: { value: 0 }, uRep: { value: 1 },
      uDesfaz: { value: 0 }, uLarg: { value: 1 }, uCometa: { value: 0 },
    },
  });
}

const SEGS = 28;
/** geometria de fita ao longo de pontos do mundo (malha na origem). `normal`: fita plana nesse plano; sem ela, vira para a câmera. */
export function geoFita(pontos: THREE.Vector3[], normal?: THREE.Vector3): { geo: THREE.BufferGeometry; comprimento: number; atualizar(p: THREE.Vector3[]): void } {
  const n = SEGS + 1;
  const pos = new Float32Array(n * 2 * 3);
  const lado = new Float32Array(n * 2 * 3);
  const s = new Float32Array(n * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i < SEGS; i++) {
    const b = i * 2;
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3);
  const aLado = new THREE.BufferAttribute(lado, 3);
  geo.setAttribute('position', aPos);
  geo.setAttribute('aLado', aLado);
  geo.setAttribute('aS', new THREE.BufferAttribute(s, 2));
  geo.setIndex(idx);
  const p = new THREE.Vector3();
  const tg = new THREE.Vector3();
  const ld = new THREE.Vector3();
  let comprimento = 1;
  const atualizar = (pts: THREE.Vector3[]) => {
    const curva = pts.length > 2 ? new THREE.CatmullRomCurve3(pts) : new THREE.LineCurve3(pts[0], pts[1] ?? pts[0]);
    comprimento = Math.max(0.01, curva.getLength());
    for (let i = 0; i < n; i++) {
      const u = i / SEGS;
      curva.getPointAt(u, p);
      curva.getTangentAt(u, tg);
      if (normal) ld.crossVectors(tg, normal).normalize();
      else ld.copy(tg);
      for (let j = 0; j < 2; j++) {
        const b = (i * 2 + j) * 3;
        p.toArray(pos, b);
        ld.toArray(lado, b);
        s[(i * 2 + j) * 2] = u;
        s[(i * 2 + j) * 2 + 1] = j ? 1 : -1;
      }
    }
    aPos.needsUpdate = true;
    aLado.needsUpdate = true;
  };
  atualizar(pontos);
  return {
    geo,
    get comprimento() {
      return comprimento;
    },
    atualizar,
  };
}
