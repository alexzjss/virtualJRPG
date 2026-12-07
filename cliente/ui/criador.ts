// Criador de inimigos/chefes (aba Bestiário do painel do mestre). Mesmo formato e mesmo validador do CLI
// (shared/bestiario.ts): lista do bestiário, ficha do inimigo com sugestão por patente, fraquezas/resistências,
// técnicas do grafo ou próprias, arma, falas, descrição; referência por upload; geração de sprites com progresso por
// quadro; pré-visualização do billboard girando nas 4 direções e tocando as poses; "Testar em batalha".
// Liga-se ao painel por `registrarMontadorCriador` (cliente/ui/mestre.ts) via `ligarCriador(rede, chave)` (cliente/app.ts).
import * as THREE from 'three';
import {
  ALVOS, CATEGORIAS_ARMA, ELEMENTOS, FORMAS, LIMITES_PATENTE, LISTA_CAMERAS, LISTA_CONDICOES, LISTA_FAMILIAS, PATENTES, TIPOS_TECNICA,
  normalizarTecnica, sugerirPorPatente, validarInimigoComTecnicas, type ContextoValidacao,
} from '../../shared/bestiario';
import { CAMINHO_UPLOAD, type MsgCliente } from '../../shared/protocolo';
import { ATRIBUTOS, type AlvoNo, type Atributo, type CameraAnim, type CategoriaArma, type Condicao, type DefInimigo, type Elemento, type FamiliaAnim, type FormaCorpo, type NoGrafo, type Patente, type ProgressoSprite, type TipoNo } from '../../shared/tipos';
import { grafo } from '../../grafo';
import { LISTA_INIMIGOS, TECNICAS_INIMIGAS } from '../../regras/bestiario';
import type { AnimNome, Rede, Rig } from '../nucleo/contratos';
import { KANJI_ELEMENTO, NOME_COND, NOME_ELEMENTO, classe, corElemento, div, el, som, texto } from './base';
import { registrarMontadorCriador, modoMestre, type DadosMestre } from './mestre';
import './criador.css';

/** Mínimo da Rede que o criador usa: enviar e ouvir 'bestiario' e 'sprite.progresso'. */
type RedeCriador = Pick<Rede, 'enviar' | 'em'>;

const NOME_PATENTE: Record<Patente, string> = { lacaio: 'Lacaio', comum: 'Comum', elite: 'Elite', chefe: 'Chefe' };
const KANJI_PATENTE: Record<Patente, string> = { lacaio: '卒', comum: '鬼', elite: '将', chefe: '王' };
const NOME_FORMA: Record<FormaCorpo, string> = { humanoide: 'Humanoide', besta: 'Besta', espectro: 'Espectro', colosso: 'Colosso' };
const NOME_CAT: Record<CategoriaArma, string> = { corte: 'Corte', impacto: 'Impacto', perfuracao: 'Perfuração', distancia: 'Distância', desarmado: 'Desarmado' };
const NOME_TIPO_TEC: Record<string, string> = { ataque: 'Ataque', mental: 'Mental', cura: 'Cura', suporte: 'Suporte' };
const NOME_ALVO: Record<string, string> = { inimigo: 'Um inimigo', inimigos: 'Todos os inimigos', aliado: 'Um aliado', aliados: 'Todos os aliados', self: 'Si mesmo' };
const PREVIA: { anim: AnimNome; nome: string }[] = [
  { anim: 'parado', nome: 'Parado' }, { anim: 'andar', nome: 'Andar' }, { anim: 'ataque', nome: 'Ataque' }, { anim: 'conjurar', nome: 'Conjurar' },
  { anim: 'atingido', nome: 'Atingido' }, { anim: 'aparar', nome: 'Aparar' }, { anim: 'esquivar', nome: 'Esquivar' }, { anim: 'caido', nome: 'Caído' },
  { anim: 'vitoria', nome: 'Vitória' },
];
const DIRS_PREVIA = ['Frente', 'Perfil', 'Costas', 'Perfil'];

const ctxValidacao: ContextoValidacao = { tecnicaFixa: (id) => !!grafo.porId[id] || !!TECNICAS_INIMIGAS[id] };
const FIXOS = new Set(LISTA_INIMIGOS.map((d) => d.id));

function slug(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}
function botao(rotulo: string, cls = ''): HTMLButtonElement {
  const b = el('button', `vj-botao ${cls}`.trim(), rotulo);
  b.type = 'button';
  return b;
}
function campo(rotulo: string, entrada: HTMLElement, dica?: HTMLElement, cls = ''): HTMLLabelElement {
  const l = el('label', `vj-cr-campo ${cls}`.trim());
  l.append(el('span', 'vj-rot', rotulo), entrada);
  if (dica) l.append(dica);
  return l;
}
function selecionar<T extends string>(valores: readonly T[], nomes: (v: T) => string, valor: T): HTMLSelectElement {
  const s = el('select');
  for (const v of valores) {
    const o = el('option', '', nomes(v));
    o.value = v;
    s.append(o);
  }
  s.value = valor;
  return s;
}
function numero(v: number, min?: number, max?: number, passo = 1): HTMLInputElement {
  const i = el('input');
  i.type = 'number';
  i.value = String(v);
  i.step = String(passo);
  if (min !== undefined) i.min = String(min);
  if (max !== undefined) i.max = String(max);
  return i;
}
function linhaTexto(v = '', ph = '', max = 200): HTMLInputElement {
  const i = el('input');
  i.type = 'text';
  i.value = v;
  i.placeholder = ph;
  i.maxLength = max;
  return i;
}
function secao(titulo: string, kanji = ''): { cx: HTMLElement; corpo: HTMLElement } {
  const cx = el('section', 'vj-cr-secao');
  const h = el('h4');
  if (kanji) h.append(el('i', '', kanji));
  h.append(document.createTextNode(titulo));
  const corpo = div('vj-cr-corpo');
  cx.append(h, corpo);
  return { cx, corpo };
}

