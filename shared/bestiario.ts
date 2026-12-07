// Bestiário da campanha (criador de inimigos/chefes do mestre): formato de arquivo, limites por patente, sugestão automática
// e validação. Usado pelo servidor (mestre.inimigo.salvar), pelo CLI (ferramentas/inimigos/criar.ts) e pelo editor no jogo.
// Os números são FINAIS (o que entra na batalha, sem AJUSTE_PATENTE) e cobrem as faixas do bestiário fixo de regras/
// com folga: o teste shared/bestiario.test.ts garante que todo inimigo fixo passa por aqui.
import type {
  AlvoNo, AnimSpec, Atributo, CameraAnim, CategoriaArma, Condicao, DefInimigo, DirecaoSprite, Efeito, Elemento, FamiliaAnim, FormaCorpo,
  NoGrafo, Patente, PedidoSprite, PoseSprite, Setor, TipoNo,
} from './tipos';
import { ATRIBUTOS, QUADROS_POSE, VINCULOS } from './tipos';

export const PATENTES: Patente[] = ['lacaio', 'comum', 'elite', 'chefe'];
export const ELEMENTOS: Elemento[] = ['fis', 'aura', 'oculto', 'frio', ...VINCULOS];
export const CATEGORIAS_ARMA: CategoriaArma[] = ['corte', 'impacto', 'perfuracao', 'distancia', 'desarmado'];
export const FORMAS: FormaCorpo[] = ['humanoide', 'besta', 'espectro', 'colosso'];
const ARMAS_VISUAIS = ['katana', 'revolver', 'manoplas', 'nenhuma', 'garras', 'cajado', 'clava', 'naginata'] as const;
const TRACOS = ['chifres', 'mascara', 'cauda', 'olhos', 'ossos', 'cabelo-longo', 'asas', 'presas', 'chamas'] as const;
/** tipos de técnica própria aceitos (passivas, formas, domínios e votos ficam para o grafo) */
export const TIPOS_TECNICA: TipoNo[] = ['ataque', 'mental', 'cura', 'suporte'];
export const ALVOS: AlvoNo[] = ['inimigo', 'inimigos', 'aliado', 'aliados', 'self'];
const FAMILIAS: Record<FamiliaAnim, true> = {
  corte: true, soco: true, chute: true, agarrao: true, investida: true, projetil: true, rajada: true, raio: true, onda: true,
  area: true, selo: true, buff: true, forma: true, cura: true, ritual: true, dominio: true, invocacao: true, tiro: true,
};
const CAMERAS: Record<CameraAnim, true> = { ombro: true, lateral: true, orbita: true, aproximacao: true, aerea: true, 'corte-seco': true, travelling: true };
const CONDICOES: Record<Condicao, true> = {
  queimadura: true, sangramento: true, veneno: true, paralisia: true, atordoado: true, enraizado: true, congelado: true, derrubado: true,
  medo: true, silencio: true, cego: true, sono: true, molhado: true, maldicao: true, marcado: true, exposto: true, fraco: true, lento: true,
  exausto: true, aflicao: true, atkUp: true, defUp: true, agiUp: true, foco: true, evasao: true, furtivo: true, regen: true, provocar: true,
  refletir: true, doenca: true,
};
export const LISTA_CONDICOES = Object.keys(CONDICOES) as Condicao[];
export const LISTA_FAMILIAS = Object.keys(FAMILIAS) as FamiliaAnim[];
export const LISTA_CAMERAS = Object.keys(CAMERAS) as CameraAnim[];
/** efeitos que uma técnica própria pode usar ('golpe' só existe em gatilho de passiva; 'invocar' exige invocação do motor) */
const EFEITOS_OK: Record<Exclude<Efeito['t'], 'golpe' | 'invocar'>, true> = {
  cond: true, acumular: true, empurrar: true, acelerar: true, selo: true, detonar: true, drenar: true, ganhar: true, perder: true,
  escudo: true, purificar: true, dissipar: true, reviver: true, perfurar: true, certeiro: true, executar: true, contra: true,
  ricochete: true, eco: true, furia: true, quebra: true, guardar: true, turnoExtra: true, uniao: true,
};

