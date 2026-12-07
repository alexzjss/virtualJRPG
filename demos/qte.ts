// Demo isolada dos QTEs estilo Storm (sem a cena 3D): cada variação de passo sozinha, sequência de ápice
// com estrelas, martelar do Choque e final secreto. Parâmetros:
//   ?tipo=toque|segurar|simultaneo|tracar|ritmo|apice|martelar|secreto|defesa
//   &auto=1   → a própria página simula as teclas/mouse no tempo certo (para capturas)
//   &assistir=1 → modo espectador (ícones sem interação)
// Gancho de captura: window.__qtePronto fica true quando o QTE está montado; window.__qteFim ao resolver.
import type { PassoQTE, TeclaQTE } from '../cliente/nucleo/contratos';
import type { Qualidade } from '../shared/tipos';
import { criarQTE } from '../cliente/ui/qte';
import { criarTeclado } from '../cliente/ui/base';
import '../cliente/ui/ui.css';

const params = new URLSearchParams(location.search);
const tipo = params.get('tipo') ?? 'toque';
const auto = params.has('auto');
const assistir = params.has('assistir');
const atraso = Number(params.get('atraso') ?? 0); // folga extra no 1º passo (capturas headless: página carrega devagar)
const raiz = document.getElementById('ui') as HTMLElement;
const painel = document.getElementById('painel') as HTMLDivElement;
raiz.classList.add('vj-ui');

const teclado = criarTeclado(raiz);
const qte = criarQTE(raiz, teclado);

const K2: Record<string, string> = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', j: 'KeyJ', k: 'KeyK', l: 'KeyL' };
const TRACO_APEX = [
  { x: 0.3, y: 0.66 }, { x: 0.42, y: 0.4 }, { x: 0.5, y: 0.6 }, { x: 0.58, y: 0.34 }, { x: 0.66, y: 0.56 }, { x: 0.74, y: 0.28 },
];

/** plano de passos por cena da demo */
function planoDe(t: string): { modo: 'ataque' | 'defesa' | 'apice'; passos: PassoQTE[] } {
  const t0 = 900 + atraso;
  const esp = 480;
  switch (t) {
    case 'segurar':
      return { modo: 'ataque', passos: [{ tecla: 'j', emMs: t0 + 420, tipo: 'segurar', segurarMs: 420 }] };
    case 'simultaneo':
      return { modo: 'ataque', passos: [{ tecla: 'j', tecla2: 'k', emMs: t0, tipo: 'simultaneo' }] };
    case 'tracar':
      return { modo: 'ataque', passos: [{ tecla: 'j', emMs: t0 + 700, tipo: 'tracar', traco: [{ x: 0.3, y: 0.7 }, { x: 0.5, y: 0.5 }, { x: 0.72, y: 0.26 }], kanji: '斬' }] };
    case 'ritmo':
      return {
        modo: 'ataque',
        passos: ['j', 'w', 'j', 'd'].map((tecla, i) => ({ tecla: tecla as TeclaQTE, emMs: t0 + i * esp, tipo: 'ritmo' as const })),
      };
    case 'defesa':
      return {
        modo: 'defesa',
        passos: [
          { tecla: 'j', emMs: t0 },
          { tecla: 'k', emMs: t0 + esp },
          { tecla: 'j', emMs: t0 + esp * 2 },
        ],
      };
    case 'apice':
    case 'secreto':
      return {
        modo: 'apice',
        passos: [
          { tecla: 'j', emMs: t0, tipo: 'toque' },
          { tecla: 'w', tecla2: 'a', emMs: t0 + esp, tipo: 'simultaneo' },
          { tecla: 's', emMs: t0 + esp * 2, tipo: 'ritmo' },
          { tecla: 'k', emMs: t0 + esp * 3, tipo: 'segurar', segurarMs: 300 },
          { tecla: 'j', emMs: t0 + esp * 4, tipo: 'tracar', traco: TRACO_APEX, kanji: '雷' },
        ],
      };
    default:
      return { modo: 'ataque', passos: [{ tecla: 'j', emMs: t0 }] };
  }
}