function defVazia(patente: Patente = 'comum', elemento: Elemento = 'oculto'): DefInimigo {
  const s = sugerirPorPatente(patente, elemento);
  return {
    id: '', nome: '', patente, elemento, attrs: s.attrs, hpMax: s.hpMax, auraMax: s.auraMax, quebraMax: s.quebraMax, xp: s.xp,
    fraquezas: [], resistencias: [], nos: [], arma: { nome: 'garras', cat: s.cat, poder: s.armaPoder },
    visual: { nome: '', cor: '#8c1c2c', forma: 'humanoide', escala: s.escala }, desc: '', falas: {},
  };
}
function tecnicaVazia(def: DefInimigo): NoGrafo {
  const id = `${def.id || 'inimigo'}-golpe-${Math.floor(Math.random() * 900 + 100)}`;
  return normalizarTecnica({
    id, nome: '', tipo: 'ataque', elemento: def.elemento, attr: 'FOR', alvo: 'inimigo', poder: Math.round(LIMITES_PATENTE[def.patente].poderTec * 0.7),
    desc: '', anim: { familia: 'corte', camera: 'lateral' },
  });
}

// ---------- pré-visualização do billboard ----------
class Previa {
  readonly canvas = el('canvas', 'vj-cr-previa-tela');
  private renderer?: THREE.WebGLRenderer;
  private readonly cena = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 0.8, 0.1, 100);
  private rig: Rig | null = null;
  private altura = 1.7;
  private t = 0;
  private quadro = 0;
  private pose = 0;
  private girando = true;
  private ultimo = performance.now();
  private chaveVisual = '';
  readonly rotulo = el('small', 'vj-cr-previa-rot', '');
  aoPose?: (i: number) => void;

  constructor() {
    this.cena.background = new THREE.Color('#0b0d12');
    this.cena.fog = new THREE.FogExp2('#14171f', 0.05);
    this.cena.add(new THREE.HemisphereLight('#6f8fd8', '#14171f', 1.2));
    const sol = new THREE.DirectionalLight('#f0d48a', 1.4);
    sol.position.set(-3, 6, 4);
    this.cena.add(sol);
    // chão de tinta com o círculo de ouro velho
    const chao = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshBasicMaterial({ color: '#14171f' }));
    chao.rotation.x = -Math.PI / 2;
    const anel = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.18, 64), new THREE.MeshBasicMaterial({ color: '#c8a45a', transparent: true, opacity: 0.55 }));
    anel.rotation.x = -Math.PI / 2;
    anel.position.y = 0.002;
    this.cena.add(chao, anel);
    requestAnimationFrame(this.laco);
  }

  private garantirRenderer(): THREE.WebGLRenderer | null {
    if (this.renderer) return this.renderer;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
      this.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    } catch {
      return null;
    }
    return this.renderer;
  }

  async mostrar(def: DefInimigo, manifesto?: string): Promise<void> {
    const visual = { ...def.visual, nome: def.nome || 'Sem nome', manifesto: manifesto ?? def.visual.manifesto };
    const chave = JSON.stringify([visual.manifesto, visual.sprites, visual.cor, visual.forma, visual.escala]);
    if (chave === this.chaveVisual) return;
    this.chaveVisual = chave;
    const { criarRig } = await import('../personagens');
    const rig = await criarRig(visual, 'billboard');
    if (chave !== this.chaveVisual) return void rig.descartar();
    this.rig?.descartar();
    this.rig = rig;
    this.altura = rig.altura;
    this.cena.add(rig.raiz);
    this.tocar(this.pose);
  }

  tocar(i: number): void {
    const antes = PREVIA[this.pose].anim;
    this.pose = (i + PREVIA.length) % PREVIA.length;
    this.aoPose?.(this.pose);
    const rig = this.rig;
    const anim = PREVIA[this.pose].anim;
    if (!rig) return;
    // quem caiu se levanta antes da próxima pose (como na batalha)
    if (antes === 'caido' && anim !== 'caido') void rig.tocar('erguer').then(() => { if (this.rig === rig && PREVIA[this.pose].anim === anim) void rig.tocar(anim); });
    else void rig.tocar(anim);
  }
  alternarGiro(): boolean {
    this.girando = !this.girando;
    return this.girando;
  }

  private laco = (agora: number): void => {
    requestAnimationFrame(this.laco);
    const dt = Math.min(0.1, (agora - this.ultimo) / 1000);
    this.ultimo = agora;
    if (!this.canvas.isConnected || this.canvas.offsetParent === null) return;
    const r = this.garantirRenderer();
    if (!r) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w && h && (this.canvas.width !== Math.round(w * r.getPixelRatio()) || this.canvas.height !== Math.round(h * r.getPixelRatio()))) {
      r.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.t += dt;
    // 4 direções: a câmera dá a volta em passos de 90° segurados (anime em pose segurada), 1,6 s cada
    if (this.girando && this.t > 1.6) {
      this.t = 0;
      this.quadro = (this.quadro + 1) % 4;
      if (this.quadro === 0) this.tocar(this.pose + 1);
    }
    const ang = (this.quadro * Math.PI) / 2;
    const dist = 2.2 + this.altura * 1.9;
    const y = this.altura * 0.55;
    this.camera.position.set(Math.sin(ang) * dist, y + this.altura * 0.12, Math.cos(ang) * dist);
    this.camera.lookAt(0, y, 0);
    texto(this.rotulo, `${DIRS_PREVIA[this.quadro]}${this.quadro === 3 ? ' (espelhado)' : ''} · ${PREVIA[this.pose].nome}`);
    this.rig?.atualizar(dt, this.camera);
    r.render(this.cena, this.camera);
  };
}

