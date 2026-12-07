// Base do motor: registro de técnicas, estado estendido, mods agregados, derivados e fila CTB.
// Tudo puro; nada aqui sorteia nem emite eventos.
import type {
  AnimSpec, Atributo, CategoriaArma, Combatente, Condicao, DefInimigo, Efeito, Elemento, EstadoBatalha, Ficha, Mods, NoGrafo,
  Restricao, Vinculo,
} from '../shared/tipos';
import { grafo } from '../grafo';
import { BESTIARIO, INVOCACOES, TECNICAS_INIMIGAS } from './bestiario';
import { COND, N } from './numeros';

// ---------- estado estendido ----------
// Fica no campo oficial `x` de Combatente/EstadoBatalha (JSON puro, viaja junto com o estado).
export type ExtraCombatente = {
  /** máximos sem mods nem Doença */
  hpBase: number; auraBase: number; sanBase: number;
  /** XP que rende ao cair (inimigos) */
  xp: number;
  /** Vínculos da ficha (para técnicas em dupla) */
  vinculos: Vinculo[];
  /** id do DefInimigo de origem */
  def?: string;
  defendendo?: boolean;
  carga?: { no: string; alvos: string[]; turnos: number };
  ecos?: { no: string; alvo: string; pct: number }[];
  guardando?: { alvos: string[]; turnos: number };
  /** já ganhou um turno extra nesta sequência */
  extraUsado?: boolean;
  /** gatilho hpBaixo já disparou (rearma ao sair da faixa) */
  hpBaixo?: boolean;
  /** gatilho golpeFatal já salvou nesta luta */
  fatalUsado?: boolean;
  /** voto alvoJurado: primeiro inimigo atacado depois do voto (trava a mira até ele cair) */
  alvoJurado?: string;
  /** falas do DefInimigo de origem (entrada/ápice/queda) */
  falas?: DefInimigo['falas'];
  /** id de quem o invocou (invocações somem quando o invocador cai) */
  invocador?: string;
  /** forma ativada neste turno (não desconta duração ainda) */
  formaNova?: boolean;
  /** invocação: turnos do invocador restantes (ver `invocar`) */
  invocaTurnos?: number;
  /** invocação criada neste turno (não desconta duração ainda) */
  invocaNova?: boolean;
};
export type ExtraEstado = { agiram: string[]; seqInv: number; dominioNovo?: boolean };

export function xc(c: Combatente): ExtraCombatente {
  return (c.x ??= { hpBase: c.hpMax, auraBase: c.auraMax, sanBase: c.sanMax, xp: 0, vinculos: [] }) as ExtraCombatente;
}
export function xe(e: EstadoBatalha): ExtraEstado {
  return (e.x ??= { agiram: [], seqInv: 0 }) as ExtraEstado;
}

// ---------- registro de técnicas ----------
const EXTRAS = new Map<string, NoGrafo>();
/** Registra técnicas avulsas (testes, simulação, kit de teste). Têm prioridade menor que o grafo e o bestiário. */
export function registrarTecnicas(nos: NoGrafo[]): void {
  for (const no of nos) EXTRAS.set(no.id, no);
}
export function limparTecnicas(): void {
  EXTRAS.clear();
}
// Bestiário da campanha (criador do mestre): cada chamada substitui o conjunto anterior por inteiro (idempotente).
// Os valores chegam finais (sem AJUSTE_PATENTE); a validação de limites é de shared/bestiario.ts, feita antes de chegar aqui.
const CAMPANHA_DEFS = new Map<string, DefInimigo>();
const CAMPANHA_TEC = new Map<string, NoGrafo>();
/** Inimigos e técnicas próprias da campanha: somam-se ao bestiário fixo; mesmo id de inimigo substitui o fixo. */
export function registrarInimigos(defs: DefInimigo[], tecnicas: NoGrafo[] = []): void {
  CAMPANHA_DEFS.clear();
  CAMPANHA_TEC.clear();
  for (const t of tecnicas) CAMPANHA_TEC.set(t.id, t);
  for (const d of defs) CAMPANHA_DEFS.set(d.id, d);
}
/** Lista final de inimigos: fixos (na ordem) com os substituídos trocados, e os novos da campanha no fim. */
export function listaInimigos(fixos: DefInimigo[]): DefInimigo[] {
  if (!CAMPANHA_DEFS.size) return fixos;
  const ids = new Set(fixos.map((d) => d.id));
  return [...fixos.map((d) => CAMPANHA_DEFS.get(d.id) ?? d), ...[...CAMPANHA_DEFS.values()].filter((d) => !ids.has(d.id))];
}
export function tecnica(id: string): NoGrafo | undefined {
  return grafo.porId[id] ?? CAMPANHA_TEC.get(id) ?? TECNICAS_INIMIGAS[id] ?? EXTRAS.get(id);
}
export function inimigo(id: string): DefInimigo | undefined {
  return CAMPANHA_DEFS.get(id) ?? BESTIARIO[id] ?? INVOCACOES[id];
}
export function tecnicaOuErro(id: string): NoGrafo {
  const no = tecnica(id);
  if (!no) throw new Error(`técnica inexistente: '${id}'`);
  return no;
}

