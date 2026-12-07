// Base da UI: criação de elementos, nomes legíveis do domínio, cores, som e o despachante de teclado.
import type { AlvoNo, Atributo, Condicao, Elemento, Ficha, NoGrafo, Recurso, Relacao, Setor, TipoNo, Vinculo } from '../../shared/tipos';
import { CORES_ELEMENTO } from '../nucleo/cel';
import { tocarSom } from '../nucleo/som';
import { grafo as grafoReal } from '../../grafo';
import { motor } from '../../regras';

// ---------- DOM ----------
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe = '', texto = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto) e.textContent = texto;
  return e;
}
export const div = (classe = '', texto = ''): HTMLDivElement => el('div', classe, texto);

/** troca o texto só se mudou (evita invalidar o layout à toa) */
export function texto(e: HTMLElement, t: string): void {
  if (e.textContent !== t) e.textContent = t;
}
export function classe(e: HTMLElement, nome: string, ligada: boolean): void {
  if (e.classList.contains(nome) !== ligada) e.classList.toggle(nome, ligada);
}
export const limitar = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/** converte coordenada de tela (viewport) para coordenada dentro da raiz da UI */
export function paraRaiz(raiz: HTMLElement, x: number, y: number): { x: number; y: number } {
  const r = raiz.getBoundingClientRect();
  return { x: x - r.left, y: y - r.top };
}

/** retrato do personagem: imagem (se houver) com queda para a inicial na cor-tema */
export function criarRetrato(nome: string, cor: string, url?: string, forma: 'losango' | 'faixa' = 'losango'): HTMLDivElement {
  const r = div(`vj-retrato ${forma}`);
  r.style.setProperty('--cor', cor || '#c8a45a');
  r.append(el('span', 'vj-inicial', (nome.trim()[0] ?? '?').toUpperCase()));
  if (url) {
    const img = el('img');
    img.alt = '';
    img.draggable = false;
    img.onerror = () => img.remove();
    img.src = url;
    r.append(img);
  }
  return r;
}

// ---------- nomes do domínio ----------
export const NOME_ELEMENTO: Record<Elemento, string> = {
  fis: 'Físico', aura: 'Aura', oculto: 'Oculto', frio: 'Frio',
  kagutsuchi: 'Kagutsuchi', susanoo: 'Susanoo', atlas: 'Atlas', indra: 'Indra', fuhaku: 'Fuhaku',
  amaterasu: 'Amaterasu', tsukuyomi: 'Tsukuyomi', shukketsu: 'Shukketsu', hiruko: 'Hiruko',
};
export const KANJI_ELEMENTO: Record<Elemento, string> = {
  fis: '力', aura: '氣', oculto: '呪', frio: '氷',
  kagutsuchi: '火', susanoo: '嵐', atlas: '地', indra: '雷', fuhaku: '風',
  amaterasu: '光', tsukuyomi: '月', shukketsu: '血', hiruko: '蛭',
};
export const NOME_SETOR: Record<Setor, string> = {
  marcial: 'Marcial', aura: 'Aura', oculto: 'Oculto',
  kagutsuchi: 'Kagutsuchi', susanoo: 'Susanoo', atlas: 'Atlas', indra: 'Indra', fuhaku: 'Fuhaku',
  amaterasu: 'Amaterasu', tsukuyomi: 'Tsukuyomi', shukketsu: 'Shukketsu', hiruko: 'Hiruko',
};
export const KANJI_SETOR: Record<Setor, string> = {
  marcial: '武', aura: '氣', oculto: '呪',
  kagutsuchi: '火', susanoo: '嵐', atlas: '地', indra: '雷', fuhaku: '風',
  amaterasu: '光', tsukuyomi: '月', shukketsu: '血', hiruko: '蛭',
};
export const SETORES_ABERTOS: Setor[] = ['marcial', 'aura', 'oculto'];