// ---------- o editor ----------
class Criador {
  readonly raiz = div('vj-cr');
  private d: DadosMestre | null = null;
  private rede: RedeCriador | null = null;
  private chave = '';
  private campanha: DefInimigo[] = [];
  private tecnicasCampanha: NoGrafo[] = [];
  private def: DefInimigo = defVazia();
  private proprias: NoGrafo[] = [];
  private editandoId: string | null = null;
  private idManual = false;
  private statsManuais = false;
  private referencias: string[] = [];
  private progresso: ProgressoSprite | null = null;
  private provedores = ['falso', 'openai', 'gemini', 'comfyui'];
  private readonly previa = new Previa();

  // nós fixos da interface
  private readonly lista = div('vj-cr-lista');
  private readonly form = div('vj-cr-form');
  private readonly lado = div('vj-cr-lado');
  private readonly erros = el('ul', 'vj-cr-erros');
  private readonly bSalvar = botao('Jurar e salvar');
  private readonly bApagar = botao('Apagar', 'perigo');
  private readonly bTestar = botao('Testar em batalha');
  private readonly barra = div('vj-cr-barra');
  private readonly etapa = el('small', 'vj-cr-etapa');
  private readonly refs = div('vj-cr-refs');
  private readonly descVisual = el('textarea');
  private readonly selProvedor = el('select');
  private readonly bGerar = botao('Gerar sprites');
  private readonly rotPoses = div('vj-cr-poses');

  constructor() {
    const cab = div('vj-cr-cab');
    cab.append(el('i', 'vj-cr-kanji', '鬼'), el('h3', '', 'Criador de inimigos'), el('small', '', 'Todo oni foi alguém. Escreva quem.'));
    const grade = div('vj-cr-grade');
    grade.append(this.lista, this.form, this.lado);
    this.raiz.append(cab, grade);
    this.montarLado();
    this.carregar(defVazia(), []);
  }

  ligar(rede: RedeCriador, chave: string): void {
    this.rede = rede;
    this.chave = chave;
    rede.em('bestiario', (m) => {
      this.campanha = m.defs;
      this.tecnicasCampanha = m.tecnicas;
      this.desenharLista();
      // o servidor ligou o manifesto gerado ao inimigo: reflete no formulário aberto
      const atual = this.editandoId ? m.defs.find((x) => x.id === this.editandoId) : undefined;
      if (atual?.visual.manifesto && atual.visual.manifesto !== this.def.visual.manifesto) {
        this.def.visual.manifesto = atual.visual.manifesto;
        void this.previa.mostrar(this.def, `${atual.visual.manifesto}?v=${Date.now()}`);
      }
    });
    rede.em('sprite.progresso', (m) => this.aoProgresso(m.progresso));
  }

  montar(alvo: HTMLElement, d: DadosMestre): void {
    this.d = d;
    const s = d.sessao;
    if (s.bestiario) {
      this.campanha = s.bestiario.filter((x) => !FIXOS.has(x.id) || this.campanha.some((c) => c.id === x.id));
      this.tecnicasCampanha = s.tecnicasCampanha ?? this.tecnicasCampanha;
    }
    if (this.raiz.parentElement !== alvo) alvo.replaceChildren(this.raiz);
    this.desenharLista();
  }

  private enviar(m: MsgCliente): void {
    (this.d?.enviar ?? this.rede?.enviar.bind(this.rede))?.(m);
  }

