// Leque de tinta: comandos em pinceladas dispostas em arco, ancoradas ao personagem na tela.
// Primeiro nível: Atacar, Técnicas, Defender, Passar, Fugir. "Técnicas" abre o segundo leque, agrupado por elemento.
import type { EstadoBatalha, NoGrafo, OpcaoComando, TipoComando } from '../../shared/tipos';
import {
  ICONE_ALVO, KANJI_ELEMENTO, NOME_ALVO, NOME_ELEMENTO, NOME_TIPO, type Teclado, classe, consultarTecnica, corElemento, div, ehBaixo,
  ehCancelar, ehCima, ehConfirmar, ehDireita, ehEsquerda, el, limitar, paraRaiz,
} from './base';
import { descreverCusto, descreverNo } from './texto';

export interface DadosLeque {
  ator: string;
  opcoes: OpcaoComando[];
  estado: EstadoBatalha;
  ancoraTela: () => { x: number; y: number };
}
export interface Leque {
  abrir(d: DadosLeque): Promise<OpcaoComando | null>;
  fechar(): void;
}

interface Item {
  rotulo: string;
  opcao?: OpcaoComando;
  /** abre o segundo leque */
  sub?: boolean;
  usavel: boolean;
  motivo?: string;
  tecla?: string;
  no?: NoGrafo;
  elemento?: string;
  /** primeiro item do seu grupo de elemento */
  cabeca?: boolean;
  botao?: HTMLButtonElement;
}

const BASE: { tipo: TipoComando; rotulo: string }[] = [
  { tipo: 'atacar', rotulo: 'Atacar' },
  { tipo: 'tecnica', rotulo: 'Técnicas' },
  { tipo: 'defender', rotulo: 'Defender' },
  { tipo: 'passar', rotulo: 'Passar' },
  { tipo: 'fugir', rotulo: 'Fugir' },
];

