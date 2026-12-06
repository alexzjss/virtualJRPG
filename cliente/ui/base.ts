// Base da UI: criação de elementos, nomes legíveis do domínio, cores e o despachante de teclado.
import type { AlvoNo, Atributo, Condicao, Elemento, Ficha, NoGrafo, Recurso, Relacao, Setor, TipoNo } from '../../shared/tipos';
import { CORES_ELEMENTO } from '../nucleo/cel';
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
export function criarRetrato(nome: string, cor: string, url?: string): HTMLDivElement {
  const r = div('vj-retrato');
  r.style.setProperty('--cor', cor || '#c9a56a');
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

export function corElemento(e: string): string {
  return (CORES_ELEMENTO as Record<string, string>)[e] ?? '#e8e2d0';
}
export function corSetor(s: Setor): string {
  return s === 'marcial' ? CORES_ELEMENTO.fis : CORES_ELEMENTO[s];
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
  ataque: 'Ataque', mental: 'Mental', cura: 'Cura', suporte: 'Suporte', forma: 'Forma', passiva: 'Passiva', dominio: 'Domínio',
};
export const NOME_REL: Record<Relacao, string> = {
  raiz: 'Raiz', evolucao: 'Evolução', derivada: 'Derivada', infusao: 'Infusão', fusao: 'Fusão', dupla: 'Dupla', maestria: 'Maestria',
};
export const NOME_ALVO: Record<AlvoNo, string> = {
  inimigo: 'um inimigo', inimigos: 'todos os inimigos', aliado: 'um aliado', aliados: 'todos os aliados', self: 'si mesmo', campo: 'o campo',
};
export const ICONE_ALVO: Record<AlvoNo, string> = {
  inimigo: '◆', inimigos: '◆◆◆', aliado: '✚', aliados: '✚✚✚', self: '●', campo: '▣',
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
