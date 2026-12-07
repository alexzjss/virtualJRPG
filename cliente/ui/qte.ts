// QTE estilo Naruto Storm: botões grandes (W A S D + J K L) com um aro que fecha sobre o disco, sequência com
// medidor de estrelas no ápice e martelar no Choque. A entrada é lida no `keydown` com `performance.now()`.
// Errar nunca trava: o passo vira 'falha' e a fila segue. Mouse: clicar no botão atual vale a tecla certa.
import type { Qualidade } from '../../shared/tipos';
import type { PassoQTE, TeclaQTE } from '../nucleo/contratos';
import { SUAVE, type Teclado, classe, div, el, limitar, paraRaiz, semMovimento, som } from './base';

export interface DadosQTE {
  modo: 'ataque' | 'defesa' | 'apice';
  passos: PassoQTE[];
  ancora?: () => { x: number; y: number };
  perfeitoMs?: number;
  bomMs?: number;
  /** espectador: mesmos ícones, sem ler teclas (resolve tudo 'falha') */
  assistir?: boolean;
}
export interface DadosMartelar { tecla: TeclaQTE; duracaoMs: number; rival?: number; rotulo?: string; lados?: { eu: string; rival: string }; assistir?: boolean }
export interface QTE {
  qte(d: DadosQTE): Promise<Qualidade[]>;
  martelar(d: DadosMartelar): Promise<number>;
  cancelar(): void;
}

const CODIGO: Record<string, TeclaQTE> = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyJ: 'j', KeyK: 'k', KeyL: 'l',
  ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd',
};
const GIRO_SETA: Partial<Record<TeclaQTE, number>> = { w: 0, d: 90, s: 180, a: 270 };
const ROTULO_DEFESA: Partial<Record<TeclaQTE, string>> = { j: 'Aparar', k: 'Esquivar' };
const CARIMBO: Record<Qualidade, string> = { perfeito: 'PERFEITO', bom: 'BOM', falha: 'FALHA' };
const ROTULO_MODO = { ataque: 'Golpeie', defesa: 'Defenda', apice: 'Ápice' } as const;
/** antecedência com que o aro começa a fechar */
const ANTECIPACAO = 650;
/** aperto adiantado demais (antes disto além da janela de "bom") é ignorado, não punido */
const FOLGA_CEDO = 200;
const ESTRELA = 'M12 1.6l2.9 6.6 7.1.7-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 8.9l7.1-.7z';

function criarBotao(tecla: TeclaQTE, rotulo?: string): { el: HTMLButtonElement; aro: HTMLElement; carimbo: HTMLElement } {
  const b = el('button', `vj-qb ${tecla in GIRO_SETA ? 'direcao' : 'acao'}`);
  b.type = 'button';
  b.tabIndex = -1;
  const aro = el('span', 'vj-qb-aro');
  const disco = el('span', 'vj-qb-disco');
  const giro = GIRO_SETA[tecla];
  if (giro !== undefined) {
    const seta = el('span', 'vj-qb-seta');
    seta.innerHTML = `<svg viewBox="0 0 24 24" style="rotate:${giro}deg"><path d="M12 3l8 10h-5v8H9v-8H4z"/></svg>`;
    disco.append(seta);
  }
  disco.append(el('b', '', tecla.toUpperCase()));
  const respingo = el('span', 'vj-qb-respingo');
  const carimbo = el('span', 'vj-qb-carimbo');
  b.append(aro, disco, respingo, carimbo);
  if (rotulo) b.append(el('small', 'vj-qb-rotulo', rotulo));
  return { el: b, aro, carimbo };
}