  // ----- lista -----
  private desenharLista(): void {
    const l = this.lista;
    l.replaceChildren();
    const novo = botao('Novo inimigo');
    novo.onclick = () => { som('fx/ui-ok', 0.4); this.carregar(defVazia(), []); };
    l.append(novo);
    const grupo = (titulo: string, defs: DefInimigo[], daCampanha: boolean) => {
      l.append(el('h5', '', titulo));
      if (!defs.length) l.append(el('small', 'vj-ms-nota', daCampanha ? 'Nenhum ainda. O bestiário espera um nome.' : '—'));
      for (const x of defs) {
        const b = el('button', 'vj-cr-item');
        b.type = 'button';
        b.style.setProperty('--cor', x.visual.cor);
        b.append(el('i', '', KANJI_PATENTE[x.patente]), el('b', '', x.nome), el('small', '', `${NOME_PATENTE[x.patente]} · ${NOME_ELEMENTO[x.elemento]}${x.visual.manifesto ? ' · 絵' : ''}`));
        classe(b, 'on', x.id === this.editandoId);
        b.title = daCampanha ? 'Editar' : 'Bestiário fixo: abre uma cópia para editar';
        b.onclick = () => {
          som('fx/ui-ok', 0.4);
          if (daCampanha) this.carregar(structuredClone(x), this.tecnicasCampanha.filter((t) => x.nos.includes(t.id)), x.id);
          else {
            const copia = structuredClone(x);
            copia.id = `${x.id}-variante`;
            copia.nome = `${x.nome} (variante)`;
            copia.visual = { ...copia.visual, nome: copia.nome };
            this.carregar(copia, []);
          }
        };
        l.append(b);
      }
    };
    grupo('Da campanha', this.campanha, true);
    grupo('Bestiário fixo', LISTA_INIMIGOS, false);
  }

  // ----- formulário -----
  private carregar(def: DefInimigo, proprias: NoGrafo[], editandoId: string | null = null): void {
    this.def = def;
    this.def.falas ??= {};
    this.proprias = structuredClone(proprias);
    this.editandoId = editandoId;
    this.idManual = !!editandoId;
    this.statsManuais = !!editandoId || !!def.nome;
    this.referencias = def.visual.sprites?.frente ? [def.visual.sprites.frente] : [];
    this.descVisual.value = '';
    this.progresso = null;
    this.desenharForm();
    this.desenharLista();
    this.desenharRefs();
    this.desenharProgresso();
    void this.previa.mostrar(this.def);
  }

  private mudou(redesenhar = false): void {
    if (redesenhar) this.desenharForm();
    this.validar();
  }

  private validar(): string[] {
    const r = validarInimigoComTecnicas(this.def, this.proprias, this.tecnicasCampanha.filter((t) => !this.proprias.some((p) => p.id === t.id)), ctxValidacao);
    this.erros.replaceChildren(...r.erros.slice(0, 8).map((e) => el('li', '', e)));
    if (r.erros.length > 8) this.erros.append(el('li', '', `… e mais ${r.erros.length - 8}`));
    this.bSalvar.disabled = r.erros.length > 0;
    this.bTestar.disabled = r.erros.length > 0;
    this.bApagar.disabled = !this.editandoId;
    classe(this.erros, 'vazio', !r.erros.length);
    return r.erros;
  }

