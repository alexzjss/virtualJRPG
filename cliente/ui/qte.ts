// QTE estilo Naruto Storm, CENTRALIZADO: ícones grandes (W A S D + J K L) no centro da tela com um aro que fecha
// sobre o disco; sequência de ápice em fila central com medidor de estrelas; martelar no Choque com barra de disputa.
// Variações do passo: toque · segurar (carrega, solta na faixa dourada) · simultâneo (duas teclas ±60 ms) ·
// traçar (arrasta o mouse por um traço/kanji, com rastro de tinta) · ritmo (toque no compasso do taiko).
// A entrada é lida no `keydown`/`keyup` e em pointer events com `performance.now()`. Errar nunca trava: vira 'falha'.
import type { Qualidade } from '../../shared/tipos';
import type { PassoQTE, TeclaQTE, UI } from '../nucleo/contratos';
import { avaliarSegurar, avaliarSimultaneo, avaliarToque, avaliarTraco } from '../batalha/qte';
import { SUAVE, type Teclado, classe, div, el, limitar, semMovimento, som } from './base';

export type DadosQTE = Parameters<UI['qte']>[0];
export type DadosMartelar = Parameters<UI['martelar']>[0];
export interface QTE {
  qte(d: DadosQTE): Promise<Qualidade[]>;
  martelar(d: DadosMartelar): Promise<number>;
  cancelar(): void;
  /** ouvinte local opcional (fora do contrato UI): progresso do QTE para a vista do mestre */
  aoProgressoQTE?: (modo: string, passo: number, total: number, resultados: Qualidade[]) => void;
}

type TipoPasso = NonNullable<PassoQTE['tipo']>;

const CODIGO: Record<string, TeclaQTE> = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyJ: 'j', KeyK: 'k', KeyL: 'l',
  ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd',
};
const GIRO_SETA: Partial<Record<TeclaQTE, number>> = { w: 0, d: 90, s: 180, a: 270 };
const ROTULO_DEFESA: Partial<Record<TeclaQTE, string>> = { j: 'Aparar', k: 'Esquivar' };
const ROTULO_TIPO: Record<TipoPasso, string> = { toque: '', segurar: 'Segura…', simultaneo: 'Juntos!', tracar: 'Traça!', ritmo: '' };
const CARIMBO: Record<Qualidade, string> = { perfeito: 'PERFEITO', bom: 'BOM', falha: 'FALHA' };
const ROTULO_MODO = { ataque: 'Golpeie', defesa: 'Defenda', apice: 'Ápice' } as const;
/** antecedência com que o aro começa a fechar */
const ANTECIPACAO = 650;
/** aperto adiantado demais (antes disto além da janela de "bom") é ignorado, não punido */
const FOLGA_CEDO = 200;
const ESTRELA = 'M12 1.6l2.9 6.6 7.1.7-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 8.9l7.1-.7z';
/** tolerância do mouse ao traço, em px */
const TOL_TRACO = 80;
const NS_SVG = 'http://www.w3.org/2000/svg';

interface Botao {
  el: HTMLElement;
  aro: HTMLElement;
  carimbo: HTMLElement;
  /** preenchimento de carga (segurar) e rótulo sob o botão */
  carga?: HTMLElement;
  rotulo?: HTMLElement;
  /** simultâneo: os dois discos e se já foram apertados */
  dupla?: { tecla: TeclaQTE; disco: HTMLElement }[];
}

function discoDe(tecla: TeclaQTE, classeExtra = ''): HTMLElement {
  const disco = el('span', `vj-qb-disco ${classeExtra}`.trim());
  const giro = GIRO_SETA[tecla];
  if (giro !== undefined) {
    const seta = el('span', 'vj-qb-seta');
    seta.innerHTML = `<svg viewBox="0 0 24 24" style="rotate:${giro}deg"><path d="M12 3l8 10h-5v8H9v-8H4z"/></svg>`;
    disco.append(seta);
  }
  disco.append(el('b', '', tecla.toUpperCase()));
  return disco;
}