/** Técnica como o combatente a usa: aplica as maestrias (`passiva.amplia`) que ele conhece. */
export function tecnicaDe(c: Combatente, id: string): NoGrafo {
  const base = tecnicaOuErro(id);
  let no = base;
  for (const pid of c.nos) {
    const amp = tecnica(pid)?.passiva?.amplia;
    if (!amp || amp.no !== id) continue;
    if (no === base) no = { ...base, custo: base.custo ? { ...base.custo } : undefined, efeitos: [...(base.efeitos ?? [])] };
    if (amp.poder) no.poder = (no.poder ?? 0) + amp.poder;
    if (amp.golpes) no.golpes = Math.max(1, (no.golpes ?? 1) + amp.golpes);
    if (amp.aura) no.custo = { ...(no.custo ?? {}), aura: Math.max(0, (no.custo?.aura ?? 0) + amp.aura) };
    if (amp.efeitos) no.efeitos = [...(no.efeitos ?? []), ...amp.efeitos];
  }
  return no;
}

// ---------- ataque básico ----------
export const ATTR_ARMA: Record<CategoriaArma, Atributo> = {
  corte: 'FOR', impacto: 'FOR', desarmado: 'FOR', perfuracao: 'DES', distancia: 'DES',
};
export const ANIM_ARMA: Record<CategoriaArma, AnimSpec['familia']> = {
  corte: 'corte', impacto: 'soco', desarmado: 'soco', perfuracao: 'investida', distancia: 'tiro',
};
export const ID_ATACAR = '__atacar';
/** O ataque básico como um nó sintético (não está em registro nenhum). */
export function noAtacar(c: Combatente): NoGrafo {
  return {
    id: ID_ATACAR, nome: 'Atacar', setor: 'marcial', ramo: 'Básico', tipo: 'ataque', desc: '', grau: 1, xp: 0, rel: 'raiz', requer: [],
    elemento: 'fis', attr: ATTR_ARMA[c.arma.cat], alvo: 'inimigo', poder: N.ATAQUE_PODER + c.arma.poder, golpes: 1, ct: N.CT_PADRAO,
    anim: { familia: ANIM_ARMA[c.arma.cat], camera: 'ombro' },
  };
}
export function animPadrao(no: NoGrafo): AnimSpec {
  if (no.anim) return no.anim;
  switch (no.tipo) {
    case 'ataque':
      if (no.alvo === 'inimigos') return { familia: 'area', camera: 'aerea' };
      return { familia: no.attr === 'FOR' ? 'soco' : no.elemento === 'fis' ? 'corte' : 'projetil', camera: 'ombro' };
    case 'mental': return { familia: 'onda', camera: 'aproximacao' };
    case 'cura': return { familia: 'cura', camera: 'orbita' };
    case 'forma': return { familia: 'forma', camera: 'orbita' };
    case 'dominio': return { familia: 'dominio', camera: 'aerea', cutscene: true };
    default: return { familia: 'buff', camera: 'lateral' };
  }
}