  private desenharForm(): void {
    const d = this.def;
    const lim = LIMITES_PATENTE[d.patente];
    const f = this.form;
    f.replaceChildren();

    // identidade
    const id = secao('Nome e linhagem', '名');
    const nome = linhaTexto(d.nome, 'Onryō do Poço', 40);
    const idIn = linhaTexto(d.id, 'onryo-do-poco', 40);
    idIn.disabled = !!this.editandoId;
    nome.oninput = () => {
      d.nome = nome.value;
      d.visual.nome = nome.value;
      if (!this.idManual) { d.id = slug(nome.value); idIn.value = d.id; }
      this.mudou();
    };
    idIn.oninput = () => { this.idManual = true; d.id = slug(idIn.value); this.mudou(); };
    const pat = selecionar(PATENTES, (p) => `${KANJI_PATENTE[p]} ${NOME_PATENTE[p]}`, d.patente);
    const elem = selecionar(ELEMENTOS, (e) => `${KANJI_ELEMENTO[e]} ${NOME_ELEMENTO[e]}`, d.elemento);
    const aplicarSugestao = () => {
      const s = sugerirPorPatente(d.patente, d.elemento);
      Object.assign(d, { attrs: s.attrs, hpMax: s.hpMax, auraMax: s.auraMax, quebraMax: s.quebraMax, xp: s.xp });
      d.arma.poder = s.armaPoder;
      d.visual.escala = s.escala;
    };
    pat.onchange = () => { d.patente = pat.value as Patente; if (!this.statsManuais) aplicarSugestao(); this.mudou(true); };
    elem.onchange = () => { d.elemento = elem.value as Elemento; if (!this.statsManuais) aplicarSugestao(); this.mudou(true); };
    const forma = selecionar(FORMAS, (x) => NOME_FORMA[x], d.visual.forma);
    forma.onchange = () => { d.visual.forma = forma.value as FormaCorpo; this.mudou(); void this.previa.mostrar(d); };
    const cor = el('input');
    cor.type = 'color';
    cor.value = d.visual.cor;
    cor.oninput = () => { d.visual.cor = cor.value; this.mudou(); };
    cor.onchange = () => void this.previa.mostrar(d);
    const escala = numero(d.visual.escala ?? 1, lim.escala.min, lim.escala.max, 0.05);
    escala.oninput = () => { d.visual.escala = Number(escala.value); this.mudou(); };
    escala.onchange = () => void this.previa.mostrar(d);
    id.corpo.append(
      campo('Nome', nome, undefined, 'largo'), campo('Id', idIn),
      campo('Patente', pat), campo('Elemento', elem), campo('Corpo', forma), campo('Cor', cor),
      campo('Escala', escala, el('small', 'vj-cr-faixa', `${lim.escala.min}–${lim.escala.max}`)),
    );
    f.append(id.cx);

    // atributos e números
    const at = secao('Corpo e fôlego', '体');
    const sugerir = botao('Sugerir pela patente');
    sugerir.onclick = () => { aplicarSugestao(); this.statsManuais = false; som('fx/ui-ok', 0.4); this.mudou(true); };
    const soma = el('small', 'vj-cr-faixa');
    const atualizarSoma = () => {
      const v = ATRIBUTOS.reduce((s, a) => s + (d.attrs[a] || 0), 0);
      texto(soma, `soma ${v} · faixa ${lim.somaAttrs.min}–${lim.somaAttrs.max}`);
      classe(soma, 'fora', v < lim.somaAttrs.min || v > lim.somaAttrs.max);
    };
    const attrs = div('vj-cr-attrs');
    for (const a of ATRIBUTOS) {
      const i = numero(d.attrs[a], lim.attr.min, lim.attr.max);
      i.oninput = () => { d.attrs[a as Atributo] = Number(i.value); this.statsManuais = true; atualizarSoma(); this.mudou(); };
      attrs.append(campo(a, i));
    }
    atualizarSoma();
    const numeros = div('vj-cr-numeros');
    const nums: [string, keyof DefInimigo, { min: number; max: number }][] = [['HP', 'hpMax', lim.hp], ['Aura', 'auraMax', lim.aura], ['Quebra', 'quebraMax', lim.quebra], ['XP', 'xp', lim.xp]];
    for (const [rot, k, fx] of nums) {
      const i = numero(d[k] as number, fx.min, fx.max);
      i.oninput = () => { (d as unknown as Record<string, number>)[k] = Number(i.value); this.statsManuais = true; this.mudou(); };
      numeros.append(campo(rot, i, el('small', 'vj-cr-faixa', `${fx.min}–${fx.max}`)));
    }
    at.corpo.append(attrs, soma, numeros, sugerir);
    f.append(at.cx);

    // fraquezas e resistências: clique alterna neutro → fraqueza → resistência
    const fr = secao('Fraquezas e resistências', '弱');
    const chips = div('vj-cr-chips');
    for (const e of ELEMENTOS) {
      const b = el('button', 'vj-cr-chip');
      b.type = 'button';
      b.style.setProperty('--cor', corElemento(e));
      const estado = () => (d.fraquezas.includes(e) ? 'fraco' : d.resistencias.includes(e) ? 'resiste' : '');
      const pintar = () => {
        const st = estado();
        b.dataset.estado = st;
        b.replaceChildren(el('i', '', KANJI_ELEMENTO[e]), el('span', '', NOME_ELEMENTO[e]), el('small', '', st === 'fraco' ? '弱 fraco' : st === 'resiste' ? '耐 resiste' : ''));
        b.title = `${NOME_ELEMENTO[e]}: ${st || 'neutro'} (clique para trocar)`;
      };
      b.onclick = () => {
        const st = estado();
        d.fraquezas = d.fraquezas.filter((x) => x !== e);
        d.resistencias = d.resistencias.filter((x) => x !== e);
        if (st === '') d.fraquezas.push(e);
        else if (st === 'fraco') d.resistencias.push(e);
        pintar();
        som('fx/ui-mover', 0.3);
        this.mudou();
      };
      pintar();
      chips.append(b);
    }
    fr.corpo.append(chips);
    f.append(fr.cx);

    // técnicas
    const tc = secao(`Técnicas · ${lim.nos.min} a ${lim.nos.max}`, '技');
    const usadas = div('vj-cr-tecs');
    for (const idT of d.nos) {
      const propria = this.proprias.find((t) => t.id === idT);
      const no = propria ?? grafo.porId[idT] ?? TECNICAS_INIMIGAS[idT] ?? this.tecnicasCampanha.find((t) => t.id === idT);
      const linha = div('vj-cr-tec');
      linha.style.setProperty('--cor', corElemento(no?.elemento ?? 'fis'));
      linha.append(el('i', '', KANJI_ELEMENTO[no?.elemento ?? 'fis']), el('b', '', no?.nome ?? idT), el('small', '', propria ? 'própria' : grafo.porId[idT] ? `grafo · grau ${no?.grau}` : 'bestiário'));
      const tirar = botao('×', 'perigo');
      tirar.title = 'Tirar técnica';
      tirar.onclick = () => {
        d.nos = d.nos.filter((x) => x !== idT);
        if (propria) this.proprias = this.proprias.filter((t) => t.id !== idT);
        this.mudou(true);
      };
      if (propria) {
        const editar = botao('Editar');
        editar.onclick = () => { linha.after(this.formTecnica(propria)); editar.disabled = true; };
        linha.append(editar);
      }
      linha.append(tirar);
      usadas.append(linha);
    }
    const busca = linhaTexto('', 'Procurar técnica do grafo ou do bestiário…', 80);
    const lista = el('datalist');
    lista.id = 'vj-cr-tecnicas';
    for (const n of [...grafo.nos.filter((x) => ['ataque', 'mental', 'cura', 'suporte'].includes(x.tipo) && x.grau <= 4), ...Object.values(TECNICAS_INIMIGAS)]) {
      const o = el('option');
      o.value = `${n.nome} — ${n.id}`;
      lista.append(o);
    }
    busca.setAttribute('list', lista.id);
    busca.onchange = () => {
      const idT = busca.value.split(' — ').pop()?.trim() ?? '';
      if ((grafo.porId[idT] || TECNICAS_INIMIGAS[idT]) && !d.nos.includes(idT)) {
        d.nos.push(idT);
        som('fx/ui-ok', 0.4);
        this.mudou(true);
      }
    };
    const nova = botao('Nova técnica própria');
    nova.onclick = () => {
      const t = tecnicaVazia(d);
      this.proprias.push(t);
      d.nos.push(t.id);
      this.mudou(true);
      const linhas = this.form.querySelectorAll('.vj-cr-tec');
      linhas[linhas.length - 1]?.after(this.formTecnica(t));
    };
    tc.corpo.append(usadas, busca, lista, nova);
    f.append(tc.cx);

    // arma
    const ar = secao('Arma', '刃');
    const armaNome = linhaTexto(d.arma.nome, 'garras do abismo', 30);
    armaNome.oninput = () => { d.arma.nome = armaNome.value; this.mudou(); };
    const cat = selecionar(CATEGORIAS_ARMA, (c) => NOME_CAT[c], d.arma.cat);
    cat.onchange = () => { d.arma.cat = cat.value as CategoriaArma; this.mudou(); };
    const poder = numero(d.arma.poder, lim.arma.min, lim.arma.max);
    poder.oninput = () => { d.arma.poder = Number(poder.value); this.mudou(); };
    ar.corpo.append(campo('Nome', armaNome, undefined, 'largo'), campo('Tipo', cat), campo('Poder', poder, el('small', 'vj-cr-faixa', `${lim.arma.min}–${lim.arma.max}`)));
    f.append(ar.cx);

    // falas e descrição
    const fl = secao('Falas e luto', '言');
    const fala = (k: 'entrada' | 'apice' | 'queda', rot: string, ph: string) => {
      const i = linhaTexto(d.falas?.[k] ?? '', ph, 200);
      i.oninput = () => { (d.falas ??= {})[k] = i.value || undefined; this.mudou(); };
      return campo(rot, i, undefined, 'largo');
    };
    const desc = el('textarea');
    desc.value = d.desc ?? '';
    desc.maxLength = 300;
    desc.rows = 3;
    desc.placeholder = 'Uma frase de bestiário: quem ele foi, o que perdeu. Sem adjetivo vazio.';
    desc.oninput = () => { d.desc = desc.value || undefined; this.mudou(); };
    fl.corpo.append(
      fala('entrada', 'Entrada', 'Vocês viram um menino descer até aqui?'),
      fala('apice', 'Ápice', 'A água está fria. Ele sentia frio.'),
      fala('queda', 'Queda (o resto de humanidade)', 'Ele voltou... então posso subir.'),
      campo('Descrição', desc, undefined, 'largo'),
    );
    f.append(fl.cx);

    // ações
    const acoes = div('vj-cr-acoes');
    this.bSalvar.onclick = () => this.salvar();
    this.bApagar.onclick = () => {
      if (!this.editandoId) return;
      if (!confirm(`Apagar ${this.def.nome} do bestiário da campanha?`)) return;
      this.enviar({ t: 'mestre.inimigo.apagar', id: this.editandoId });
      this.carregar(defVazia(), []);
    };
    this.bTestar.onclick = () => {
      if (this.validar().length) return;
      this.salvar();
      this.enviar({ t: 'mestre.batalha', inimigos: [this.def.id] });
      som('fx/ui-ok', 0.5);
    };
    acoes.append(this.bSalvar, this.bTestar, this.bApagar);
    f.append(this.erros, acoes);
    this.validar();
  }

