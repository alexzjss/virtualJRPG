// Painel do mestre: gaveta lateral recolhível. Cada ação vira uma MsgCliente entregue a `enviar`.
import { VINCULOS, type Vinculo } from '../../shared/tipos';
import type { MsgCliente, Sessao } from '../../shared/protocolo';
import { KANJI_SETOR, NOME_SETOR, classe, corSetor, div, el, som, texto } from './base';

export interface DadosMestre {
  sessao: Sessao;
  inimigos: { id: string; nome: string }[];
  enviar: (m: MsgCliente) => void;
}
export interface PainelMestre { definir(d: DadosMestre | null): void }

function botao(rotulo: string, cls = ''): HTMLButtonElement {
  const b = el('button', `vj-botao ${cls}`.trim(), rotulo);
  b.type = 'button';
  return b;
}

export function criarPainelMestre(raiz: HTMLElement): PainelMestre {
  const gaveta = div('vj-mestre escondido');
  const aba = el('button', 'vj-ms-aba');
  aba.type = 'button';
  aba.append(el('i', '', '師'), el('span', '', 'Mestre'));
  aba.title = 'Abrir ou recolher o painel do mestre';
  const corpo = div('vj-ms-corpo');
  gaveta.append(aba, corpo);
  raiz.append(gaveta);

  let d: DadosMestre | null = null;
  let aberta = true;
  aba.onclick = () => {
    aberta = !aberta;
    classe(gaveta, 'recolhida', !aberta);
    aba.setAttribute('aria-expanded', String(aberta));
    som(aberta ? 'fx/ui-ok' : 'fx/ui-voltar', 0.4);
  };
  const enviar = (m: MsgCliente) => d?.enviar(m);

  const secao = (titulo: string): { cx: HTMLElement; lista: HTMLElement } => {
    const cx = el('section', 'vj-ms-secao');
    cx.append(el('h4', '', titulo));
    const lista = div('vj-ms-lista');
    cx.append(lista);
    corpo.append(cx);
    return { cx, lista };
  };

  // ----- jogadores -----
  const sJog = secao('Jogadores');
  let chaveJog = '';

  // ----- fichas (linhas reaproveitadas para não perder o que está digitado) -----
  const sFichas = secao('Fichas');
  interface LinhaFicha {
    el: HTMLElement; nome: HTMLElement; info: HTMLElement; despertar: HTMLSelectElement; chaveDesp: string;
    liberar: HTMLSelectElement; bLiberar: HTMLButtonElement; liberados: HTMLElement; chaveLib: string; jaLiberados: Set<string>;
  }
  const linhasFicha = new Map<string, LinhaFicha>();

  function criarLinhaFicha(id: string): LinhaFicha {
    const linha = div('vj-ms-ficha');
    const nome = el('b');
    const info = el('small');
    const cab = div('vj-ms-cab');
    cab.append(nome, info);
    const xp = el('input');
    xp.type = 'number';
    xp.value = '10';
    xp.step = '5';
    xp.setAttribute('aria-label', 'Quantidade de XP');
    const dar = botao('Dar XP');
    dar.onclick = () => {
      const v = Math.round(Number(xp.value));
      if (Number.isFinite(v) && v !== 0) enviar({ t: 'mestre.xp', ficha: id, v });
    };
    const despertar = el('select');
    despertar.setAttribute('aria-label', 'Vínculo a despertar');
    const conceder = botao('Despertar');
    conceder.onclick = () => {
      if (despertar.value) enviar({ t: 'mestre.despertar', ficha: id, vinculo: despertar.value });
    };
    const acoes = div('vj-ms-acoes');
    acoes.append(xp, dar, despertar, conceder);
    // linhas de infusão de outro Vínculo: o mestre libera ou tranca o elemento para esta ficha
    const liberar = el('select');
    liberar.setAttribute('aria-label', 'Elemento de outro Vínculo');
    const bLiberar = botao('Liberar');
    const jaLiberados = new Set<string>();
    const rotular = () => {
      const tem = jaLiberados.has(liberar.value);
      texto(bLiberar, tem ? 'Trancar' : 'Liberar');
      classe(bLiberar, 'perigo', tem);
    };
    liberar.onchange = rotular;
    bLiberar.onclick = () => {
      if (liberar.value) enviar({ t: 'mestre.liberar', ficha: id, elemento: liberar.value, liberar: !jaLiberados.has(liberar.value) });
    };
    const acoes2 = div('vj-ms-acoes');
    acoes2.append(el('span', 'vj-rot', 'ELEMENTO'), liberar, bLiberar);
    const liberados = div('vj-ms-liberados');
    linha.append(cab, acoes, acoes2, liberados);
    return { el: linha, nome, info, despertar, chaveDesp: '', liberar, bLiberar, liberados, chaveLib: '', jaLiberados };
  }

  // ----- grupo -----
  const sGrupo = secao('Grupo');
  const bDescansar = botao('Descansar o grupo');
  bDescansar.title = 'Descanso completo: HP, Aura e Sanidade no máximo';
  bDescansar.onclick = () => enviar({ t: 'mestre.descansar' });
  sGrupo.lista.append(bDescansar);

  // ----- zona -----
  const sZona = secao('Zona');
  const zonaAtual = el('small', 'vj-ms-nota');
  const bVila = botao('Vila');
  bVila.onclick = () => enviar({ t: 'mestre.zona', zona: 'vila' });
  const bFloresta = botao('Floresta');
  bFloresta.onclick = () => enviar({ t: 'mestre.zona', zona: 'floresta' });
  const semente = el('input');
  semente.type = 'number';
  semente.value = String(Math.floor(Math.random() * 9000) + 1000);
  semente.setAttribute('aria-label', 'Semente da masmorra');
  const bMasmorra = botao('Gerar masmorra');
  bMasmorra.onclick = () => {
    const s = Math.abs(Math.round(Number(semente.value))) || 1;
    enviar({ t: 'mestre.zona', zona: `gerar:masmorra:${s}` });
  };
  const bSortear = botao('↻');
  bSortear.title = 'Sortear outra semente';
  bSortear.onclick = () => {
    semente.value = String(Math.floor(Math.random() * 9000) + 1000);
  };
  const linhaZona = div('vj-ms-acoes');
  linhaZona.append(bVila, bFloresta);
  const linhaMasmorra = div('vj-ms-acoes');
  linhaMasmorra.append(semente, bSortear, bMasmorra);
  sZona.lista.append(zonaAtual, linhaZona, linhaMasmorra);

  // ----- encontro -----
  const sEnc = secao('Forçar encontro');
  const listaInimigos = div('vj-ms-inimigos');
  const bEncontro = botao('Começar batalha', 'perigo');
  const resumo = el('small', 'vj-ms-nota');
  sEnc.lista.append(listaInimigos, resumo, bEncontro);
  const escolha = new Map<string, number>();
  interface LinhaInimigo { el: HTMLElement; nome: HTMLElement; qtd: HTMLElement }
  const linhasInimigo = new Map<string, LinhaInimigo>();

  function atualizarEscolha(): void {
    let total = 0;
    for (const [id, l] of linhasInimigo) {
      const n = escolha.get(id) ?? 0;
      total += n;
      texto(l.qtd, `${n}`);
      classe(l.el, 'on', n > 0);
    }
    texto(resumo, total ? `${total} inimigo(s) escolhido(s)` : 'Escolha os inimigos com + e −.');
    bEncontro.disabled = total === 0 || !!d?.sessao.batalha;
  }
  function criarLinhaInimigo(id: string): LinhaInimigo {
    const linha = div('vj-ms-inimigo');
    const nome = el('span');
    const menos = botao('−');
    const qtd = el('b', '', '0');
    const mais = botao('+');
    menos.setAttribute('aria-label', 'Menos um');
    mais.setAttribute('aria-label', 'Mais um');
    menos.onclick = () => {
      escolha.set(id, Math.max(0, (escolha.get(id) ?? 0) - 1));
      atualizarEscolha();
    };
    mais.onclick = () => {
      escolha.set(id, Math.min(6, (escolha.get(id) ?? 0) + 1));
      atualizarEscolha();
    };
    linha.append(nome, menos, qtd, mais);
    return { el: linha, nome, qtd };
  }
  bEncontro.onclick = () => {
    const ids: string[] = [];
    for (const [id, n] of escolha) for (let i = 0; i < n; i++) ids.push(id);
    if (ids.length) enviar({ t: 'mestre.batalha', inimigos: ids });
  };

  // ----- batalha -----
  const sBat = secao('Batalha');
  let chaveBat = '';

  function desenhar(): void {
    if (!d) return;
    const s = d.sessao;

    const kj = s.jogadores.map((j) => `${j.login}:${j.papel}:${j.ficha ?? ''}:${j.online}`).join('|');
    if (kj !== chaveJog) {
      chaveJog = kj;
      sJog.lista.replaceChildren();
      if (s.jogadores.length === 0) sJog.lista.append(el('small', 'vj-ms-nota', 'Ninguém entrou ainda.'));
      for (const j of s.jogadores) {
        const l = div(`vj-ms-jogador ${j.online ? 'online' : ''}`);
        const ficha = s.fichas.find((f) => f.id === j.ficha);
        l.append(el('i'), el('b', '', j.login), el('small', '', j.papel === 'mestre' ? 'mestre' : ficha?.nome ?? 'sem ficha'));
        l.title = j.online ? 'online' : 'offline';
        sJog.lista.append(l);
      }
    }

    const vistas = new Set<string>();
    for (const f of s.fichas) {
      vistas.add(f.id);
      let l = linhasFicha.get(f.id);
      if (!l) {
        l = criarLinhaFicha(f.id);
        linhasFicha.set(f.id, l);
        sFichas.lista.append(l.el);
      }
      texto(l.nome, f.nome);
      const desp = f.despertares.length ? ` · despertos: ${f.despertares.map((v) => NOME_SETOR[v] ?? v).join(', ')}` : '';
      texto(l.info, `${f.xp} XP · ${f.nos.length} nós${desp}`);
      // primeiro os Vínculos da ficha que ainda não despertaram, depois os demais
      const ordem: Vinculo[] = [...f.vinculos.filter((v) => !f.despertares.includes(v)), ...VINCULOS.filter((v) => !f.vinculos.includes(v))];
      const kd = ordem.join(',');
      if (kd !== l.chaveDesp) {
        l.chaveDesp = kd;
        const antes = l.despertar.value;
        l.despertar.replaceChildren();
        for (const v of ordem) {
          const o = el('option', '', `${NOME_SETOR[v] ?? v}${f.vinculos.includes(v) ? ' ★' : ''}`);
          o.value = v;
          l.despertar.append(o);
        }
        if (ordem.includes(antes as Vinculo)) l.despertar.value = antes;
      }
      // liberação de elemento: só os Vínculos que a ficha não tem
      const alheios = VINCULOS.filter((v) => !f.vinculos.includes(v));
      const lib = (f.liberados ?? []).filter((v) => alheios.includes(v));
      const kl = `${alheios.join(',')}|${lib.join(',')}`;
      if (kl !== l.chaveLib) {
        l.chaveLib = kl;
        const antes = l.liberar.value;
        l.jaLiberados.clear();
        for (const v of lib) l.jaLiberados.add(v);
        l.liberar.replaceChildren();
        for (const v of alheios) {
          const o = el('option', '', `${NOME_SETOR[v] ?? v}${lib.includes(v) ? ' · liberado' : ''}`);
          o.value = v;
          l.liberar.append(o);
        }
        if (alheios.includes(antes as Vinculo)) l.liberar.value = antes;
        l.liberar.onchange?.(new Event('change'));
        l.liberados.replaceChildren();
        for (const v of lib) {
          const chip = el('button', 'vj-ms-chip');
          chip.type = 'button';
          chip.style.setProperty('--cor', corSetor(v));
          chip.title = `Trancar ${NOME_SETOR[v] ?? v}`;
          chip.append(el('i', '', KANJI_SETOR[v] ?? '封'), el('span', '', NOME_SETOR[v] ?? v), el('b', '', '×'));
          chip.onclick = () => enviar({ t: 'mestre.liberar', ficha: f.id, elemento: v, liberar: false });
          l.liberados.append(chip);
        }
      }
    }
    for (const [id, l] of linhasFicha) {
      if (!vistas.has(id)) {
        l.el.remove();
        linhasFicha.delete(id);
      }
    }
    if (s.fichas.length === 0 && !sFichas.lista.querySelector('.vj-ms-nota')) sFichas.lista.append(el('small', 'vj-ms-nota', 'Nenhuma ficha.'));
    if (s.fichas.length > 0) sFichas.lista.querySelector('.vj-ms-nota')?.remove();

    texto(zonaAtual, `Agora: ${s.zona.nome}`);

    const vistos = new Set<string>();
    for (const i of d.inimigos) {
      vistos.add(i.id);
      let l = linhasInimigo.get(i.id);
      if (!l) {
        l = criarLinhaInimigo(i.id);
        linhasInimigo.set(i.id, l);
        listaInimigos.append(l.el);
      }
      texto(l.nome, i.nome);
    }
    for (const [id, l] of linhasInimigo) {
      if (!vistos.has(id)) {
        l.el.remove();
        linhasInimigo.delete(id);
        escolha.delete(id);
      }
    }
    if (d.inimigos.length === 0 && !listaInimigos.querySelector('.vj-ms-nota')) listaInimigos.append(el('small', 'vj-ms-nota', 'Bestiário vazio.'));
    if (d.inimigos.length > 0) listaInimigos.querySelector('.vj-ms-nota')?.remove();
    atualizarEscolha();

    const b = s.batalha;
    const kb = b ? `${b.id}|${b.combatentes.map((c) => `${c.id}:${c.nome}:${c.controle}:${c.vivo}:${c.lado}`).join('|')}` : '';
    if (kb !== chaveBat) {
      chaveBat = kb;
      sBat.lista.replaceChildren();
      if (!b) {
        sBat.lista.append(el('small', 'vj-ms-nota', 'Nenhuma batalha em curso.'));
      } else {
        for (const c of b.combatentes) {
          if (c.lado !== 'inimigos') continue;
          const l = div(`vj-ms-inimigo ${c.controle === 'mestre' ? 'on' : ''} ${c.vivo ? '' : 'caido'}`);
          const meu = c.controle === 'mestre';
          const bt = botao(meu ? 'Soltar' : 'Assumir');
          bt.disabled = !c.vivo;
          bt.onclick = () => enviar({ t: 'mestre.assumir', combatente: c.id, assumir: !meu });
          l.append(el('span', '', c.nome), el('small', '', meu ? 'você controla' : 'IA'), bt);
          sBat.lista.append(l);
        }
        const fim = botao('Encerrar batalha', 'perigo');
        fim.onclick = () => enviar({ t: 'mestre.encerrar' });
        sBat.lista.append(fim);
      }
    }
  }

  return {
    definir(novo) {
      d = novo;
      classe(gaveta, 'escondido', !novo);
      if (novo) desenhar();
    },
  };
}