/** mistura duas cores #rrggbb (k = peso da segunda) */
export function misturar(a: string, b: string, k: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const h = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  const m = (i: number) => Math.round(h(a, i) * (1 - k) + h(b, i) * k).toString(16).padStart(2, '0');
  return `#${m(0)}${m(1)}${m(2)}`;
}
const coresUi = new Map<string, string>();
/** cor do elemento na UI: a do jogo, ~15% dessaturada (sempre sobre tinta) */
export function corElemento(e: string): string {
  let c = coresUi.get(e);
  if (!c) {
    c = misturar((CORES_ELEMENTO as Record<string, string>)[e] ?? '#e9e2d0', '#9a9488', 0.18);
    coresUi.set(e, c);
  }
  return c;
}
export function corSetor(s: Setor): string {
  return corElemento(s === 'marcial' ? 'fis' : s);
}

// ---------- peças pequenas ----------
/** tecla de atalho num losango (a letra fica de pé) */
export function criarTecla(letra: string, classeExtra = ''): HTMLSpanElement {
  const t = el('span', `vj-tecla ${classeExtra}`.trim());
  t.append(el('b', '', letra));
  return t;
}
/** divisor fino com losango no meio */
export function criarDivisor(): HTMLDivElement {
  const d = div('vj-divisor');
  d.append(el('i'));
  return d;
}
const ORDINAIS = ['', 'Primeira', 'Segunda', 'Terceira', 'Quarta', 'Quinta', 'Sexta', 'Sétima', 'Oitava', 'Nona', 'Décima', 'Décima Primeira', 'Décima Segunda'];
/** "Terceira Forma" */
export const nomeForma = (n: number): string => `${ORDINAIS[n] ?? `${n}ª`} Forma`;
const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const romano = (n: number): string => ROMANOS[n] ?? `${n}`;

// ---------- som ----------
type FuncaoSom = (nome: string, opts?: { volume?: number; laco?: boolean }) => void;
let funcaoSom: FuncaoSom = tocarSom;
/** troca a função de som da UI (padrão: `tocarSom` do núcleo) */
export function definirSom(f: FuncaoSom | null): void {
  funcaoSom = f ?? (() => {});
}
/** som de interface/QTE pelos nomes fixos da skill audio-jogo; nunca lança */
export function som(nome: string, volume?: number): void {
  try {
    funcaoSom(nome, volume === undefined ? undefined : { volume });
  } catch {
    /* sem som, segue o jogo */
  }
}

export const NOME_COND: Record<Condicao, string> = {
  queimadura: 'Queimadura', sangramento: 'Sangramento', veneno: 'Veneno',
  paralisia: 'Paralisia', atordoado: 'Atordoado', enraizado: 'Enraizado', congelado: 'Congelado', derrubado: 'Derrubado',
  medo: 'Medo', silencio: 'Silêncio', cego: 'Cego', sono: 'Sono',
  molhado: 'Molhado', maldicao: 'Maldição', marcado: 'Marcado', exposto: 'Exposto', fraco: 'Fraco', lento: 'Lento',
  exausto: 'Exausto', aflicao: 'Aflição',
  atkUp: 'Ataque+', defUp: 'Defesa+', agiUp: 'Agilidade+', foco: 'Foco', evasao: 'Evasão', furtivo: 'Furtivo',
  regen: 'Regeneração', provocar: 'Provocar', refletir: 'Refletir',
  doenca: 'Doença',
};
/** sigla curta para o selo pequeno do HUD */
export const SIGLA_COND: Record<Condicao, string> = {
  queimadura: 'QUE', sangramento: 'SAN', veneno: 'VEN',
  paralisia: 'PAR', atordoado: 'ATD', enraizado: 'ENR', congelado: 'CON', derrubado: 'DER',
  medo: 'MED', silencio: 'SIL', cego: 'CEG', sono: 'SON',
  molhado: 'MOL', maldicao: 'MAL', marcado: 'MRC', exposto: 'EXP', fraco: 'FRA', lento: 'LEN',
  exausto: 'EXA', aflicao: 'AFL',
  atkUp: 'ATK', defUp: 'DEF', agiUp: 'AGI', foco: 'FOC', evasao: 'EVA', furtivo: 'FUR',
  regen: 'REG', provocar: 'PRV', refletir: 'REF',
  doenca: 'DOE',
};
const CONDS_BONUS = new Set<Condicao>(['atkUp', 'defUp', 'agiUp', 'foco', 'evasao', 'furtivo', 'regen', 'provocar', 'refletir']);
export const condBonus = (c: Condicao): boolean => CONDS_BONUS.has(c);

