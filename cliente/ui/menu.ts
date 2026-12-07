// Menu do jogador (Esc, fora de combate): tela cheia sobre o mundo borrado, o herói em pose no centro e quatro
// abas num arco em volta dele (身 Status · 技 Técnicas · 曼荼羅 Mandala · 仲間 Grupo). Só leitura; a mandala cheia abre
// pelo botão ou pelo G. Linguagem das skills ui-clair-obscur + atmosfera-dark-shounen: tinta, ouro velho, losangos,
// serifada em caixa alta; abertura em corte diagonal; animação só por transform/opacity/clip-path.
import type { Ficha, Grafo, MotorRegras, NoGrafo } from '../../shared/tipos';
import { definirVolume, mudo, volume } from '../nucleo/som';
import {
  KANJI_SETOR, NOME_ATRIBUTO, NOME_SETOR, NOME_TIPO, classe, corSetor, criarDivisor, criarRetrato, criarTecla, div, el,
  nomeForma, romano, semMovimento, som, SUAVE, texto, type Teclado,
} from './base';
import {
  ABAS, ATRIBUTOS, agruparTecnicas, deslocamento, escalaRadar, girar, imagemHeroi, pontosRadar, resumirBuild,
  type IdAba, type ResumoBuild,
} from './menu-logica';
import { descreverCusto, descreverNo } from './texto';

export interface DadosMenu {
  ficha: Ficha; grupo: Ficha[]; grafo: Grafo; motor: MotorRegras;
  aoMandala: () => void; aoFechar: () => void;
}
export interface Menu {
  definir(d: DadosMenu | null): void;
  aberto(): boolean;
  /** fecha como se o jogador tivesse fechado (avisa `aoFechar`): um diálogo ou outra tela tomou a frente */
  fecharPorFora(): void;
}

const NOME_CAT: Record<string, string> = { corte: 'Corte', impacto: 'Impacto', perfuracao: 'Perfuração', distancia: 'Distância', desarmado: 'Desarmado' };
const SVG = 'http://www.w3.org/2000/svg';
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

/** filete de recurso: linha fina com ponta em losango e "atual / máximo" */
function filete(nome: string, v: number, max: number, cor: string): HTMLElement {
  const l = div('vj-mn-filete');
  l.style.setProperty('--cor', cor);
  l.style.setProperty('--k', String(max > 0 ? Math.max(0, Math.min(1, v / max)) : 0));
  const barra = div('vj-mn-filete-barra');
  barra.append(el('i'));
  const num = el('span', 'vj-mn-filete-num');
  num.append(el('b', '', String(Math.round(v))), el('small', '', ` / ${max}`));
  l.append(el('small', 'vj-mn-filete-nome', nome), barra, num);
  return l;
}