/** autoplay: dispara os eventos sintéticos no instante certo de cada passo */
function autoplay(passos: PassoQTE[], perfeito = true): void {
  const erro = perfeito ? 0 : 60;
  const t0 = performance.now();
  // emMs é relativo ao início do QTE (≈ chamada do autoplay). Em headless os timers chegam atrasados:
  // cada disparo se corrige — acorda até ~200 ms antes e, medindo o relógio real, re-arma perto do alvo
  const noInstante = (emMs: number, fn: () => void) => {
    const dispara = () => {
      const resto = emMs - (performance.now() - t0);
      if (resto <= 6) return fn();
      setTimeout(dispara, Math.max(1, Math.min(resto - 4, 110)));
    };
    setTimeout(dispara, Math.max(0, emMs - 200));
  };
  const tecla = (code: string, emMs: number) => noInstante(emMs, () => window.dispatchEvent(new KeyboardEvent('keydown', { code })));
  const solta = (code: string, emMs: number) => noInstante(emMs, () => window.dispatchEvent(new KeyboardEvent('keyup', { code })));
  for (const p of passos) {
    const tipoP = p.tipo ?? 'toque';
    if (tipoP === 'segurar') {
      tecla(K2[p.tecla], p.emMs - (p.segurarMs ?? 400) - 60);
      solta(K2[p.tecla], p.emMs + erro);
    } else if (tipoP === 'simultaneo') {
      tecla(K2[p.tecla], p.emMs + erro);
      tecla(K2[p.tecla2 ?? 'k'], p.emMs + erro + 30);
    } else if (tipoP === 'tracar') {
      const pts = p.traco ?? [];
      const r = raiz.getBoundingClientRect();
      const px = (f: { x: number; y: number }) => ({ clientX: r.left + f.x * r.width, clientY: r.top + f.y * r.height });
      // a camada do traço só aceita pointerdown depois de aberta: espera `.vj-traco` existir
      // (mesmo laço rAF do scheduler — timers são estrangulados em headless) e só então arrasta;
      // o arrasto termina ~30 ms antes do instante-alvo para cair na janela de perfeito
      const esperaCamada = () => {
            const ate = p.emMs - (performance.now() - t0);
            if (ate <= -80) return;
            if (!raiz.querySelector('.vj-traco') || ate > 300) return void setTimeout(esperaCamada, 16);
            const dur = Math.max(60, Math.min(260, ate - 30));
            window.dispatchEvent(new PointerEvent('pointerdown', { button: 0, ...px(pts[0]) }));
            const partes = 26;
            for (let i = 1; i <= partes; i++) {
              const f = i / partes;
              const g = f * (pts.length - 1);
              const k = Math.min(pts.length - 2, Math.floor(g));
              const x = pts[k].x + (pts[k + 1].x - pts[k].x) * (g - k);
              const y = pts[k].y + (pts[k + 1].y - pts[k].y) * (g - k);
              noInstante(p.emMs - ate + (i / partes) * dur, () => {
                window.dispatchEvent(new PointerEvent('pointermove', px({ x, y })));
                if (i === partes) window.dispatchEvent(new PointerEvent('pointerup', px({ x, y })));
              });
            }
      };
      setTimeout(esperaCamada, Math.max(0, p.emMs - 700));
    } else {
      tecla(K2[p.tecla], p.emMs + erro);
    }
  }
}

async function tocar(t: string): Promise<void> {
  const w = window as unknown as { __qtePronto?: boolean; __qteFim?: boolean; __qteRes?: Qualidade[] | number };
  w.__qtePronto = false;
  w.__qteFim = false;
  if (t === 'martelar') {
    const prom = qte.martelar({ tecla: 'l', duracaoMs: 2800, rotulo: 'MARTELE!', lados: { eu: 'Shinkai', rival: 'Oni da Lamentação' }, assistir });
    if (auto) for (let i = 0; i < 20; i++) setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL' })), 300 + i * 120);
    void Promise.resolve().then(() => (w.__qtePronto = true));
    w.__qteRes = await prom;
  } else {
    const plano = planoDe(t);
    // ganchos para o autoplay externo (capturas): headless estrangula timers/rAF da página,
    // então o script de captura (Node) dispara os eventos no instante certo por aqui
    const g = w as unknown as Record<string, unknown>;
    g.__qteT0 = performance.now();
    g.__qteLog = [];
    g.__qtePlano = plano.passos;
    g.__qteTecla = (code: string, alto = false) => {
      g.__qteUltimo = performance.now() - (g.__qteT0 as number);
      window.dispatchEvent(new KeyboardEvent(alto ? 'keyup' : 'keydown', { code }));
      return g.__qteUltimo;
    };
    g.__qtePonteiro = (tipo2: 'down' | 'move' | 'up', fx: number, fy: number) => {
      const r2 = raiz.getBoundingClientRect();
      const alvo2 = { down: 'pointerdown', move: 'pointermove', up: 'pointerup' }[tipo2];
      window.dispatchEvent(new PointerEvent(alvo2, { button: 0, clientX: r2.left + fx * r2.width, clientY: r2.top + fy * r2.height }));
    };
    const prom = qte.qte({ ...plano, perfeitoMs: 70, bomMs: 160, assistir });
    if (auto) autoplay(plano.passos, t !== 'defesa');
    void Promise.resolve().then(() => (w.__qtePronto = true));
    w.__qteRes = await prom;
  }
  w.__qteFim = true;
}

const botoes: [string, string][] = [
  ['toque', 'toque'], ['segurar', 'segurar'], ['simultaneo', 'simultâneo'], ['tracar', 'traçar'], ['ritmo', 'ritmo'],
  ['defesa', 'defesa J/K'], ['apice', 'sequência ápice'], ['secreto', 'final secreto'], ['martelar', 'martelar (choque)'],
];
for (const [id, rotulo] of botoes) {
  const b = document.createElement('button');
  b.textContent = rotulo;
  b.addEventListener('click', () => {
    b.blur();
    void tocar(id);
  });
  painel.append(b);
}
const ajuda = document.createElement('span');
ajuda.textContent = 'W A S D · J K L · segurar = aperta e solta na faixa · traçar = arrasta o mouse';
ajuda.style.opacity = '0.7';
painel.append(ajuda);
if (params.has('limpo')) painel.style.display = 'none';

void tocar(tipo);
