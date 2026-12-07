// Menu de comando em ARCO (Clair Obscur), ancorado ao ator na tela. O nome `leque` ficou do contrato.
// Primeiro nível: entradas num arco, cada uma com a tecla num losango (J Atacar · K Técnicas · L Defender · I Votos ·
// U Passar · O Fugir). Técnicas e Votos abrem uma coluna estreita agrupada por elemento; o cartão da técnica abre
// para o lado oposto ao arco. Teclado e mouse completos: hover = foco, clique = confirmar, roda = rolar.
import type { EstadoBatalha, NoGrafo, OpcaoComando } from '../../shared/tipos';
import {
  KANJI_ELEMENTO, NOME_ALVO, NOME_ELEMENTO, NOME_SETOR, NOME_TIPO, SUAVE, type Teclado, classe, consultarTecnica, corElemento, criarDivisor,
  criarTecla, div, ehBaixo, ehCancelar, ehCima, ehConfirmar, ehDireita, ehEsquerda, el, liberacaoExigida, limitar, nomeForma, paraRaiz, romano,
  som,
} from './base';
import { descreverCusto, descreverMods, descreverNo, descreverRestricao } from './texto';

export interface DadosLeque {
  ator: string;
  opcoes: OpcaoComando[];
  estado: EstadoBatalha;
  ancoraTela: () => { x: number; y: number };
}
export interface Leque {
  abrir(d: DadosLeque): Promise<OpcaoComando | null>;
  fechar(): void;
  /** ouvinte local opcional (fora do contrato UI): recebe o rótulo do item em foco; '' ao fechar */
  aoFocar?: (chave: string) => void;
}

type Sub = 'tecnicas' | 'votos';
interface Entrada {
  rotulo: string;
  /** letra do atalho (também o `code` KeyX) */
  tecla: string;
  opcao?: OpcaoComando;
  sub?: Sub;
  usavel: boolean;
  motivo?: string;
  nota?: string;
  botao?: HTMLButtonElement;
}
interface Linha {
  opcao: OpcaoComando;
  no?: NoGrafo;
  elemento: string;
  botao?: HTMLButtonElement;
}

const RAIO = 172;
const SVG = 'http://www.w3.org/2000/svg';

