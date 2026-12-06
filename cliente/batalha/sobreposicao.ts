// Sobreposição 2D da batalha (DOM + canvas, só dentro de cliente/batalha): cut-in anime, barras de tinta e título da cutscene,
// linhas de velocidade em tela, flash chapado, transição de entrada, rótulos e o brilho de telegrafo.
// As animações são CSS (tempo real) e cada elemento se remove sozinho por setTimeout: nada fica preso se a aba perder o foco.
import './batalha.css';

export interface Sobreposicao {
  atualizar(dtReal: number): void;
  flash(cor: string, ms?: number): void;
  /** linhas de velocidade radiais por `seg` segundos; foco em pixels de tela (padrão: centro) */
  linhas(cor: string, seg: number, foco?: { x: number; y: number }): void;
  /** cut-in (~0,78 s): retrato ou silhueta na cor do personagem, kanji e nome */
  cutin(d: { nome: string; cor: string; retrato?: string; kanji: string; inimigo: boolean }): void;
  barras(ligar: boolean): void;
  titulo(nome: string, kanji: string, cor: string): void;
  dica(texto: string | null): void;
  rotulo(x: number, y: number, texto: string, cor?: string): void;
  brilho(x: number, y: number): void;
  /** corte de tinta que estilhaça + nomes dos inimigos */
  entrada(nomes: string[]): void;
  cortina(ligar: boolean): void;
  limpar(): void;
  descartar(): void;
}

const el = (classe: string, texto?: string): HTMLDivElement => {
  const d = document.createElement('div');
  d.className = classe;
  if (texto !== undefined) d.textContent = texto;
  return d;
};

/** busto em silhueta para quem não tem retrato */
function silhueta(cor: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 200 260');
  const caminho = document.createElementNS(ns, 'path');
  caminho.setAttribute('d', 'M100 18c-30 0-48 22-46 54 1 20 9 36 22 46l-4 18C40 144 14 160 8 196l-6 64h196l-6-64c-6-36-32-52-64-60l-4-18c13-10 21-26 22-46 2-32-16-54-46-54z');
  caminho.setAttribute('fill', '#10161c');
  const brilho = document.createElementNS(ns, 'path');
  brilho.setAttribute('d', 'M70 84l22 8-20 8zM130 84l-22 8 20 8z');
  brilho.setAttribute('fill', cor);
  svg.append(caminho, brilho);
  return svg;
}