// ---------- condições ----------
export function temCond(c: Combatente, cond: Condicao): boolean {
  return c.conds.some((k) => k.cond === cond);
}
export function estagiosDoenca(c: Combatente): number {
  const d = c.conds.find((k) => k.cond === 'doenca');
  return d ? Math.floor((d.n ?? 0) / N.DOENCA_POR_ESTAGIO) : 0;
}
export function ehBonus(cond: Condicao): boolean {
  return COND[cond].bonus === true;
}
/** não pode agir neste turno por condição fixa (paralisia é sorteada à parte) */
export function incapaz(c: Combatente): Condicao | 'quebrado' | null {
  if (c.quebrado > 0) return 'quebrado';
  for (const k of c.conds) if (COND[k.cond].perdeVez) return k.cond;
  return null;
}

// ---------- mods agregados ----------
/** Contexto para filtrar `passiva.escopo`. */
export interface CtxMods {
  /** técnica em uso (ataque) ou sofrida (defesa) */
  no?: NoGrafo;
  /** elemento em jogo quando difere do nó (infusões futuras) */
  elemento?: Elemento;
}

const CHAVES_NUM = ['atk', 'def', 'agi', 'acerto', 'crit', 'danoAura', 'cura', 'quebra', 'limiteGanho', 'hpMax', 'auraMax', 'sanMax'] as const;
export type ModsCheios = Required<Omit<Mods, 'attrs'>> & { attrs: Record<Atributo, number> };

function vazio(): ModsCheios {
  return {
    atk: 0, def: 0, agi: 0, acerto: 0, crit: 0, danoAura: 0, cura: 0, quebra: 0, limiteGanho: 0, hpMax: 0, auraMax: 0, sanMax: 0,
    attrs: { FOR: 0, CON: 0, DES: 0, AGI: 0, INT: 0, SAB: 0, CAR: 0, SOR: 0 },
  };
}
function somar(t: ModsCheios, m: Mods | undefined): void {
  if (!m) return;
  for (const k of CHAVES_NUM) t[k] += m[k] ?? 0;
  if (m.attrs) for (const a of Object.keys(m.attrs) as Atributo[]) t.attrs[a] += m.attrs[a] ?? 0;
}

/**
 * O escopo de uma passiva vale neste contexto?
 * - ausente: sempre · 'forma': transformado · 'forma:<id>': naquela forma · 'arma:<cat>': com arma da categoria
 * - um elemento/setor, 'ramo:<nome>', 'tipo:<tipo>', 'no:<id>': só quando a técnica em jogo casa (sem técnica em jogo, não vale)
 */
export function escopoVale(escopo: string | undefined, c: Combatente, ctx: CtxMods): boolean {
  if (!escopo) return true;
  if (escopo === 'forma') return !!c.forma;
  if (escopo.startsWith('forma:')) return c.forma?.no === escopo.slice(6);
  if (escopo.startsWith('arma:')) return c.arma.cat === escopo.slice(5);
  const no = ctx.no;
  if (!no) return false;
  if (escopo.startsWith('ramo:')) return no.ramo === escopo.slice(5);
  if (escopo.startsWith('tipo:')) return no.tipo === escopo.slice(5);
  if (escopo.startsWith('no:')) return no.id === escopo.slice(3);
  return (ctx.elemento ?? no.elemento) === escopo || no.setor === escopo || no.ramo === escopo;
}

/** Soma os mods de passivas (com escopo), forma ativa e Domínio em campo. Condições entram à parte (multiplicadores). */
export function modsDe(e: EstadoBatalha | null, c: Combatente, ctx: CtxMods = {}): ModsCheios {
  const t = vazio();
  for (const id of c.nos) {
    const p = tecnica(id)?.passiva;
    if (p?.mods && escopoVale(p.escopo, c, ctx)) somar(t, p.mods);
  }
  if (c.forma) somar(t, tecnica(c.forma.no)?.forma?.mods);
  if (e?.dominio) {
    const d = tecnica(e.dominio.no)?.dominio;
    const dono = e.combatentes.find((k) => k.id === e.dominio!.dono);
    if (d && dono) somar(t, dono.lado === c.lado ? d.aliados : d.inimigos);
  }
  // votos jurados: bônus até o fim da luta (hpAbaixo só vale abaixo do limiar)
  for (const vid of c.votos ?? []) {
    const v = tecnica(vid)?.voto;
    if (!v) continue;
    if (v.restricao.t === 'hpAbaixo' && (c.hp / c.hpMax) * 100 >= v.restricao.pct) continue;
    somar(t, v.mods);
  }
  return t;
}