  private formTecnica(t: NoGrafo): HTMLElement {
    const lim = LIMITES_PATENTE[this.def.patente];
    const cx = div('vj-cr-tecform');
    const atualizar = () => this.mudou();
    const nome = linhaTexto(t.nome, 'Lamento do Poço', 40);
    nome.oninput = () => { t.nome = nome.value; atualizar(); };
    const tipo = selecionar(TIPOS_TECNICA, (x) => NOME_TIPO_TEC[x], t.tipo);
    tipo.onchange = () => { t.tipo = tipo.value as TipoNo; if (t.tipo === 'suporte') delete t.poder; else t.poder ??= Math.round(lim.poderTec * 0.6); atualizar(); };
    const elem = selecionar(ELEMENTOS, (e) => `${KANJI_ELEMENTO[e]} ${NOME_ELEMENTO[e]}`, t.elemento);
    elem.onchange = () => { t.elemento = elem.value as Elemento; atualizar(); };
    const alvo = selecionar(ALVOS, (a) => NOME_ALVO[a], t.alvo ?? 'inimigo');
    alvo.onchange = () => { t.alvo = alvo.value as AlvoNo; atualizar(); };
    const attr = selecionar(ATRIBUTOS, (a) => a, t.attr ?? 'FOR');
    attr.onchange = () => { t.attr = attr.value as Atributo; atualizar(); };
    const poder = numero(t.poder ?? 0, 0, lim.poderTec);
    poder.oninput = () => { t.poder = Number(poder.value); atualizar(); };
    const golpes = numero(t.golpes ?? 1, 1, 5);
    golpes.oninput = () => { t.golpes = Number(golpes.value) > 1 ? Number(golpes.value) : undefined; atualizar(); };
    const aura = numero(t.custo?.aura ?? 0, 0, lim.custoAura);
    aura.oninput = () => { const v = Number(aura.value); t.custo = v > 0 ? { ...t.custo, aura: v } : undefined; atualizar(); };
    const condAtual = t.efeitos?.find((e) => e.t === 'cond');
    const cond = selecionar(['', ...LISTA_CONDICOES] as (Condicao | '')[], (c) => (c ? NOME_COND[c] : 'nenhuma'), condAtual && condAtual.t === 'cond' ? condAtual.cond : '');
    const chance = numero(condAtual && condAtual.t === 'cond' ? condAtual.chance ?? 100 : 35, 1, 100);
    const aplicarCond = () => {
      const resto = (t.efeitos ?? []).filter((e) => e.t !== 'cond');
      t.efeitos = cond.value ? [...resto, { t: 'cond', cond: cond.value as Condicao, turnos: 2, chance: Number(chance.value) < 100 ? Number(chance.value) : undefined }] : resto.length ? resto : undefined;
      atualizar();
    };
    cond.onchange = aplicarCond;
    chance.oninput = aplicarCond;
    const fam = selecionar(LISTA_FAMILIAS, (x) => x, t.anim?.familia ?? 'corte');
    const cam = selecionar(LISTA_CAMERAS, (x) => x, t.anim?.camera ?? 'lateral');
    const kanji = linhaTexto(t.anim?.kanji ?? '', '怨', 2);
    const aplicarAnim = () => { t.anim = { ...t.anim, familia: fam.value as FamiliaAnim, camera: cam.value as CameraAnim, kanji: kanji.value || undefined, cutin: kanji.value ? true : t.anim?.cutin }; atualizar(); };
    fam.onchange = aplicarAnim;
    cam.onchange = aplicarAnim;
    kanji.oninput = aplicarAnim;
    const desc = el('textarea');
    desc.rows = 2;
    desc.maxLength = 240;
    desc.value = t.desc;
    desc.placeholder = 'O gesto físico e o preço. "O cabelo sobe do chão molhado e aperta o tornozelo."';
    desc.oninput = () => { t.desc = desc.value; atualizar(); };
    const fechar = botao('Fechar');
    fechar.onclick = () => this.mudou(true);
    cx.append(
      campo('Nome', nome, undefined, 'largo'), campo('Tipo', tipo), campo('Elemento', elem), campo('Alvo', alvo), campo('Atributo', attr),
      campo('Poder', poder, el('small', 'vj-cr-faixa', `até ${lim.poderTec}`)), campo('Golpes', golpes), campo('Aura', aura, el('small', 'vj-cr-faixa', `até ${lim.custoAura}`)),
      campo('Condição', cond), campo('Chance %', chance), campo('Animação', fam), campo('Câmera', cam), campo('Kanji', kanji),
      campo('Descrição', desc, undefined, 'largo'), fechar,
    );
    return cx;
  }