/** radar octogonal pintado: grade em três anéis, polígono com borda de pincel, número em cada ponta */
function radar(f: Ficha): SVGSVGElement {
  const R = 118;
  const s = svg('svg', { viewBox: '-170 -158 340 316', class: 'vj-mn-radar', role: 'img', 'aria-label': 'Atributos' });
  const defs = svg('defs');
  const filtro = svg('filter', { id: 'vj-mn-pincel', x: '-20%', y: '-20%', width: '140%', height: '140%' });
  filtro.append(
    svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.045', numOctaves: 2, seed: 4 }),
    svg('feDisplacementMap', { in: 'SourceGraphic', scale: 7 }),
  );
  defs.append(filtro);
  s.append(defs);
  const escala = escalaRadar(f.attrs);
  const anel = (k: number) => pontosRadar(Object.fromEntries(ATRIBUTOS.map((a) => [a, escala * k])) as Ficha['attrs'], R, escala)
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  for (const k of [1 / 3, 2 / 3, 1]) s.append(svg('polygon', { points: anel(k), class: k === 1 ? 'borda' : 'anel' }));
  const pontas = pontosRadar(Object.fromEntries(ATRIBUTOS.map((a) => [a, escala])) as Ficha['attrs'], R, escala);
  for (const p of pontas) s.append(svg('line', { x1: 0, y1: 0, x2: p.x.toFixed(1), y2: p.y.toFixed(1), class: 'raio' }));
  const val = pontosRadar(f.attrs, R, escala);
  const pts = val.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  s.append(
    svg('polygon', { points: pts, class: 'tinta', filter: 'url(#vj-mn-pincel)' }),
    svg('polygon', { points: pts, class: 'valor' }),
  );
  ATRIBUTOS.forEach((a, i) => {
    const p = pontas[i];
    const k = 1.24;
    const g = svg('g', { class: 'rotulo', transform: `translate(${(p.x * k).toFixed(1)} ${(p.y * k).toFixed(1)})` });
    const t1 = svg('text', { class: 'sigla', y: -6 });
    t1.textContent = a;
    const t2 = svg('text', { class: 'num', y: 14 });
    t2.textContent = String(f.attrs[a] ?? 0);
    const titulo = svg('title');
    titulo.textContent = `${NOME_ATRIBUTO[a]}: ${f.attrs[a] ?? 0}`;
    g.append(titulo, t1, t2);
    s.append(g);
  });
  return s;
}