/** Restrições ativas dos Votos jurados por `c`. */
export function restricoesDe(c: Combatente): Restricao[] {
  const rs: Restricao[] = [];
  for (const vid of c.votos ?? []) {
    const r = tecnica(vid)?.voto?.restricao;
    if (r) rs.push(r);
  }
  return rs;
}

export function attrDe(e: EstadoBatalha | null, c: Combatente, a: Atributo, ctx: CtxMods = {}): number {
  return Math.max(0, c.attrs[a] + modsDe(e, c, ctx).attrs[a]);
}

export function velocidade(e: EstadoBatalha | null, c: Combatente): number {
  const m = modsDe(e, c);
  let v = c.attrs.AGI + m.attrs.AGI + m.agi;
  for (const k of c.conds) v *= COND[k.cond].vel ?? 1;
  return Math.max(N.VEL_MIN, v);
}
/** espera de um turno inteiro (ct 100) para este combatente */
export function turnoDe(e: EstadoBatalha | null, c: Combatente): number {
  return (N.CT_PADRAO * 100) / velocidade(e, c);
}
export function defesaDe(e: EstadoBatalha | null, c: Combatente, ctx: CtxMods = {}): number {
  const m = modsDe(e, c, ctx);
  return Math.max(0, (c.attrs.CON + m.attrs.CON) * N.DEF_POR_CON);
}
/** Multiplicador do dano recebido por `mods.def` (em %: def 20 = -20% de dano; negativo aumenta). */
export function reducaoDe(e: EstadoBatalha | null, c: Combatente, ctx: CtxMods = {}): number {
  return 1 - Math.max(-N.DEF_MOD_MAX, Math.min(N.DEF_MOD_MAX, modsDe(e, c, ctx).def)) / 100;
}

// ---------- derivados ----------
export function derivarAttrs(attrs: Record<Atributo, number>): { hpMax: number; auraMax: number; sanMax: number } {
  return {
    hpMax: Math.floor(N.HP_BASE + attrs.CON * N.HP_POR_CON),
    auraMax: Math.floor(N.AURA_BASE + (attrs.INT + attrs.SAB) / 4),
    sanMax: Math.floor(N.SAN_BASE + (attrs.SAB + attrs.CAR) / 4),
  };
}
/** Máximos da ficha fora de combate: base + passivas sem escopo. */
export function derivarFicha(f: Ficha): { hpMax: number; auraMax: number; sanMax: number } {
  const d = derivarAttrs(f.attrs);
  for (const id of f.nos) {
    const p = tecnica(id)?.passiva;
    if (!p?.mods || p.escopo) continue;
    const a = p.mods.attrs;
    if (a) {
      d.hpMax += Math.floor((a.CON ?? 0) * N.HP_POR_CON);
      d.auraMax += Math.floor(((a.INT ?? 0) + (a.SAB ?? 0)) / 4);
      d.sanMax += Math.floor(((a.SAB ?? 0) + (a.CAR ?? 0)) / 4);
    }
    d.hpMax += p.mods.hpMax ?? 0;
    d.auraMax += p.mods.auraMax ?? 0;
    d.sanMax += p.mods.sanMax ?? 0;
  }
  return { hpMax: Math.max(1, d.hpMax), auraMax: Math.max(0, d.auraMax), sanMax: Math.max(0, d.sanMax) };
}