  private salvar(): void {
    if (this.validar().length) return;
    const tecnicas = this.proprias.filter((t) => this.def.nos.includes(t.id));
    this.enviar({ t: 'mestre.inimigo.salvar', def: structuredClone(this.def), tecnicas: structuredClone(tecnicas) });
    this.editandoId = this.def.id;
    this.idManual = true;
    som('fx/ui-ok', 0.5);
    this.validar();
  }

  // ----- lado: sprites e pré-visualização -----
  private montarLado(): void {
    const l = this.lado;
    const pv = secao('Billboard', '絵');
    const giro = botao('Pausar giro');
    giro.onclick = () => { giro.textContent = this.previa.alternarGiro() ? 'Pausar giro' : 'Girar'; };
    this.previa.aoPose = (i) => {
      [...this.rotPoses.children].forEach((b, k) => classe(b as HTMLElement, 'on', k === i));
    };
    PREVIA.forEach((p, i) => {
      const b = botao(p.nome);
      b.onclick = () => this.previa.tocar(i);
      this.rotPoses.append(b);
    });
    const moldura = div('vj-cr-previa');
    moldura.append(this.previa.canvas, this.previa.rotulo);
    pv.corpo.append(moldura, this.rotPoses, giro);

    const sp = secao('Sprites por IA', '描');
    const arquivo = el('input');
    arquivo.type = 'file';
    arquivo.accept = 'image/png,image/webp';
    arquivo.onchange = () => {
      const f = arquivo.files?.[0];
      if (f) void this.enviarReferencia(f);
      arquivo.value = '';
    };
    const bArq = botao('Enviar referência (PNG/WebP)');
    bArq.onclick = () => arquivo.click();
    this.descVisual.rows = 4;
    this.descVisual.maxLength = 2000;
    this.descVisual.placeholder = 'Silhueta primeiro: cabelo, arma, capa. Ex.: "cabelo negro molhado até os joelhos cobrindo o rosto, quimono branco encharcado, unhas longas, pés descalços".';
    for (const p of this.provedores) {
      const o = el('option', '', p === 'falso' ? 'falso (placeholder, sem custo)' : p);
      o.value = p;
      this.selProvedor.append(o);
    }
    this.bGerar.onclick = () => this.gerar();
    const progresso = div('vj-cr-progresso');
    progresso.append(this.barra, this.etapa);
    sp.corpo.append(this.refs, bArq, arquivo, campo('Descrição visual', this.descVisual, undefined, 'largo'), campo('Provedor', this.selProvedor), this.bGerar, progresso);
    l.append(pv.cx, sp.cx);
  }

