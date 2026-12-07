// Mandala do grafo de habilidades: tela cheia sobre o jogo, canvas 2D com pan e zoom, painel do nó e filtros.
// Pensada para ~800 nós: opacidades calculadas uma vez por quadro, redesenho a 12 qps quando ninguém mexe,
// linhas seladas (infusão de outro Vínculo) com o selo 封 e o nome do Vínculo, Formas numeradas em destaque.
import { SETORES, type Ficha, type Grafo, type NoGrafo, type PosNo, type Relacao, type Setor, type TipoNo, type Vinculo } from '../../shared/tipos';
import { motor } from '../../regras';
import {
  KANJI_SETOR, NOME_ATRIBUTO, NOME_REL, NOME_SETOR, NOME_TIPO, SETORES_ABERTOS, type Teclado, classe, corElemento, corSetor, criarDivisor,
  div, ehBaixo, ehCima, ehConfirmar, ehDireita, ehEsquerda, el, liberacaoExigida, limitar, nomeForma, romano, som, temLiberacao, texto,
} from './base';
import { descreverCusto, descreverNo } from './texto';

export interface DadosMandala {
  grafo: Grafo;
  ficha: Ficha;
  grupo: Ficha[];
  aoAprender: (no: string) => void;
  aoFechar: () => void;
}
export interface Mandala { definir(d: DadosMandala | null): void }

/** trancado = setor de Vínculo alheio; selado = linha de infusão que pede a liberação do mestre */
type Estado = 'aprendido' | 'aprendivel' | 'bloqueado' | 'trancado' | 'selado';
interface Avaliacao { estado: Estado; motivo?: string; custo: number }
type Forma = 'losango' | 'circulo' | 'hexagono' | 'quadrado' | 'selo' | 'estrela' | 'triangulo' | 'voto';
interface Aresta { a: string; b: string; rel: Relacao; cor: string; um: boolean }

const FUNDO = '#0b0d12';
const PAPEL = '#e9e2d0';
const OURO = '#f0d48a';
const CARMESIM = '#e0314a';
const CINZA = '#6b6f7a';
const TIPOS: TipoNo[] = ['ataque', 'mental', 'cura', 'suporte', 'forma', 'passiva', 'dominio', 'voto'];
const RELS: Relacao[] = ['raiz', 'evolucao', 'derivada', 'infusao', 'fusao', 'dupla', 'tripla', 'maestria'];
const LARGURA_PAINEL = 380;
const SERIFA = '"Cormorant Garamond", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
const MINCHO = '"Yu Mincho", "Hiragino Mincho ProN", "MS Mincho", serif';

const semAcento = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function formaDe(no: NoGrafo): Forma {
  if (no.limite) return 'estrela';
  switch (no.tipo) {
    case 'ataque': return 'losango';
    case 'suporte':
    case 'cura': return 'circulo';
    case 'forma': return 'hexagono';
    case 'passiva': return 'quadrado';
    case 'dominio': return 'selo';
    case 'voto': return 'voto';
    default: return 'triangulo';
  }
}
const RAIO_FORMA: Record<Forma, number> = { losango: 12, circulo: 10, hexagono: 12, quadrado: 6.5, selo: 19, estrela: 15, triangulo: 11, voto: 12 };

/** Layout próprio (setor em fatia, ramo em subfatia, grau no raio). Usado se `grafo.pos` faltar ou vier amontoado. */
export function layoutMandala(nos: NoGrafo[]): Record<string, PosNo> {
  const pos: Record<string, PosNo> = {};
  const fatia = (Math.PI * 2) / SETORES.length;
  SETORES.forEach((setor, si) => {
    const doSetor = nos.filter((n) => n.setor === setor);
    if (doSetor.length === 0) return;
    const ramos = [...new Set(doSetor.map((n) => n.ramo))];
    const centro = si * fatia - Math.PI / 2;
    const util = fatia * 0.88;
    const sub = util / ramos.length;
    ramos.forEach((ramo, ri) => {
      const centroRamo = centro - util / 2 + sub * (ri + 0.5);
      for (let grau = 1; grau <= 6; grau++) {
        const grupo = doSetor.filter((n) => n.ramo === ramo && n.grau === grau);
        const m = grupo.length;
        grupo.forEach((no, j) => {
          const base = 150 + (grau - 1) * 125;
          const arco = (base * sub * 0.9) / m;
          const raio = base + (arco < 36 ? (j % 3) * 36 : 0);
          const ang = centroRamo + ((j + 0.5) / m - 0.5) * sub * 0.9;
          pos[no.id] = { id: no.id, x: Math.cos(ang) * raio, y: Math.sin(ang) * raio, ang, raio };
        });
      }
    });
  });
  return pos;
}

/** `grafo.pos` serve? (todos os nós têm posição e poucos estão colados uns nos outros) */
function posicoesBoas(g: Grafo): boolean {
  const celulas = new Map<string, number>();
  let colados = 0;
  for (const no of g.nos) {
    const p = g.pos[no.id];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    const k = `${Math.round(p.x / 14)},${Math.round(p.y / 14)}`;
    const n = celulas.get(k) ?? 0;
    if (n > 0) colados++;
    celulas.set(k, n + 1);
  }
  return colados <= g.nos.length * 0.2;
}