export function criarQTE(raiz: HTMLElement, teclado: Teclado): QTE {
  /** fecha o que estiver aberto resolvendo com falha / 0 */
  let cancelarAtual: (() => void) | null = null;

  function qte(d: DadosQTE): Promise<Qualidade[]> {
    cancelarAtual?.();
    const inicio = performance.now();
    const n = d.passos.length;
    if (n === 0) return Promise.resolve([]);
    const perfeito = d.perfeitoMs ?? 70;
    const bom = Math.max(perfeito, d.bomMs ?? 160);
    const apice = d.modo === 'apice';
    const res: (Qualidade | null)[] = d.passos.map(() => null);

    // ---------- DOM ----------
    const cx = div(`vj-qte ${d.modo}${n > 1 ? ' fila' : ''}${d.assistir ? ' assistindo' : ''}`);
    const rotulo = div('vj-qte-rotulo');
    rotulo.append(el('i'), el('span', '', ROTULO_MODO[d.modo]), el('i'));
    const trilho = div('vj-qte-trilho');
    const botoes = d.passos.map((p, i) => {
      const b = criarBotao(p.tecla, d.modo === 'defesa' ? ROTULO_DEFESA[p.tecla] : undefined);
      if (!d.assistir) b.el.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (i === atual()) apertar(p.tecla, performance.now());
      });
      trilho.append(b.el);
      return b;
    });
    const tempo = div('vj-qte-tempo');
    const tempoCheio = el('i');
    tempo.append(tempoCheio);
    cx.append(rotulo, trilho);
    if (n > 1) cx.append(tempo);
    raiz.append(cx);

    let estrelas: HTMLElement | null = null;
    const pontas: HTMLElement[] = [];
    if (apice) {
      estrelas = div('vj-estrelas');
      estrelas.append(el('small', '', 'Ápice'));
      const fileira = div('vj-estrelas-fila');
      for (let i = 0; i < 5; i++) {
        const s = el('span', 'vj-estrela');
        s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ESTRELA}"/></svg><i><svg viewBox="0 0 24 24"><path d="${ESTRELA}"/></svg></i>`;
        pontas.push(s.querySelector('i') as HTMLElement);
        fileira.append(s);
      }
      estrelas.append(fileira);
      raiz.append(estrelas);
      estrelas.animate({ opacity: [0, 1], translate: ['20px 0', '0 0'] }, { duration: 200, easing: SUAVE });
    }
    cx.animate({ opacity: [0, 1], scale: [1.25, 1] }, { duration: 160, easing: SUAVE });
    som('fx/qte-aviso', 0.6);

    // ---------- estado ----------
    let feito = false;
    let quadro = 0;
    let estrelasCheias = 0;
    let resolver: (q: Qualidade[]) => void = () => {};
    const promessa = new Promise<Qualidade[]>((r) => {
      resolver = r;
    });
    const atual = (): number => res.findIndex((r) => r === null);
    const alvo = (i: number): number => inicio + d.passos[i].emMs;
    const fimTotal = alvo(n - 1) + bom;

    function pontuar(): void {
      if (!apice) return;
      const soma = res.reduce((s, r) => s + (r === 'perfeito' ? 1 : r === 'bom' ? 0.5 : 0), 0);
      const v = (soma / n) * 5;
      pontas.forEach((p, i) => {
        p.style.width = `${limitar(v - i, 0, 1) * 100}%`;
      });
      const cheias = Math.floor(v + 0.001);
      if (cheias > estrelasCheias) {
        estrelasCheias = cheias;
        som('fx/qte-estrela', 0.7);
        pontas[cheias - 1]?.parentElement?.animate({ scale: [1.7, 1] }, { duration: 240, easing: SUAVE });
        if (cheias === 5) estrelas?.classList.add('cheio');
      }
    }

    function marcar(i: number, q: Qualidade): void {
      if (res[i] !== null) return;
      res[i] = q;
      const b = botoes[i];
      b.el.classList.remove('atual', 'proximo');
      b.el.classList.add('feito', q);
      b.carimbo.textContent = CARIMBO[q];
      som(`fx/qte-${q}`, q === 'falha' ? 0.6 : 0.8);
      pontuar();
      if (res.every((r) => r !== null)) terminar();
    }

    function apertar(tecla: TeclaQTE, agora: number): void {
      const i = atual();
      if (i < 0 || feito) return;
      const dt = agora - alvo(i);
      if (dt < -(bom + FOLGA_CEDO)) return; // cedo demais para contar: ainda nem é a vez deste botão
      if (tecla !== d.passos[i].tecla) return marcar(i, 'falha');
      const erro = Math.abs(dt);
      marcar(i, erro <= perfeito ? 'perfeito' : erro <= bom ? 'bom' : 'falha');
    }

    function posicionar(): void {
      const l = raiz.clientWidth;
      const a = raiz.clientHeight;
      let x = l / 2;
      let y = a * (apice ? 0.72 : 0.64);
      if (d.ancora && !apice) {
        try {
          const p = d.ancora();
          if (Number.isFinite(p.x) && Number.isFinite(p.y)) ({ x, y } = paraRaiz(raiz, p.x, p.y));
        } catch {
          /* cena descartada: fica no lugar padrão */
        }
      }
      const meia = Math.min(l / 2 - 20, (n > 1 ? Math.min(n, 5) * 66 : 0) + 80);
      x = limitar(x, meia, Math.max(meia, l - meia));
      y = limitar(y, 120, Math.max(120, a - 130));
      cx.style.left = `${x.toFixed(1)}px`;
      cx.style.top = `${y.toFixed(1)}px`;
    }

    function passo(): void {
      if (feito) return;
      const agora = performance.now();
      for (let i = 0; i < n; i++) {
        if (res[i] === null && agora > alvo(i) + bom) marcar(i, 'falha');
      }
      if (feito) return;
      const i = atual();
      botoes.forEach((b, k) => {
        if (res[k] !== null) return;
        classe(b.el, 'atual', k === i);
        classe(b.el, 'proximo', k === i + 1);
        const falta = alvo(k) - agora;
        const ant = k === 0 ? Math.min(ANTECIPACAO, Math.max(200, d.passos[0].emMs)) : Math.min(ANTECIPACAO, Math.max(200, d.passos[k].emMs - d.passos[k - 1].emMs));
        const f = limitar(falta / ant, 0, 1);
        // o aro toca o disco (escala 1) exatamente no instante-alvo
        b.aro.style.transform = `scale(${(1 + f * 1.15).toFixed(3)})`;
        b.aro.style.opacity = k === i ? `${limitar(1.3 - f, 0.3, 1).toFixed(2)}` : k === i + 1 && f < 1 ? '0.3' : '0';
        classe(b.el, 'agora', k === i && Math.abs(falta) <= bom);
      });
      if (n > 1) {
        // a fila desliza: o botão atual fica no centro
        const k = i < 0 ? n - 1 : i;
        trilho.style.transform = `translateX(${(-(k - (n - 1) / 2) * (apice ? 132 : 124)).toFixed(1)}px)`;
        tempoCheio.style.transform = `scaleX(${limitar(1 - (agora - inicio) / (fimTotal - inicio), 0, 1).toFixed(4)})`;
      }
      posicionar();
      quadro = requestAnimationFrame(passo);
    }

    function terminar(): void {
      if (feito) return;
      feito = true;
      cancelAnimationFrame(quadro);
      clearTimeout(reserva);
      soltar();
      if (cancelarAtual === cancelar) cancelarAtual = null;
      const final = res.map((r) => r ?? 'falha');
      if (apice && final.every((q) => q === 'perfeito')) cx.classList.add('secreto');
      const some = cx.animate({ opacity: [1, 1, 0] }, { duration: 520, easing: 'ease-in', fill: 'forwards' });
      some.onfinish = some.oncancel = () => cx.remove();
      if (estrelas) {
        const e = estrelas;
        const a = e.animate({ opacity: [1, 1, 0] }, { duration: 1300, easing: 'ease-in', fill: 'forwards' });
        a.onfinish = a.oncancel = () => e.remove();
      }
      resolver(final);
    }
    function cancelar(): void {
      if (feito) return;
      for (let i = 0; i < n; i++) res[i] ??= 'falha';
      terminar();
      cx.remove();
      estrelas?.remove();
    }
    cancelarAtual = cancelar;

    // prioridade acima de tudo: enquanto o QTE está aberto as teclas são dele (espectador não lê nada)
    const soltar = d.assistir ? () => {} : teclado.registrar(200, (e) => {
      const tecla = CODIGO[e.code];
      if (!tecla) return false;
      if (!e.repeat) apertar(tecla, performance.now());
      return true;
    });
    // aba em segundo plano não roda requestAnimationFrame: o tempo esgota do mesmo jeito
    const reserva = setTimeout(() => {
      for (let i = 0; i < n; i++) if (res[i] === null) marcar(i, 'falha');
    }, Math.max(0, fimTotal - performance.now()) + 60);

    posicionar();
    passo();
    return promessa;
  }

  function martelar(d: DadosMartelar): Promise<number> {
    cancelarAtual?.();
    const inicio = performance.now();
    const duracao = Math.max(300, d.duracaoMs);
    const toques: number[] = [];

    const cx = div(`vj-mart${d.assistir ? ' assistindo' : ''}`);
    const disputa = div('vj-mart-barra');
    const eu = el('i', 'eu');
    const rival = el('i', 'rival');
    const ponto = el('span', 'vj-mart-ponto');
    const ladoEu = el('span', 'vj-mart-lado eu');
    ladoEu.append(el('b', '', '我'), el('i', '', d.lados?.eu ?? ''));
    const ladoRival = el('span', 'vj-mart-lado rival');
    ladoRival.append(el('i', '', d.lados?.rival ?? ''), el('b', '', '敵'));
    disputa.append(eu, rival, ponto, ladoEu, ladoRival);
    const b = criarBotao(d.tecla);
    b.el.classList.add('martelo', 'atual');
    const rotulo = el('b', 'vj-mart-rotulo', d.rotulo ?? 'MARTELE!');
    const tempo = div('vj-qte-tempo');
    const tempoCheio = el('i');
    tempo.append(tempoCheio);
    cx.append(disputa, b.el, rotulo, tempo);
    raiz.append(cx);
    cx.animate({ opacity: [0, 1], scale: [1.3, 1] }, { duration: 160, easing: SUAVE });
    som('fx/qte-aviso', 0.6);

    let feito = false;
    let quadro = 0;
    let mostrada = 0.5;
    let resolver: (f: number) => void = () => {};
    const promessa = new Promise<number>((r) => {
      resolver = r;
    });
    const calmo = semMovimento();
    /** toques por segundo normalizados: 8/s = 1,0 */
    const forcaFinal = (): number => limitar(toques.length / (duracao / 1000) / 8, 0, 1);

    function tocar(agora: number): void {
      if (feito) return;
      toques.push(agora);
      som('fx/martelar', 0.5);
      b.el.animate({ scale: [0.86, 1] }, { duration: 90, easing: 'ease-out' });
      if (!calmo) {
        const dx = (Math.random() - 0.5) * 9;
        const dy = (Math.random() - 0.5) * 7;
        disputa.animate({ translate: [`${dx}px ${dy}px`, '0 0'] }, { duration: 80, easing: 'ease-out' });
        // faísca no ponto de encontro
        const f = el('i', 'vj-mart-faisca');
        ponto.append(f);
        const ang = Math.random() * Math.PI * 2;
        const dist = 26 + Math.random() * 34;
        const a = f.animate(
          { translate: ['0 0', `${Math.cos(ang) * dist}px ${Math.sin(ang) * dist}px`], opacity: [1, 0], rotate: [`${ang}rad`, `${ang}rad`] },
          { duration: 260, easing: 'ease-out' },
        );
        a.onfinish = a.oncancel = () => f.remove();
      }
    }

    function passo(): void {
      if (feito) return;
      const agora = performance.now();
      const t = agora - inicio;
      if (t >= duracao) return terminar(forcaFinal());
      // força ao vivo: toques no último segundo (no começo, na fração já decorrida)
      const janela = Math.min(1000, Math.max(250, t));
      const recentes = toques.filter((x) => agora - x <= janela).length;
      const viva = limitar(recentes / (janela / 1000) / 8, 0, 1);
      const outro = d.rival ?? 0.5;
      const meta = limitar(0.5 + (viva - outro) * 0.55, 0.06, 0.94);
      mostrada += (meta - mostrada) * 0.18;
      const pct = `${(mostrada * 100).toFixed(2)}%`;
      eu.style.width = pct;
      rival.style.width = `${((1 - mostrada) * 100).toFixed(2)}%`;
      ponto.style.left = pct;
      classe(cx, 'vencendo', mostrada > 0.56);
      classe(cx, 'perdendo', mostrada < 0.44);
      tempoCheio.style.transform = `scaleX(${limitar(1 - t / duracao, 0, 1).toFixed(4)})`;
      quadro = requestAnimationFrame(passo);
    }

    function terminar(f: number): void {
      if (feito) return;
      feito = true;
      cancelAnimationFrame(quadro);
      clearTimeout(reserva);
      soltar();
      if (cancelarAtual === cancelar) cancelarAtual = null;
      const a = cx.animate({ opacity: [1, 0], scale: [1, 1.12] }, { duration: 220, easing: 'ease-in', fill: 'forwards' });
      a.onfinish = a.oncancel = () => cx.remove();
      resolver(f);
    }
    function cancelar(): void {
      terminar(0);
      cx.remove();
    }
    cancelarAtual = cancelar;

    if (!d.assistir) {
      b.el.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        tocar(performance.now());
      });
    }
    const soltar = d.assistir ? () => {} : teclado.registrar(200, (e) => {
      const tecla = CODIGO[e.code];
      if (!tecla) return false;
      if (!e.repeat && tecla === d.tecla) tocar(performance.now());
      return true;
    });
    const reserva = setTimeout(() => terminar(forcaFinal()), duracao + 80);
    passo();
    return promessa;
  }

  return { qte, martelar, cancelar: () => cancelarAtual?.() };
}