export interface Faixa { min: number; max: number }
export interface LimitesPatente {
  hp: Faixa; aura: Faixa; quebra: Faixa; xp: Faixa; arma: Faixa;
  /** cada atributo */
  attr: Faixa;
  /** soma dos 8 atributos */
  somaAttrs: Faixa;
  /** quantidade de técnicas */
  nos: Faixa;
  /** poder máximo de uma técnica própria (por golpe) */
  poderTec: number;
  /** custo de Aura máximo de uma técnica própria */
  custoAura: number;
  /** escala visual (1 = humano adulto) */
  escala: Faixa;
}
const f = (min: number, max: number): Faixa => ({ min, max });
/** Faixas FINAIS por patente. Bestiário fixo hoje (já ajustado): lacaio HP 16–22, comum 26–45, elite 90–123, chefe 168–203. */
export const LIMITES_PATENTE: Record<Patente, LimitesPatente> = {
  lacaio: { hp: f(8, 40), aura: f(0, 24), quebra: f(0, 24), xp: f(1, 4), arma: f(4, 24), attr: f(5, 60), somaAttrs: f(160, 300), nos: f(1, 3), poderTec: 40, custoAura: 8, escala: f(0.4, 1.4) },
  comum: { hp: f(18, 70), aura: f(0, 40), quebra: f(12, 44), xp: f(2, 8), arma: f(6, 32), attr: f(5, 70), somaAttrs: f(220, 400), nos: f(1, 4), poderTec: 60, custoAura: 10, escala: f(0.6, 1.8) },
  elite: { hp: f(60, 180), aura: f(16, 60), quebra: f(28, 70), xp: f(8, 20), arma: f(8, 28), attr: f(15, 75), somaAttrs: f(300, 460), nos: f(2, 5), poderTec: 64, custoAura: 12, escala: f(0.8, 2.4) },
  chefe: { hp: f(120, 320), aura: f(40, 90), quebra: f(50, 120), xp: f(25, 70), arma: f(10, 28), attr: f(25, 80), somaAttrs: f(360, 540), nos: f(3, 7), poderTec: 64, custoAura: 14, escala: f(1, 4) },
};

/** Elementos de corpo (força e resistência) e de mente (inteligência e sabedoria), para a sugestão de atributos. */
const CORPO: Elemento[] = ['fis', 'atlas', 'hiruko', 'shukketsu', 'kagutsuchi'];
const MEDIANA: Record<Patente, { hp: number; aura: number; quebra: number; xp: number; arma: number; attr: number; escala: number; cat: CategoriaArma }> = {
  lacaio: { hp: 19, aura: 11, quebra: 14, xp: 2, arma: 16, attr: 31, escala: 0.8, cat: 'perfuracao' },
  comum: { hp: 32, aura: 21, quebra: 25, xp: 5, arma: 22, attr: 39, escala: 1.1, cat: 'corte' },
  elite: { hp: 105, aura: 37, quebra: 47, xp: 12, arma: 16, attr: 47, escala: 1.3, cat: 'corte' },
  chefe: { hp: 186, aura: 63, quebra: 82, xp: 42, arma: 16, attr: 55, escala: 2, cat: 'corte' },
};

