// Painel do mestre em dois modos: "gaveta" (lateral sobre o jogo, com abas) e "mesa dedicada"
// (tela cheia com abas Mesa, Jogadores, Batalha, Bestiário, Cena, Log + vista em miniatura).
// Cada ação vira uma MsgCliente entregue a `enviar`. Estilo: linha fina, ouro velho, serifada em caixa alta.
import { VINCULOS, type Combatente, type Ficha, type VistaJogador, type Vinculo } from '../../shared/tipos';
import type { EdicaoCombatente, EdicaoFicha, MsgCliente, Sessao } from '../../shared/protocolo';
import { KANJI_SETOR, NOME_SETOR, classe, criarRetrato, div, el, som, texto } from './base';

export interface DadosMestre {
  sessao: Sessao;
  inimigos: { id: string; nome: string }[];
  enviar: (m: MsgCliente) => void;
  vistas?: Record<string, VistaJogador>;
  assistir?: (login: string | null) => void;
}
export interface PainelMestre { definir(d: DadosMestre | null): void }
export type ModoMestre = 'gaveta' | 'mesa';

/** A outra sessão (criador de inimigos) registra aqui o ponto de montagem da aba Bestiário. */
export type MontarCriador = (el: HTMLElement, d: DadosMestre) => void;
let montarCriador: MontarCriador | undefined;
export function registrarMontadorCriador(f: MontarCriador): void {
  montarCriador = f;
}

let modoAtual: ModoMestre = 'gaveta';
/** alterna gaveta ↔ mesa dedicada (app chama na tecla F2) */
export function definirModoMestre(modo: ModoMestre): void {
  modoAtual = modo;
  document.querySelectorAll('.vj-mesa').forEach((e) => classe(e as HTMLElement, 'escondido', modo !== 'mesa'));
  document.querySelectorAll('.vj-mestre').forEach((e) => classe(e as HTMLElement, 'escondido', modo !== 'gaveta' || e.classList.contains('sempre-escondido')));
}
export function modoMestre(): ModoMestre {
  return modoAtual;
}

const HORAS = [
  ['dia', 'Dia'],
  ['tarde', 'Tarde'],
  ['noite', 'Noite'],
] as const;
const CLIMAS = [
  ['limpo', 'Limpo'],
  ['chuva', 'Chuva'],
  ['tempestade', 'Tempestade'],
  ['neblina', 'Neblina'],
  ['neve', 'Neve'],
  ['cinzas', 'Cinzas'],
] as const;
const ABAS = ['Mesa', 'Jogadores', 'Batalha', 'Bestiário', 'Cena', 'Log'] as const;
type Aba = (typeof ABAS)[number];

function botao(rotulo: string, cls = ''): HTMLButtonElement {
  const b = el('button', `vj-botao ${cls}`.trim(), rotulo);
  b.type = 'button';
  return b;
}

/** campo numérico editável inline: clique → input; Enter confirma, Esc cancela */
function campoNum(valor: () => number, aoMudar: (v: number) => void, rotulo: string): HTMLElement {
  const cx = div('vj-cnum');
  const b = el('button', 'vj-cnum-v', `${valor()}`);
  b.type = 'button';
  b.title = `${rotulo} — clique para editar`;
  const input = el('input');
  input.type = 'number';
  input.setAttribute('aria-label', rotulo);
  input.style.display = 'none';
  const fechar = (ok: boolean) => {
    if (ok) {
      const v = Math.round(Number(input.value));
      if (Number.isFinite(v)) aoMudar(v);
    }
    input.style.display = 'none';
    b.style.display = '';
    b.textContent = `${valor()}`;
  };
  b.onclick = () => {
    input.value = `${valor()}`;
    b.style.display = 'none';
    input.style.display = '';
    input.focus();
    input.select();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') fechar(true);
    if (e.key === 'Escape') fechar(false);
  });
  input.addEventListener('blur', () => fechar(true));
  cx.append(b, input);
  return cx;
}