export function criarSobreposicao(canvasCena: HTMLCanvasElement): Sobreposicao {
  const raiz = el('bt-sobre');
  (canvasCena.parentElement ?? document.body).append(raiz);
  const tela = document.createElement('canvas');
  const g = tela.getContext('2d');
  const cortina = el('bt-cortina');
  const fixos = [tela, cortina, el('bt-barra cima'), el('bt-barra baixo')];
  raiz.append(...fixos);
  const temporizadores = new Set<ReturnType<typeof setTimeout>>();
  let dicaEl: HTMLDivElement | null = null;

  const breve = (e: Element, ms: number) => {
    raiz.append(e);
    const id = setTimeout(() => {
      e.remove();
      temporizadores.delete(id);
    }, ms);
    temporizadores.add(id);
  };

  // linhas de velocidade: redesenhadas em passos (12 qps), cunhas chapadas das bordas para o foco
  let linhasResta = 0;
  let linhasCor = '#ffffff';
  let linhasFoco: { x: number; y: number } | undefined;
  let acumulado = 1;
  const desenharLinhas = () => {
    if (!g) return;
    const l = (tela.width = raiz.clientWidth || window.innerWidth);
    const a = (tela.height = raiz.clientHeight || window.innerHeight);
    g.clearRect(0, 0, l, a);
    if (linhasResta <= 0) return;
    const fx = linhasFoco?.x ?? l / 2;
    const fy = linhasFoco?.y ?? a / 2;
    const raio = Math.hypot(l, a);
    for (let i = 0; i < 46; i++) {
      const ang = (i / 46) * Math.PI * 2 + Math.random() * 0.12;
      const abre = 0.004 + Math.random() * 0.016;
      const dentro = raio * (0.2 + Math.random() * 0.22);
      g.fillStyle = i % 3 === 0 ? '#10161c' : linhasCor;
      g.beginPath();
      g.moveTo(fx + Math.cos(ang) * dentro, fy + Math.sin(ang) * dentro);
      g.lineTo(fx + Math.cos(ang - abre) * raio, fy + Math.sin(ang - abre) * raio);
      g.lineTo(fx + Math.cos(ang + abre) * raio, fy + Math.sin(ang + abre) * raio);
      g.fill();
    }
  };

  return {
    atualizar(dt) {
      if (linhasResta <= 0) return;
      linhasResta -= dt;
      acumulado += dt;
      if (acumulado >= 1 / 12 || linhasResta <= 0) {
        acumulado = 0;
        desenharLinhas();
      }
    },
    flash(cor, ms = 160) {
      const f = el('bt-flash');
      f.style.background = cor;
      f.style.setProperty('--ms', `${ms}ms`);
      breve(f, ms + 40);
    },
    linhas(cor, seg, foco) {
      linhasCor = cor;
      linhasFoco = foco;
      linhasResta = Math.max(linhasResta, seg);
      acumulado = 1;
    },
    cutin(d) {
      const c = el(`bt-cutin${d.inimigo ? ' inimigos' : ''}`);
      c.style.setProperty('--cor', d.cor);
      const ret = el('retrato');
      if (d.retrato) {
        const img = new Image();
        img.onerror = () => ret.replaceChildren(silhueta(d.cor)); // sem arte: silhueta na cor do personagem
        img.src = d.retrato;
        ret.append(img);
      } else ret.append(silhueta(d.cor));
      c.append(ret, el('kanji', d.kanji), el('nome', d.nome));
      raiz.classList.add('barras');
      breve(c, 800);
      const id = setTimeout(() => {
        raiz.classList.remove('barras');
        temporizadores.delete(id);
      }, 700);
      temporizadores.add(id);
    },
    barras(ligar) {
      raiz.classList.toggle('barras', ligar);
    },
    titulo(nome, kanji, cor) {
      const t = el('bt-titulo');
      t.style.setProperty('--cor', cor);
      const k = document.createElement('span');
      k.className = 'k';
      k.textContent = kanji;
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = nome;
      t.append(k, n);
      breve(t, 1500);
    },
    dica(texto) {
      dicaEl?.remove();
      dicaEl = null;
      if (texto) {
        dicaEl = el('bt-dica', texto);
        raiz.append(dicaEl);
      }
    },
    rotulo(x, y, texto, cor) {
      const r = el('bt-rotulo', texto);
      r.style.left = `${x}px`;
      r.style.top = `${y}px`;
      if (cor) r.style.setProperty('--cor', cor);
      breve(r, 1000);
    },
    brilho(x, y) {
      const b = el('bt-brilho');
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      breve(b, 430);
    },
    entrada(nomes) {
      // quatro cacos de tinta cobrem a tela, um risco branco corta e eles voam
      const cacos: [string, string, string, string][] = [
        ['polygon(0 0, 62% 0, 38% 56%, 0 46%)', '-60vw', '-50vh', '-24deg'],
        ['polygon(62% 0, 100% 0, 100% 38%, 38% 56%)', '60vw', '-55vh', '20deg'],
        ['polygon(0 46%, 38% 56%, 30% 100%, 0 100%)', '-55vw', '60vh', '18deg'],
        ['polygon(38% 56%, 100% 38%, 100% 100%, 30% 100%)', '60vw', '60vh', '-16deg'],
      ];
      for (const [clip, dx, dy, rot] of cacos) {
        const c = el('bt-caco');
        c.style.clipPath = clip;
        c.style.setProperty('--dx', dx);
        c.style.setProperty('--dy', dy);
        c.style.setProperty('--rot', rot);
        breve(c, 1050);
      }
      breve(el('bt-risco'), 320);
      const n = el('bt-nomes');
      n.append(el('', 'CONFRONTO'), ...nomes.slice(0, 4).map((x) => el('', x)));
      breve(n, 2300);
    },
    cortina(ligar) {
      cortina.classList.toggle('on', ligar);
    },
    limpar() {
      for (const id of temporizadores) clearTimeout(id);
      temporizadores.clear();
      linhasResta = 0;
      desenharLinhas();
      raiz.classList.remove('barras');
      cortina.classList.remove('on');
      raiz.replaceChildren(...fixos);
      dicaEl = null;
    },
    descartar() {
      for (const id of temporizadores) clearTimeout(id);
      raiz.remove();
    },
  };
}