function tracarForma(c: CanvasRenderingContext2D, f: Forma, x: number, y: number, r: number): void {
  c.beginPath();
  const poligono = (n: number, giro: number, interno = 1) => {
    for (let i = 0; i < n; i++) {
      const a = giro + (i * Math.PI * 2) / n;
      const rr = i % 2 === 1 ? r * interno : r;
      if (i === 0) c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  };
  switch (f) {
    case 'losango': poligono(4, -Math.PI / 2); break;
    case 'voto': poligono(8, Math.PI / 8); break;
    case 'hexagono': poligono(6, 0); break;
    case 'quadrado': c.rect(x - r, y - r, r * 2, r * 2); break;
    case 'estrela': poligono(10, -Math.PI / 2, 0.45); break;
    case 'triangulo': poligono(3, Math.PI / 2); break;
    default: c.arc(x, y, r, 0, Math.PI * 2);
  }
}

function desenharCadeado(c: CanvasRenderingContext2D, x: number, y: number, t: number, cor: string): void {
  c.save();
  c.fillStyle = cor;
  c.strokeStyle = cor;
  c.lineWidth = Math.max(1, t * 0.22);
  c.fillRect(x - t * 0.5, y - t * 0.1, t, t * 0.75);
  c.beginPath();
  c.arc(x, y - t * 0.1, t * 0.32, Math.PI, 0);
  c.stroke();
  c.restore();
}

export function criarMandala(raiz: HTMLElement, teclado: Teclado): Mandala {
  // ---------- DOM ----------
  const tela = div('vj-mandala escondido');
  const canvas = el('canvas', 'vj-md-canvas');
  canvas.tabIndex = 0;
  const barra = div('vj-md-barra');
  const titulo = div('vj-md-titulo');
  const tKanji = el('span', 'vj-md-kanji', '曼荼羅');
  const tNome = el('b');
  const tXp = el('span', 'vj-md-xp');
  titulo.append(tKanji, tNome, tXp);
  const buscaCx = div('vj-md-busca');
  const busca = el('input');
  busca.type = 'search';
  busca.placeholder = 'Buscar técnica…  ( / )';
  busca.setAttribute('aria-label', 'Buscar técnica por nome');
  const achados = div('vj-md-achados escondido');
  buscaCx.append(busca, achados);
  const fTipos = div('vj-md-filtros');
  const fRels = div('vj-md-filtros');
  const acoes = div('vj-md-acoes');
  const fLinha = div('vj-md-filtros');
  const selSetor = el('select');
  selSetor.setAttribute('aria-label', 'Filtrar por setor');
  const selRamo = el('select');
  selRamo.setAttribute('aria-label', 'Filtrar por ramo');
  const bFormas = el('button', 'vj-chip', 'Formas numeradas');
  bFormas.type = 'button';
  bFormas.setAttribute('aria-pressed', 'false');
  fLinha.append(el('span', 'vj-rot', 'SETOR'), selSetor, el('span', 'vj-rot', 'RAMO'), selRamo, bFormas);
  const bPosso = el('button', 'vj-botao');
  const bVinculo = el('button', 'vj-botao', 'Meu Vínculo');
  const bTudo = el('button', 'vj-botao', 'Ver tudo');
  const bFechar = el('button', 'vj-botao perigo', 'Fechar · Esc');
  for (const b of [bPosso, bVinculo, bTudo, bFechar]) b.type = 'button';
  acoes.append(bPosso, bVinculo, bTudo, bFechar);
  barra.append(titulo, buscaCx, acoes, fLinha, fTipos, fRels);
  const legenda = div('vj-md-legenda');
  legenda.innerHTML =
    '<b>Nós</b><span>◆ ataque</span><span>● suporte/cura</span><span>⬢ forma</span><span>■ passiva</span><span>▲ mental</span><span>◉ domínio</span><span>⯃ voto</span><span>★ ápice</span><span>Ⅲ forma numerada</span><span>封 linha selada</span>' +
    '<b>Linhas</b><span><i class="l cheia"></i>evolução</span><span><i class="l trac"></i>derivada</span><span><i class="l cor"></i>infusão</span>' +
    '<span><i class="l dupla"></i>fusão</span><span><i class="l pont"></i>dupla/tripla</span><span><i class="l fina"></i>maestria</span>' +
    '<b>Teclas</b><span>setas/WASD navegar · Tab aprendíveis · Enter aprender · +/− zoom · 0 tudo</span>';
  const painel = div('vj-md-painel');
  tela.append(canvas, barra, legenda, painel);
  raiz.append(tela);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

  // ---------- estado ----------
  let d: DadosMandala | null = null;
  let g: Grafo | null = null;
  let pos: Record<string, PosNo> = {};
  let arestas: Aresta[] = [];
  let duplas: { a: string; b: string }[] = [];
  let vizinhos = new Map<string, Set<string>>();
  let setores: { setor: Setor; ang: number; raio: number }[] = [];
  let aneis: { grau: number; raio: number }[] = [];
  let raioMax = 400;
  let aval = new Map<string, Avaliacao>();
  let motorFalhou = false;
  const vista = { x: 0, y: 0, z: 1 };
  let alvoVista: { x: number; y: number; z: number } | null = null;
  let foco: string | null = null;
  let sobre: string | null = null;
  let cadeia = new Set<string>();
  const tiposOn = new Set<TipoNo>(TIPOS);
  const relsOn = new Set<Relacao>(RELS);
  let termo = '';
  let soPosso = false;
  let soFormas = false;
  let filtroSetor: Setor | '' = '';
  let filtroRamo = '';
  let ativoAte = 0;
  let ultimoDesenho = 0;
  let alfas: Record<string, number> = {};
  let selados = new Map<string, Vinculo>();
  let armado = false;
  let indiceVinculo = 0;
  let quadro = 0;
  let largura = 0;
  let altura = 0;
  let soltarTeclas: (() => void) | null = null;
  let observador: ResizeObserver | null = null;

  // ---------- filtros (chips) ----------
  function chip<T extends string>(alvo: HTMLElement, rotulo: string, valor: T, conj: Set<T>): void {
    const b = el('button', 'vj-chip on', rotulo);
    b.type = 'button';
    b.setAttribute('aria-pressed', 'true');
    b.onclick = () => {
      if (conj.has(valor)) conj.delete(valor);
      else conj.add(valor);
      classe(b, 'on', conj.has(valor));
      b.setAttribute('aria-pressed', String(conj.has(valor)));
    };
    alvo.append(b);
  }
  fTipos.append(el('span', 'vj-rot', 'TIPO'));
  for (const t of TIPOS) chip(fTipos, NOME_TIPO[t], t, tiposOn);
  fRels.append(el('span', 'vj-rot', 'RELAÇÃO'));
  for (const r of RELS) chip(fRels, NOME_REL[r], r, relsOn);

  // ---------- regras de aprendizado ----------
  function podeLocal(f: Ficha, no: NoGrafo, grupo: Ficha[]): { ok: boolean; motivo?: string; custo: number } {
    const tem = new Set(f.nos);
    const nome = (id: string) => g?.porId[id]?.nome ?? id;
    const custo = no.xp;
    const faltam = no.requer.filter((p) => !tem.has(p));
    if (faltam.length) return { ok: false, custo, motivo: `Falta aprender: ${faltam.map(nome).join(', ')}` };
    if (no.requerUm?.length && !no.requerUm.some((p) => tem.has(p))) {
      return { ok: false, custo, motivo: `Falta um destes: ${no.requerUm.map(nome).join(', ')}` };
    }
    if (no.despertar && !(f.despertares as string[]).includes(no.setor)) {
      return { ok: false, custo, motivo: `Exige o Despertar de ${NOME_SETOR[no.setor]}` };
    }
    for (const [a, v] of Object.entries(no.attrReq ?? {})) {
      const atual = f.attrs[a as keyof Ficha['attrs']] ?? 0;
      if (atual < (v ?? 0)) return { ok: false, custo, motivo: `Exige ${NOME_ATRIBUTO[a as keyof typeof NOME_ATRIBUTO] ?? a} ${v} (tem ${atual})` };
    }
    for (const par of [no.dupla?.parceiro, no.dupla?.parceiro2]) {
      if (par && !grupo.some((o) => o.id !== f.id && o.nos.includes(par))) return { ok: false, custo, motivo: `Precisa de um aliado com ${nome(par)}` };
    }
    if (f.xp < custo) return { ok: false, custo, motivo: `XP insuficiente (faltam ${custo - f.xp})` };
    return { ok: true, custo };
  }

  function avaliar(no: NoGrafo): Avaliacao {
    if (!d) return { estado: 'bloqueado', custo: no.xp };
    if (d.ficha.nos.includes(no.id)) return { estado: 'aprendido', custo: no.xp };
    const acessivel = SETORES_ABERTOS.includes(no.setor) || (d.ficha.vinculos as string[]).includes(no.setor);
    if (!acessivel) return { estado: 'trancado', custo: no.xp, motivo: `Setor trancado: só quem tem o Vínculo de ${NOME_SETOR[no.setor]}` };
    const tranca = selados.get(no.id);
    if (tranca && !temLiberacao(d.ficha, tranca)) {
      return { estado: 'selado', custo: no.xp, motivo: `Linha selada: exige o Vínculo de ${NOME_SETOR[tranca]} ou a liberação do mestre` };
    }
    let r: { ok: boolean; motivo?: string; custo: number } | null = null;
    if (!motorFalhou) {
      try {
        r = motor.podeAprender(d.ficha, no.id, d.grupo);
      } catch {
        motorFalhou = true; // motor ainda não implementado: calcula aqui
      }
    }
    r ??= podeLocal(d.ficha, no, d.grupo);
    return { estado: r.ok ? 'aprendivel' : 'bloqueado', motivo: r.motivo, custo: r.custo ?? no.xp };
  }

  // ---------- preparação do grafo ----------
  function prepararGrafo(novo: Grafo): void {
    g = novo;
    pos = posicoesBoas(novo) ? novo.pos : layoutMandala(novo.nos);
    arestas = [];
    duplas = [];
    vizinhos = new Map();
    selados = new Map();
    for (const no of novo.nos) {
      const v = no.requerLiberacao ?? liberacaoExigida(no.id);
      if (v) selados.set(no.id, v);
    }
    // filtros de setor e ramo
    selSetor.replaceChildren();
    const todos = el('option', '', 'Todos');
    todos.value = '';
    selSetor.append(todos);
    for (const st of SETORES) {
      if (!novo.nos.some((n) => n.setor === st)) continue;
      const o = el('option', '', NOME_SETOR[st]);
      o.value = st;
      selSetor.append(o);
    }
    filtroSetor = '';
    filtroRamo = '';
    preencherRamos();
    const ligar = (a: string, b: string) => {
      (vizinhos.get(a) ?? vizinhos.set(a, new Set()).get(a)!).add(b);
      (vizinhos.get(b) ?? vizinhos.set(b, new Set()).get(b)!).add(a);
    };
    for (const no of novo.nos) {
      if (!pos[no.id]) continue;
      const cor = no.rel === 'infusao' && no.infusao ? corElemento(no.infusao) : corSetor(no.setor);
      for (const pai of no.requer) {
        if (!pos[pai]) continue;
        arestas.push({ a: pai, b: no.id, rel: no.rel, cor, um: false });
        ligar(pai, no.id);
      }
      for (const pai of no.requerUm ?? []) {
        if (!pos[pai]) continue;
        arestas.push({ a: pai, b: no.id, rel: no.rel, cor, um: true });
        ligar(pai, no.id);
      }
      for (const par of [no.dupla?.parceiro, no.dupla?.parceiro2]) {
        if (!par || !pos[par]) continue;
        const outro = novo.porId[par]?.dupla;
        const espelho = outro?.parceiro === no.id || outro?.parceiro2 === no.id;
        if (!espelho || no.id < par) duplas.push({ a: no.id, b: par });
        ligar(no.id, par);
      }
    }
    // rótulos dos setores: ângulo médio dos nós e raio do mais distante
    raioMax = 200;
    const soma = new Map<Setor, { x: number; y: number; n: number }>();
    const porGrau = new Map<number, { s: number; n: number }>();
    for (const no of novo.nos) {
      const p = pos[no.id];
      if (!p) continue;
      const r = Math.hypot(p.x, p.y);
      raioMax = Math.max(raioMax, r);
      const s = soma.get(no.setor) ?? { x: 0, y: 0, n: 0 };
      s.n++;
      if (r > 1) {
        s.x += p.x / r;
        s.y += p.y / r;
      }
      soma.set(no.setor, s);
      const gr = porGrau.get(no.grau) ?? { s: 0, n: 0 };
      gr.s += r;
      gr.n++;
      porGrau.set(no.grau, gr);
    }
    setores = [];
    for (const [setor, s] of soma) {
      // setor que dá a volta no centro (miolo da mandala): o rótulo vai para o meio
      const miolo = Math.hypot(s.x, s.y) / Math.max(1, s.n) < 0.35;
      setores.push({ setor, ang: Math.atan2(s.y, s.x), raio: miolo ? 0 : raioMax + 78 });
    }
    aneis = [...porGrau].map(([grau, v]) => ({ grau, raio: v.s / v.n })).sort((a, b) => a.grau - b.grau);
  }

  function preencherRamos(): void {
    selRamo.replaceChildren();
    const todos = el('option', '', 'Todos');
    todos.value = '';
    selRamo.append(todos);
    if (g && filtroSetor) {
      for (const r of [...new Set(g.nos.filter((n) => n.setor === filtroSetor).map((n) => n.ramo))]) {
        const o = el('option', '', r);
        o.value = r;
        selRamo.append(o);
      }
    }
    selRamo.disabled = !filtroSetor;
    selRamo.value = filtroRamo;
  }
  function enquadrarFiltro(): void {
    if (!g) return;
    const ids = g.nos.filter((n) => (!filtroSetor || n.setor === filtroSetor) && (!filtroRamo || n.ramo === filtroRamo) && (!soFormas || !!n.numero)).map((n) => n.id);
    enquadrar(filtroSetor || soFormas ? ids : null);
  }
  selSetor.onchange = () => {
    filtroSetor = selSetor.value as Setor | '';
    filtroRamo = '';
    preencherRamos();
    enquadrarFiltro();
  };
  selRamo.onchange = () => {
    filtroRamo = selRamo.value;
    enquadrarFiltro();
  };
  bFormas.onclick = () => {
    soFormas = !soFormas;
    classe(bFormas, 'on', soFormas);
    bFormas.setAttribute('aria-pressed', String(soFormas));
    enquadrarFiltro();
  };

  function reavaliar(): void {
    aval = new Map();
    if (!g) return;
    for (const no of g.nos) aval.set(no.id, avaliar(no));
    const n = [...aval.values()].filter((a) => a.estado === 'aprendivel').length;
    texto(bPosso, `Posso aprender (${n})`);
    if (d) {
      texto(tNome, d.ficha.nome);
      texto(tXp, `${d.ficha.xp} XP · ${d.ficha.nos.length}/${g.nos.length} nós`);
      tela.style.setProperty('--cor', d.ficha.visual.cor || '#c8a45a');
    }
  }

  function calcularCadeia(): void {
    cadeia = new Set();
    if (!g || !foco || !g.porId[foco]) return;
    const sobe = (id: string) => {
      if (cadeia.has(id)) return;
      cadeia.add(id);
      const no = g!.porId[id];
      if (!no) return;
      for (const p of [...no.requer, ...(no.requerUm ?? [])]) sobe(p);
    };
    sobe(foco);
    const visto = new Set<string>();
    const desce = (id: string) => {
      if (visto.has(id)) return;
      visto.add(id);
      cadeia.add(id);
      for (const f of g!.filhos[id] ?? []) desce(f);
    };
    desce(foco);
  }

  const passa = (no: NoGrafo): boolean =>
    tiposOn.has(no.tipo) && relsOn.has(no.rel) && (!termo || semAcento(no.nome).includes(termo)) &&
    (!filtroSetor || no.setor === filtroSetor) && (!filtroRamo || no.ramo === filtroRamo) && (!soFormas || !!no.numero) &&
    (!soPosso || aval.get(no.id)?.estado === 'aprendivel');

  // ---------- vista ----------
  const centroX = (): number => Math.max(200, largura - (largura > 820 ? LARGURA_PAINEL : 0)) / 2;
  const centroY = (): number => (largura > 820 ? altura / 2 + 12 : altura * 0.3 + 30);
  const telaX = (x: number): number => (x - vista.x) * vista.z + centroX();
  const telaY = (y: number): number => (y - vista.y) * vista.z + centroY();

  function enquadrar(ids: string[] | null, animar = true): void {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const id of ids ?? Object.keys(pos)) {
      const p = pos[id];
      if (!p) continue;
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    if (!Number.isFinite(x0)) {
      x0 = y0 = -300;
      x1 = y1 = 300;
    }
    const margem = ids ? 160 : 240;
    const z = limitar(Math.min((centroX() * 2) / (x1 - x0 + margem), ((largura > 820 ? altura - 230 : altura * 0.6 - 120)) / (y1 - y0 + margem)), 0.12, 2.2);
    const alvo = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z };
    if (animar) alvoVista = alvo;
    else {
      Object.assign(vista, alvo);
      alvoVista = null;
    }
  }

  function focar(id: string | null, centralizar = true): void {
    if (id && (!g || !g.porId[id])) return;
    if (id && id !== foco) som('fx/ui-foco', 0.4);
    foco = id;
    armado = false;
    calcularCadeia();
    desenharPainel();
    const p = id ? pos[id] : null;
    if (p && centralizar) {
      const sx = telaX(p.x);
      const sy = telaY(p.y);
      const fora = sx < 60 || sx > centroX() * 2 - 60 || sy < 150 || sy > altura - 60;
      if (fora || vista.z < 0.55) alvoVista = { x: p.x, y: p.y, z: Math.max(vista.z, 0.9) };
    }
  }

  // ---------- painel lateral ----------
  function elo(id: string): HTMLElement {
    const no = g?.porId[id];
    const b = el('button', 'vj-md-elo', no?.nome ?? id);
    b.type = 'button';
    const a = aval.get(id);
    if (a) b.classList.add(a.estado);
    if (no) {
      b.style.setProperty('--cor', corSetor(no.setor));
      b.onclick = () => focar(id);
    } else b.disabled = true;
    return b;
  }

  function desenharPainel(): void {
    painel.replaceChildren();
    const no = foco ? g?.porId[foco] : undefined;
    if (!no || !d) {
      painel.append(el('p', 'vj-md-vazio', g && g.nos.length === 0 ? 'O grafo ainda está vazio.' : 'Clique num nó ou use as setas para percorrer a mandala.'));
      return;
    }
    const a = aval.get(no.id) ?? { estado: 'bloqueado' as Estado, custo: no.xp };
    painel.style.setProperty('--cor', corSetor(no.setor));
    const cab = div('vj-md-cab');
    cab.append(el('span', 'vj-md-selo', no.anim?.kanji ?? KANJI_SETOR[no.setor] ?? '技'));
    const tit = div();
    if (no.numero) tit.append(el('em', '', `Estilo de ${NOME_SETOR[no.setor] ?? no.setor} · ${nomeForma(no.numero)}`));
    tit.append(el('h3', '', no.nome), el('small', '', `${NOME_SETOR[no.setor] ?? no.setor} · ${no.ramo}`));
    cab.append(tit);
    painel.append(cab);
    const etiquetas = div('vj-md-etiquetas');
    etiquetas.append(
      el('span', '', `Grau ${'◆'.repeat(no.grau)}${'◇'.repeat(Math.max(0, 6 - no.grau))}`),
      el('span', '', NOME_TIPO[no.tipo] ?? no.tipo),
      el('span', '', NOME_REL[no.rel] ?? no.rel),
    );
    if (no.forma?.estagio) etiquetas.append(el('span', 'ouro', `Estágio ${romano(no.forma.estagio)}`));
    if (no.choque) etiquetas.append(el('span', '', 'Choque'));
    const tranca = selados.get(no.id);
    if (tranca) etiquetas.append(el('span', temLiberacao(d.ficha, tranca) ? 'ouro' : 'selo', `封 ${NOME_SETOR[tranca]}${temLiberacao(d.ficha, tranca) ? ' · liberado' : ''}`));
    if (no.limite) etiquetas.append(el('span', 'ouro', 'Ápice de Limite'));
    if (no.atual) etiquetas.append(el('span', 'ouro', 'Técnica atual'));
    painel.append(etiquetas);
    painel.append(el('p', 'vj-md-desc', no.desc));
    const custo = descreverCusto(no.custo);
    painel.append(el('p', 'vj-md-custo', custo ? `Custo: ${custo}` : 'Sem custo de uso'));
    const ul = el('ul', 'vj-md-efeitos');
    for (const l of descreverNo(no)) if (!/^(Custo:|Linha selada|\S+ Forma do Estilo)/.test(l)) ul.append(el('li', '', l));
    painel.append(ul);

    // a linha (ramo) do nó: do que trata e como progride
    const ramo = (g?.ramos ?? []).find((r) => r.setor === no.setor && r.ramo === no.ramo);
    const cxRamo = div('vj-md-ramo');
    const doRamo = g?.nos.filter((n) => n.setor === no.setor && n.ramo === no.ramo) ?? [];
    const feitos = doRamo.filter((n) => d!.ficha.nos.includes(n.id)).length;
    cxRamo.append(el('small', '', `Linha · ${feitos}/${doRamo.length} nós`), el('b', '', no.ramo));
    if (ramo) cxRamo.append(el('p', '', ramo.tema), el('p', 'prog', ramo.progressao));
    else cxRamo.append(el('p', 'prog', 'Linha ainda sem texto de tema.'));
    const bRamo = el('button', 'vj-md-elo', 'Ver a linha inteira');
    bRamo.type = 'button';
    bRamo.onclick = () => {
      filtroSetor = no.setor;
      selSetor.value = no.setor;
      filtroRamo = no.ramo;
      preencherRamos();
      enquadrarFiltro();
    };
    cxRamo.append(bRamo);
    painel.append(criarDivisor(), cxRamo);

    const secao = (rotulo: string, ids: string[], extra = '') => {
      if (ids.length === 0) return;
      painel.append(el('h4', '', rotulo + extra));
      const cx = div('vj-md-elos');
      for (const id of ids) cx.append(elo(id));
      painel.append(cx);
    };
    secao('Pré-requisitos', no.requer);
    secao('Pré-requisitos', no.requerUm ?? [], ' (basta um)');
    if (no.dupla) secao(no.dupla.parceiro2 ? 'Tripla com' : 'Dupla com', [no.dupla.parceiro, ...(no.dupla.parceiro2 ? [no.dupla.parceiro2] : [])], no.dupla.parceiro2 ? ' (dois aliados precisam ter)' : ' (um aliado precisa ter)');
    secao('Leva a', g?.filhos[no.id] ?? []);
    if (no.requer.length === 0 && !no.requerUm?.length) painel.append(el('p', 'vj-md-nota', 'Raiz: não tem pré-requisitos.'));

    const pe = div('vj-md-pe');
    const b = el('button', 'vj-botao aprender');
    b.type = 'button';
    if (a.estado === 'aprendido') {
      pe.append(el('span', 'vj-md-carimbo', 'Aprendido'));
    } else {
      texto(b, armado ? `Confirmar · ${a.custo} XP` : `Aprender · ${a.custo} XP`);
      classe(b, 'armado', armado);
      b.disabled = a.estado !== 'aprendivel';
      b.onclick = () => aprender(true);
      pe.append(b);
      if (a.estado !== 'aprendivel') pe.append(el('p', `vj-md-motivo ${a.estado}`, a.motivo ?? 'Ainda não pode ser aprendido.'));
      else pe.append(el('p', 'vj-md-nota', `Você tem ${d.ficha.xp} XP.`));
    }
    painel.append(pe);
  }

  /** direto = clique no botão; pelo teclado pede uma segunda confirmação */
  function aprender(direto: boolean): void {
    if (!d || !foco) return;
    if (aval.get(foco)?.estado !== 'aprendivel') return;
    if (!direto && !armado) {
      armado = true;
      desenharPainel();
      return;
    }
    armado = false;
    som('fx/ui-aprender', 0.8);
    d.aoAprender(foco);
  }

  // ---------- busca ----------
  function atualizarBusca(): void {
    termo = semAcento(busca.value.trim());
    achados.replaceChildren();
    const lista = termo && g ? g.nos.filter((n) => semAcento(n.nome).includes(termo)).slice(0, 8) : [];
    classe(achados, 'escondido', lista.length === 0 || document.activeElement !== busca);
    for (const no of lista) {
      const b = el('button', '', no.nome);
      b.type = 'button';
      b.append(el('small', '', NOME_SETOR[no.setor] ?? no.setor));
      b.onpointerdown = (e) => {
        e.preventDefault();
        focar(no.id);
        achados.classList.add('escondido');
      };
      achados.append(b);
    }
  }
  busca.addEventListener('input', atualizarBusca);
  busca.addEventListener('focus', atualizarBusca);
  busca.addEventListener('blur', () => achados.classList.add('escondido'));
  busca.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !g) return;
    const no = g.nos.find((n) => semAcento(n.nome).includes(termo));
    if (termo && no) {
      focar(no.id);
      busca.blur();
      canvas.focus();
    }
  });

  bPosso.onclick = () => {
    soPosso = !soPosso;
    classe(bPosso, 'on', soPosso);
    if (soPosso) {
      const ids = [...aval].filter(([, a]) => a.estado === 'aprendivel').map(([id]) => id);
      if (ids.length) enquadrar(ids);
    }
  };
  bVinculo.onclick = () => {
    if (!d || !g) return;
    const meus = d.ficha.vinculos.length ? d.ficha.vinculos : (['marcial'] as Setor[]);
    const setor = meus[indiceVinculo++ % meus.length];
    const ids = g.nos.filter((n) => n.setor === setor).map((n) => n.id);
    enquadrar(ids.length ? ids : null);
  };
  bTudo.onclick = () => enquadrar(null);
  bFechar.onclick = () => d?.aoFechar();

  // ---------- ponteiro ----------
  function noEm(mx: number, my: number): string | null {
    if (!g) return null;
    let melhor: string | null = null;
    let menor = Infinity;
    for (const no of g.nos) {
      const p = pos[no.id];
      if (!p) continue;
      const dist = Math.hypot(telaX(p.x) - mx, telaY(p.y) - my);
      const alcance = Math.max(RAIO_FORMA[formaDe(no)] * vista.z + 6, 11);
      if (dist <= alcance && dist < menor) {
        menor = dist;
        melhor = no.id;
      }
    }
    return melhor;
  }
  let arrasto: { x: number; y: number; vx: number; vy: number; moveu: boolean } | null = null;
  const local = (e: PointerEvent | WheelEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus();
    arrasto = { x: e.clientX, y: e.clientY, vx: vista.x, vy: vista.y, moveu: false };
    alvoVista = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (arrasto) {
      const dx = e.clientX - arrasto.x;
      const dy = e.clientY - arrasto.y;
      if (Math.hypot(dx, dy) > 4) arrasto.moveu = true;
      if (arrasto.moveu) {
        vista.x = arrasto.vx - dx / vista.z;
        vista.y = arrasto.vy - dy / vista.z;
        canvas.classList.add('arrastando');
      }
      return;
    }
    const p = local(e);
    sobre = noEm(p.x, p.y);
    classe(canvas, 'sobre-no', !!sobre);
  });
  const soltar = (e: PointerEvent) => {
    if (!arrasto) return;
    const foiClique = !arrasto.moveu;
    arrasto = null;
    canvas.classList.remove('arrastando');
    if (foiClique && e.type === 'pointerup') {
      const p = local(e);
      const id = noEm(p.x, p.y);
      if (id) focar(id, false);
    }
  };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);
  canvas.addEventListener('pointerleave', () => {
    sobre = null;
  });
  canvas.addEventListener('dblclick', (e) => {
    const p = local(e);
    const id = noEm(p.x, p.y);
    const q = id ? pos[id] : null;
    if (q) alvoVista = { x: q.x, y: q.y, z: Math.max(1.3, vista.z) };
  });
  function zoom(fator: number, mx = centroX(), my = centroY()): void {
    alvoVista = null;
    const wx = (mx - centroX()) / vista.z + vista.x;
    const wy = (my - centroY()) / vista.z + vista.y;
    vista.z = limitar(vista.z * fator, 0.1, 3.5);
    vista.x = wx - (mx - centroX()) / vista.z;
    vista.y = wy - (my - centroY()) / vista.z;
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e);
    zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
  }, { passive: false });

  // ---------- teclado ----------
  function navegar(dx: number, dy: number): void {
    if (!g) return;
    if (!foco || !pos[foco]) {
      const primeiro = g.nos.find((n) => pos[n.id] && passa(n));
      if (primeiro) focar(primeiro.id);
      return;
    }
    const o = pos[foco];
    const perto = vizinhos.get(foco);
    let melhor: string | null = null;
    let menor = Infinity;
    for (const no of g.nos) {
      if (no.id === foco || !passa(no)) continue;
      const p = pos[no.id];
      if (!p) continue;
      const vx = p.x - o.x;
      const vy = p.y - o.y;
      const dist = Math.hypot(vx, vy);
      if (dist < 0.001) continue;
      const cos = (vx * dx + vy * dy) / dist;
      if (cos < 0.38) continue;
      const nota = (dist / (cos * cos)) * (perto?.has(no.id) ? 0.4 : 1);
      if (nota < menor) {
        menor = nota;
        melhor = no.id;
      }
    }
    if (melhor) focar(melhor);
  }
  function proximoAprendivel(dir: number): void {
    if (!g) return;
    const ids = g.nos.filter((n) => aval.get(n.id)?.estado === 'aprendivel' && pos[n.id]).map((n) => n.id);
    if (ids.length === 0) return;
    const i = foco ? ids.indexOf(foco) : -1;
    focar(ids[(((i + dir) % ids.length) + ids.length) % ids.length]);
  }
  function aoTecla(e: KeyboardEvent): boolean {
    if (!d) return false;
    if (e.code === 'Escape') {
      if (document.activeElement === busca) {
        if (busca.value) {
          busca.value = '';
          atualizarBusca();
        } else canvas.focus();
      } else if (armado) {
        armado = false;
        desenharPainel();
      } else if (!e.repeat) d.aoFechar();
      return true;
    }
    // botão ou chip com foco: Enter/Espaço é dele
    const ativo = document.activeElement;
    if (ehConfirmar(e) && ativo instanceof HTMLButtonElement && tela.contains(ativo)) return false;
    if (ehCima(e)) navegar(0, -1);
    else if (ehBaixo(e)) navegar(0, 1);
    else if (ehEsquerda(e)) navegar(-1, 0);
    else if (ehDireita(e)) navegar(1, 0);
    else if (ehConfirmar(e)) {
      if (!e.repeat) aprender(false);
    } else if (e.code === 'Tab') proximoAprendivel(e.shiftKey ? -1 : 1);
    else if (e.key === '+' || e.key === '=') zoom(1.25);
    else if (e.key === '-' || e.key === '_') zoom(0.8);
    else if (e.code === 'Digit0' || e.code === 'Numpad0' || e.code === 'Home') enquadrar(null);
    else if (e.key === '/') busca.focus();
    // G fecha (a entrada da cena fica capturada enquanto a mandala está aberta)
    else if (e.code === 'KeyG') {
      if (!e.repeat) d.aoFechar();
    } else return false;
    return true;
  }

  // ---------- desenho ----------
  function redimensionar(): void {
    const r = tela.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    largura = Math.max(1, r.width);
    altura = Math.max(1, r.height);
    canvas.width = Math.round(largura * dpr);
    canvas.height = Math.round(altura * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const acordar = (): void => {
    ativoAte = performance.now() + 500;
  };
  for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'input', 'change', 'click'] as const) tela.addEventListener(ev, acordar, { passive: true });

  function desenhar(agora: number): void {
    quadro = requestAnimationFrame(desenhar);
    if (!g) return;
    // parado, só o pulso dos aprendíveis se mexe: 12 quadros por segundo bastam (e é o passo de anime)
    if (!alvoVista && !arrasto && agora > ativoAte && agora - ultimoDesenho < 83) return;
    ultimoDesenho = agora;
    if (alvoVista) {
      vista.x += (alvoVista.x - vista.x) * 0.2;
      vista.y += (alvoVista.y - vista.y) * 0.2;
      vista.z += (alvoVista.z - vista.z) * 0.2;
      if (Math.abs(alvoVista.x - vista.x) < 0.3 && Math.abs(alvoVista.y - vista.y) < 0.3 && Math.abs(alvoVista.z - vista.z) < 0.002) {
        Object.assign(vista, alvoVista);
        alvoVista = null;
      }
    }
    const c = ctx;
    const z = vista.z;
    c.clearRect(0, 0, largura, altura);
    const ox = telaX(0);
    const oy = telaY(0);

    // anéis dos graus e raios entre setores
    c.lineWidth = 1;
    c.font = `italic 12px ${SERIFA}`;
    c.textAlign = 'center';
    for (const a of aneis) {
      c.strokeStyle = 'rgba(200,164,90,.12)';
      c.beginPath();
      c.arc(ox, oy, a.raio * z, 0, Math.PI * 2);
      c.stroke();
      if (z > 0.45) {
        c.fillStyle = 'rgba(200,164,90,.5)';
        c.fillText(`grau ${a.grau}`, ox, oy - a.raio * z - 4);
      }
    }
    c.fillStyle = 'rgba(200,164,90,.45)';
    tracarForma(c, 'losango', ox, oy, Math.max(4, 11 * z));
    c.fill();

    // rótulos dos setores
    const meus = new Set<string>(d?.ficha.vinculos ?? []);
    c.textBaseline = 'middle';
    for (const s of setores) {
      const x = telaX(Math.cos(s.ang) * s.raio);
      const y = telaY(Math.sin(s.ang) * s.raio);
      const aberto = SETORES_ABERTOS.includes(s.setor) || meus.has(s.setor);
      const cor = aberto ? corSetor(s.setor) : CINZA;
      const t = limitar(44 * z, 20, 58);
      c.font = `${t}px ${MINCHO}`;
      c.lineWidth = 4;
      c.strokeStyle = FUNDO;
      c.strokeText(KANJI_SETOR[s.setor], x, y);
      c.fillStyle = cor;
      c.fillText(KANJI_SETOR[s.setor], x, y);
      c.font = `600 ${limitar(14 * z, 11, 17)}px ${SERIFA}`;
      const rot = NOME_SETOR[s.setor].toUpperCase().split('').join('\u200a');
      c.strokeText(rot, x, y + t * 0.78);
      c.fillStyle = aberto ? PAPEL : '#8a8d96';
      c.fillText(rot, x, y + t * 0.78);
      if (!aberto) desenharCadeado(c, x + t * 0.75, y - t * 0.2, t * 0.3, '#8a8d96');
      else if (meus.has(s.setor)) {
        c.strokeStyle = OURO;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x - t * 0.7, y + t * 1.08);
        c.lineTo(x + t * 0.7, y + t * 1.08);
        c.stroke();
      }
    }

    const temCadeia = cadeia.size > 1;
    const peso = limitar(z, 0.6, 1.6);
    // opacidade de cada nó, uma vez por quadro (arestas e nós consultam a mesma tabela)
    alfas = {};
    for (const no of g.nos) {
      const e = aval.get(no.id)?.estado;
      let v = e === 'aprendido' || e === 'aprendivel' ? 1 : e === 'trancado' ? 0.42 : e === 'selado' ? 0.6 : 0.8;
      if (!passa(no)) v *= 0.12;
      if (temCadeia && !cadeia.has(no.id)) v *= 0.55;
      alfas[no.id] = v;
    }
    const alfaNo = (id: string): number => alfas[id] ?? 0.5;

    // arestas
    c.lineCap = 'round';
    for (const ar of arestas) {
      const pa = pos[ar.a];
      const pb = pos[ar.b];
      const x1 = telaX(pa.x), y1 = telaY(pa.y), x2 = telaX(pb.x), y2 = telaY(pb.y);
      if (Math.max(x1, x2) < -20 || Math.min(x1, x2) > largura + 20 || Math.max(y1, y2) < -20 || Math.min(y1, y2) > altura + 20) continue;
      const ea = aval.get(ar.a)?.estado;
      const eb = aval.get(ar.b)?.estado;
      const feita = ea === 'aprendido' && eb === 'aprendido';
      const naCadeia = temCadeia && cadeia.has(ar.a) && cadeia.has(ar.b);
      let alfa = Math.min(alfaNo(ar.a), alfaNo(ar.b)) * (feita ? 1 : 0.75);
      if (naCadeia) alfa = Math.max(alfa, 0.95);
      c.globalAlpha = alfa;
      c.strokeStyle = eb === 'trancado' ? CINZA : feita && ar.rel !== 'infusao' ? OURO : ar.cor;
      const selada = eb === 'selado';
      let lw = (ar.rel === 'maestria' ? 0.8 : ar.rel === 'raiz' ? 1.2 : 2) * peso + (naCadeia ? 1 : 0);
      c.setLineDash(selada ? [1.5 * peso, 4 * peso] : ar.um ? [2 * peso, 5 * peso] : ar.rel === 'derivada' ? [7 * peso, 5 * peso] : []);
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      if (ar.rel === 'fusao') {
        lw = 5 * peso + (naCadeia ? 1 : 0);
        c.lineWidth = lw;
        c.stroke();
        c.globalAlpha = 1;
        c.strokeStyle = FUNDO;
        c.lineWidth = lw * 0.42;
        c.stroke();
      } else {
        c.lineWidth = lw;
        c.stroke();
      }
    }
    // duplas: dourado pontilhado
    c.setLineDash([1.5 * peso, 6 * peso]);
    c.strokeStyle = OURO;
    c.lineWidth = 2.2 * peso;
    for (const du of duplas) {
      const pa = pos[du.a];
      const pb = pos[du.b];
      const naCadeia = foco === du.a || foco === du.b;
      c.globalAlpha = naCadeia ? 1 : temCadeia ? 0.25 : 0.7;
      c.beginPath();
      c.moveTo(telaX(pa.x), telaY(pa.y));
      c.lineTo(telaX(pb.x), telaY(pb.y));
      c.stroke();
    }
    c.setLineDash([]);

    // nós
    const pulso = 0.5 + 0.5 * Math.sin((Math.floor(agora / 83) * 83) / 260);
    const rotulos: { x: number; y: number; t: string; forte: boolean; alfa: number; cor?: string }[] = [];
    for (const no of g.nos) {
      const p = pos[no.id];
      if (!p) continue;
      const x = telaX(p.x);
      const y = telaY(p.y);
      if (x < -40 || x > largura + 40 || y < -40 || y > altura + 40) continue;
      const forma = formaDe(no);
      const r = Math.max(RAIO_FORMA[forma] * z, forma === 'quadrado' ? 2.2 : 3);
      const a = aval.get(no.id);
      const estado = a?.estado ?? 'bloqueado';
      const tranca = selados.get(no.id);
      const cor = estado === 'trancado' ? CINZA : tranca ? corElemento(tranca) : corSetor(no.setor);
      const alfa = alfaNo(no.id);
      c.globalAlpha = alfa;
      if (estado === 'aprendivel' && alfa > 0.5) {
        c.strokeStyle = cor;
        c.lineWidth = 1.5;
        c.globalAlpha = alfa * (0.75 - pulso * 0.6);
        tracarForma(c, forma, x, y, r + 4 + pulso * 7);
        c.stroke();
        c.globalAlpha = alfa;
      }
      tracarForma(c, forma, x, y, r);
      c.fillStyle = estado === 'aprendido' ? cor : estado === 'trancado' ? '#101218' : '#14171f';
      c.fill();
      if (estado === 'selado') c.setLineDash([2, 2.5]);
      c.lineWidth = estado === 'aprendido' ? 1.6 : estado === 'aprendivel' ? 2.4 : 1.4;
      c.strokeStyle = estado === 'aprendido' ? PAPEL : cor;
      c.stroke();
      c.setLineDash([]);
      if (no.numero) {
        // Forma numerada: aro dourado e o número romano dentro
        c.strokeStyle = OURO;
        c.lineWidth = 1;
        tracarForma(c, forma, x, y, r + 3.5);
        c.stroke();
        if (r > 6.5) {
          c.font = `italic 700 ${Math.round(r * 0.95)}px ${SERIFA}`;
          c.fillStyle = estado === 'aprendido' ? FUNDO : OURO;
          c.fillText(romano(no.numero), x, y + 1);
        }
      }
      if (forma === 'voto' && r > 7) {
        c.font = `${Math.round(r * 1.05)}px ${MINCHO}`;
        c.fillStyle = estado === 'aprendido' ? FUNDO : cor;
        c.fillText('誓', x, y + 1);
      }
      if (estado === 'selado') {
        // selo de papel no canto; na cabeça da linha, o nome do Vínculo exigido
        const t = Math.max(7, 8 * z);
        c.fillStyle = FUNDO;
        c.strokeStyle = CARMESIM;
        c.lineWidth = 1;
        c.beginPath();
        c.rect(x + r * 0.55, y - r - t * 0.75, t * 1.15, t * 1.5);
        c.fill();
        c.stroke();
        if (t >= 8) {
          c.font = `${Math.round(t)}px ${MINCHO}`;
          c.fillStyle = CARMESIM;
          c.fillText('封', x + r * 0.55 + t * 0.575, y - r + 1);
        }
        if (no.requerLiberacao && z >= 0.32 && alfa > 0.3) {
          rotulos.push({ x, y: y - r - 15, t: `封 ${NOME_SETOR[no.requerLiberacao]}`, forte: false, alfa: 1, cor: CARMESIM });
        }
      }
      if (forma === 'selo') {
        // selo: moldura interna em losango e o kanji de domínio
        tracarForma(c, 'losango', x, y, r * 0.86);
        c.lineWidth = 1;
        c.strokeStyle = estado === 'aprendido' ? FUNDO : cor;
        c.stroke();
        if (r > 9) {
          c.font = `${Math.round(r * 0.8)}px ${MINCHO}`;
          c.fillStyle = estado === 'aprendido' ? FUNDO : cor;
          c.fillText('域', x, y + 1);
        }
      }
      if (estado === 'aprendivel' && !no.numero && forma !== 'voto') {
        c.fillStyle = cor;
        c.beginPath();
        c.arc(x, y, Math.max(1.5, r * 0.28), 0, Math.PI * 2);
        c.fill();
      }
      if (estado === 'trancado' && z > 0.75) desenharCadeado(c, x + r * 0.9, y - r * 0.9, Math.max(5, 6 * z), '#8a8d96');
      c.globalAlpha = 1;
      if (no.id === foco || no.id === sobre) {
        c.strokeStyle = no.id === foco ? OURO : PAPEL;
        c.lineWidth = no.id === foco ? 1.5 : 1;
        tracarForma(c, 'losango', x, y, r + 11);
        c.stroke();
      }
      const destaque = no.id === foco || no.id === sobre || (z >= 0.5 && temCadeia && cadeia.has(no.id)) || (z >= 0.35 && !!termo && passa(no));
      if (destaque || (z >= 0.8 && alfa > 0.3)) {
        rotulos.push({ x, y: y + r + 11, t: no.nome, forte: destaque, alfa: destaque ? 1 : Math.min(1, alfa + 0.2) });
      }
    }
    // nomes por cima de tudo, com contorno de tinta
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const r of rotulos) {
      c.globalAlpha = r.alfa;
      c.font = r.forte ? `600 15px ${SERIFA}` : `${limitar(12.5 * z, 11, 14)}px ${SERIFA}`;
      c.lineWidth = 3.5;
      c.strokeStyle = FUNDO;
      c.strokeText(r.t, r.x, r.y);
      c.fillStyle = r.cor ?? (r.forte ? OURO : PAPEL);
      c.fillText(r.t, r.x, r.y);
    }
    c.globalAlpha = 1;
  }

  // ---------- ciclo de vida ----------
  function abrir(): void {
    tela.classList.remove('escondido');
    redimensionar();
    observador = new ResizeObserver(redimensionar);
    observador.observe(tela);
    soltarTeclas = teclado.registrar(100, aoTecla);
    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(desenhar);
    tela.animate({ opacity: [0, 1] }, { duration: 160 });
    canvas.focus({ preventScroll: true });
  }
  function fechar(): void {
    tela.classList.add('escondido');
    cancelAnimationFrame(quadro);
    observador?.disconnect();
    observador = null;
    soltarTeclas?.();
    soltarTeclas = null;
    arrasto = null;
  }

  return {
    definir(novo) {
      const estavaAberta = !!d;
      if (!novo) {
        d = null;
        if (estavaAberta) fechar();
        return;
      }
      const trocouFicha = d?.ficha.id !== novo.ficha.id;
      const trocouGrafo = g !== novo.grafo;
      d = novo;
      if (!estavaAberta) abrir();
      acordar();
      if (trocouGrafo) prepararGrafo(novo.grafo);
      reavaliar();
      if (trocouGrafo || !estavaAberta) enquadrar(null, false);
      if (trocouGrafo || trocouFicha || !foco || !novo.grafo.porId[foco]) {
        indiceVinculo = 0;
        const aprendido = novo.grafo.nos.find((n) => novo.ficha.nos.includes(n.id) && pos[n.id]);
        const doVinculo = novo.grafo.nos.find((n) => (novo.ficha.vinculos as string[]).includes(n.setor) && pos[n.id]);
        foco = (aprendido ?? doVinculo ?? novo.grafo.nos.find((n) => pos[n.id]))?.id ?? null;
      }
      armado = false;
      calcularCadeia();
      desenharPainel();
    },
  };
}