function criarBotao(p: PassoQTE, rotulo?: string): Botao {
  const tipo = p.tipo ?? 'toque';
  const b = el('button', `vj-qb ${tipo}${p.tecla in GIRO_SETA ? ' direcao' : ' acao'}`);
  b.type = 'button';
  b.tabIndex = -1;
  const aro = el('span', 'vj-qb-aro');
  b.append(aro);
  const out: Botao = { el: b, aro, carimbo: el('span', 'vj-qb-carimbo') };

  if (tipo === 'simultaneo' && p.tecla2) {
    // dois discos colados: as duas teclas juntas
    const d1 = discoDe(p.tecla);
    const d2 = discoDe(p.tecla2);
    const mais = el('span', 'vj-qb-mais', '+');
    b.append(d1, mais, d2);
    out.dupla = [
      { tecla: p.tecla, disco: d1 },
      { tecla: p.tecla2, disco: d2 },
    ];
  } else {
    const disco = discoDe(p.tecla);
    if (tipo === 'segurar') {
      const carga = el('i', 'vj-qb-carga');
      disco.append(carga);
      out.carga = carga;
    }
    if (tipo === 'ritmo') disco.append(el('i', 'vj-qb-tambor'));
    if (tipo === 'tracar') {
      // na fila, o traço aparece como um selo de pincel com o kanji (se houver)
      const selo = el('i', 'vj-qb-selo', p.kanji ?? '筆');
      disco.append(selo);
    }
    b.append(disco);
  }
  const respingo = el('span', 'vj-qb-respingo');
  b.append(respingo, out.carimbo);
  const r = rotulo ?? ROTULO_TIPO[tipo];
  if (r) {
    out.rotulo = el('small', 'vj-qb-rotulo', r);
    b.append(out.rotulo);
  }
  return out;
}

/** fundo da janela: vinheta forte nas bordas (centro legível) + linhas de velocidade em traço de tinta
 *  afinando nas duas pontas, espessuras e cores variadas, com buraco no centro e animação em passos (12 fps) */
