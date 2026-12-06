// Entrada de teclado + mouse (mapa de teclas documentado em contratos.ts).
// Espaço dispara 'confirmar' E 'esquivar'; Esc dispara 'cancelar' E 'menu' — o contexto decide qual vale.
import type { Acao, Entrada } from './contratos';

const TECLAS: Record<string, Acao[]> = {
  KeyW: ['cima'],
  ArrowUp: ['cima'],
  KeyS: ['baixo'],
  ArrowDown: ['baixo'],
  KeyA: ['esquerda'],
  ArrowLeft: ['esquerda'],
  KeyD: ['direita'],
  ArrowRight: ['direita'],
  ShiftLeft: ['correr'],
  ShiftRight: ['correr'],
  KeyE: ['interagir'],
  KeyF: ['aparar'],
  KeyG: ['grafo'],
  KeyV: ['estilo'],
  Space: ['confirmar', 'esquivar'],
  Enter: ['confirmar'],
  Escape: ['cancelar', 'menu'],
};

// teclas que rolam a página se não forem seguradas
const SEGURA_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function criarEntrada(alvo: HTMLElement): Entrada {
  const ativas = new Set<Acao>();
  const ouvintes = new Map<Acao, Set<(tempoMs: number) => void>>();
  const mouse = { x: 0, y: 0, dx: 0, dy: 0, botao: false, roda: 0 };

  const pressionar = (a: Acao) => {
    ativas.add(a);
    ouvintes.get(a)?.forEach((f) => f(performance.now()));
  };
  const soltar = (a: Acao) => ativas.delete(a);

  window.addEventListener('keydown', (e) => {
    const acoes = TECLAS[e.code];
    if (!acoes || e.repeat) return;
    if (SEGURA_DEFAULT.has(e.code)) e.preventDefault();
    acoes.forEach(pressionar);
  });
  window.addEventListener('keyup', (e) => (TECLAS[e.code] ?? []).forEach(soltar));
  window.addEventListener('blur', () => ativas.clear());

  alvo.addEventListener('pointermove', (e) => {
    mouse.dx += e.movementX;
    mouse.dy += e.movementY;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  alvo.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      mouse.botao = true;
      pressionar('confirmar');
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) {
      mouse.botao = false;
      soltar('confirmar');
    }
  });
  alvo.addEventListener('wheel', (e) => {
    mouse.roda += e.deltaY;
  }, { passive: true });
  alvo.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    eixo() {
      const x = (ativas.has('direita') ? 1 : 0) - (ativas.has('esquerda') ? 1 : 0);
      const y = (ativas.has('cima') ? 1 : 0) - (ativas.has('baixo') ? 1 : 0);
      const m = Math.hypot(x, y);
      return m > 1 ? { x: x / m, y: y / m } : { x, y };
    },
    pressionada: (a) => ativas.has(a),
    aoPressionar(a, f) {
      let conj = ouvintes.get(a);
      if (!conj) ouvintes.set(a, (conj = new Set()));
      conj.add(f);
      return () => {
        conj.delete(f);
      };
    },
    mouse,
  };
}