/** Valores sugeridos (medianas do bestiário fixo) para a patente; o elemento puxa o perfil para corpo ou mente. */
export function sugerirPorPatente(patente: Patente, elemento: Elemento = 'fis'): Pick<DefInimigo, 'attrs' | 'hpMax' | 'auraMax' | 'quebraMax' | 'xp'> & { armaPoder: number; escala: number; cat: CategoriaArma } {
  const m = MEDIANA[patente];
  const b = m.attr;
  const corpo = CORPO.includes(elemento);
  const d = (c: number, n: number) => Math.round(b + (corpo ? c : n));
  const attrs: Record<Atributo, number> = {
    FOR: d(12, -10), CON: d(8, -6), DES: d(2, 2), AGI: d(4, 6), INT: d(-12, 14), SAB: d(-6, 8), CAR: d(-14, -6), SOR: d(6, -8),
  };
  return { attrs, hpMax: m.hp, auraMax: corpo ? Math.round(m.aura * 0.8) : Math.round(m.aura * 1.2), quebraMax: m.quebra, xp: m.xp, armaPoder: m.arma, escala: m.escala, cat: m.cat };
}

// ---------- formato de arquivo (CLI e editor) ----------
/** Pedido de sprites dentro do arquivo do inimigo: id, nome, cor e altura vêm da def. */
export type SpritesArquivo = Omit<PedidoSprite, 'id' | 'nome' | 'cor' | 'altura'>;
/** Um JSON por inimigo (ferramentas/inimigos/<id>.json). O mesmo par { def, tecnicas } da mensagem 'mestre.inimigo.salvar'. */
export interface ArquivoInimigo {
  versao: 1;
  def: DefInimigo;
  /** técnicas próprias (ids que não existem no grafo nem no bestiário fixo) */
  tecnicas?: NoGrafo[];
  /** opcional: como gerar os sprites (o CLI gera e grava `def.visual.manifesto`) */
  sprites?: SpritesArquivo;
}
/** Bestiário da campanha gravado em <VJ_DADOS>/v2/bestiario.json. */
export interface DadosBestiario { versao: 1; defs: DefInimigo[]; tecnicas: NoGrafo[] }