function criarCenaQTE(modo: string): { el: HTMLElement; corte: HTMLElement; vel: HTMLElement } {
  const c = div(`vj-qte-cena ${modo} entrada`);
  const vel = div('vj-vel');
  // traços radiando do centro — pseudo-aleatório determinístico
  let s = modo === 'choque' ? 331 : 97;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const total = modo === 'choque' ? 40 : 30;
  for (let i = 0; i < total; i++) {
    const t = el('i', 'vj-vel-t');
    const ang = rnd() * 360;
    const dist = 330 + rnd() * 320; // afasta do centro: o meio fica limpo para a ação
    const comp = 90 + rnd() * 260;
    const esp = 3 + rnd() * 8;
    t.style.width = `${comp.toFixed(0)}px`;
    t.style.height = `${esp.toFixed(1)}px`;
    t.style.transform = `rotate(${ang.toFixed(1)}deg) translateX(${dist.toFixed(0)}px)`;
    t.style.animationDelay = `${-(rnd() * 1.2).toFixed(2)}s`;
    t.style.animationDuration = `${(0.6 + rnd() * 0.9).toFixed(2)}s`;
    const r = rnd();
    if (r < 0.16) t.classList.add('ouro');
    else if (r < 0.46) t.classList.add('forte');
    vel.append(t);
  }
  const corte = el('b', 'vj-qte-corte');
  c.append(vel, corte);
  // entrada mais densa: os traços acendem todos juntos por um instante
  setTimeout(() => c.classList.remove('entrada'), 620);
  return { el: c, corte, vel };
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
    const calmo = semMovimento();
    const res: (Qualidade | null)[] = d.passos.map(() => null);
    const tipos = d.passos.map((p) => p.tipo ?? 'toque');

    // ---------- DOM ----------
    const cena = criarCenaQTE(d.modo);
    raiz.append(cena.el);
    const cx = div(`vj-qte ${d.modo}${n > 1 ? ' fila' : ''}${d.assistir ? ' assistindo' : ''}`);
    const rotulo = div('vj-qte-rotulo');
    rotulo.append(el('i'), el('span', '', ROTULO_MODO[d.modo]), el('i'));
    const trilho = div('vj-qte-trilho');
    const botoes = d.passos.map((p, i) => {
      const b = criarBotao(p, d.modo === 'defesa' ? ROTULO_DEFESA[p.tecla] : undefined);
      if (!d.assistir) b.el.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (tipos[i] !== 'tracar' && i === atual()) apertar(p.tecla, performance.now());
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

    // camada do traço (só monta quando um passo 'tracar' chega na vez):
    // pincelada sumi-e — contorno de tinta escura + núcleo na cor + miolo claro, ponta afinando
    const camada = div('vj-traco');
    const svg = document.createElementNS(NS_SVG, 'svg');
    const guia = document.createElementNS(NS_SVG, 'polyline');
    guia.setAttribute('class', 'vj-traco-guia');
    const ponta = document.createElementNS(NS_SVG, 'circle');
    ponta.setAttribute('class', 'vj-traco-ponta');
    ponta.setAttribute('r', '9');
    const sombra = document.createElementNS(NS_SVG, 'polyline');
    sombra.setAttribute('class', 'vj-traco-tinta');
    const rastro = document.createElementNS(NS_SVG, 'polyline');
    rastro.setAttribute('class', 'vj-traco-rastro');
    const miolo = document.createElementNS(NS_SVG, 'polyline');
    miolo.setAttribute('class', 'vj-traco-miolo');
    const bico = document.createElementNS(NS_SVG, 'circle');
    bico.setAttribute('class', 'vj-traco-bico');
    bico.setAttribute('r', '6');
    const kanjiEl = el('b', 'vj-traco-kanji');
    const carimboTraco = el('span', 'vj-traco-carimbo');
    svg.append(guia, sombra, rastro, miolo, ponta, bico);
    camada.append(svg, kanjiEl, carimboTraco);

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
    // entrada estilo Storm: corte diagonal de papel + flash, depois o conjunto aparece de uma vez
    if (!calmo) {
      cena.corte.animate(
        { transform: ['translateX(-130%) skewX(-18deg)', 'translateX(30%) skewX(-18deg)', 'translateX(30%) skewX(-18deg)', 'translateX(130%) skewX(-18deg)'], opacity: [1, 1, 1, 0] },
        { duration: 300, easing: 'cubic-bezier(.7,0,.2,1)' },
      );
      cx.animate({ opacity: [0, 1], scale: [1.35, 1] }, { duration: 180, delay: 90, easing: SUAVE, fill: 'backwards' });
    } else cx.animate({ opacity: [0, 1] }, { duration: 120 });
    som('fx/qte-aviso', 0.6);
    som('fx/qte-corte', 0.7);

    // ---------- estado ----------
    let feito = false;
    let quadro = 0;
    let estrelasCheias = 0;
    let centros: number[] | null = null;
    let resolver: (q: Qualidade[]) => void = () => {};
    const promessa = new Promise<Qualidade[]>((r) => {
      resolver = r;
    });
    const atual = (): number => res.findIndex((r) => r === null);
    const alvo = (i: number): number => inicio + d.passos[i].emMs;
    const fimTotal = alvo(n - 1) + bom;
    // por passo: estado de segurar (tecla embaixo, desde quando), de simultâneo (primeira tecla) e de traçar
    const segurando: ({ desde: number } | null)[] = d.passos.map(() => null);
    const parcial: ({ tecla: TeclaQTE; em: number } | null)[] = d.passos.map(() => null);
    const traco = { ativo: -1, amostras: 0, vistas: new Uint8Array(0), pontos: [] as { x: number; y: number }[], cobertura: 0, arrastando: false };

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

    function fecharTraco(): void {
      traco.ativo = -1;
      traco.arrastando = false;
      cx.classList.remove('tracando');
      if (camada.parentElement) {
        const c = camada;
        const a = c.animate({ opacity: [1, 0] }, { duration: 160, easing: 'ease-in', fill: 'forwards' });
        a.onfinish = a.oncancel = () => c.remove();
      }
    }

    function marcar(i: number, q: Qualidade): void {
      if (res[i] !== null) return;
      res[i] = q;
      api.aoProgressoQTE?.(d.modo, i + 1, n, res.filter((r): r is Qualidade => r !== null));
      const b = botoes[i];
      b.el.classList.remove('atual', 'proximo');
      b.el.classList.add('feito', q);
      b.carimbo.textContent = CARIMBO[q];
      if (tipos[i] === 'tracar') {
        carimboTraco.textContent = CARIMBO[q];
        camada.classList.add('feito', q);
        if (q === 'perfeito') kanjiEl.classList.add('aceso');
        fecharTraco();
      }
      som(`fx/qte-${q}`, q === 'falha' ? 0.6 : 0.8);
      pontuar();
      if (res.every((r) => r !== null)) terminar();
    }

    function apertar(tecla: TeclaQTE, agora: number): void {
      const i = atual();
      if (i < 0 || feito || d.assistir) return;
      const tipo = tipos[i];
      const p = d.passos[i];
      const dt = agora - alvo(i);
      if (dt < -(bom + FOLGA_CEDO + (tipo === 'segurar' ? (p.segurarMs ?? 400) : 0))) return; // cedo demais

      if (tipo === 'segurar') {
        // só registra a descida; a nota sai no keyup (faixa dourada em emMs)
        if (tecla === p.tecla && !segurando[i]) {
          segurando[i] = { desde: agora };
          botoes[i].el.classList.add('carregando');
          som('fx/qte-segurar', 0.5);
        }
        return;
      }
      if (tipo === 'simultaneo') {
        const par = parcial[i];
        const esperadas = [p.tecla, p.tecla2];
        if (!esperadas.includes(tecla)) return marcar(i, 'falha');
        if (!par) {
          parcial[i] = { tecla, em: agora };
          botoes[i].dupla?.find((x) => x.tecla === tecla)?.disco.classList.add('aceso');
          return;
        }
        if (par.tecla === tecla) return; // repetiu a mesma
        botoes[i].dupla?.find((x) => x.tecla === tecla)?.disco.classList.add('aceso');
        const gap = Math.abs(agora - par.em);
        marcar(i, avaliarSimultaneo(Math.max(agora, par.em) - alvo(i), gap, perfeito, bom));
        return;
      }
      if (tipo === 'tracar') {
        // o traço é do mouse; a tecla mostrada é a saída de teclado (vale 'bom' no tempo certo)
        if (tecla === p.tecla) marcar(i, avaliarToque(dt, perfeito, bom) === 'perfeito' ? 'bom' : avaliarToque(dt, perfeito, bom));
        return;
      }
      // toque / ritmo
      if (tecla !== p.tecla) return marcar(i, 'falha');
      if (import.meta.env.DEV) (window as unknown as { __qteLog?: string[] }).__qteLog?.push(`apertar i=${i} dt=${dt.toFixed(0)}`);
      marcar(i, avaliarToque(dt, perfeito, bom));
    }

    function soltarTecla(tecla: TeclaQTE, agora: number): void {
      const i = atual();
      if (i < 0 || feito || d.assistir) return;
      if (tipos[i] !== 'segurar' || d.passos[i].tecla !== tecla) return;
      const s = segurando[i];
      if (!s) {
        // soltou sem ter carregado neste passo (segurava desde antes): trata como carga completa
        marcar(i, avaliarSegurar(agora - alvo(i), d.passos[i].segurarMs ?? 400, d.passos[i].segurarMs ?? 400, perfeito, bom));
        return;
      }
      segurando[i] = null;
      botoes[i].el.classList.remove('carregando');
      const p = d.passos[i];
      marcar(i, avaliarSegurar(agora - alvo(i), agora - s.desde, p.segurarMs ?? 400, perfeito, bom));
    }

    // ---------- traçar (pointer events) ----------
    const AMOSTRAS = 48;
    function abrirTraco(i: number): void {
      const p = d.passos[i];
      const l = raiz.clientWidth || 1600;
      const a = raiz.clientHeight || 900;
      traco.ativo = i;
      traco.cobertura = 0;
      traco.vistas = new Uint8Array(AMOSTRAS);
      traco.amostras = AMOSTRAS;
      // pontos do traço em px da raiz, com amostras intermediárias para a cobertura
      const pts = (p.traco ?? [{ x: 0.3, y: 0.7 }, { x: 0.7, y: 0.3 }]).map((t) => ({ x: t.x * l, y: t.y * a }));
      traco.pontos = pts;
      guia.setAttribute('points', pts.map((t) => `${t.x.toFixed(0)},${t.y.toFixed(0)}`).join(' '));
      ponta.setAttribute('cx', `${pts[0].x}`);
      ponta.setAttribute('cy', `${pts[0].y}`);
      bico.setAttribute('cx', `${pts[0].x}`);
      bico.setAttribute('cy', `${pts[0].y}`);
      sombra.setAttribute('points', '');
      rastro.setAttribute('points', '');
      miolo.setAttribute('points', '');
      kanjiEl.textContent = p.kanji ?? '筆';
      cx.classList.add('tracando');
      kanjiEl.classList.remove('aceso');
      carimboTraco.textContent = '';
      camada.className = 'vj-traco';
      raiz.append(camada);
      if (!calmo) camada.animate({ opacity: [0, 1] }, { duration: 140 });
      som('fx/qte-traco', 0.5);
    }
    /** posição mais adiante do traço atingida pelo ponteiro (0..1), e cobertura por amostras */
    function registrarPontoTraco(x: number, y: number): void {
      const pts = traco.pontos;
      if (pts.length < 2) return;
      // amostras ao longo da polilinha
      for (let s = 0; s < traco.amostras; s++) {
        if (traco.vistas[s]) continue;
        const t = s / (traco.amostras - 1);
        const f = t * (pts.length - 1);
        const k = Math.min(pts.length - 2, Math.floor(f));
        const px = pts[k].x + (pts[k + 1].x - pts[k].x) * (f - k);
        const py = pts[k].y + (pts[k + 1].y - pts[k].y) * (f - k);
        if ((px - x) ** 2 + (py - y) ** 2 <= TOL_TRACO * TOL_TRACO) traco.vistas[s] = 1;
      }
      traco.cobertura = traco.vistas.reduce((s, v) => s + v, 0) / traco.amostras;
    }
    function moverPonteiro(ev: PointerEvent): void {
      const i = traco.ativo;
      if (i < 0 || res[i] !== null) return;
      const r = raiz.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      registrarPontoTraco(x, y);
      const atual2 = rastro.getAttribute('points') ?? '';
      const lista = `${atual2}${atual2 ? ' ' : ''}${x.toFixed(0)},${y.toFixed(0)}`;
      rastro.setAttribute('points', lista);
      sombra.setAttribute('points', lista);
      miolo.setAttribute('points', lista);
      bico.setAttribute('cx', `${x.toFixed(0)}`);
      bico.setAttribute('cy', `${y.toFixed(0)}`);
      // fim: cobriu o traço (ou o rastro chegou à ponta final)
      const fim = traco.pontos[traco.pontos.length - 1];
      const chegou = fim && (fim.x - x) ** 2 + (fim.y - y) ** 2 <= TOL_TRACO * TOL_TRACO;
      if (traco.cobertura >= 0.95 || (chegou && traco.cobertura >= 0.68)) {
        marcar(i, avaliarTraco(traco.cobertura, performance.now() - alvo(i), bom));
      }
    }
    const aoPonteiroBaixo = (ev: PointerEvent) => {
      if (traco.ativo < 0 || d.assistir || ev.button !== 0) return;
      traco.arrastando = true;
      moverPonteiro(ev);
    };
    const aoPonteiroMove = (ev: PointerEvent) => {
      if (!traco.arrastando) return;
      moverPonteiro(ev);
    };
    const aoPonteiroAlto = (ev: PointerEvent) => {
      if (!traco.arrastando) return;
      traco.arrastando = false;
      const i = traco.ativo;
      if (i < 0 || res[i] !== null) return;
      // levantou antes de cobrir: fecha com a cobertura alcançada
      if (traco.cobertura > 0.5) marcar(i, avaliarTraco(traco.cobertura, ev.timeStamp ? performance.now() - alvo(i) : 0, bom));
      else rastro.setAttribute('points', '');
    };
    window.addEventListener('pointerdown', aoPonteiroBaixo, true);
    window.addEventListener('pointermove', aoPonteiroMove, true);
    window.addEventListener('pointerup', aoPonteiroAlto, true);
    const aoKeyUp = (e: KeyboardEvent) => {
      const tecla = CODIGO[e.code];
      if (tecla) soltarTecla(tecla, performance.now());
    };
    window.addEventListener('keyup', aoKeyUp, true);

    function passo(): void {
      if (feito) return;
      const agora = performance.now();
      for (let i = 0; i < n; i++) {
        if (res[i] === null && agora > alvo(i) + bom) {
          if (tipos[i] === 'tracar' && traco.cobertura > 0.5) marcar(i, avaliarTraco(traco.cobertura, bom + 1, bom));
          else marcar(i, 'falha');
        }
      }
      if (feito) return;
      const i = atual();
      botoes.forEach((b, k) => {
        if (res[k] !== null) return;
        classe(b.el, 'atual', k === i);
        classe(b.el, 'proximo', k === i + 1);
        const falta = alvo(k) - agora;
        const p = d.passos[k];
        const ant = k === 0 ? Math.min(ANTECIPACAO, Math.max(200, p.emMs)) : Math.min(ANTECIPACAO, Math.max(200, p.emMs - d.passos[k - 1].emMs));
        const f = limitar(falta / ant, 0, 1);
        // o aro toca o disco (escala 1) exatamente no instante-alvo
        b.aro.style.transform = `scale(${(1 + f * 1.15).toFixed(3)})`;
        b.aro.style.opacity = k === i ? `${limitar(1.3 - f, 0.3, 1).toFixed(2)}` : k === i + 1 && f < 1 ? '0.3' : '0';
        classe(b.el, 'agora', k === i && Math.abs(falta) <= bom);
        if (tipos[k] === 'segurar' && b.carga) {
          // a carga enche ao longo do segurarMs terminando no instante-alvo
          const ini = alvo(k) - (p.segurarMs ?? 400);
          b.carga.style.transform = `scaleY(${limitar((agora - ini) / (p.segurarMs ?? 400), 0, 1).toFixed(3)})`;
          if (b.rotulo) b.rotulo.textContent = segurando[k] ? 'Solta!' : 'Segura…';
        }
        if (tipos[k] === 'ritmo' && k === i && !b.el.classList.contains('soado')) {
          b.el.classList.add('soado');
          som('fx/qte-taiko', 0.55);
        }
      });
      // traçar: monta a camada quando chega a vez do passo (com antecedência do aviso)
      if (i >= 0 && tipos[i] === 'tracar' && traco.ativo !== i && res[i] === null) {
        const ant = i === 0 ? Math.max(200, d.passos[0].emMs) : Math.max(200, d.passos[i].emMs - d.passos[i - 1].emMs);
        if (alvo(i) - agora <= Math.min(ANTECIPACAO, ant)) abrirTraco(i);
      }
      if (n > 1) {
        // a fila desliza: o botão atual fica exatamente no centro (centros medidos no layout:
        // passos largos, como o par simultâneo, não se sobrepõem ao atual)
        centros ??= botoes.map((b) => b.el.offsetLeft - trilho.offsetLeft + b.el.offsetWidth / 2);
        const k = i < 0 ? n - 1 : i;
        trilho.style.transform = `translateX(${((trilho.scrollWidth / 2) - centros[k]).toFixed(1)}px)`;
        tempoCheio.style.transform = `scaleX(${limitar(1 - (agora - inicio) / (fimTotal - inicio), 0, 1).toFixed(4)})`;
      }
      quadro = requestAnimationFrame(passo);
    }

    function terminar(): void {
      if (feito) return;
      feito = true;
      cancelAnimationFrame(quadro);
      clearTimeout(reserva);
      soltar();
      fecharTraco();
      if (cancelarAtual === cancelar) cancelarAtual = null;
      const final = res.map((r) => r ?? 'falha');
      const secreto = apice && final.every((q) => q === 'perfeito');
      if (secreto) {
        // final secreto: kanji 極 gigante em ouro + flash de tinta por cima de tudo
        cx.classList.add('secreto');
        const s = div('vj-secreto');
        s.append(el('b', '', '極'), el('span', '', 'final secreto'));
        raiz.append(s);
        som('fx/qte-secreto', 1);
        const a = s.animate({ opacity: [0, 1, 1, 0], scale: [1.4, 1, 1, 1.06] }, { duration: calmo ? 400 : 1400, easing: 'ease-out', fill: 'forwards' });
        a.onfinish = a.oncancel = () => s.remove();
      }
      const some = cx.animate({ opacity: [1, 1, 0] }, { duration: secreto ? 900 : 520, easing: 'ease-in', fill: 'forwards' });
      some.onfinish = some.oncancel = () => cx.remove();
      const c = cena.el;
      const f = c.animate({ opacity: [1, 0] }, { duration: secreto ? 700 : 260, easing: 'ease-in', fill: 'forwards' });
      f.onfinish = f.oncancel = () => c.remove();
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
      cena.el.remove();
      camada.remove();
      estrelas?.remove();
    }
    cancelarAtual = cancelar;

    // prioridade acima de tudo: enquanto o QTE está aberto as teclas são dele (espectador não lê nada)
    const soltar = d.assistir
      ? () => {
          window.removeEventListener('pointerdown', aoPonteiroBaixo, true);
          window.removeEventListener('pointermove', aoPonteiroMove, true);
          window.removeEventListener('pointerup', aoPonteiroAlto, true);
          window.removeEventListener('keyup', aoKeyUp, true);
        }
      : () => {
          window.removeEventListener('pointerdown', aoPonteiroBaixo, true);
          window.removeEventListener('pointermove', aoPonteiroMove, true);
          window.removeEventListener('pointerup', aoPonteiroAlto, true);
          window.removeEventListener('keyup', aoKeyUp, true);
          soltarTeclado();
        };
    const soltarTeclado = d.assistir ? () => {} : teclado.registrar(200, (e) => {
      const tecla = CODIGO[e.code];
      if (!tecla) return false;
      if (!e.repeat) apertar(tecla, performance.now());
      return true;
    });
    // aba em segundo plano não roda requestAnimationFrame: o tempo esgota do mesmo jeito
    const reserva = setTimeout(() => {
      for (let i = 0; i < n; i++) if (res[i] === null) marcar(i, 'falha');
    }, Math.max(0, fimTotal - performance.now()) + 60);

    passo();
    return promessa;
  }

  function martelar(d: DadosMartelar): Promise<number> {
    cancelarAtual?.();
    const inicio = performance.now();
    const duracao = Math.max(300, d.duracaoMs);
    const toques: number[] = [];

    const cena = criarCenaQTE('choque');
    raiz.append(cena.el);
    const cx = div(`vj-mart${d.assistir ? ' assistindo' : ''}`);
    const disputa = div('vj-mart-barra');
    const eu = el('i', 'eu');
    const rival = el('i', 'rival');
    const ponto = el('span', 'vj-mart-ponto');
    /** retrato diagonal estilo Storm; sem imagem, kanji/inicial em reserva */
    const retratoDe = (url: string | undefined, nome: string, kanji: string, lado: 'eu' | 'rival'): HTMLElement => {
      const r = el('span', `vj-mart-ret ${lado}`);
      if (url) {
        const img = el('img');
        img.alt = '';
        img.draggable = false;
        img.onerror = () => img.remove();
        img.src = url;
        r.append(img);
      }
      r.append(el('b', '', url ? '' : nome.trim() ? nome.trim()[0].toUpperCase() : kanji));
      return r;
    };
    const ladoEu = el('span', 'vj-mart-lado eu');
    ladoEu.append(retratoDe(d.retratos?.eu, d.lados?.eu ?? '', '我', 'eu'), el('i', '', d.lados?.eu ?? ''));
    const ladoRival = el('span', 'vj-mart-lado rival');
    ladoRival.append(retratoDe(d.retratos?.rival, d.lados?.rival ?? '', '敵', 'rival'), el('i', '', d.lados?.rival ?? ''));
    disputa.append(eu, rival, ponto, ladoEu, ladoRival);
    const b = criarBotao({ tecla: d.tecla, emMs: 0 });
    b.el.classList.add('martelo', 'atual');
    const rotulo = el('b', 'vj-mart-rotulo', d.rotulo ?? 'MARTELE!');
    const tempo = div('vj-qte-tempo');
    const tempoCheio = el('i');
    tempo.append(tempoCheio);
    cx.append(disputa, b.el, rotulo, tempo);
    raiz.append(cx);
    cx.animate({ opacity: [0, 1], scale: [1.3, 1] }, { duration: 160, easing: SUAVE });
    som('fx/qte-aviso', 0.6);
    som('fx/qte-corte', 0.7);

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
        const dx = (Math.random() - 0.5) * 11;
        const dy = (Math.random() - 0.5) * 8;
        cx.animate({ translate: [`${dx}px ${dy}px`, '0 0'] }, { duration: 80, easing: 'ease-out' });
        // faísca de tinta no ponto de encontro: 2 lascas/raios em zigue-zague, chapados, em passos.
        // (o contrato não traz a cor do elemento do choque — o núcleo alterna ouro/carmesim dos dois lados)
        const lado = toques.length % 2 === 0 ? 'eu' : 'rival';
        for (let k = 0; k < 2; k++) {
          const f = el('i', `vj-mart-faisca ${lado}`);
          f.append(el('i'));
          ponto.append(f);
          const ang = Math.random() * Math.PI * 2;
          const dist = 26 + Math.random() * 40;
          const deg = Math.round(ang * 57.3 / 30) * 30;
          const a = f.animate(
            {
              translate: ['0 0', `${Math.cos(ang) * dist}px ${Math.sin(ang) * dist}px`, `${Math.cos(ang) * (dist + 14)}px ${Math.sin(ang) * (dist + 14)}px`],
              opacity: [1, 1, 0],
              rotate: [`${deg}deg`, `${deg}deg`],
            },
            { duration: 220, easing: 'steps(2, end)' },
          );
          a.onfinish = a.oncancel = () => f.remove();
        }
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
      const c = cena.el;
      const fa = c.animate({ opacity: [1, 0] }, { duration: 240, easing: 'ease-in', fill: 'forwards' });
      fa.onfinish = fa.oncancel = () => c.remove();
      const a = cx.animate({ opacity: [1, 0], scale: [1, 1.12] }, { duration: 220, easing: 'ease-in', fill: 'forwards' });
      a.onfinish = a.oncancel = () => cx.remove();
      resolver(f);
    }
    function cancelar(): void {
      terminar(0);
      cx.remove();
      cena.el.remove();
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

  const api: QTE = { qte, martelar, cancelar: () => cancelarAtual?.() };
  return api;
}