export function criarLeque(raiz: HTMLElement, teclado: Teclado): Leque {
  const cont = div('vj-arco escondido');
  const linhaArco = document.createElementNS(SVG, 'svg');
  linhaArco.setAttribute('class', 'vj-arco-linha');
  const itens = div('vj-arco-itens');
  const lista = div('vj-lista escondido');
  const listaCab = div('vj-lista-cab');
  const listaRolo = div('vj-lista-rolo');
  lista.append(listaCab, listaRolo);
  const cartao = div('vj-tec escondido');
  const dica = div('vj-arco-dica');
  cont.append(linhaArco, itens, lista, cartao, dica);
  raiz.append(cont);

  let resolver: ((o: OpcaoComando | null) => void) | null = null;
  let dados: DadosLeque | null = null;
  let entradas: Entrada[] = [];
  let linhas: Linha[] = [];
  let sub: Sub | null = null;
  let sel = 0;
  let selLinha = 0;
  let esq = false;
  let quadro = 0;
  let ancora = { x: 0, y: 0 };
  let soltarTeclas: (() => void) | null = null;

  // ---------- montagem ----------
  function montar(d: DadosLeque): void {
    const tecnicas = d.opcoes.filter((o) => o.tipo === 'tecnica');
    const ehVoto = (o: OpcaoComando): boolean => consultarTecnica(o.no)?.tipo === 'voto';
    const votos = tecnicas.filter(ehVoto);
    const comuns = tecnicas.filter((o) => !ehVoto(o));
    const basica = (tipo: OpcaoComando['tipo'], rotulo: string, tecla: string): Entrada => {
      const op = d.opcoes.find((o) => o.tipo === tipo);
      return { rotulo, tecla, opcao: op, usavel: !!op && op.usavel, motivo: op ? op.motivo : 'Indisponível' };
    };
    const grupo = (rotulo: string, tecla: string, qual: Sub, l: OpcaoComando[], vazio: string): Entrada => {
      const n = l.filter((t) => t.usavel).length;
      return {
        rotulo, tecla, sub: qual, usavel: l.length > 0, nota: l.length ? `${n}/${l.length}` : undefined,
        motivo: l.length === 0 ? vazio : n === 0 ? 'Nada disponível agora' : undefined,
      };
    };
    entradas = [
      basica('atacar', 'Atacar', 'J'),
      grupo('Técnicas', 'K', 'tecnicas', comuns, 'Nenhuma técnica conhecida'),
      basica('defender', 'Defender', 'L'),
    ];
    if (votos.length) entradas.push(grupo('Votos', 'I', 'votos', votos, 'Nenhum Voto conhecido'));
    entradas.push(basica('passar', 'Passar', 'U'), basica('fugir', 'Fugir', 'O'));
  }

  function linhasDe(qual: Sub): Linha[] {
    if (!dados) return [];
    const grupos = new Map<string, Linha[]>();
    for (const op of dados.opcoes) {
      if (op.tipo !== 'tecnica') continue;
      const no = consultarTecnica(op.no);
      if ((no?.tipo === 'voto') !== (qual === 'votos')) continue;
      const elemento = no?.elemento ?? 'fis';
      const g = grupos.get(elemento) ?? [];
      g.push({ opcao: op, no, elemento });
      grupos.set(elemento, g);
    }
    // dentro do elemento: formas numeradas primeiro e em ordem, depois por grau
    const ordem = (l: Linha): number => (l.no?.numero ? l.no.numero : 100 + (l.no?.grau ?? 0) * 10);
    return [...grupos.values()].flatMap((g) => g.sort((a, b) => ordem(a) - ordem(b)));
  }

  // ---------- arco ----------
  const angulo = (i: number): number => {
    const n = entradas.length;
    const passo = n > 5 ? 21 : 24;
    return ((i - (n - 1) / 2) * passo * Math.PI) / 180;
  };

  function desenharArco(): void {
    const n = entradas.length;
    const a0 = angulo(0) - 0.16;
    const a1 = angulo(n - 1) + 0.16;
    const p = (a: number, r = RAIO) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
    linhaArco.setAttribute('viewBox', `${-RAIO - 20} ${-RAIO - 20} ${RAIO * 2 + 40} ${RAIO * 2 + 40}`);
    const losango = (a: number): string => {
      const x = RAIO * Math.cos(a);
      const y = RAIO * Math.sin(a);
      return `<rect x="${(x - 3).toFixed(1)}" y="${(y - 3).toFixed(1)}" width="6" height="6" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    };
    linhaArco.innerHTML =
      `<path class="fora" d="M ${p(a0)} A ${RAIO} ${RAIO} 0 0 1 ${p(a1)}"/>` +
      `<path class="dentro" d="M ${p(a0 + 0.05, RAIO - 7)} A ${RAIO - 7} ${RAIO - 7} 0 0 1 ${p(a1 - 0.05, RAIO - 7)}"/>` +
      losango(a0) + losango(a1);

    itens.replaceChildren();
    entradas.forEach((e, i) => {
      const b = el('button', 'vj-arco-item');
      b.type = 'button';
      b.append(criarTecla(e.tecla), el('b', '', e.rotulo));
      if (e.nota) b.append(el('small', '', e.nota));
      if (e.sub) b.append(el('i', 'vj-arco-seta', '›'));
      classe(b, 'apagado', !e.usavel);
      if (e.motivo) b.title = e.motivo;
      b.style.setProperty('--i', `${i}`);
      b.addEventListener('pointerenter', () => {
        if (!sub && sel !== i) {
          sel = i;
          som('fx/ui-foco', 0.5);
          atualizar();
        }
      });
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (sub) fecharSub(false);
        sel = i;
        atualizar();
        confirmar();
      });
      b.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        voltar();
      });
      e.botao = b;
      itens.append(b);
      b.animate(
        { opacity: [0, 1], translate: [`${esq ? 26 : -26}px 0`, '0 0'] },
        { duration: 180, delay: i * 28, easing: SUAVE, fill: 'backwards' },
      );
    });
    atualizar();
  }

  function atualizar(): void {
    const lado = esq ? -1 : 1;
    entradas.forEach((e, i) => {
      const b = e.botao;
      if (!b) return;
      const a = angulo(i);
      const foco = i === sel;
      const x = lado * RAIO * Math.cos(a);
      const y = RAIO * Math.sin(a);
      b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${esq ? 'calc(-100% + 24px)' : '-24px'}, -50%) scale(${foco ? 1.14 : 0.94})`;
      classe(b, 'sel', foco);
      b.tabIndex = foco ? 0 : -1;
    });
    const e = entradas[sel];
    // avisa o ouvinte do item em foco (vista do mestre)
    const focoAtual = sub ? linhas[selLinha] : undefined;
    api.aoFocar?.(focoAtual ? `${sub === 'votos' ? 'Votos' : 'Técnicas'} › ${focoAtual.opcao.nome}` : (e?.rotulo ?? ''));
    dica.replaceChildren();
    const it = sub ? linhas[selLinha] : undefined;
    const motivo = sub ? (it && !it.opcao.usavel ? it.opcao.motivo ?? 'Indisponível' : '') : e && !e.usavel ? e.motivo ?? 'Indisponível' : '';
    if (motivo) dica.append(el('b', 'vj-arco-motivo', motivo));
    dica.append(el('span', '', sub ? 'W S escolher · A D elemento · J usar · Esc voltar' : 'W S escolher · tecla do losango = direto · Esc cancelar'));
  }

  // ---------- coluna de técnicas ----------
  function abrirSub(qual: Sub): void {
    linhas = linhasDe(qual);
    if (linhas.length === 0) return recusar();
    sub = qual;
    classe(cont, 'sub', true);
    lista.classList.remove('escondido');
    listaCab.replaceChildren(el('b', '', qual === 'votos' ? 'Votos' : 'Técnicas'), el('small', '', qual === 'votos' ? 'jurados até o fim da batalha' : `${linhas.length} conhecidas`));
    listaRolo.replaceChildren();
    let anterior = '';
    linhas.forEach((l, i) => {
      if (l.elemento !== anterior) {
        anterior = l.elemento;
        const g = div('vj-lista-grupo');
        g.style.setProperty('--cor', corElemento(l.elemento));
        g.append(el('i', '', (KANJI_ELEMENTO as Record<string, string>)[l.elemento] ?? '技'), el('span', '', (NOME_ELEMENTO as Record<string, string>)[l.elemento] ?? l.elemento));
        listaRolo.append(g);
      }
      const b = el('button', 'vj-lista-item');
      b.type = 'button';
      b.style.setProperty('--cor', corElemento(l.elemento));
      const marca = el('i', 'vj-lista-marca', l.no?.numero ? romano(l.no.numero) : l.no?.tipo === 'voto' ? '誓' : l.no?.limite ? '極' : '');
      classe(marca, 'forma', !!l.no?.numero);
      b.append(marca, el('b', '', l.opcao.nome));
      const custo = descreverCusto(l.opcao.custo);
      b.append(el('small', '', custo || (l.no?.limite ? 'Limite' : '—')));
      classe(b, 'apagado', !l.opcao.usavel);
      if (l.opcao.motivo) b.title = l.opcao.motivo;
      b.addEventListener('pointermove', () => {
        if (selLinha !== i) {
          selLinha = i;
          som('fx/ui-foco', 0.5);
          marcarLinha(false);
        }
      });
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selLinha = i;
        marcarLinha(false);
        confirmar();
      });
      b.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        voltar();
      });
      l.botao = b;
      listaRolo.append(b);
    });
    const primeira = linhas.findIndex((l) => l.opcao.usavel);
    selLinha = primeira >= 0 ? primeira : 0;
    lista.animate({ opacity: [0, 1], translate: [`${esq ? 18 : -18}px 0`, '0 0'] }, { duration: 160, easing: SUAVE });
    marcarLinha(true);
  }

  function fecharSub(comSom = true): void {
    sub = null;
    classe(cont, 'sub', false);
    lista.classList.add('escondido');
    cartao.classList.add('escondido');
    if (comSom) som('fx/ui-voltar', 0.5);
    atualizar();
  }

  function marcarLinha(rolar: boolean): void {
    linhas.forEach((l, i) => l.botao && classe(l.botao, 'sel', i === selLinha));
    const b = linhas[selLinha]?.botao;
    if (b && rolar) {
      // mantém o item à vista sem mexer no layout de fora
      const topo = b.offsetTop - 34;
      const base = b.offsetTop + b.offsetHeight + 10;
      if (topo < listaRolo.scrollTop) listaRolo.scrollTop = topo;
      else if (base > listaRolo.scrollTop + listaRolo.clientHeight) listaRolo.scrollTop = base - listaRolo.clientHeight;
    }
    desenharCartao();
    atualizar();
  }

  // ---------- cartão da técnica ----------
  function desenharCartao(): void {
    const l = linhas[selLinha];
    classe(cartao, 'escondido', !sub || !l);
    if (!sub || !l) return;
    const no = l.no;
    cartao.replaceChildren();
    cartao.style.setProperty('--cor', corElemento(l.elemento));
    const topo = div('vj-tec-topo');
    topo.append(el('span', 'vj-tec-kanji', no?.anim?.kanji ?? (KANJI_ELEMENTO as Record<string, string>)[l.elemento] ?? '技'));
    const tit = div('vj-tec-tit');
    if (no?.numero) tit.append(el('em', '', `Estilo de ${NOME_SETOR[no.setor] ?? no.setor} · ${nomeForma(no.numero)}`));
    tit.append(el('b', '', l.opcao.nome));
    const subt = [(NOME_ELEMENTO as Record<string, string>)[l.elemento] ?? l.elemento];
    if (no) subt.push(NOME_TIPO[no.tipo] ?? no.tipo);
    const s = el('small', '', subt.join(' · '));
    if (no) s.append(el('i', 'vj-grau', `${'◆'.repeat(no.grau)}${'◇'.repeat(Math.max(0, 6 - no.grau))}`));
    tit.append(s);
    topo.append(tit);
    cartao.append(topo);

    const selos = div('vj-tec-selos');
    const selo = (t: string, cls = ''): void => {
      selos.append(el('span', cls, t));
    };
    if (no?.forma?.estagio) selo(`Estágio ${romano(no.forma.estagio)}`, 'ouro');
    if (no?.limite) selo('Ápice de Limite', 'ouro');
    if (no?.choque) selo('Choque');
    if (no?.dupla) selo(no.dupla.parceiro2 ? 'Tripla' : 'Dupla');
    if (no?.carga) selo(`Carga ${no.carga}`);
    const tranca = liberacaoExigida(no?.id);
    if (tranca) selo(`封 Linha de ${NOME_SETOR[tranca] ?? tranca}`, 'selo');
    if (selos.children.length) cartao.append(selos);

    if (no?.desc) cartao.append(el('p', 'vj-tec-desc', no.desc));
    cartao.append(criarDivisor());

    const linhasTxt = no ? descreverNo(no).filter((t) => !/^(Voto até|Restrição:|Linha selada|\S+ Forma do Estilo)/.test(t)) : [];
    if (!no) {
      const custo = descreverCusto(l.opcao.custo);
      if (custo) linhasTxt.push(`Custo: ${custo}`);
      linhasTxt.push(`Alvo: ${NOME_ALVO[l.opcao.alvo] ?? l.opcao.alvo}`);
    }
    if (linhasTxt.length) {
      const ul = el('ul');
      for (const t of linhasTxt.slice(0, 9)) ul.append(el('li', '', t));
      cartao.append(ul);
    }
    if (no?.voto) {
      const v = div('vj-tec-voto');
      const mods = descreverMods(no.voto.mods);
      v.append(el('small', '', 'Juramento'), el('b', '', mods || 'Sem bônus direto'));
      v.append(el('small', 'preco', 'Restrição'), el('b', 'preco', descreverRestricao(no.voto.restricao)));
      cartao.append(v);
    }
    if (!l.opcao.usavel) cartao.append(el('p', 'vj-tec-motivo', l.opcao.motivo ?? 'Indisponível'));
  }

  // ---------- ações ----------
  function recusar(): void {
    som('fx/ui-erro', 0.6);
    const b = sub ? linhas[selLinha]?.botao : entradas[sel]?.botao;
    b?.animate({ translate: ['0 0', '-6px 0', '6px 0', '-3px 0', '0 0'] }, { duration: 180, easing: 'ease-out' });
    atualizar();
  }

  function confirmar(): void {
    if (!resolver) return;
    if (sub) {
      const l = linhas[selLinha];
      if (!l || !l.opcao.usavel) return recusar();
      som('fx/ui-ok', 0.7);
      return encerrar(l.opcao);
    }
    const e = entradas[sel];
    if (!e) return;
    if (e.sub) {
      if (!e.usavel) return recusar();
      som('fx/ui-ok', 0.5);
      return abrirSub(e.sub);
    }
    if (!e.usavel || !e.opcao) return recusar();
    som('fx/ui-ok', 0.7);
    encerrar(e.opcao);
  }

  function voltar(): void {
    if (sub) fecharSub();
    else {
      som('fx/ui-voltar', 0.5);
      encerrar(null);
    }
  }

  function mover(passo: number): void {
    if (sub) {
      const n = linhas.length;
      selLinha = (((selLinha + passo) % n) + n) % n;
      som('fx/ui-foco', 0.5);
      marcarLinha(true);
    } else {
      const n = entradas.length;
      sel = (((sel + passo) % n) + n) % n;
      som('fx/ui-foco', 0.5);
      atualizar();
    }
  }

  function pularGrupo(dir: number): void {
    const n = linhas.length;
    const cabeca = (i: number): boolean => i === 0 || linhas[i].elemento !== linhas[i - 1].elemento;
    for (let k = dir > 0 || cabeca(selLinha) ? 1 : 0; k <= n; k++) {
      const i = (((selLinha + dir * k) % n) + n) % n;
      if (cabeca(i)) {
        selLinha = i;
        break;
      }
    }
    som('fx/ui-foco', 0.5);
    marcarLinha(true);
  }

  function aoTecla(e: KeyboardEvent): boolean {
    if (!resolver) return false;
    if (ehCima(e)) mover(-1);
    else if (ehBaixo(e)) mover(1);
    else if (ehConfirmar(e)) {
      if (!e.repeat) confirmar();
    } else if (ehCancelar(e)) {
      if (!e.repeat) voltar();
    } else if (sub) {
      if (ehEsquerda(e) || ehDireita(e)) {
        // a tecla que aponta de volta para o ator fecha a coluna quando já está no primeiro grupo
        pularGrupo(ehDireita(e) !== esq ? 1 : -1);
      } else if (e.code === 'KeyJ') {
        if (!e.repeat) confirmar();
      } else if (e.code === 'KeyK' || e.code === 'KeyI') {
        if (!e.repeat) voltar();
      } else return /^Key[LUO]$/.test(e.code); // segura as outras teclas do arco: a cena não as vê
    } else if (ehEsquerda(e) || ehDireita(e)) {
      if (ehDireita(e) !== esq && entradas[sel]?.sub && !e.repeat) confirmar();
    } else {
      const m = /^Key([A-Z])$/.exec(e.code);
      const digito = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      const i = m ? entradas.findIndex((x) => x.tecla === m[1]) : digito ? Number(digito[1]) - 1 : -1;
      if (i < 0 || i >= entradas.length) return false;
      if (!e.repeat) {
        sel = i;
        atualizar();
        confirmar();
      }
    }
    return true;
  }

  // ---------- posição ----------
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
    const fora = RAIO + 190;
    const x = limitar(ancora.x, esq ? fora : 110, esq ? l - 40 : Math.max(110, l - fora));
    // fica acima da faixa do grupo (cartões no rodapé)
    const y = limitar(ancora.y, RAIO + 30, Math.max(RAIO + 30, a - RAIO - 190));
    cont.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (sub) {
      const lado = esq ? -1 : 1;
      const larguraLista = 310;
      const larguraCartao = 340;
      // coluna do lado do arco
      const lx = esq ? -(RAIO + 46) - larguraLista : RAIO + 46;
      lista.style.left = `${limitar(x + lx, 8, Math.max(8, l - larguraLista - 8)) - x}px`;
      const alturaLista = lista.offsetHeight;
      lista.style.top = `${limitar(y - alturaLista / 2, 70, Math.max(70, a - alturaLista - 40)) - y}px`;
      // cartão do lado oposto; sem espaço, vai para depois da coluna
      const oposto = x - lado * 96 - (esq ? 0 : larguraCartao);
      const cabe = esq ? oposto + larguraCartao < l - 12 : oposto > 96;
      const depois = x + lx + (esq ? -larguraCartao - 14 : larguraLista + 14);
      const cx = limitar(cabe ? oposto : depois, 12, Math.max(12, l - larguraCartao - 12));
      const cy = limitar(y - cartao.offsetHeight / 2, 70, Math.max(70, a - cartao.offsetHeight - 30));
      cartao.style.left = `${(cx - x).toFixed(1)}px`;
      cartao.style.top = `${(cy - y).toFixed(1)}px`;
    }
    quadro = requestAnimationFrame(seguir);
  }

  function encerrar(o: OpcaoComando | null): void {
    const r = resolver;
    resolver = null;
    dados = null;
    sub = null;
    cancelAnimationFrame(quadro);
    soltarTeclas?.();
    soltarTeclas = null;
    cont.classList.add('escondido');
    cont.classList.remove('sub');
    lista.classList.add('escondido');
    cartao.classList.add('escondido');
    itens.replaceChildren();
    listaRolo.replaceChildren();
    api.aoFocar?.(''); // fechou: limpa o foco na vista
    r?.(o);
  }

  const api: Leque = {
    abrir(d) {
      encerrar(null);
      dados = d;
      montar(d);
      const primeira = entradas.findIndex((i) => i.usavel);
      sel = primeira >= 0 ? primeira : 0;
      try {
        const p = d.ancoraTela();
        ancora = paraRaiz(raiz, p.x, p.y);
      } catch {
        ancora = { x: raiz.clientWidth * 0.3, y: raiz.clientHeight * 0.5 };
      }
      // abre para o lado externo: âncora na metade esquerda → leque vaza para a esquerda (longe dos alvos)
      esq = ancora.x < raiz.clientWidth / 2;
      classe(cont, 'esq', esq);
      cont.classList.remove('escondido');
      const ator = d.estado.combatentes.find((c) => c.id === d.ator);
      cont.style.setProperty('--cor-ator', ator?.visual.cor ?? '#c8a45a');
      desenharArco();
      soltarTeclas = teclado.registrar(50, aoTecla);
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
  return api;
}
