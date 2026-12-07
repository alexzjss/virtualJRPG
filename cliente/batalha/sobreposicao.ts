// Sobreposição 2D da batalha (DOM + canvas, só dentro de cliente/batalha): título da forma em faixa vertical de papel,
// corte nos olhos, quadro de impacto invertido, barras de tinta, linhas de velocidade, vinheta, flash chapado,
// transição de entrada, rótulos, chamada de Choque e o brilho de telegrafo.
// As animações são CSS (tempo real) e cada elemento se remove sozinho por setTimeout: nada fica preso se a aba perder o foco.
import './batalha.css';

export interface Sobreposicao {
  atualizar(dtReal: number): void;
  flash(cor: string, ms?: number): void;
  /** linhas de velocidade radiais por `seg` segundos; foco em pixels de tela (padrão: centro) */
  linhas(cor: string, seg: number, foco?: { x: number; y: number }): void;
  /** corte nos olhos (~0,8 s): faixa horizontal com o retrato (ou silhueta de olhos acesos) e riscos */
  cutin(d: { cor: string; retrato?: string; inimigo: boolean }): void;
  /** título da forma: faixa vertical de papel com o kanji, "Estilo de <Vínculo> · Nª Forma" e o nome da técnica */
  tituloForma(d: { kanji: string; estilo?: string; nome: string; cor: string; inimigo: boolean; ms?: number }): void;
  /** quadro de impacto: a tela inverte em preto e branco por ~2 quadros, com o traço do corte */
  impacto(ms?: number, angulo?: number): void;
  barras(ligar: boolean): void;
  /** kanji gigante da cutscene de ápice */
  titulo(nome: string, kanji: string, cor: string): void;
  dica(texto: string | null): void;
  rotulo(x: number, y: number, texto: string, cor?: string): void;
  brilho(x: number, y: number): void;
  /** chamada grande no centro (CHOQUE — L, VOTO) */
  chamada(texto: string, sub: string, cor: string, ms?: number): void;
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

/** olhos em silhueta para quem não tem retrato */
function olhosSilhueta(cor: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 400 120');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const fundo = document.createElementNS(ns, 'path');
  fundo.setAttribute('d', 'M0 0h400v120H0z');
  fundo.setAttribute('fill', '#0b0d12');
  const franja = document.createElementNS(ns, 'path');
  franja.setAttribute('d', 'M0 0h400v30l-40 26-30-30-36 34-34-36-40 30-36-32-40 36-36-34-34 30-34-28L0 44z');
  franja.setAttribute('fill', '#14171f');
  const olhos = document.createElementNS(ns, 'path');
  olhos.setAttribute('d', 'M92 70l70-10 14 18-66 12zM308 70l-70-10-14 18 66 12z');
  olhos.setAttribute('fill', cor);
  const brilho = document.createElementNS(ns, 'path');
  brilho.setAttribute('d', 'M120 70l22-3 2 6-20 3zM280 70l-22-3-2 6 20 3z');
  brilho.setAttribute('fill', '#fff');
  svg.append(fundo, olhos, brilho, franja);
  return svg;
}

export function criarSobreposicao(canvasCena: HTMLCanvasElement): Sobreposicao {
  const raiz = el('bt-sobre');
  (canvasCena.parentElement ?? document.body).append(raiz);
  const tela = document.createElement('canvas');
  const g = tela.getContext('2d');
  const cortina = el('bt-cortina');
  const fixos = [el('bt-vinheta'), tela, cortina, el('bt-barra cima'), el('bt-barra baixo')];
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
    for (let i = 0; i < 54; i++) {
      const ang = (i / 54) * Math.PI * 2 + Math.random() * 0.12;
      const abre = 0.003 + Math.random() * 0.014;
      const dentro = raio * (0.22 + Math.random() * 0.22);
      g.fillStyle = i % 3 === 0 ? '#0b0d12' : linhasCor;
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
      const c = el(`bt-olhos${d.inimigo ? ' inimigos' : ''}`);
      c.style.setProperty('--cor', d.cor);
      const ret = el('retrato');
      if (d.retrato) {
        const img = new Image();
        img.onerror = () => ret.replaceChildren(olhosSilhueta(d.cor)); // sem arte: olhos acesos na cor do personagem
        img.src = d.retrato;
        ret.append(img);
      } else ret.append(olhosSilhueta(d.cor));
      c.append(ret, el('riscos'));
      breve(c, 820);
    },
    tituloForma(d) {
      const ms = d.ms ?? 1050;
      const t = el(`bt-forma${d.inimigo ? ' inimigos' : ''}`);
      t.style.setProperty('--cor', d.cor);
      t.style.setProperty('--ms', `${ms}ms`);
      const papel = el('papel');
      papel.append(el(`k${d.kanji.length > 2 ? ' longo' : ''}`, d.kanji), el('selo'));
      const txt = el('txt');
      if (d.estilo) txt.append(el('e', d.estilo));
      txt.append(el('n', d.nome));
      t.append(papel, txt);
      breve(t, ms);
    },
    impacto(ms = 80, angulo = -24) {
      // gancho de captura: window.__btImpactoMs segura o quadro para a foto
      const seg = (window as unknown as { __btImpactoMs?: number }).__btImpactoMs ?? ms;
      const q = el('bt-impacto');
      const r = el('risco');
      r.style.rotate = `${angulo}deg`;
      q.append(r);
      breve(q, seg);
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
    chamada(texto, sub, cor, ms = 900) {
      const c = el('bt-chamada');
      c.style.setProperty('--cor', cor);
      c.style.setProperty('--ms', `${ms}ms`);
      c.append(el('t', texto), el('s', sub));
      breve(c, ms);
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