  private desenharRefs(): void {
    this.refs.replaceChildren();
    if (!this.referencias.length) this.refs.append(el('small', 'vj-ms-nota', 'Sem referência: a IA desenha só pela descrição.'));
    for (const r of this.referencias) {
      const f = div('vj-cr-ref');
      const img = el('img');
      img.src = r;
      img.alt = 'referência';
      const tirar = botao('×', 'perigo');
      tirar.onclick = () => { this.referencias = this.referencias.filter((x) => x !== r); this.desenharRefs(); };
      f.append(img, tirar);
      this.refs.append(f);
    }
  }

  private async enviarReferencia(f: File): Promise<void> {
    if (f.size > 8 * 1024 * 1024) return void texto(this.etapa, 'Grande demais: até 8 MB.');
    texto(this.etapa, 'Enviando a referência…');
    try {
      const r = await fetch(`${CAMINHO_UPLOAD}?nome=${encodeURIComponent(f.name)}`, { method: 'POST', body: f, headers: { 'x-chave-mestre': this.chave } });
      const j = (await r.json()) as { url?: string; erro?: string };
      if (!r.ok || !j.url) throw new Error(j.erro ?? `HTTP ${r.status}`);
      this.referencias.push(j.url);
      this.desenharRefs();
      texto(this.etapa, 'Referência guardada.');
    } catch (e) {
      texto(this.etapa, `Falhou: ${(e as Error).message}`);
    }
  }

  private gerar(): void {
    const d = this.def;
    if (!d.id || !d.nome) return void texto(this.etapa, 'Dê um nome antes de desenhar.');
    const descricao = this.descVisual.value.trim() || `${d.nome}. ${d.desc ?? ''}`.trim();
    if (descricao.length < 10) return void texto(this.etapa, 'Escreva a descrição visual (silhueta, roupa, arma).');
    this.progresso = { id: d.id, feito: 0, total: 1, etapa: 'pedindo à mesa' };
    this.desenharProgresso();
    this.enviar({
      t: 'mestre.sprite.gerar',
      pedido: { id: d.id, nome: d.nome, descricao, referencias: this.referencias, cor: d.visual.cor, altura: 1.7 * (d.visual.escala ?? 1), provedor: this.selProvedor.value as 'falso' },
    });
  }

  private aoProgresso(p: ProgressoSprite): void {
    if (p.id !== this.def.id) return;
    this.progresso = p;
    this.desenharProgresso();
    if (p.manifesto) {
      this.def.visual.manifesto = p.manifesto;
      void this.previa.mostrar(this.def, `${p.manifesto}?v=${Date.now()}`);
      this.validar();
    }
  }

  private desenharProgresso(): void {
    const p = this.progresso;
    const frac = p && p.total ? p.feito / p.total : 0;
    this.barra.style.setProperty('--frac', String(frac));
    classe(this.barra, 'erro', !!p?.erro && p.etapa === 'falhou');
    texto(this.etapa, !p ? '' : p.etapa === 'falhou' ? `Falhou: ${p.erro ?? ''}` : `${p.feito}/${p.total} · ${p.etapa}${p.erro ? ` · ${p.erro}` : ''}`);
    this.bGerar.disabled = !!p && p.etapa !== 'pronto' && p.etapa !== 'falhou';
  }
}

let criador: Criador | null = null;
let chamadas = 0;

/** Ponto de montagem da aba Bestiário. O painel desenha a aba duas vezes por quadro (mesa dedicada e gaveta):
 *  o editor (um só, com o estado do formulário) vai para a do modo visível; a outra recebe um aviso. */
export function montarCriador(alvo: HTMLElement, d: DadosMestre): void {
  criador ??= new Criador();
  const ordem = chamadas++;
  queueMicrotask(() => (chamadas = 0));
  const desteModo = modoMestre() === 'mesa' ? ordem === 0 : ordem === 1;
  if (desteModo) criador.montar(alvo, d);
  else alvo.replaceChildren(el('small', 'vj-ms-nota', 'O criador está aberto no outro modo do painel.'));
}

/** Chamado pelo app quando entra como mestre: recebe a rede (bestiario, sprite.progresso) e a chave (upload). */
export function ligarCriador(rede: RedeCriador, chaveMestre: string): void {
  criador ??= new Criador();
  criador.ligar(rede, chaveMestre);
  registrarMontadorCriador(montarCriador);
}