export const NOME_TIPO: Record<TipoNo, string> = {
  ataque: 'Ataque', mental: 'Mental', cura: 'Cura', suporte: 'Suporte', forma: 'Forma', passiva: 'Passiva', dominio: 'Domínio', voto: 'Voto',
};
export const NOME_REL: Record<Relacao, string> = {
  raiz: 'Raiz', evolucao: 'Evolução', derivada: 'Derivada', infusao: 'Infusão', fusao: 'Fusão', dupla: 'Dupla', tripla: 'Tripla', maestria: 'Maestria',
};
export const NOME_ALVO: Record<AlvoNo, string> = {
  inimigo: 'um inimigo', inimigos: 'todos os inimigos', aliado: 'um aliado', aliados: 'todos os aliados', self: 'si mesmo', campo: 'o campo',
};
export const ICONE_ALVO: Record<AlvoNo, string> = {
  inimigo: '◆', inimigos: '◆◆◆', aliado: '◇', aliados: '◇◇◇', self: '●', campo: '▣',
};
export const NOME_ATRIBUTO: Record<Atributo, string> = {
  FOR: 'Força', CON: 'Constituição', DES: 'Destreza', AGI: 'Agilidade', INT: 'Inteligência', SAB: 'Sabedoria', CAR: 'Carisma', SOR: 'Sorte',
};
export const NOME_RECURSO: Record<Recurso, string> = { hp: 'HP', aura: 'Aura', san: 'Sanidade', limite: 'Limite' };

// ---------- consulta de técnicas ----------
const extras: Record<string, NoGrafo> = {};
/** registra técnicas que não estão no grafo (bestiário, demos) para o cartão do leque e o HUD */
export function registrarTecnicas(nos: NoGrafo[]): void {
  for (const n of nos) extras[n.id] = n;
  trancas.clear();
  porNome = null;
}
let porNome: Map<string, NoGrafo> | null = null;
/** nó pelo nome mostrado (a faixa da técnica só recebe o nome) */
export function tecnicaPorNome(nome: string): NoGrafo | undefined {
  if (!porNome) {
    porNome = new Map();
    for (const n of [...grafoReal.nos, ...Object.values(extras)]) if (!porNome.has(n.nome)) porNome.set(n.nome, n);
  }
  return porNome.get(nome);
}
/** nó por id: grafo real, técnicas registradas ou bestiário do motor. Tolera ausência. */
export function consultarTecnica(id: string | undefined): NoGrafo | undefined {
  if (!id) return undefined;
  const no = grafoReal.porId[id] ?? extras[id];
  if (no) return no;
  try {
    return motor.tecnica(id);
  } catch {
    return undefined;
  }
}