export function criarMenu(raiz: HTMLElement, teclado: Teclado): Menu {
  let d: DadosMenu | null = null;
  let tela: HTMLElement | null = null;
  let soltarTecla: (() => void) | null = null;
  let aba = 0;
  let foco = 0;
  /** itens focáveis da aba atual (lista de técnicas, aprendíveis, linhas da config) */
  let focaveis: { el: HTMLElement; ativar?: () => void; ajustar?: (passo: number) => void; mostrar?: () => void }[] = [];
  let resumo: ResumoBuild | null = null;

  // peças fixas da tela (recriadas a cada abertura)
  let heroi: HTMLElement, arco: HTMLElement, painel: HTMLElement, cartao: HTMLElement, xpLivre: HTMLElement, kanjiFundo: HTMLElement;

  const fechar = (avisar: boolean) => {
    if (!tela) return;
    const t = tela;
    tela = null;
    soltarTecla?.();
    soltarTecla = null;
    // sai da frente na hora (cliques, HUD de volta); o DOM some ao fim do fade ou pelo timer de reserva,
    // porque com poucos quadros (aba em segundo plano, WebGL pesado) a animação pode demorar a terminar
    t.classList.add('fechando');
    if (semMovimento()) t.remove();
    else {
      const a = t.animate({ opacity: [1, 0] }, { duration: 140, easing: 'ease-in', fill: 'forwards' });
      a.onfinish = a.oncancel = () => t.remove();
      setTimeout(() => t.remove(), 260);
    }
    const cb = d?.aoFechar;
    d = null;
    if (avisar) {
      som('fx/ui-voltar', 0.6);
      cb?.();
    }
  };

  // os botões do arco são criados uma vez por abertura: só o --off muda, e a transição gira cada um pelo arco
  const montarArco = () => {
    if (arco.childElementCount !== ABAS.length) {
      arco.replaceChildren();
      ABAS.forEach((a, i) => {
        const b = el('button', 'vj-mn-aba');
        b.type = 'button';
        b.setAttribute('aria-label', a.nome);
        b.append(el('span', `vj-mn-aba-kanji n${[...a.kanji].length}`, a.kanji), el('small', '', a.nome), criarTecla(String(i + 1)));
        b.onclick = () => irAba(i);
        arco.append(b);
      });
    }
    [...arco.children].forEach((filho, i) => {
      const b = filho as HTMLElement;
      const off = deslocamento(i, aba, ABAS.length);
      const antes = Number(b.style.getPropertyValue('--off') || off);
      // a aba que dá a volta no círculo (ex.: -1 → 2) não pode varrer o arco por cima da ativa: pula sem transição
      if (Math.abs(off - antes) > 1) {
        b.style.transition = 'none';
        b.style.setProperty('--off', String(off));
        void b.offsetWidth;
        b.style.transition = '';
        if (!semMovimento()) b.animate({ opacity: [0, 0.6] }, { duration: 180, easing: 'ease-out' });
      } else b.style.setProperty('--off', String(off));
      classe(b, 'ativa', off === 0);
    });
  };

  const focar = (i: number, tocar = true) => {
    if (!focaveis.length) return;
    const n = Math.max(0, Math.min(focaveis.length - 1, i));
    if (tocar && n !== foco) som('fx/ui-foco', 0.35);
    foco = n;
    focaveis.forEach((f, k) => classe(f.el, 'foco', k === foco));
    focaveis[foco].el.scrollIntoView({ block: 'nearest' });
    focaveis[foco].mostrar?.();
  };

  // ---------- abas ----------
  const abaStatus = (f: Ficha) => {
    const m = d!.motor.derivar(f);
    const col = div('vj-mn-status');
    const vinc = div('vj-mn-vinculos');
    for (const v of f.vinculos) {
      const c = div('vj-mn-vinculo');
      c.style.setProperty('--cor', corSetor(v));
      const desp = f.despertares.includes(v);
      c.append(el('b', '', KANJI_SETOR[v]), el('span', '', NOME_SETOR[v]), el('small', '', desp ? 'Desperto' : 'Vínculo'));
      classe(c, 'desperto', desp);
      vinc.append(c);
    }
    if (!f.vinculos.length) vinc.append(el('small', 'vj-mn-vazio', 'Sem Vínculo. Só o Marcial, a Aura e o Oculto respondem.'));
    const recursos = div('vj-mn-recursos');
    recursos.append(
      filete('HP', f.hp, m.hpMax, 'var(--vj-vida)'),
      filete('Aura', f.aura, m.auraMax, 'var(--vj-indigo2)'),
      filete('Sanidade', f.san, m.sanMax, 'var(--vj-san)'),
    );
    const arma = div('vj-mn-arma');
    arma.append(el('small', '', 'Arma'), el('b', '', f.arma.nome), el('span', '', `${NOME_CAT[f.arma.cat] ?? f.arma.cat} · Poder ${f.arma.poder}`));
    const xp = div('vj-mn-xp');
    xp.append(el('small', '', 'XP livre'), el('b', '', String(f.xp)), el('small', '', 'gasto'), el('span', '', String(f.xpGasto)));
    const lado = div('vj-mn-status-lado');
    lado.append(recursos, criarDivisor(), arma, xp);
    col.append(vinc, radar(f), lado);
    painel.append(col);
  };

  const mostrarCartao = (no: NoGrafo) => {
    cartao.replaceChildren();
    cartao.style.setProperty('--cor', corSetor(no.setor));
    const k = no.anim?.kanji || KANJI_SETOR[no.setor];
    const topo = div('vj-mn-cartao-topo');
    topo.append(el('span', `vj-mn-cartao-kanji n${[...k].length}`, k));
    const nomes = div();
    if (no.numero) nomes.append(el('small', 'vj-mn-forma', `Estilo de ${NOME_SETOR[no.setor]} · ${nomeForma(no.numero)}`));
    nomes.append(el('h3', '', no.nome), el('small', '', `Grau ${romano(no.grau)} · ${NOME_TIPO[no.tipo]} · ${NOME_SETOR[no.setor]} · ${no.ramo}`));
    topo.append(nomes);
    const custo = descreverCusto(no.custo);
    const linhaCusto = div('vj-mn-cartao-custo');
    linhaCusto.append(el('small', '', 'Custo de uso'), el('b', '', custo || (no.tipo === 'passiva' ? 'Sempre ativa' : 'Nenhum')));
    linhaCusto.append(el('small', '', 'XP pago'), el('b', '', String(no.xp)));
    const linhas = el('ul', 'vj-mn-cartao-linhas');
    for (const l of descreverNo(no).filter((x) => !x.startsWith('Custo:'))) linhas.append(el('li', '', l));
    cartao.append(topo, el('p', 'vj-mn-cartao-desc', no.desc), linhaCusto, criarDivisor(), linhas);
    classe(cartao, 'escondido', false);
    if (!semMovimento()) cartao.animate({ opacity: [0, 1], translate: ['10px 0', '0 0'] }, { duration: 150, easing: SUAVE });
  };

  const abaTecnicas = (f: Ficha) => {
    const grupos = agruparTecnicas(f, d!.grafo);
    const lista = div('vj-mn-lista');
    if (!grupos.length) lista.append(el('p', 'vj-mn-vazio', 'Nenhuma técnica ainda. A mandala espera o primeiro passo.'));
    for (const g of grupos) {
      const cab = div('vj-mn-grupo');
      cab.append(el('b', '', g.kanji), el('span', '', g.nome), el('small', '', String(g.itens.length)));
      lista.append(cab);
      for (const no of g.itens) {
        const item = div('vj-mn-item');
        item.style.setProperty('--cor', corSetor(no.setor));
        const custo = no.custo?.aura ? `${no.custo.aura}` : no.tipo === 'passiva' ? '' : '—';
        item.append(el('i'), el('span', '', no.nome), el('small', '', romano(no.grau)), el('b', '', custo));
        const idx = focaveis.length;
        item.onpointermove = () => {
          if (foco !== idx) focar(idx);
        };
        focaveis.push({ el: item, mostrar: () => mostrarCartao(no) });
        lista.append(item);
      }
    }
    const legenda = div('vj-mn-legenda');
    legenda.append(el('small', '', 'Grau'), el('small', '', 'Aura'));
    painel.append(legenda, lista);
  };

  const miniMandala = (f: Ficha, r: ResumoBuild): SVGSVGElement => {
    const s = svg('svg', { viewBox: '-110 -110 220 220', class: 'vj-mn-mini' });
    const setores = ['kagutsuchi', 'susanoo', 'atlas', 'indra', 'fuhaku', 'amaterasu', 'tsukuyomi', 'shukketsu', 'hiruko', 'aura', 'oculto'] as const;
    // 11 fatias em volta do miolo Marcial (a ordem visual é decorativa; a mandala cheia tem o layout real)
    const n = setores.length;
    const arcoPath = (a0: number, a1: number, r0: number, r1: number) => {
      const p = (a: number, r: number) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
      return `M${p(a0, r0)} L${p(a0, r1)} A${r1} ${r1} 0 0 1 ${p(a1, r1)} L${p(a1, r0)} A${r0} ${r0} 0 0 0 ${p(a0, r0)}Z`;
    };
    setores.forEach((st, i) => {
      const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.02;
      const a1 = -Math.PI / 2 + ((i + 1) / n) * Math.PI * 2 - 0.02;
      const aceso = r.setores.includes(st);
      const g = svg('path', { d: arcoPath(a0, a1, 34, 100), class: aceso ? 'fatia acesa' : 'fatia' });
      g.style.setProperty('--cor', corSetor(st));
      s.append(g);
      const am = (a0 + a1) / 2;
      const t = svg('text', { x: (Math.cos(am) * 70).toFixed(1), y: (Math.sin(am) * 70 + 5).toFixed(1), class: aceso ? 'k aceso' : 'k' });
      t.textContent = KANJI_SETOR[st];
      s.append(t);
    });
    const miolo = svg('circle', { r: 30, class: 'miolo acesa' });
    s.append(miolo);
    const tm = svg('text', { x: 0, y: 6, class: 'k aceso' });
    tm.textContent = KANJI_SETOR.marcial;
    s.append(tm);
    // nós aprendidos nas posições reais, encolhidos
    const pos = d!.grafo.pos;
    let max = 1;
    for (const p of Object.values(pos)) max = Math.max(max, Math.hypot(p.x, p.y));
    for (const id of f.nos) {
      const p = pos[id];
      const no = d!.grafo.porId[id];
      if (!p || !no) continue;
      const c = svg('circle', { cx: ((p.x / max) * 100).toFixed(1), cy: ((p.y / max) * 100).toFixed(1), r: 2.2, class: 'no' });
      c.style.setProperty('--cor', corSetor(no.setor));
      s.append(c);
    }
    return s;
  };

  const abaMandala = (f: Ficha) => {
    const r = (resumo ??= resumirBuild(f, d!.grafo, d!.motor, d!.grupo));
    const topo = div('vj-mn-mandala-topo');
    const botao = el('button', 'vj-botao vj-mn-abrir');
    botao.type = 'button';
    botao.append(criarTecla('G'), el('span', '', 'Abrir a mandala'));
    botao.onclick = () => abrirMandala();
    const info = div('vj-mn-mandala-info');
    info.append(el('small', '', `${f.nos.length} nós aprendidos · ${f.xp} XP livre`), botao);
    topo.append(miniMandala(f, r), info);

    const build = div('vj-mn-build');
    build.append(el('h4', '', 'Minha build'));
    for (const rm of r.ramos.slice(0, 6)) {
      const l = div('vj-mn-ramo');
      l.style.setProperty('--cor', corSetor(rm.setor));
      l.style.setProperty('--k', String(rm.feitos / rm.total));
      l.title = rm.tema;
      l.append(el('b', '', KANJI_SETOR[rm.setor]), el('span', '', rm.ramo), el('small', '', `${rm.feitos}/${rm.total}`), el('i'));
      build.append(l);
    }
    if (r.ramos.length > 6) build.append(el('small', 'vj-mn-mais', `+${r.ramos.length - 6} linhas`));

    const prox = div('vj-mn-prox');
    prox.append(el('h4', '', 'Pode aprender agora'));
    if (!r.aprendiveis.length) prox.append(el('p', 'vj-mn-vazio', f.xp > 0 ? 'Nenhum passo ao alcance. Falta um pai, um Vínculo ou mais XP.' : 'Sem XP livre. A próxima luta paga o próximo passo.'));
    for (const a of r.aprendiveis.slice(0, 8)) {
      const item = div('vj-mn-item');
      item.style.setProperty('--cor', corSetor(a.no.setor));
      item.append(el('i'), el('span', '', a.no.nome), el('small', '', romano(a.no.grau)), el('b', '', `${a.custo} XP`));
      const idx = focaveis.length;
      item.onpointermove = () => {
          if (foco !== idx) focar(idx);
        };
      item.onclick = () => abrirMandala();
      focaveis.push({ el: item, ativar: () => abrirMandala(), mostrar: () => mostrarCartao(a.no) });
      prox.append(item);
    }
    if (r.aprendiveis.length > 8) prox.append(el('small', 'vj-mn-mais', `+${r.aprendiveis.length - 8} na mandala`));
    painel.append(topo, build, prox);
  };

  const abaGrupo = (f: Ficha) => {
    const outros = d!.grupo.filter((g) => g.id !== f.id);
    const lista = div('vj-mn-grupo-lista');
    if (!outros.length) lista.append(el('p', 'vj-mn-vazio', 'Ninguém mais na estrada.'));
    for (const g of outros) {
      const m = d!.motor.derivar(g);
      const c = div('vj-mn-companheiro');
      c.style.setProperty('--cor', g.visual.cor);
      const ret = criarRetrato(g.nome, g.visual.cor, g.visual.sprites?.retrato ?? g.visual.sprites?.frente, 'losango');
      const corpo = div('vj-mn-comp-corpo');
      const v = g.vinculos.map((x) => KANJI_SETOR[x]).join(' ');
      corpo.append(el('b', '', g.nome), el('small', '', v ? `${v} · ${g.vinculos.map((x) => NOME_SETOR[x]).join(', ')}` : 'Sem Vínculo'));
      corpo.append(filete('HP', g.hp, m.hpMax, 'var(--vj-vida)'), filete('Aura', g.aura, m.auraMax, 'var(--vj-indigo2)'), filete('San', g.san, m.sanMax, 'var(--vj-san)'));
      c.append(ret, corpo);
      lista.append(c);
    }
    const cfg = div('vj-mn-config');
    cfg.append(el('h4', '', 'Ajustes'));
    // volume: ←/→ com a linha em foco, ou arrastar
    const linhaVol = div('vj-mn-item vj-mn-cfg');
    const faixa = el('input', 'vj-mn-volume');
    faixa.type = 'range';
    faixa.min = '0';
    faixa.max = '100';
    faixa.step = '5';
    faixa.value = String(Math.round(volume() * 100));
    faixa.setAttribute('aria-label', 'Volume');
    const valVol = el('b', '', `${faixa.value}%`);
    faixa.oninput = () => {
      definirVolume(Number(faixa.value) / 100);
      texto(valVol, `${faixa.value}%`);
    };
    // um campo com foco faz a UI ignorar as teclas (base.ts emCampo): solta o foco ao terminar o arrasto
    faixa.onchange = faixa.onpointerup = () => faixa.blur();
    linhaVol.append(el('i'), el('span', '', 'Volume'), faixa, valVol);
    focaveis.push({
      el: linhaVol,
      ajustar: (p) => {
        faixa.value = String(Math.max(0, Math.min(100, Number(faixa.value) + p * 5)));
        faixa.oninput?.(new Event('input'));
        som('fx/ui-foco', 0.4);
      },
    });
    const linhaMudo = div('vj-mn-item vj-mn-cfg');
    const valMudo = el('b', '', mudo() ? 'Ligado' : 'Desligado');
    linhaMudo.append(el('i'), el('span', '', 'Mudo'), valMudo);
    const alternar = () => {
      const m = mudo(!mudo());
      texto(valMudo, m ? 'Ligado' : 'Desligado');
      som('fx/ui-ok', 0.5);
    };
    linhaMudo.onclick = alternar;
    focaveis.push({ el: linhaMudo, ativar: alternar, ajustar: () => alternar() });
    cfg.append(linhaVol, linhaMudo);
    painel.append(lista, cfg);
  };

  const abrirMandala = () => {
    const cb = d?.aoMandala;
    if (!cb) return;
    som('fx/ui-ok', 0.6);
    fechar(false);
    cb();
  };

  /** o que o menu mostra das fichas: se não mudou, uma 'sessao' nova não mexe na tela */
  let chaveAtual = '';
  const chaveVisivel = (x: DadosMenu) => JSON.stringify([
    x.ficha.xp, x.ficha.xpGasto, x.ficha.nos.length, x.ficha.hp, x.ficha.aura, x.ficha.san, x.ficha.attrs, x.ficha.arma, x.ficha.vinculos, x.ficha.despertares, x.ficha.liberados,
    x.grupo.map((g) => [g.id, g.nome, g.hp, g.aura, g.san, g.nos.length, g.vinculos]),
  ]);

  const montarAba = (animar = true) => {
    if (!d || !tela) return;
    const f = d.ficha;
    const a = ABAS[aba];
    focaveis = [];
    foco = 0;
    painel.replaceChildren();
    classe(cartao, 'escondido', true);
    painel.dataset.aba = a.id;
    tela.dataset.aba = a.id;
    heroi.dataset.enquadre = a.enquadre;
    const cab = div('vj-mn-painel-cab');
    cab.append(el('span', `vj-mn-painel-kanji n${[...a.kanji].length}`, a.kanji), el('h2', '', a.nome));
    painel.append(cab);
    if (a.id === 'status') abaStatus(f);
    else if (a.id === 'tecnicas') abaTecnicas(f);
    else if (a.id === 'mandala') abaMandala(f);
    else abaGrupo(f);
    // a aba Grupo começa sem foco (←/→ giram o arco até o jogador descer para os ajustes)
    if (focaveis.length && a.id !== 'grupo') focar(0, false);
    else foco = -1;
    montarArco();
    if (animar && !semMovimento()) {
      painel.animate({ opacity: [0, 1], translate: ['18px 0', '0 0'] }, { duration: 160, easing: SUAVE });
      // pose segurada e corte seco ("em dois"): o herói troca de enquadre em dois passos
      heroi.animate({ opacity: [0.35, 1] }, { duration: 140, easing: 'steps(2, end)' });
    }
  };

  const irAba = (i: number) => {
    const n = girar(i, 0, ABAS.length);
    if (n === aba) return;
    aba = n;
    som('fx/ui-foco', 0.5);
    montarAba();
  };

  const aoTecla = (e: KeyboardEvent): boolean => {
    if (!d) return false;
    if (e.code.startsWith('F') && /^F\d+$/.test(e.code)) return false; // F5/F12 seguem para o navegador
    if (e.repeat && (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space')) return true;
    const ajustavel = foco >= 0 ? focaveis[foco]?.ajustar : undefined;
    switch (e.code) {
      case 'Escape':
      case 'Backspace':
        fechar(true);
        return true;
      case 'KeyQ':
        irAba(aba - 1);
        return true;
      case 'KeyE':
        irAba(aba + 1);
        return true;
      case 'KeyA':
      case 'ArrowLeft':
        if (ajustavel) ajustavel(-1);
        else irAba(aba - 1);
        return true;
      case 'KeyD':
      case 'ArrowRight':
        if (ajustavel) ajustavel(1);
        else irAba(aba + 1);
        return true;
      case 'KeyW':
      case 'ArrowUp':
        if (foco > 0) focar(foco - 1);
        else if (foco === 0 && ABAS[aba].id === 'grupo') {
          // sobe dos ajustes de volta ao arco
          focaveis.forEach((f) => classe(f.el, 'foco', false));
          foco = -1;
        }
        return true;
      case 'KeyS':
      case 'ArrowDown':
        focar(foco + 1);
        return true;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (foco >= 0) focaveis[foco]?.ativar?.();
        else if (ABAS[aba].id === 'mandala') abrirMandala();
        return true;
      case 'KeyG':
        abrirMandala();
        return true;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4':
        irAba(Number(e.code.slice(5)) - 1);
        return true;
      default:
        return true; // o menu segura o teclado inteiro: nada chega ao mundo
    }
  };

  const abrir = (novo: DadosMenu) => {
    d = novo;
    resumo = null;
    const f = novo.ficha;
    const cor = f.visual.cor || '#c8a45a';
    const vinc = f.vinculos[0];
    tela = div('vj-menu');
    tela.style.setProperty('--cor-heroi', cor);
    tela.style.setProperty('--cor-vinculo', vinc ? corSetor(vinc) : 'var(--vj-ouro)');
    const veu = div('vj-mn-veu');
    const corte = div('vj-mn-corte');
    kanjiFundo = el('span', 'vj-mn-kanji-fundo', vinc ? KANJI_SETOR[vinc] : '武');
    const enso = div('vj-mn-enso');
    heroi = div('vj-mn-heroi');
    const url = imagemHeroi(f);
    if (url) {
      const img = el('img');
      img.alt = f.nome;
      img.draggable = false;
      img.onerror = () => {
        img.remove();
        heroi.classList.add('sem-imagem');
      };
      img.src = url;
      heroi.append(img);
    } else heroi.classList.add('sem-imagem');
    heroi.append(el('span', 'vj-mn-heroi-inicial', (f.nome.trim()[0] ?? '?').toUpperCase()));
    arco = div('vj-mn-arco');
    painel = div('vj-mn-painel');
    cartao = div('vj-mn-cartao escondido');
    const cab = div('vj-mn-cab');
    const nome = div('vj-mn-nome');
    nome.append(el('small', '', 'Ficha'), el('h1', '', f.nome));
    xpLivre = div('vj-mn-xp-topo');
    xpLivre.append(el('small', '', 'XP livre'), el('b', '', String(f.xp)));
    cab.append(nome, xpLivre);
    const rodape = div('vj-mn-rodape');
    rodape.append(
      criarTecla('A'), criarTecla('D'), el('span', '', 'Girar'),
      criarTecla('W'), criarTecla('S'), el('span', '', 'Escolher'),
      criarTecla('G'), el('span', '', 'Mandala'),
      criarTecla('Esc', 'larga'), el('span', '', 'Fechar'),
    );
    const fecharBtn = el('button', 'vj-mn-fechar');
    fecharBtn.type = 'button';
    fecharBtn.setAttribute('aria-label', 'Fechar o menu');
    fecharBtn.append(el('span', '', '閉'));
    fecharBtn.onclick = () => fechar(true);
    tela.append(veu, kanjiFundo, enso, heroi, arco, cartao, painel, cab, rodape, fecharBtn, corte);
    raiz.append(tela);
    montarAba();
    soltarTecla = teclado.registrar(90, aoTecla);
    // a roda do mouse fica no menu (rola as listas); não chega ao zoom do mundo
    tela.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    som('fx/ui-ok', 0.7);
    if (!semMovimento()) {
      // corte diagonal (Persona/Metaphor): a faixa de tinta varre, o resto entra em poses seguradas
      corte.animate(
        { clipPath: ['polygon(0 0, 0 0, -20% 100%, -20% 100%)', 'polygon(0 0, 120% 0, 100% 100%, -20% 100%)', 'polygon(120% 0, 120% 0, 100% 100%, 100% 100%)'] },
        { duration: 340, easing: SUAVE },
      ).onfinish = () => corte.remove();
      veu.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' });
      heroi.animate({ opacity: [0, 0, 1], translate: ['-40px 0', '-40px 0', '0 0'] }, { duration: 300, easing: 'steps(3, end)', fill: 'backwards' });
      kanjiFundo.animate({ opacity: [0, 1], scale: [1.15, 1] }, { duration: 420, delay: 80, easing: SUAVE, fill: 'backwards' });
      arco.animate({ opacity: [0, 1], rotate: ['-14deg', '0deg'] }, { duration: 260, delay: 140, easing: SUAVE, fill: 'backwards' });
      cab.animate({ opacity: [0, 1], translate: ['0 -12px', '0 0'] }, { duration: 200, delay: 160, easing: SUAVE, fill: 'backwards' });
    } else corte.remove();
  };

  return {
    definir(novo) {
      if (!novo) {
        fechar(false);
        return;
      }
      if (tela && d) {
        // já aberto: a sessão mudou. Só remonta se algo visível mudou, sem animação, mantendo aba, foco e rolagem
        const chave = chaveVisivel(novo);
        d = novo;
        if (chave === chaveAtual) return;
        chaveAtual = chave;
        resumo = null;
        const f = foco;
        const rolagem = [...painel.querySelectorAll<HTMLElement>('.vj-mn-lista, .vj-mn-prox, .vj-mn-grupo-lista')].map((e) => e.scrollTop);
        montarAba(false);
        if (f >= 0) focar(f, false);
        painel.querySelectorAll<HTMLElement>('.vj-mn-lista, .vj-mn-prox, .vj-mn-grupo-lista').forEach((e, i) => (e.scrollTop = rolagem[i] ?? 0));
        texto(xpLivre.querySelector('b')!, String(novo.ficha.xp));
        return;
      }
      chaveAtual = chaveVisivel(novo);
      aba = 0;
      abrir(novo);
    },
    aberto: () => !!tela,
    fecharPorFora: () => fechar(true),
  };
}