export interface ContextoValidacao {
  /** id existe no grafo ou entre as técnicas do bestiário fixo */
  tecnicaFixa(id: string): boolean;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX = /^#[0-9a-f]{6}$/i;
const ehObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const txt = (v: unknown, max: number, min = 1): v is string => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const fora = (v: number, fx: Faixa) => v < fx.min || v > fx.max;
const faixa = (fx: Faixa) => `${fx.min} a ${fx.max}`;

/** Preenche os campos de grafo que uma técnica própria não usa (como `tec()` de regras/bestiario.ts). */
export function normalizarTecnica(t: Partial<NoGrafo> & Pick<NoGrafo, 'id' | 'nome' | 'tipo' | 'desc' | 'elemento'>): NoGrafo {
  const setor: Setor = t.elemento === 'fis' ? 'marcial' : t.elemento === 'frio' ? 'aura' : (t.elemento as Setor);
  return { setor, ramo: 'Bestiário', grau: 1, xp: 0, rel: 'raiz', requer: [], ...t } as NoGrafo;
}

function validarEfeito(e: unknown, onde: string, erros: string[]): void {
  if (!ehObj(e) || typeof e.t !== 'string') return void erros.push(`${onde}: efeito sem 't'`);
  if (!(e.t in EFEITOS_OK)) return void erros.push(`${onde}: efeito '${String(e.t)}' não permitido em técnica própria`);
  if ((e.t === 'cond' || e.t === 'contra') && !(String(e.cond) in CONDICOES)) erros.push(`${onde}.cond: condição desconhecida '${String(e.cond)}'`);
  if (e.t === 'cond' && (!num(e.turnos) || e.turnos < 1 || e.turnos > 5)) erros.push(`${onde}.turnos: 1 a 5`);
  if (e.chance !== undefined && (!num(e.chance) || e.chance < 1 || e.chance > 100)) erros.push(`${onde}.chance: 1 a 100`);
  for (const k of ['pct', 'v', 'poder', 'n', 'mult', 'hpPct']) {
    if (e[k] !== undefined && (!num(e[k]) || (e[k] as number) < 0 || (e[k] as number) > 200)) erros.push(`${onde}.${k}: número de 0 a 200`);
  }
}

/** Erros de uma técnica própria (vazio = válida). `patente` dá o teto de poder e custo. */
export function validarTecnica(t: unknown, patente: Patente, ctx?: ContextoValidacao): string[] {
  const erros: string[] = [];
  if (!ehObj(t)) return ['técnica: esperado um objeto'];
  const id = String(t.id ?? '?');
  const onde = `técnica '${id}'`;
  const lim = LIMITES_PATENTE[patente];
  if (typeof t.id !== 'string' || !SLUG.test(t.id) || t.id.length > 60) erros.push(`${onde}.id: minúsculas, números e hífen (até 60)`);
  else if (ctx?.tecnicaFixa(t.id)) erros.push(`${onde}.id: já existe no grafo ou no bestiário fixo; escolha outro (ex.: '<inimigo>-<golpe>')`);
  if (!txt(t.nome, 40)) erros.push(`${onde}.nome: 1 a 40 caracteres`);
  if (!txt(t.desc, 240, 8)) erros.push(`${onde}.desc: 1 a 2 frases (8 a 240 caracteres)`);
  if (!TIPOS_TECNICA.includes(t.tipo as TipoNo)) erros.push(`${onde}.tipo: ${TIPOS_TECNICA.join(', ')}`);
  if (!ELEMENTOS.includes(t.elemento as Elemento)) erros.push(`${onde}.elemento: desconhecido`);
  if (t.alvo !== undefined && !ALVOS.includes(t.alvo as AlvoNo)) erros.push(`${onde}.alvo: ${ALVOS.join(', ')}`);
  if (t.attr !== undefined && !ATRIBUTOS.includes(t.attr as Atributo)) erros.push(`${onde}.attr: atributo desconhecido`);
  const precisaPoder = t.tipo === 'ataque' || t.tipo === 'mental' || t.tipo === 'cura';
  if (precisaPoder && !num(t.poder)) erros.push(`${onde}.poder: obrigatório em ${String(t.tipo)}`);
  if (t.poder !== undefined && (!num(t.poder) || t.poder < 0 || t.poder > lim.poderTec)) erros.push(`${onde}.poder: 0 a ${lim.poderTec} para ${patente}`);
  if (t.golpes !== undefined && (!num(t.golpes) || t.golpes < 1 || t.golpes > 5 || !Number.isInteger(t.golpes))) erros.push(`${onde}.golpes: inteiro de 1 a 5`);
  if (num(t.poder) && num(t.golpes) && t.golpes > 1 && t.poder > lim.poderTec * 0.75) erros.push(`${onde}: com ${t.golpes} golpes, o poder vai até ${Math.floor(lim.poderTec * 0.75)}`);
  if (t.ct !== undefined && (!num(t.ct) || t.ct < 30 || t.ct > 200)) erros.push(`${onde}.ct: 30 a 200`);
  if (t.custo !== undefined) {
    if (!ehObj(t.custo)) erros.push(`${onde}.custo: objeto { aura, san, hpPct }`);
    else {
      if (t.custo.aura !== undefined && (!num(t.custo.aura) || t.custo.aura < 0 || t.custo.aura > lim.custoAura)) erros.push(`${onde}.custo.aura: 0 a ${lim.custoAura}`);
      if (t.custo.san !== undefined && (!num(t.custo.san) || t.custo.san < 0 || t.custo.san > 10)) erros.push(`${onde}.custo.san: 0 a 10`);
      if (t.custo.hpPct !== undefined && (!num(t.custo.hpPct) || t.custo.hpPct < 0 || t.custo.hpPct > 50)) erros.push(`${onde}.custo.hpPct: 0 a 50`);
    }
  }
  if (t.limite !== undefined && (t.limite !== true || patente !== 'chefe')) erros.push(`${onde}.limite: só chefes têm ápice de Limite`);
  if (t.efeitos !== undefined) {
    if (!Array.isArray(t.efeitos) || t.efeitos.length > 4) erros.push(`${onde}.efeitos: lista de até 4`);
    else t.efeitos.forEach((e, i) => validarEfeito(e, `${onde}.efeitos[${i}]`, erros));
  }
  const anim = t.anim as AnimSpec | undefined;
  if (!ehObj(anim) || !(String(anim.familia) in FAMILIAS)) erros.push(`${onde}.anim.familia: ${LISTA_FAMILIAS.join(', ')}`);
  else {
    if (anim.camera !== undefined && !(anim.camera in CAMERAS)) erros.push(`${onde}.anim.camera: ${LISTA_CAMERAS.join(', ')}`);
    if (anim.kanji !== undefined && (typeof anim.kanji !== 'string' || [...anim.kanji].length < 1 || [...anim.kanji].length > 2)) erros.push(`${onde}.anim.kanji: 1 a 2 caracteres`);
    if (t.limite && !anim.cutscene) erros.push(`${onde}.anim.cutscene: ápice de Limite pede cutscene`);
  }
  return erros;
}

/** Erros de uma DefInimigo (vazio = válida). `proprias` = técnicas próprias disponíveis (as do arquivo + as já salvas). */
export function validarDefInimigo(d: unknown, proprias: NoGrafo[] | Set<string>, ctx: ContextoValidacao): string[] {
  const erros: string[] = [];
  if (!ehObj(d)) return ['inimigo: esperado um objeto'];
  const idsProprios = proprias instanceof Set ? proprias : new Set(proprias.map((t) => t.id));
  if (typeof d.id !== 'string' || !SLUG.test(d.id) || d.id.length < 2 || d.id.length > 40) erros.push('id: 2 a 40 caracteres, minúsculas, números e hífen');
  if (!txt(d.nome, 40)) erros.push('nome: 1 a 40 caracteres');
  if (!PATENTES.includes(d.patente as Patente)) return [...erros, `patente: ${PATENTES.join(', ')}`];
  const p = d.patente as Patente;
  const lim = LIMITES_PATENTE[p];
  if (!ELEMENTOS.includes(d.elemento as Elemento)) erros.push('elemento: desconhecido');
  if (!ehObj(d.attrs)) erros.push('attrs: objeto com os 8 atributos');
  else {
    let soma = 0;
    for (const a of ATRIBUTOS) {
      const v = d.attrs[a];
      if (!num(v) || fora(v, lim.attr)) erros.push(`attrs.${a}: ${faixa(lim.attr)} para ${p}`);
      else soma += v;
    }
    if (Object.keys(d.attrs).some((k) => !ATRIBUTOS.includes(k as Atributo))) erros.push('attrs: atributo desconhecido');
    if (fora(soma, lim.somaAttrs)) erros.push(`attrs: soma ${soma}, esperado ${faixa(lim.somaAttrs)} para ${p}`);
  }
  const campos: [string, unknown, Faixa][] = [['hpMax', d.hpMax, lim.hp], ['auraMax', d.auraMax, lim.aura], ['quebraMax', d.quebraMax, lim.quebra], ['xp', d.xp, lim.xp]];
  for (const [k, v, fx] of campos) if (!num(v) || !Number.isInteger(v) || fora(v, fx)) erros.push(`${k}: inteiro de ${faixa(fx)} para ${p}`);
  for (const k of ['fraquezas', 'resistencias'] as const) {
    const l = d[k];
    if (!Array.isArray(l) || l.length > 4 || l.some((e) => !ELEMENTOS.includes(e as Elemento)) || new Set(l).size !== l.length) erros.push(`${k}: até 4 elementos válidos, sem repetir`);
  }
  if (Array.isArray(d.fraquezas) && Array.isArray(d.resistencias) && d.fraquezas.some((e) => (d.resistencias as unknown[]).includes(e))) erros.push('fraquezas e resistências: um elemento não pode estar nas duas');
  if (!Array.isArray(d.nos) || fora(d.nos.length, lim.nos)) erros.push(`nos: ${faixa(lim.nos)} técnicas para ${p}`);
  else {
    if (new Set(d.nos).size !== d.nos.length) erros.push('nos: técnica repetida');
    for (const id of d.nos) {
      if (typeof id !== 'string' || (!idsProprios.has(id) && !ctx.tecnicaFixa(id))) erros.push(`nos: técnica '${String(id)}' não existe (nem no grafo, nem no bestiário, nem entre as próprias)`);
    }
  }
  if (!ehObj(d.arma) || !txt(d.arma.nome, 30) || !CATEGORIAS_ARMA.includes(d.arma.cat as CategoriaArma) || !num(d.arma.poder) || fora(d.arma.poder, lim.arma)) {
    erros.push(`arma: { nome, cat (${CATEGORIAS_ARMA.join(', ')}), poder ${faixa(lim.arma)} }`);
  }
  const v = d.visual;
  if (!ehObj(v)) erros.push('visual: obrigatório');
  else {
    if (!txt(v.nome, 40)) erros.push('visual.nome: obrigatório');
    if (typeof v.cor !== 'string' || !HEX.test(v.cor)) erros.push('visual.cor: #rrggbb');
    if (!FORMAS.includes(v.forma as FormaCorpo)) erros.push(`visual.forma: ${FORMAS.join(', ')}`);
    if (v.escala !== undefined && (!num(v.escala) || fora(v.escala, lim.escala))) erros.push(`visual.escala: ${faixa(lim.escala)} para ${p}`);
    if (v.manifesto !== undefined && (typeof v.manifesto !== 'string' || !/^\/[\w\-./]+\.json(\?v=[\w-]+)?$/.test(v.manifesto) || v.manifesto.includes('..'))) erros.push('visual.manifesto: caminho /…/manifesto.json');
    if (v.arma !== undefined && !(ARMAS_VISUAIS as readonly string[]).includes(String(v.arma))) erros.push(`visual.arma: ${ARMAS_VISUAIS.join(', ')}`);
    if (v.tracos !== undefined && (!Array.isArray(v.tracos) || v.tracos.some((t) => !(TRACOS as readonly string[]).includes(String(t))))) erros.push(`visual.tracos: ${TRACOS.join(', ')}`);
    if (v.sprites !== undefined && (!ehObj(v.sprites) || typeof v.sprites.frente !== 'string' || typeof v.sprites.costas !== 'string')) erros.push('visual.sprites: { frente, costas }');
  }
  if (d.desc !== undefined && !txt(d.desc, 300)) erros.push('desc: até 300 caracteres');
  if (d.falas !== undefined) {
    if (!ehObj(d.falas)) erros.push('falas: { entrada, apice, queda }');
    else for (const k of Object.keys(d.falas)) {
      if (!['entrada', 'apice', 'queda'].includes(k)) erros.push(`falas.${k}: use entrada, apice ou queda`);
      else if (d.falas[k] !== undefined && !txt(d.falas[k], 200)) erros.push(`falas.${k}: até 200 caracteres`);
    }
  }
  return erros;
}

/** Def + técnicas próprias, como chegam em 'mestre.inimigo.salvar' ou num ArquivoInimigo. Técnicas são normalizadas. */
export function validarInimigoComTecnicas(def: unknown, tecnicas: unknown, salvas: NoGrafo[], ctx: ContextoValidacao): { erros: string[]; tecnicas: NoGrafo[] } {
  const erros: string[] = [];
  const lista: NoGrafo[] = [];
  if (tecnicas !== undefined && !Array.isArray(tecnicas)) return { erros: ['tecnicas: esperada uma lista'], tecnicas: [] };
  const patente: Patente = ehObj(def) && PATENTES.includes(def.patente as Patente) ? (def.patente as Patente) : 'comum';
  const vistos = new Set<string>();
  for (const t of (tecnicas ?? []) as unknown[]) {
    const e = validarTecnica(t, patente, ctx);
    erros.push(...e);
    if (!e.length) {
      const n = normalizarTecnica(t as NoGrafo);
      if (vistos.has(n.id)) erros.push(`técnica '${n.id}': repetida`);
      vistos.add(n.id);
      lista.push(n);
    }
  }
  if ((tecnicas as unknown[] | undefined)?.length && lista.length > 12) erros.push('tecnicas: até 12 por inimigo');
  const ids = new Set([...salvas.map((t) => t.id), ...lista.map((t) => t.id)]);
  erros.push(...validarDefInimigo(def, ids, ctx));
  return { erros, tecnicas: lista };
}

/** Valida um ArquivoInimigo do CLI. */
export function validarArquivoInimigo(a: unknown, ctx: ContextoValidacao, salvas: NoGrafo[] = []): { erros: string[]; tecnicas: NoGrafo[] } {
  if (!ehObj(a)) return { erros: ['arquivo: esperado um objeto JSON'], tecnicas: [] };
  const erros: string[] = [];
  if (a.versao !== 1) erros.push('versao: esperado 1');
  const r = validarInimigoComTecnicas(a.def, a.tecnicas, salvas, ctx);
  erros.push(...r.erros);
  if (a.sprites !== undefined) erros.push(...validarPedidoParcial(a.sprites));
  return { erros, tecnicas: r.tecnicas };
}

const POSES = Object.keys(QUADROS_POSE) as PoseSprite[];
const DIRS: DirecaoSprite[] = ['frente', 'perfil', 'costas'];
const PROVEDORES = ['openai', 'gemini', 'comfyui', 'falso'];
function validarPedidoParcial(s: unknown, pre = 'sprites'): string[] {
  const erros: string[] = [];
  if (!ehObj(s)) return [`${pre}: objeto`];
  if (!txt(s.descricao, 2000, 10)) erros.push(`${pre}.descricao: 10 a 2000 caracteres (roupa, cabelo, arma, silhueta)`);
  if (!Array.isArray(s.referencias) || s.referencias.length > 6 || s.referencias.some((r) => typeof r !== 'string' || !r || r.includes('..'))) erros.push(`${pre}.referencias: até 6 caminhos, sem '..'`);
  if (s.poses !== undefined && (!Array.isArray(s.poses) || s.poses.some((x) => !POSES.includes(x as PoseSprite)))) erros.push(`${pre}.poses: ${POSES.join(', ')}`);
  if (s.direcoes !== undefined && (!Array.isArray(s.direcoes) || s.direcoes.some((x) => !DIRS.includes(x as DirecaoSprite)))) erros.push(`${pre}.direcoes: ${DIRS.join(', ')}`);
  if (s.provedor !== undefined && !PROVEDORES.includes(String(s.provedor))) erros.push(`${pre}.provedor: ${PROVEDORES.join(', ')}`);
  if (s.camadas !== undefined && typeof s.camadas !== 'boolean') erros.push(`${pre}.camadas: booleano`);
  return erros;
}

/** Valida um PedidoSprite completo (servidor e CLI). */
export function validarPedidoSprite(p: unknown): string[] {
  if (!ehObj(p)) return ['pedido: objeto'];
  const erros = validarPedidoParcial(p, 'pedido');
  if (typeof p.id !== 'string' || !SLUG.test(p.id) || p.id.length > 40) erros.push('pedido.id: minúsculas, números e hífen');
  if (!txt(p.nome, 40)) erros.push('pedido.nome: obrigatório');
  if (typeof p.cor !== 'string' || !HEX.test(p.cor)) erros.push('pedido.cor: #rrggbb');
  if (!num(p.altura) || p.altura < 0.3 || p.altura > 12) erros.push('pedido.altura: metros entre 0,3 e 12');
  return erros;
}