const trancas = new Map<string, Vinculo | null>();
/** Vínculo cuja liberação o nó exige: o próprio `requerLiberacao` ou o herdado dos pais (`requer`) */
export function liberacaoExigida(id: string | undefined, visto = new Set<string>()): Vinculo | undefined {
  if (!id || visto.has(id)) return undefined;
  const pronto = trancas.get(id);
  if (pronto !== undefined) return pronto ?? undefined;
  visto.add(id);
  const no = consultarTecnica(id);
  let v: Vinculo | undefined = no?.requerLiberacao;
  if (no && !v) {
    for (const p of no.requer) {
      v = liberacaoExigida(p, visto);
      if (v) break;
    }
  }
  trancas.set(id, v ?? null);
  return v;
}
/** a ficha tem acesso ao elemento? (Vínculo próprio ou liberação do mestre) */
export function temLiberacao(f: Pick<Ficha, 'vinculos' | 'liberados'>, v: Vinculo): boolean {
  return f.vinculos.includes(v) || !!f.liberados?.includes(v);
}

/** máximos derivados da ficha; se o motor falhar usa as fórmulas do design */
export function derivarFicha(f: Ficha): { hpMax: number; auraMax: number; sanMax: number } {
  try {
    return motor.derivar(f);
  } catch {
    return {
      hpMax: Math.floor(30 + f.attrs.CON * 1.5),
      auraMax: Math.floor(10 + (f.attrs.INT + f.attrs.SAB) / 4),
      sanMax: Math.floor(10 + (f.attrs.SAB + f.attrs.CAR) / 4),
    };
  }
}

// ---------- teclado ----------
/** devolve true se consumiu a tecla (a UI segura o evento e a cena não o vê) */
export type TratadorTecla = (e: KeyboardEvent) => boolean;
export interface Teclado {
  /** maior prioridade é consultado primeiro; devolve a função que remove o tratador */
  registrar(prioridade: number, f: TratadorTecla): () => void;
  /** ouvinte de "confirmar" por clique em qualquer lugar (não bloqueia o clique) */
  aoClicar(f: (e: PointerEvent) => void): () => void;
  descartar(): void;
}

function emCampo(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  return alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable;
}

export function criarTeclado(raiz: HTMLElement): Teclado {
  const lista: { p: number; f: TratadorTecla }[] = [];
  const cliques = new Set<(e: PointerEvent) => void>();

  const aoTecla = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (emCampo(e.target) && raiz.contains(e.target as Node)) {
      // digitando num campo da UI: a cena não pode ver as letras (G abriria o grafo, V trocaria o estilo)
      e.stopPropagation();
      if (e.key !== 'Escape') return;
    }
    for (const t of [...lista]) {
      if (t.f(e)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }
  };
  const aoPonteiro = (e: PointerEvent) => {
    if (e.button !== 0) return;
    for (const f of [...cliques]) f(e);
  };
  window.addEventListener('keydown', aoTecla, true);
  window.addEventListener('pointerdown', aoPonteiro, true);

  return {
    registrar(p, f) {
      const item = { p, f };
      lista.push(item);
      lista.sort((a, b) => b.p - a.p);
      return () => {
        const i = lista.indexOf(item);
        if (i >= 0) lista.splice(i, 1);
      };
    },
    aoClicar(f) {
      cliques.add(f);
      return () => {
        cliques.delete(f);
      };
    },
    descartar() {
      window.removeEventListener('keydown', aoTecla, true);
      window.removeEventListener('pointerdown', aoPonteiro, true);
    },
  };
}

export const ehConfirmar = (e: KeyboardEvent): boolean => e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space';
export const ehCancelar = (e: KeyboardEvent): boolean => e.code === 'Escape' || e.code === 'Backspace';
export const ehCima = (e: KeyboardEvent): boolean => e.code === 'KeyW' || e.code === 'ArrowUp';
export const ehBaixo = (e: KeyboardEvent): boolean => e.code === 'KeyS' || e.code === 'ArrowDown';
export const ehEsquerda = (e: KeyboardEvent): boolean => e.code === 'KeyA' || e.code === 'ArrowLeft';
export const ehDireita = (e: KeyboardEvent): boolean => e.code === 'KeyD' || e.code === 'ArrowRight';
export const SUAVE = 'cubic-bezier(.2,.8,.2,1)';
export const semMovimento = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