export function criarLeque(raiz: HTMLElement, teclado: Teclado): Leque {
  const cont = div('vj-leque escondido');
  const arco = div('vj-lq-arco');
  const cartao = div('vj-lq-cartao escondido');
  const dica = div('vj-lq-dica');
  cont.append(arco, cartao, dica);
  raiz.append(cont);

  let resolver: ((o: OpcaoComando | null) => void) | null = null;
  let dados: DadosLeque | null = null;
  let nivel: 'base' | 'tecnicas' = 'base';
  let itens: Item[] = [];
  let itensBase: Item[] = [];
  let itensTec: Item[] = [];
  let sel = 0;
  let selBase = 0;
  let esq = false;
  let quadro = 0;
  let ancora = { x: 0, y: 0 };
  let soltarTeclas: (() => void) | null = null;
  let rodaAcum = 0;
  let rodaTempo = 0;

  function montarItens(d: DadosLeque): void {
    const tecnicas = d.opcoes.filter((o) => o.tipo === 'tecnica');
    itensBase = BASE.map((b, i) => {
      if (b.tipo === 'tecnica') {
        const alguma = tecnicas.some((t) => t.usavel);
        return {
          rotulo: b.rotulo,
          sub: true,
          usavel: tecnicas.length > 0,
          motivo: tecnicas.length === 0 ? 'Nenhuma técnica conhecida' : alguma ? undefined : 'Nenhuma técnica disponível agora',
          tecla: `${i + 1}`,
        };
      }
      const op = d.opcoes.find((o) => o.tipo === b.tipo);
      return {
        rotulo: b.rotulo,
        opcao: op,
        usavel: !!op && op.usavel,
        motivo: op ? op.motivo : 'Indisponível',
        tecla: `${i + 1}`,
      };
    });
    // agrupa por elemento, na ordem em que os elementos aparecem
    const grupos = new Map<string, Item[]>();
    for (const op of tecnicas) {
      const no = consultarTecnica(op.no);
      const elemento = no?.elemento ?? 'fis';
      const g = grupos.get(elemento) ?? [];
      g.push({ rotulo: op.nome, opcao: op, usavel: op.usavel, motivo: op.motivo, no, elemento });
      grupos.set(elemento, g);
    }
    itensTec = [];
    for (const g of grupos.values()) {
      g[0].cabeca = true;
      itensTec.push(...g);
    }
  }

  function criarBotao(it: Item, i: number): HTMLButtonElement {
    const b = el('button', 'vj-traco');
    b.type = 'button';
    b.style.setProperty('--i', `${i}`);
    b.append(el('span', 'vj-tinta'), el('span', 'vj-ouro'));
    if (it.tecla) b.append(el('kbd', '', it.tecla));
    if (it.elemento) {
      b.style.setProperty('--cor', corElemento(it.elemento));
      b.append(el('span', 'vj-lq-el', KANJI_ELEMENTO[it.elemento as keyof typeof KANJI_ELEMENTO] ?? '技'));
    }
    b.append(el('b', '', it.rotulo));
    const custo = descreverCusto(it.opcao?.custo);
    if (custo) b.append(el('small', '', custo));
    if (it.opcao && nivel === 'tecnicas') {
      const alvo = el('i', 'vj-lq-alvo', ICONE_ALVO[it.opcao.alvo] ?? '');
      alvo.title = `Alvo: ${NOME_ALVO[it.opcao.alvo] ?? it.opcao.alvo}`;
      b.append(alvo);
    }
    if (it.sub) b.append(el('i', 'vj-lq-seta', '›'));
    if (it.cabeca && it.elemento) {
      b.append(el('span', 'vj-lq-grupo', NOME_ELEMENTO[it.elemento as keyof typeof NOME_ELEMENTO] ?? it.elemento));
    }
    classe(b, 'apagado', !it.usavel);
    if (it.motivo) b.title = it.motivo;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      sel = i;
      posicionar();
      confirmar();
    });
    b.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      voltar();
    });
    it.botao = b;
    return b;
  }

  function desenhar(): void {
    itens = nivel === 'base' ? itensBase : itensTec;
    classe(cont, 'tecnicas', nivel === 'tecnicas');
    arco.replaceChildren(...itens.map((it, i) => criarBotao(it, i)));
    posicionar(true);
  }

  /** distância (com volta) do item i até o selecionado */
  function desvio(i: number): number {
    const n = itens.length;
    let k = i - sel;
    if (n >= 9) {
      if (k > n / 2) k -= n;
      if (k < -n / 2) k += n;
    }
    return k;
  }

  function posicionar(abrindo = false): void {
    const tec = nivel === 'tecnicas';
    const R = tec ? 560 : 250;
    const passo = tec ? 4.6 : 14;
    const visiveis = tec ? 4 : 9;
    const folga = tec ? 64 : 70;
    const lado = esq ? -1 : 1;
    itens.forEach((it, i) => {
      const b = it.botao;
      if (!b) return;
      const k = desvio(i);
      const a = (k * passo * Math.PI) / 180;
      const x = lado * (folga + R * (Math.cos(a) - 1) * (tec ? 1 : 1.4));
      const y = R * Math.sin(a);
      const rot = lado * k * passo * (tec ? 0.35 : 0.55);
      const fora = Math.abs(k) > visiveis;
      const escala = k === 0 ? 1 : tec ? 0.9 : 0.92;
      b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${esq ? '-100%' : '0'}, -50%) rotate(${rot.toFixed(2)}deg) scale(${escala})`;
      b.style.opacity = fora ? '0' : `${it.usavel ? 1 - Math.min(0.45, Math.abs(k) * (tec ? 0.11 : 0.04)) : 0.5}`;
      b.style.pointerEvents = fora ? 'none' : '';
      b.style.zIndex = `${100 - Math.abs(k)}`;
      classe(b, 'sel', k === 0);
      b.tabIndex = k === 0 ? 0 : -1;
      if (abrindo) {
        b.classList.remove('vj-pinta');
        b.style.setProperty('--i', `${Math.abs(k)}`);
        void b.offsetWidth;
        b.classList.add('vj-pinta');
      }
    });
    atualizarCartao();
  }

  function atualizarCartao(): void {
    const it = itens[sel];
    const tec = nivel === 'tecnicas';
    classe(cartao, 'escondido', !tec || !it);
    const teclas = tec ? 'W/S girar · A/D elemento · Enter usar · Esc voltar' : 'W/S girar · 1–5 direto · Enter confirmar · Esc cancelar';
    dica.replaceChildren();
    if (it && !it.usavel && it.motivo) dica.append(el('b', 'vj-lq-motivo', it.motivo));
    dica.append(el('span', '', teclas));
    if (!tec || !it) return;
    cartao.replaceChildren();
    const no = it.no;
    const cor = corElemento(it.elemento ?? 'fis');
    cartao.style.setProperty('--cor', cor);
    const topo = div('vj-lq-c-topo');
    topo.append(el('span', 'vj-lq-c-kanji', no?.anim?.kanji ?? KANJI_ELEMENTO[(it.elemento ?? 'fis') as keyof typeof KANJI_ELEMENTO] ?? '技'));
    const tit = div();
    tit.append(el('b', '', it.rotulo));
    const sub = [NOME_ELEMENTO[(it.elemento ?? 'fis') as keyof typeof NOME_ELEMENTO] ?? it.elemento ?? ''];
    if (no) sub.push(NOME_TIPO[no.tipo] ?? no.tipo, `grau ${no.grau}`);
    tit.append(el('small', '', sub.join(' · ')));
    topo.append(tit);
    cartao.append(topo);
    if (no?.desc) cartao.append(el('p', 'vj-lq-c-desc', no.desc));
    const linhas = no ? descreverNo(no) : [];
    if (!no) {
      const custo = descreverCusto(it.opcao?.custo);
      if (custo) linhas.push(`Custo: ${custo}`);
      if (it.opcao) linhas.push(`Alvo: ${NOME_ALVO[it.opcao.alvo] ?? it.opcao.alvo}`);
    }
    if (linhas.length) {
      const ul = el('ul');
      for (const l of linhas.slice(0, 8)) ul.append(el('li', '', l));
      cartao.append(ul);
    }
    if (!it.usavel) cartao.append(el('p', 'vj-lq-c-motivo', it.motivo ?? 'Indisponível'));
  }

  function girar(passos: number): void {
    const n = itens.length;
    if (n === 0) return;
    sel = (((sel + passos) % n) + n) % n;
    posicionar();
  }

  function pularGrupo(dir: number): void {
    const n = itens.length;
    if (n === 0) return;
    if (dir > 0) {
      for (let k = 1; k <= n; k++) {
        const i = (sel + k) % n;
        if (itens[i].cabeca) {
          sel = i;
          break;
        }
      }
    } else {
      // volta para a cabeça do grupo atual; se já está nela, para a do grupo anterior
      for (let k = itens[sel].cabeca ? 1 : 0; k <= n; k++) {
        const i = (((sel - k) % n) + n) % n;
        if (itens[i].cabeca) {
          sel = i;
          break;
        }
      }
    }
    posicionar();
  }

  function recusar(it: Item): void {
    it.botao?.animate(
      { translate: ['0 0', '-7px 0', '7px 0', '-4px 0', '0 0'] },
      { duration: 180, easing: 'ease-out' },
    );
    atualizarCartao();
  }

  function confirmar(): void {
    const it = itens[sel];
    if (!it || !resolver) return;
    if (it.sub) {
      if (itensTec.length === 0) return recusar(it);
      selBase = sel;
      nivel = 'tecnicas';
      const primeira = itensTec.findIndex((t) => t.usavel);
      sel = primeira >= 0 ? primeira : 0;
      desenhar();
      return;
    }
    if (!it.usavel || !it.opcao) return recusar(it);
    encerrar(it.opcao);
  }

  function voltar(): void {
    if (nivel === 'tecnicas') {
      nivel = 'base';
      sel = selBase;
      desenhar();
    } else {
      encerrar(null);
    }
  }

  function aoTecla(e: KeyboardEvent): boolean {
    if (!resolver) return false;
    if (ehCima(e)) girar(-1);
    else if (ehBaixo(e)) girar(1);
    else if (ehEsquerda(e) || ehDireita(e)) {
      if (nivel === 'tecnicas') pularGrupo(ehDireita(e) !== esq ? 1 : -1);
      else if (ehDireita(e) !== esq && itens[sel]?.sub && !e.repeat) confirmar();
    } else if (ehConfirmar(e)) {
      if (!e.repeat) confirmar();
    } else if (ehCancelar(e)) {
      if (!e.repeat) voltar();
    } else if (nivel === 'base' && /^(Digit|Numpad)[1-5]$/.test(e.code)) {
      if (!e.repeat) {
        sel = Number(e.code.slice(-1)) - 1;
        posicionar();
        confirmar();
      }
    } else return false;
    return true;
  }

  function aoRoda(e: WheelEvent): void {
    if (!resolver) return;
    rodaAcum += e.deltaY;
    const agora = performance.now();
    if (Math.abs(rodaAcum) >= 40 && agora - rodaTempo > 70) {
      girar(rodaAcum > 0 ? 1 : -1);
      rodaAcum = 0;
      rodaTempo = agora;
    }
  }

  function seguir(): void {
    if (!dados) return;
    try {
      const p = dados.ancoraTela();
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) ancora = paraRaiz(raiz, p.x, p.y);
    } catch {
      // a cena pode ter sido descartada: mantém a última posição
    }
    const l = raiz.clientWidth;
    const a = raiz.clientHeight;
    const x = limitar(ancora.x, esq ? 330 : 20, esq ? l - 20 : Math.max(20, l - 330));
    const y = limitar(ancora.y, 230, Math.max(230, a - 290));
    cont.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    // o cartão fica do lado de fora do leque; sem espaço passa para o outro lado da âncora, sempre dentro da tela
    if (nivel === 'tecnicas') {
      const fora = esq ? -470 - 300 : 470;
      const oposto = esq ? 40 : -340;
      const cabe = esq ? x + fora > 8 : x + fora + 300 < l - 8;
      const cx = limitar(x + (cabe ? fora : oposto), 8, Math.max(8, l - 308));
      const cy = limitar(y - 150, 8, Math.max(8, a - cartao.offsetHeight - 8));
      cartao.style.left = `${(cx - x).toFixed(1)}px`;
      cartao.style.top = `${(cy - y).toFixed(1)}px`;
    }
    quadro = requestAnimationFrame(seguir);
  }

  function encerrar(o: OpcaoComando | null): void {
    const r = resolver;
    resolver = null;
    dados = null;
    cancelAnimationFrame(quadro);
    soltarTeclas?.();
    soltarTeclas = null;
    window.removeEventListener('wheel', aoRoda);
    cont.classList.add('escondido');
    arco.replaceChildren();
    r?.(o);
  }

  return {
    abrir(d) {
      encerrar(null);
      dados = d;
      nivel = 'base';
      montarItens(d);
      const primeira = itensBase.findIndex((i) => i.usavel);
      sel = primeira >= 0 ? primeira : 0;
      selBase = sel;
      try {
        const p = d.ancoraTela();
        ancora = paraRaiz(raiz, p.x, p.y);
      } catch {
        ancora = { x: raiz.clientWidth * 0.3, y: raiz.clientHeight * 0.5 };
      }
      esq = ancora.x > raiz.clientWidth * 0.62;
      classe(cont, 'esq', esq);
      cont.classList.remove('escondido');
      const ator = d.estado.combatentes.find((c) => c.id === d.ator);
      cont.style.setProperty('--cor-ator', ator?.visual.cor ?? '#c9a56a');
      desenhar();
      soltarTeclas = teclado.registrar(50, aoTecla);
      window.addEventListener('wheel', aoRoda, { passive: true });
      rodaAcum = 0;
      cancelAnimationFrame(quadro);
      seguir();
      return new Promise<OpcaoComando | null>((resolve) => {
        resolver = resolve;
      });
    },
    fechar() {
      encerrar(null);
    },
  };
}