/** filete de recurso com fantasma (o valor anterior esvazia devagar) */
function barra(valor: number, max: number, cor: string, anterior?: number): HTMLElement {
  const b = div('vj-bfin');
  b.style.setProperty('--cor', cor);
  const fant = el('i', 'vj-bfin-f');
  fant.style.width = `${Math.min(100, ((anterior ?? valor) / Math.max(1, max)) * 100)}%`;
  const fill = el('i', 'vj-bfin-v');
  fill.style.width = `${Math.min(100, (valor / Math.max(1, max)) * 100)}%`;
  const ponta = el('i', 'vj-bfin-p');
  b.append(fant, fill, ponta);
  return b;
}

const TELA_NOME: Record<string, string> = {
  mundo: 'no mundo', batalha: 'em batalha', grafo: 'na mandala', dialogo: 'em diálogo', resultado: 'no resultado', menu: 'no menu',
};

export function criarPainelMestre(raiz: HTMLElement): PainelMestre {
  // ---------- gaveta ----------
  const gaveta = div('vj-mestre escondido');
  const abaGaveta = el('button', 'vj-ms-aba');
  abaGaveta.type = 'button';
  abaGaveta.append(el('i', '', '師'), el('span', '', 'Mestre'));
  abaGaveta.title = 'Abrir ou recolher a gaveta do mestre (M)';
  const corpoGaveta = div('vj-ms-corpo');
  gaveta.append(abaGaveta, corpoGaveta);
  raiz.append(gaveta);

  // ---------- HUD fantasma: o que o jogador assistido tem selecionado ----------
  const fantasma = div('vj-fantasma escondido');
  raiz.append(fantasma);
  const desenharFantasma = (): void => {
    const v = assistindo ? d?.vistas?.[assistindo] : undefined;
    classe(fantasma, 'escondido', !v);
    if (!v) return;
    const partes: string[] = [`observando ${assistindo} — ${TELA_NOME[v.tela] ?? v.tela}`];
    if (v.foco) partes.push(`foco: ${v.foco}`);
    if (v.alvos?.length) partes.push(`mira: ${v.alvos.join(', ')}`);
    if (v.qte) partes.push(`QTE ${v.qte.modo} ${v.qte.passo}/${v.qte.total}${v.qte.resultados.length ? ` · ${v.qte.resultados.join(', ')}` : ''}`);
    fantasma.replaceChildren(el('i', '', '視'), el('span', '', partes.join('  ·  ')));
  };

  // ---------- mesa dedicada ----------
  const mesa = div('vj-mesa escondido');
  const topo = div('vj-mesa-topo');
  topo.append(el('i', 'vj-mesa-kanji', '師'), el('h3', '', 'Mesa do Mestre'), el('small', '', 'F2 alterna · Esc fecha'));
  const mini = el('canvas', 'vj-mesa-mini') as HTMLCanvasElement;
  mini.width = 320;
  mini.height = 180;
  mini.title = 'A cena do jogo em miniatura';
  const barraAbas = div('vj-mesa-abas');
  const corpoMesa = div('vj-mesa-corpo');
  const lado = div('vj-mesa-lado');
  lado.append(el('h4', '', 'A cena agora'), mini);
  const bEntrar = botao('Entrar na cena');
  bEntrar.title = 'Volta à gaveta sobre o jogo';
  bEntrar.onclick = () => definirModoMestre('gaveta');
  lado.append(bEntrar);
  corpoMesa.append(lado, div('vj-mesa-conteudo'));
  mesa.append(topo, barraAbas, corpoMesa);
  raiz.append(mesa);
  const conteudo = corpoMesa.querySelector('.vj-mesa-conteudo') as HTMLElement;

  let d: DadosMestre | null = null;
  let aberta = true;
  let abaAtual: Aba = 'Mesa';
  let assistindo: string | null = null;
  const log: { hora: string; texto: string }[] = [];
  const anteriores = new Map<string, { hp: number; aura: number; san: number }>();
  const registrar = (t: string) => {
    log.push({ hora: new Date().toTimeString().slice(0, 8), texto: t });
    if (log.length > 120) log.shift();
  };
  const enviar = (m: MsgCliente) => {
    registrar(`${m.t} ${'ficha' in m ? m.ficha : ''}${'combatente' in m ? m.combatente : ''}`.trim());
    d?.enviar(m);
  };

  abaGaveta.onclick = () => {
    aberta = !aberta;
    classe(gaveta, 'recolhida', !aberta);
    abaGaveta.setAttribute('aria-expanded', String(aberta));
    som(aberta ? 'fx/ui-ok' : 'fx/ui-voltar', 0.4);
  };

  // ---------- abas ----------
  for (const a of ABAS) {
    for (const barra of [barraAbas]) {
      const b = el('button', 'vj-mesa-aba', a);
      b.type = 'button';
      b.onclick = () => {
        abaAtual = a;
        desenhar();
      };
      barra.append(b);
    }
  }
  // na gaveta, as abas ficam no topo do corpo
  const barraGaveta = div('vj-ms-abas');
  corpoGaveta.append(barraGaveta);
  const corpoGavetaAba = div('vj-ms-conteudo');
  corpoGaveta.append(corpoGavetaAba);
  for (const a of ABAS) {
    const b = el('button', 'vj-mesa-aba', a);
    b.type = 'button';
    b.onclick = () => {
      abaAtual = a;
      desenhar();
    };
    barraGaveta.append(b);
  }

  /** painel novo a cada desenho: a mesa e a gaveta montam o mesmo conteúdo em nós separados */
  const painel = (): HTMLElement => div('vj-mesa-painel');

  // ---------- retrato da ficha ----------
  const retratoDe = (f: Ficha): string | undefined => f.visual.sprites?.retrato ?? f.visual.manifesto;

  // ---------- cartão de jogador ----------
  function cartaoJogador(f: Ficha, online: boolean, login?: string): HTMLElement {
    const c = div(`vj-cartao ${online ? 'online' : ''}`);
    c.style.setProperty('--cor', f.visual.cor);
    const ret = criarRetrato(f.nome, f.visual.cor, retratoDe(f), 'losango');
    const info = div('vj-cartao-info');
    const topo2 = div('vj-cartao-cab');
    topo2.append(el('b', '', f.nome), el('small', '', login ?? 'sem dono'));
    info.append(topo2);
    const ant = anteriores.get(f.id);
    const max = { hp: 100, aura: 20, san: 20 }; // os máximos reais vêm do servidor derivado; a barra é relativa
    const recursos = div('vj-cartao-recursos');
    const linhaRec = (nome: string, v: number, mx: number, cor: string, antes?: number) => {
      const l = div('vj-cartao-rec');
      l.append(el('small', '', nome), barra(v, mx, cor, antes), campoNum(() => v, (nv) => enviar({ t: 'mestre.ficha', ficha: f.id, campos: { [nome === 'HP' ? 'hp' : nome === 'Aura' ? 'aura' : 'san']: nv } as EdicaoFicha }), `${nome} de ${f.nome}`));
      return l;
    };
    recursos.append(
      linhaRec('HP', f.hp, max.hp, '#a3122a', ant?.hp),
      linhaRec('Aura', f.aura, max.aura, '#6f8fd8', ant?.aura),
      linhaRec('San', f.san, max.san, '#c8a45a', ant?.san),
    );
    anteriores.set(f.id, { hp: f.hp, aura: f.aura, san: f.san });
    info.append(recursos);
    // vista do jogador (o que ele vê agora)
    const vista = login ? d?.vistas?.[login] : undefined;
    if (vista) {
      const v = div('vj-cartao-vista');
      v.append(el('small', '', `vê: ${TELA_NOME[vista.tela] ?? vista.tela}`));
      if (vista.foco) v.append(el('small', '', `foco: ${vista.foco}`));
      if (vista.alvos?.length) v.append(el('small', '', `mira: ${vista.alvos.join(', ')}`));
      if (vista.qte) v.append(el('small', '', `QTE ${vista.qte.modo} ${vista.qte.passo}/${vista.qte.total}${vista.qte.resultados.length ? ` · ${vista.qte.resultados.join(', ')}` : ''}`));
      info.append(v);
    }
    const acoes = div('vj-cartao-acoes');
    if (login) {
      const bAss = botao(assistindo === login ? 'Parar' : 'Assistir');
      classe(bAss, 'on', assistindo === login);
      bAss.onclick = () => {
        assistindo = assistindo === login ? null : login;
        d?.assistir?.(assistindo);
        som('fx/ui-foco', 0.4);
        desenhar();
      };
      acoes.append(bAss);
    }
    const controlada = d?.sessao.controladas?.includes(f.id) ?? false;
    const bCtl = botao(controlada ? 'Devolver' : 'Controlar');
    classe(bCtl, 'on', controlada);
    bCtl.onclick = () => enviar({ t: 'mestre.controlar', ficha: f.id, controlar: !controlada });
    acoes.append(bCtl);
    const xp = campoNum(() => f.xp, (v) => enviar({ t: 'mestre.xp', ficha: f.id, v: v - f.xp }), 'XP livre');
    acoes.append(el('small', 'vj-rot', 'XP'), xp);
    info.append(acoes);
    // detalhe expansível: despertar de vínculo e liberação de elemento
    const det = el('details', 'vj-cartao-det');
    const sum = el('summary', '', `Progressão — ${f.nos.length} nós · ${f.despertares.map((v) => NOME_SETOR[v]).join(', ') || 'sem despertar'}`);
    const detCorpo = div('vj-cartao-det-corpo');
    const sel = el('select');
    sel.setAttribute('aria-label', `Vínculo a despertar para ${f.nome}`);
    for (const v of VINCULOS) {
      const o = el('option', '', NOME_SETOR[v] ?? v);
      o.value = v;
      sel.append(o);
    }
    const bD = botao('Despertar');
    bD.onclick = () => enviar({ t: 'mestre.despertar', ficha: f.id, vinculo: sel.value });
    const bL = botao('Liberar/Trancar');
    bL.onclick = () => enviar({ t: 'mestre.liberar', ficha: f.id, elemento: sel.value, liberar: !(f.liberados ?? []).includes(sel.value as Vinculo) });
    const linhaDet = div('vj-ms-acoes');
    linhaDet.append(sel, bD, bL);
    detCorpo.append(linhaDet);
    det.append(sum, detCorpo);
    info.append(det);
    c.append(ret, info);
    return c;
  }

  // ---------- linhas das abas ----------
  function abaMesa(): HTMLElement {
    const p = painel();
    p.replaceChildren();
    const s = d!.sessao;
    p.append(el('h4', '', s.zona.nome));
    const nota = el('small', 'vj-ms-nota', `${s.jogadores.filter((j) => j.online).length} à mesa · ${s.inimigos.filter((i) => !i.derrotado).length} inimigos no mapa${s.batalha ? ' · batalha em curso' : ''}`);
    p.append(nota);
    const botoes = div('vj-ms-acoes');
    const bDesc = botao('Descansar o grupo');
    bDesc.onclick = () => enviar({ t: 'mestre.descansar' });
    const bVila = botao('Vila');
    bVila.onclick = () => enviar({ t: 'mestre.zona', zona: 'vila' });
    const bFlor = botao('Floresta');
    bFlor.onclick = () => enviar({ t: 'mestre.zona', zona: 'floresta' });
    const sem = el('input');
    sem.type = 'number';
    sem.value = '7';
    sem.setAttribute('aria-label', 'Semente da masmorra');
    const bMas = botao('Masmorra');
    bMas.onclick = () => enviar({ t: 'mestre.zona', zona: `gerar:masmorra:${Math.abs(Math.round(Number(sem.value))) || 1}` });
    botoes.append(bDesc, bVila, bFlor, sem, bMas);
    p.append(botoes);
    p.append(el('h4', '', 'Encontro'));
    const sel = el('select');
    sel.setAttribute('aria-label', 'Inimigo do encontro');
    for (const i of d!.inimigos) {
      const o = el('option', '', i.nome);
      o.value = i.id;
      sel.append(o);
    }
    const bBat = botao('Começar batalha', 'perigo');
    bBat.disabled = !!s.batalha;
    bBat.onclick = () => {
      if (sel.value) enviar({ t: 'mestre.batalha', inimigos: [sel.value] });
    };
    const linha = div('vj-ms-acoes');
    linha.append(sel, bBat);
    p.append(linha);
    return p;
  }

  function abaJogadores(): HTMLElement {
    const p = painel();
    p.replaceChildren();
    const s = d!.sessao;
    const grade = div('vj-cartoes');
    for (const f of s.fichas) {
      const j = s.jogadores.find((x) => x.ficha === f.id);
      grade.append(cartaoJogador(f, j?.online ?? false, j?.login));
    }
    p.append(grade);
    for (const j of s.jogadores.filter((x) => !x.ficha && x.papel === 'jogador')) {
      p.append(el('small', 'vj-ms-nota', `${j.login} assiste sem ficha`));
    }
    return p;
  }

  function abaBatalha(): HTMLElement {
    const p = painel();
    p.replaceChildren();
    const b = d!.sessao.batalha;
    if (!b) {
      p.append(el('small', 'vj-ms-nota', 'Nenhuma batalha em curso.'));
      return p;
    }
    p.append(el('h4', '', `Rodada ${b.rodada}`));
    // fila CTB reordenável
    const fila = div('vj-ms-lista');
    fila.append(el('small', 'vj-rot', 'FILA — ↑↓ REORDENA'));
    const vivos = b.combatentes.filter((c) => c.vivo);
    const ordem = d!.sessao.fila.length ? d!.sessao.fila : vivos.map((c) => c.id);
    ordem.filter((id) => vivos.some((c) => c.id === id)).forEach((id, i) => {
      const c = vivos.find((x) => x.id === id)!;
      const l = div('vj-ms-fila');
      const nome = el('b', '', c.nome);
      if (b.daVez === id) classe(l, 'vez', true);
      const sobe = botao('↑');
      const desce = botao('↓');
      sobe.disabled = i === 0;
      desce.disabled = i === vivos.length - 1;
      const mover = (delta: number) => {
        const nova = vivos.map((x) => x.id);
        const at = nova.indexOf(id);
        nova.splice(at, 1);
        nova.splice(at + delta, 0, id);
        enviar({ t: 'mestre.fila', ordem: nova });
      };
      sobe.onclick = () => mover(-1);
      desce.onclick = () => mover(1);
      l.append(nome, el('small', '', `${c.hp}/${c.hpMax}`), sobe, desce);
      fila.append(l);
    });
    p.append(fila);
    // combatentes: edição inline
    p.append(el('h4', '', 'Combatentes'));
    for (const c of b.combatentes) {
      const l = div(`vj-ms-comb ${c.lado} ${c.vivo ? '' : 'caido'}`);
      const ed = (rec: keyof EdicaoCombatente) =>
        campoNum(
          () => (c[rec] as number) ?? 0,
          (v) => enviar({ t: 'mestre.combatente', combatente: c.id, campos: { [rec]: v } }),
          `${String(rec)} de ${c.nome}`,
        );
      l.append(
        el('b', '', c.nome),
        el('small', '', c.controle),
        el('small', 'vj-rot', 'HP'), ed('hp'),
        el('small', 'vj-rot', 'AUR'), ed('aura'),
        el('small', 'vj-rot', 'SAN'), ed('san'),
        el('small', 'vj-rot', 'LIM'), ed('limite'),
        el('small', 'vj-rot', 'ESP'), ed('espera'),
      );
      if (c.lado === 'inimigos') {
        const meu = c.controle === 'mestre';
        const bt = botao(meu ? 'Soltar' : 'Assumir');
        bt.disabled = !c.vivo;
        bt.onclick = () => enviar({ t: 'mestre.assumir', combatente: c.id, assumir: !meu });
        l.append(bt);
      }
      const vivo = botao(c.vivo ? 'Derrubar' : 'Erguer');
      vivo.onclick = () => enviar({ t: 'mestre.combatente', combatente: c.id, campos: { vivo: !c.vivo } });
      l.append(vivo);
      p.append(l);
    }
    // invocar + dado
    const acoes = div('vj-ms-acoes');
    const sel = el('select');
    sel.setAttribute('aria-label', 'Inimigo a invocar');
    for (const i of d!.inimigos) {
      const o = el('option', '', i.nome);
      o.value = i.id;
      sel.append(o);
    }
    const bInv = botao('Invocar');
    bInv.onclick = () => {
      if (sel.value) enviar({ t: 'mestre.invocar', inimigos: [sel.value] });
    };
    const dado = el('input');
    dado.type = 'number';
    dado.min = '1';
    dado.max = '100';
    dado.placeholder = 'd100';
    dado.setAttribute('aria-label', 'Próximo d100 forçado');
    const bDado = botao('Forçar');
    bDado.onclick = () => {
      const v = Number(dado.value);
      enviar({ t: 'mestre.dado', d100: Number.isInteger(v) && v >= 1 && v <= 100 ? v : null });
    };
    const bFim = botao('Encerrar batalha', 'perigo');
    bFim.onclick = () => enviar({ t: 'mestre.encerrar' });
    acoes.append(sel, bInv, el('span', 'vj-rot', 'D100'), dado, bDado, bFim);
    p.append(acoes);
    return p;
  }

  function abaBestiario(): HTMLElement {
    const p = painel();
    p.replaceChildren();
    if (montarCriador) {
      montarCriador(p, d!);
      return p;
    }
    p.append(el('small', 'vj-ms-nota', 'O criador de inimigos se monta aqui.'));
    for (const i of d!.inimigos) {
      const l = div('vj-ms-inimigo');
      const nome = el('span', '', i.nome);
      const bMapa = botao('Pôr no mapa');
      bMapa.onclick = () => {
        const entrada = d!.sessao.zona.entrada;
        enviar({ t: 'mestre.inimigoMundo', inimigo: { id: `${i.id}-m${Math.floor(Math.random() * 900) + 100}`, def: i.id, x: entrada.x + 3, z: entrada.z + 3 } });
      };
      l.append(nome, bMapa);
      p.append(l);
    }
    // inimigos atuais do mapa: mover/remover
    const s = d!.sessao;
    if (s.inimigos.length) p.append(el('h4', '', 'No mapa'));
    for (const i of s.inimigos) {
      const l = div('vj-ms-inimigo');
      l.append(el('span', '', i.id), el('small', '', `(${i.x.toFixed(0)}, ${i.z.toFixed(0)})`));
      const bRm = botao('Remover', 'perigo');
      bRm.onclick = () => enviar({ t: 'mestre.inimigoMundo', inimigo: { id: i.id, remover: true } });
      l.append(bRm);
      p.append(l);
    }
    return p;
  }

  function abaCena(): HTMLElement {
    const p = painel();
    p.replaceChildren();
    const cena = d!.sessao.cena ?? {};
    p.append(el('small', 'vj-rot', 'HORA'));
    const lh = div('vj-ms-acoes');
    for (const [h, nome] of HORAS) {
      const b = botao(nome);
      classe(b, 'on', cena.hora === h);
      b.onclick = () => enviar({ t: 'mestre.cena', cena: { hora: h } });
      lh.append(b);
    }
    p.append(lh);
    p.append(el('small', 'vj-rot', 'CLIMA'));
    const lc = div('vj-ms-acoes');
    for (const [c2, nome] of CLIMAS) {
      const b = botao(nome);
      classe(b, 'on', cena.clima === c2);
      b.onclick = () => enviar({ t: 'mestre.cena', cena: { clima: c2 } });
      lc.append(b);
    }
    p.append(lc);
    p.append(el('small', 'vj-rot', 'MÚSICA'));
    const lm = div('vj-ms-acoes');
    const mus = el('input');
    mus.placeholder = 'mundo/vila · batalha/chefe · vazio = auto';
    mus.setAttribute('aria-label', 'Trilha');
    const bMus = botao('Tocar');
    bMus.onclick = () => enviar({ t: 'mestre.cena', cena: { musica: mus.value || undefined } });
    const bSil = botao('Silêncio');
    bSil.onclick = () => enviar({ t: 'mestre.cena', cena: { musica: null } });
    lm.append(mus, bMus, bSil);
    p.append(lm);
    p.append(el('small', 'vj-rot', 'NARRAÇÃO'));
    const ln = div('vj-ms-acoes');
    const nar = el('input');
    nar.placeholder = 'A ponte range sob a chuva…';
    nar.setAttribute('aria-label', 'Narração');
    const bNar = botao('Narrar');
    const enviarNar = () => {
      if (nar.value.trim()) enviar({ t: 'mestre.cena', cena: { narracao: nar.value.trim() } });
      nar.value = '';
    };
    bNar.onclick = enviarNar;
    nar.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') enviarNar();
    });
    const bLimpar = botao('Limpar');
    bLimpar.onclick = () => enviar({ t: 'mestre.cena', cena: { narracao: '' } });
    ln.append(nar, bNar, bLimpar);
    p.append(ln);
    p.append(el('small', 'vj-rot', 'FALA DE NPC'));
    const lf = div('vj-ms-acoes');
    const quem = el('input');
    quem.placeholder = 'Quem fala';
    quem.setAttribute('aria-label', 'Quem fala');
    const fala = el('input');
    fala.placeholder = 'a fala';
    fala.setAttribute('aria-label', 'Fala');
    const bFala = botao('Dizer');
    const enviarFala = () => {
      if (quem.value.trim() && fala.value.trim()) enviar({ t: 'mestre.cena', cena: { fala: { quem: quem.value.trim(), texto: fala.value.trim() } } });
      fala.value = '';
    };
    bFala.onclick = enviarFala;
    fala.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') enviarFala();
    });
    lf.append(quem, fala, bFala);
    p.append(lf);
    return p;
  }

  function abaLog(): HTMLElement {
    const p = painel();
    p.replaceChildren();
    if (!log.length) p.append(el('small', 'vj-ms-nota', 'Nada registrado ainda.'));
    for (const l of [...log].reverse()) {
      const li = div('vj-ms-log');
      li.append(el('small', '', l.hora), el('span', '', l.texto));
      p.append(li);
    }
    return p;
  }

  const ABAS_FN: Record<Aba, () => HTMLElement> = {
    Mesa: abaMesa,
    Jogadores: abaJogadores,
    Batalha: abaBatalha,
    Bestiário: abaBestiario,
    Cena: abaCena,
    Log: abaLog,
  };

  function desenhar(): void {
    if (!d) return;
    // estado das abas (losango ativo)
    for (const [i, a] of ABAS.entries()) {
      const on = a === abaAtual;
      (barraAbas.children[i] as HTMLElement | undefined)?.classList.toggle('on', on);
      (barraGaveta.children[i] as HTMLElement | undefined)?.classList.toggle('on', on);
    }
    conteudo.replaceChildren(ABAS_FN[abaAtual]());
    corpoGavetaAba.replaceChildren(ABAS_FN[abaAtual]());
    desenharMini();
    desenharFantasma();
  }

  function desenharMini(): void {
    const g = mini.getContext('2d');
    const tela = document.getElementById('tela') as HTMLCanvasElement | null;
    if (!g || !tela) return;
    try {
      g.fillStyle = '#0b0d12';
      g.fillRect(0, 0, mini.width, mini.height);
      g.drawImage(tela, 0, 0, mini.width, mini.height);
      // filete dourado de "transmissão ao vivo"
      g.strokeStyle = '#c8a45a';
      g.lineWidth = 2;
      g.strokeRect(1, 1, mini.width - 2, mini.height - 2);
    } catch {
      /* canvas webgl pode recusar a leitura: a miniatura só fica vazia */
    }
  }

  // miniatura ao vivo (5 fps enquanto a mesa está aberta)
  setInterval(() => {
    if (d && modoAtual === 'mesa' && !mesa.classList.contains('escondido')) desenharMini();
  }, 200);

  return {
    definir(novo) {
      d = novo;
      classe(gaveta, 'escondido', !novo || modoAtual !== 'gaveta');
      classe(mesa, 'escondido', !novo || modoAtual !== 'mesa');
      if (novo) {
        // mantém "Assistir" coerente se o jogador saiu
        if (assistindo && !novo.sessao.jogadores.some((j) => j.login === assistindo && j.online)) assistindo = null;
        desenhar();
      }
    },
  };
}