/** Recalcula hpMax/auraMax/sanMax (mods + Doença) e prende os valores atuais ao teto. */
export function recalcular(e: EstadoBatalha | null, c: Combatente): void {
  const x = xc(c);
  const m = modsDe(e, c);
  const con = Math.floor(m.attrs.CON * N.HP_POR_CON);
  const hp = (x.hpBase + m.hpMax + con) * (1 - N.DOENCA_HP * estagiosDoenca(c));
  c.hpMax = Math.max(1, Math.round(hp));
  c.auraMax = Math.max(0, Math.round(x.auraBase + m.auraMax + (m.attrs.INT + m.attrs.SAB) / 4));
  c.sanMax = Math.max(0, Math.round(x.sanBase + m.sanMax + (m.attrs.SAB + m.attrs.CAR) / 4));
  if (c.hp > c.hpMax) c.hp = c.hpMax;
  if (c.aura > c.auraMax) c.aura = c.auraMax;
  if (c.san > c.sanMax) c.san = c.sanMax;
}

// ---------- consultas ----------
export function achar(e: EstadoBatalha, id: string): Combatente {
  const c = e.combatentes.find((k) => k.id === id);
  if (!c) throw new Error(`combatente inexistente: '${id}'`);
  return c;
}
export function vivos(e: EstadoBatalha, lado?: Combatente['lado']): Combatente[] {
  return e.combatentes.filter((c) => c.vivo && (!lado || c.lado === lado));
}
export function oposto(l: Combatente['lado']): Combatente['lado'] {
  return l === 'herois' ? 'inimigos' : 'herois';
}

// ---------- fila ----------
function menor(e: EstadoBatalha, cs: { c: Combatente; espera: number; i: number }[]): number {
  let m = -1;
  for (let k = 0; k < cs.length; k++) {
    if (m < 0) { m = k; continue; }
    const a = cs[k], b = cs[m];
    if (a.espera < b.espera - 1e-9) m = k;
    else if (Math.abs(a.espera - b.espera) <= 1e-9) {
      const va = velocidade(e, a.c), vb = velocidade(e, b.c);
      if (va > vb || (va === vb && a.i < b.i)) m = k;
    }
  }
  return m;
}
/** Próximo a agir (menor espera; empate: mais veloz, depois ordem de entrada). */
export function proximo(e: EstadoBatalha): Combatente | null {
  const cs = e.combatentes.map((c, i) => ({ c, espera: c.espera, i })).filter((k) => k.c.vivo);
  const m = menor(e, cs);
  return m < 0 ? null : cs[m].c;
}
/** Previsão dos próximos `n` turnos, supondo ações de ct 100. O primeiro é quem age agora. */
export function previsaoFila(e: EstadoBatalha, n: number): string[] {
  const cs = e.combatentes.map((c, i) => ({ c, espera: c.espera, i })).filter((k) => k.c.vivo);
  const ordem: string[] = [];
  if (!cs.length || e.fim) return ordem;
  const atual = cs.find((k) => k.c.id === e.daVez);
  if (atual) {
    ordem.push(atual.c.id);
    atual.espera = Math.max(atual.espera, 0) + turnoDe(e, atual.c);
  }
  while (ordem.length < n) {
    const m = menor(e, cs);
    ordem.push(cs[m].c.id);
    cs[m].espera += turnoDe(e, cs[m].c);
  }
  return ordem.slice(0, n);
}

// ---------- formas: evolução ----------
/** Descendentes de uma forma por cadeias de `rel: 'evolucao'` (`naForma` aceita a forma ou uma evolução dela). */
export function evolucoesDeForma(id: string): Set<string> {
  const todas = [...grafo.nos, ...CAMPANHA_TEC.values(), ...Object.values(TECNICAS_INIMIGAS), ...EXTRAS.values()];
  const desc = new Set<string>();
  const fila = [id];
  while (fila.length) {
    const atual = fila.pop()!;
    for (const n of todas) {
      if (n.rel !== 'evolucao' || desc.has(n.id)) continue;
      if (n.requer.includes(atual) || (n.requerUm ?? []).includes(atual)) {
        desc.add(n.id);
        fila.push(n.id);
      }
    }
  }
  return desc;
}

// ---------- efeitos: alvo padrão ----------
/** Efeitos que, sem `em`, recaem sobre o usuário quando a técnica mira inimigos. */
export function efeitoProprio(f: Efeito): boolean {
  switch (f.t) {
    case 'ganhar': case 'escudo': case 'purificar': case 'acelerar': return true;
    case 'acumular': return true; // Doença acumula no usuário
    case 'cond': return ehBonus(f.cond);
    default: return false;
  }
}
