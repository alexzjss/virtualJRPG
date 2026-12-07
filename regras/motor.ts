// Motor de combate: planejamento (opções, telégrafo), resolução de ações, efeitos, fim de turno e fila.
// Puro dado o Rng: só altera o estado recebido e devolve eventos na ordem em que a tela mostra.
import type {
  AlvoNo, Comando, Combatente, CondAtiva, Condicao, ConfigBatalha, Efeito, Elemento, EstadoBatalha, EventoBatalha, Gatilho, NoGrafo,
  OpcaoComando, Qualidade, RespostaTiming, ResultadoRolagem, Rng, Telegrafo, TipoDefesa, TipoNo,
} from '../shared/tipos';
import { COND, N, NC } from './numeros';
import {
  ID_ATACAR, achar, animPadrao, attrDe, defesaDe, derivarAttrs, derivarFicha, efeitoProprio, ehBonus, estagiosDoenca, evolucoesDeForma, incapaz, inimigo,
  modsDe, noAtacar, oposto, previsaoFila, proximo, recalcular, reducaoDe, restricoesDe, tecnica, tecnicaDe, temCond, turnoDe, velocidade, vivos, xc, xe,
} from './base';

type Ev = EventoBatalha;
type Defesa = { tipo: TipoDefesa; q: Qualidade };
type CondX = CondAtiva & { nova?: boolean };

interface Ctx {
  e: EstadoBatalha;
  rng: Rng;
  ev: Ev[];
  /** profundidade de gatilhos (evita cascata infinita) */
  prof: number;
  /** quem já disparou 'ferido' nesta ação */
  feridos: Set<string>;
  /** dentro de um efeito `golpe`: não deixa gatilhos dispararem outro golpe (sem laço) */
  emContra?: boolean;
}
function novoCtx(e: EstadoBatalha, rng: Rng): Ctx {
  return { e, rng, ev: [], prof: 0, feridos: new Set() };
}
const d100 = (rng: Rng): number => Math.min(100, Math.floor(rng() * 100) + 1);
const sorte = (rng: Rng, pct: number): boolean => pct >= 100 || (pct > 0 && rng() * 100 < pct);
const prender = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

// =====================================================================================
// uso e alvos
// =====================================================================================
export function custoDe(c: Combatente, no: NoGrafo): { aura: number; san: number; hp: number } {
  const k = no.custo ?? {};
  // salto direto de estágio de forma (sem estar no N−1 da cadeia): custo ×1,5
  const salto = !!no.forma?.estagio && no.forma.estagio > 1
    && !(c.forma && mesmaCadeia(c.forma.no, no.id) && (tecnica(c.forma.no)?.forma?.estagio ?? 0) === no.forma.estagio - 1);
  const mult = (temCond(c, 'exausto') ? NC.EXAUSTO_CUSTO : 1) * (salto ? N.CUSTO_ESTAGIO : 1);
  const aura = Math.ceil((k.aura ?? 0) * mult);
  return { aura, san: Math.ceil((k.san ?? 0) * (salto ? N.CUSTO_ESTAGIO : 1)), hp: k.hpPct ? Math.max(1, Math.round((c.hpMax * k.hpPct) / 100 * (salto ? N.CUSTO_ESTAGIO : 1))) : 0 };
}

/** Duas formas na mesma cadeia de evolução (qualquer direção). */
export function mesmaCadeia(a: string, b: string): boolean {
  return a === b || evolucoesDeForma(a).has(b) || evolucoesDeForma(b).has(a);
}

export function alvosValidos(e: EstadoBatalha, c: Combatente, no: NoGrafo): string[] {
  const alvo: AlvoNo = no.alvo ?? 'self';
  switch (alvo) {
    case 'inimigo': {
      const ops = vivos(e, oposto(c.lado));
      const prov = ops.filter((o) => temCond(o, 'provocar'));
      if (prov.length) return prov.map((o) => o.id);
      const jurado = xc(c).alvoJurado; // voto: trava a mira no primeiro atingido até ele cair
      if (jurado && ops.some((o) => o.id === jurado)) return [jurado];
      const visiveis = ops.filter((o) => !temCond(o, 'furtivo'));
      return (visiveis.length ? visiveis : ops).map((o) => o.id);
    }
    case 'aliado':
      if (no.efeitos?.some((f) => f.t === 'reviver')) return e.combatentes.filter((k) => k.lado === c.lado && !k.vivo).map((k) => k.id);
      return vivos(e, c.lado).map((k) => k.id);
    case 'inimigos': return vivos(e, oposto(c.lado)).map((k) => k.id);
    case 'aliados':
      if (no.efeitos?.some((f) => f.t === 'reviver')) return e.combatentes.filter((k) => k.lado === c.lado && !k.vivo).map((k) => k.id);
      return vivos(e, c.lado).map((k) => k.id);
    case 'campo': return vivos(e).map((k) => k.id);
    default: return [c.id];
  }
}

/** Motivo pelo qual a técnica não pode ser usada agora (null = pode). */
export function motivoBloqueio(e: EstadoBatalha, c: Combatente, no: NoGrafo): string | null {
  if (no.tipo === 'passiva') return 'Passiva';
  const pronta = xc(c).carga?.no === no.id && xc(c).carga?.turnos === 0;
  if (!pronta) {
    const k = custoDe(c, no);
    if ((k.aura > 0 || k.san > 0) && temCond(c, 'silencio')) return 'Silenciado';
    if (no.limite && c.limite < N.LIMITE_MAX) return 'Limite incompleto';
    if (k.aura > c.aura) return 'Aura insuficiente';
    if (k.san > c.san) return 'Sanidade insuficiente';
    if (k.hp > 0 && c.hp <= k.hp) return 'HP insuficiente';
  }
  // `naForma` vale para a forma indicada ou uma evolução dela
  if (no.naForma && c.forma?.no !== no.naForma && !evolucoesDeForma(no.naForma).has(c.forma?.no ?? '')) {
    return `Requer a forma ${tecnica(no.naForma)?.nome ?? no.naForma}`;
  }
  if (no.tipo === 'forma' && c.forma?.no === no.id) return 'Forma já ativa';
  if (no.dominio && e.dominio?.dono === c.id && e.dominio.no === no.id) return 'Domínio já ativo';
  if (no.rel === 'dupla' && no.dupla) {
    const par = no.dupla.parceiro;
    const setorPar = tecnica(par)?.setor;
    const tem = vivos(e, c.lado).some((k) => k.id !== c.id && (k.nos.includes(par) || k.nos.includes(no.id)
      || (setorPar !== undefined && (xc(k).vinculos as string[]).includes(setorPar))));
    if (!tem) return 'Parceiro ausente';
  }
  if (no.rel === 'tripla') {
    const p1 = no.dupla?.parceiro;
    const p2 = no.dupla?.parceiro2;
    if (!p1 || !p2) return 'Tripla sem parceiros definidos';
    // dois aliados distintos: um com cada nó de parceiro (ou Vínculo do setor dele), em qualquer ordem
    const cobre = (k: Combatente, id: string): boolean => {
      const setor = tecnica(id)?.setor;
      return k.nos.includes(id) || (setor !== undefined && (xc(k).vinculos as string[]).includes(setor));
    };
    const aliados = vivos(e, c.lado).filter((k) => k.id !== c.id);
    const ok = aliados.some((a) => aliados.some((b) => a !== b && ((cobre(a, p1) && cobre(b, p2)) || (cobre(a, p2) && cobre(b, p1)))));
    if (!ok) return 'Parceiros ausentes';
  }
  if (no.tipo === 'voto') {
    if ((c.votos ?? []).includes(no.id)) return 'Voto já jurado';
    if ((c.votos?.length ?? 0) >= N.VOTO_MAX) return 'Máximo de Votos ativos';
  }
  for (const r of restricoesDe(c)) {
    if (r.t === 'semCura' && no.tipo === 'cura') return 'Voto: sem cura';
    if (r.t === 'soElemento' && no.elemento !== r.elemento) return 'Voto: só técnicas deste elemento';
    if (r.t === 'soTipo' && no.tipo !== r.tipo) return 'Voto: só técnicas deste tipo';
    if (r.t === 'semTipo' && no.tipo === r.tipo) return 'Voto: tipo proibido';
  }
  for (const f of no.efeitos ?? []) {
    if (f.t !== 'invocar') continue;
    if (vivos(e, c.lado).some((k) => xc(k).invocador === c.id)) return 'Invocação já em campo';
    if (vivos(e, c.lado).length >= N.INVOCADOS_MAX_LADO) return 'Campo cheio';
  }
  if (!alvosValidos(e, c, no).length) return 'Sem alvos';
  return null;
}

function chanceFuga(e: EstadoBatalha, c: Combatente): number {
  const media = (cs: Combatente[]): number => cs.reduce((s, k) => s + velocidade(e, k), 0) / Math.max(1, cs.length);
  return prender(N.FUGA_BASE + media(vivos(e, c.lado)) - media(vivos(e, oposto(c.lado))), N.FUGA_MIN, N.FUGA_MAX);
}
function motivoFuga(e: EstadoBatalha, c: Combatente): string | null {
  if (c.lado !== 'herois') return 'Inimigos não fogem';
  if (temCond(c, 'enraizado')) return 'Enraizado';
  if (vivos(e, 'inimigos').some((k) => k.patente === 'chefe')) return 'Não há como fugir de um chefe';
  for (const r of restricoesDe(c)) {
    if (r.t === 'semFugir' || r.t === 'soElemento' || r.t === 'soTipo') return 'Voto';
  }
  return null;
}

/** Restrições de Voto que bloqueiam comandos básicos (Atacar e Passar sempre restam). */
function motivoVotoCmd(c: Combatente, tipo: 'defender' | 'fugir'): string | null {
  for (const r of restricoesDe(c)) {
    if (tipo === 'defender' && (r.t === 'semDefender' || r.t === 'soElemento' || r.t === 'soTipo')) return 'Voto';
  }
  return null;
}

export function opcoes(e: EstadoBatalha, atorId: string): OpcaoComando[] {
  const c = achar(e, atorId);
  const atk = noAtacar(c);
  const alvosAtk = alvosValidos(e, c, atk);
  const md = motivoVotoCmd(c, 'defender');
  const lista: OpcaoComando[] = [
    { tipo: 'atacar', nome: 'Atacar', usavel: alvosAtk.length > 0, motivo: alvosAtk.length ? undefined : 'Sem alvos', alvo: 'inimigo', alvosValidos: alvosAtk },
    { tipo: 'defender', nome: 'Defender', usavel: !md, motivo: md ?? undefined, alvo: 'self', alvosValidos: [c.id] },
    { tipo: 'passar', nome: 'Passar', usavel: true, alvo: 'self', alvosValidos: [c.id] },
  ];
  const mf = motivoFuga(e, c);
  lista.push({ tipo: 'fugir', nome: 'Fugir', usavel: !mf, motivo: mf ?? undefined, alvo: 'self', alvosValidos: [c.id] });
  for (const id of c.nos) {
    if (!tecnica(id) || tecnica(id)!.tipo === 'passiva') continue;
    const no = tecnicaDe(c, id);
    const motivo = motivoBloqueio(e, c, no);
    lista.push({
      tipo: 'tecnica', no: id, nome: no.nome, usavel: !motivo, motivo: motivo ?? undefined, custo: no.custo,
      alvo: no.alvo ?? 'self', alvosValidos: alvosValidos(e, c, no),
    });
  }
  if (!c.vivo || e.fim) for (const o of lista) { o.usavel = false; o.motivo = e.fim ? 'Batalha encerrada' : 'Caído'; }
  return lista;
}

// =====================================================================================
// plano da ação (compartilhado por telegrafar e resolver)
// =====================================================================================
interface Plano {
  ator: Combatente;
  cmd: Comando;
  no: NoGrafo | null;
  nome: string;
  elemento: Elemento;
  alvos: Combatente[];
  golpes: { alvo: string; i: number }[];
  /** rola d100 e causa dano */
  ofensiva: boolean;
  /** este uso só inicia a carga */
  concentrando: boolean;
  /** solta uma carga pronta (custo já pago) */
  cargaPronta: boolean;
}

function ehOfensiva(no: NoGrafo): boolean {
  return (no.alvo === 'inimigo' || no.alvo === 'inimigos') && (no.poder ?? 0) > 0;
}
/** Sorteio sem Rng para a Aflição (telegrafar não recebe Rng): varia com o estado, mas é determinístico. */
function indiceAflito(e: EstadoBatalha, ator: Combatente, n: number): number {
  let h = Math.round(e.rodada * 31 + ator.hp * 17 + ator.aura * 13 + ator.limite * 7);
  for (const c of e.combatentes) h = (h * 33 + Math.round(c.hp) + Math.round(c.espera)) % 1000003;
  return Math.abs(Math.round(h)) % n;
}

function planejar(e: EstadoBatalha, cmd: Comando): Plano {
  if (e.fim) throw new Error('comando inválido: a batalha já acabou');
  const ator = achar(e, cmd.ator);
  if (!ator.vivo) throw new Error(`comando inválido: ${ator.nome} está caído`);
  if (e.daVez !== ator.id) throw new Error(`comando inválido: não é a vez de ${ator.nome}`);
  const base: Plano = {
    ator, cmd, no: null, nome: '', elemento: 'fis', alvos: [ator], golpes: [], ofensiva: false, concentrando: false, cargaPronta: false,
  };
  if (cmd.tipo === 'defender') {
    const m = motivoVotoCmd(ator, 'defender');
    if (m) throw new Error(`comando inválido: Defender (${m})`);
    return { ...base, nome: 'Defender' };
  }
  if (cmd.tipo === 'passar') return { ...base, nome: 'Passar' };
  if (cmd.tipo === 'fugir') {
    const m = motivoFuga(e, ator);
    if (m) throw new Error(`comando inválido: Fugir (${m})`);
    return { ...base, nome: 'Fugir' };
  }
  let no: NoGrafo;
  if (cmd.tipo === 'atacar') no = noAtacar(ator);
  else {
    if (!cmd.no) throw new Error('comando inválido: técnica sem `no`');
    if (!ator.nos.includes(cmd.no)) throw new Error(`comando inválido: ${ator.nome} não conhece '${cmd.no}'`);
    no = tecnicaDe(ator, cmd.no);
    const m = motivoBloqueio(e, ator, no);
    if (m) throw new Error(`comando inválido: ${no.nome} (${m})`);
  }
  const validos = alvosValidos(e, ator, no);
  if (!validos.length) throw new Error(`comando inválido: ${no.nome} (Sem alvos)`);
  const unico = no.alvo === 'inimigo' || no.alvo === 'aliado';
  let alvos: Combatente[];
  if (unico) {
    const id = cmd.alvos?.[0];
    if (!id || !validos.includes(id)) throw new Error(`comando inválido: ${no.nome} (alvo inválido: '${id ?? ''}')`);
    alvos = [achar(e, id)];
    if (no.alvo === 'inimigo') {
      if (temCond(ator, 'aflicao')) {
        const todos = vivos(e).filter((k) => k.id !== ator.id);
        if (todos.length) alvos = [todos[indiceAflito(e, ator, todos.length)]];
      } else {
        const guardiao = vivos(e, alvos[0].lado).find((k) => k.id !== alvos[0].id && xc(k).guardando?.alvos.includes(alvos[0].id) && !incapaz(k));
        if (guardiao) alvos = [guardiao];
      }
    }
  } else alvos = validos.map((id) => achar(e, id));

  const x = xc(ator);
  const cargaPronta = cmd.tipo === 'tecnica' && x.carga?.no === no.id && x.carga.turnos === 0;
  const concentrando = (no.carga ?? 0) > 0 && !cargaPronta;
  const ofensiva = ehOfensiva(no);
  const golpes: Plano['golpes'] = [];
  if (ofensiva && !concentrando) {
    const n = Math.max(1, no.golpes ?? 1);
    for (let i = 0; i < n; i++) for (const a of alvos) golpes.push({ alvo: a.id, i });
    const ric = no.efeitos?.find((f) => f.t === 'ricochete');
    if (ric && ric.t === 'ricochete' && no.alvo === 'inimigo') {
      const outros = vivos(e, alvos[0].lado).filter((k) => k.id !== alvos[0].id);
      for (let k = 0; k < ric.n && outros.length; k++) golpes.push({ alvo: outros[k % outros.length].id, i: n + k });
    }
  }
  return {
    ator, cmd, no, nome: concentrando ? `${no.nome} (concentrando)` : no.nome, elemento: no.elemento, alvos, golpes, ofensiva,
    concentrando, cargaPronta,
  };
}

export function telegrafar(e: EstadoBatalha, cmd: Comando): Omit<Telegrafo, 'seq' | 'prazoMs'> {
  const p = planejar(e, cmd);
  const humano = (c: Combatente): boolean => c.controle !== 'ia';
  const esperaDe: string[] = [];
  if (p.golpes.length) {
    if (humano(p.ator)) esperaDe.push(p.ator.id);
    for (const g of p.golpes) {
      const a = achar(e, g.alvo);
      if (humano(a) && !esperaDe.includes(a.id)) esperaDe.push(a.id);
    }
  }
  // bandeiras para a tela: mesmas regras que `golpear` usa na defesa (nunca divergem)
  const certeiro = !!p.no?.efeitos?.some((f) => f.t === 'certeiro');
  const mental = p.no?.tipo === 'mental';
  const anim = !p.no ? { familia: p.cmd.tipo === 'fugir' ? 'investida' as const : 'buff' as const, camera: 'lateral' as const }
    : p.concentrando ? { familia: 'buff' as const, camera: 'aproximacao' as const }
      : animPadrao(p.no);
  const golpes: Telegrafo['golpes'] = p.golpes.map((g, k) => {
    const alvo = achar(e, g.alvo);
    const r: Telegrafo['golpes'][number] = { alvo: g.alvo, i: g.i };
    if (k > 0 && p.golpes[k - 1].i === g.i) r.simultaneo = true;
    if (mental) r.aparavel = false; // mental não pode ser aparado
    if (certeiro || temCond(alvo, 'enraizado')) r.esquivavel = false; // certeiro/enraizado não esquiva
    const pedida = defesaPedida(r, anim.familia);
    if (pedida) r.defesa = pedida;
    return r;
  });
  // Choque: técnica de feixe com alvo único; o alvo pode responder com uma técnica `choque` própria
  let choque: Telegrafo['choque'];
  const alvoChoque = p.no?.choque && p.alvos.length === 1 && p.alvos[0].lado !== p.ator.lado && p.alvos[0].vivo ? p.alvos[0] : undefined;
  if (alvoChoque) {
    const opcoes = alvoChoque.nos.filter((id) => !!tecnica(id)?.choque && !motivoBloqueio(e, alvoChoque, tecnicaDe(alvoChoque, id)));
    choque = { alvo: alvoChoque.id, opcoes };
    if (p.ator.patente === 'chefe') choque.forcado = true;
    if (alvoChoque.controle === 'ia' && (alvoChoque.patente === 'elite' || alvoChoque.patente === 'chefe') && opcoes.length) choque.certo = true;
  }
  return {
    comando: { ...cmd, alvos: p.alvos.map((a) => a.id) },
    nome: p.nome, elemento: p.elemento, anim, golpes, esperaDe,
    grau: p.no?.grau ?? 1,
    apice: p.no && (p.no.limite || p.no.anim?.cutscene) ? true : undefined,
    choque,
  };
}

/** famílias de animação de contato: defesa pedida é aparar; as demais pedem esquiva */
const FAMILIA_CONTATO = new Set(['corte', 'soco', 'chute', 'agarrao', 'investida', 'tiro']);
/** Defesa que a tela pede para um golpe (aparar/esquivar; ausente quando nenhuma vale). */
function defesaPedida(g: { aparavel?: boolean; esquivavel?: boolean }, familia: string): 'aparar' | 'esquivar' | undefined {
  if (g.aparavel === false && g.esquivavel === false) return undefined;
  if (g.aparavel === false) return 'esquivar';
  if (g.esquivavel === false) return 'aparar';
  return FAMILIA_CONTATO.has(familia) ? 'aparar' : 'esquivar';
}

// =====================================================================================
// recursos, dano, queda
// =====================================================================================
function ganharLimite(c: Ctx, k: Combatente, v: number): void {
  if (!k.vivo || v <= 0 || temCond(k, 'exausto')) return;
  const antes = k.limite;
  k.limite = prender(antes + v * (1 + modsDe(c.e, k).limiteGanho / 100), 0, N.LIMITE_MAX);
  k.limite = Math.round(k.limite * 10) / 10;
  if (antes < N.LIMITE_MAX && k.limite >= N.LIMITE_MAX) c.ev.push({ t: 'limitePronto', id: k.id });
}

function perderSan(c: Ctx, k: Combatente, v: number): number {
  const real = Math.min(k.san, Math.max(0, v));
  k.san -= real;
  if (k.san <= 0 && k.sanMax > 0 && k.vivo && !temCond(k, 'aflicao')) {
    k.conds.push({ cond: 'aflicao', turnos: NC.SEM_FIM });
    c.ev.push({ t: 'aflicao', id: k.id });
  }
  return real;
}

function curar(c: Ctx, ator: Combatente, alvo: Combatente, v: number): number {
  if (!alvo.vivo || restricoesDe(alvo).some((r) => r.t === 'semCura')) return 0; // voto: não recebe cura
  const bruto = v * (temCond(alvo, 'maldicao') ? NC.MALDICAO_CURA : 1);
  const real = Math.max(0, Math.min(alvo.hpMax - alvo.hp, Math.round(bruto)));
  alvo.hp += real;
  if (alvo.hp / alvo.hpMax >= N.HP_BAIXO) xc(alvo).hpBaixo = false;
  c.ev.push({ t: 'cura', ator: ator.id, alvo: alvo.id, v: real, rec: 'hp' });
  return real;
}

function removerCond(c: Ctx, k: Combatente, cond: Condicao, avisar = true): boolean {
  const i = k.conds.findIndex((q) => q.cond === cond);
  if (i < 0) return false;
  k.conds.splice(i, 1);
  if (avisar) c.ev.push({ t: 'condFim', alvo: k.id, cond });
  return true;
}

function encerrarDominio(c: Ctx): void {
  const d = c.e.dominio;
  if (!d) return;
  c.e.dominio = undefined;
  c.ev.push({ t: 'dominio', dono: d.dono, no: d.no, ativo: false });
  for (const k of c.e.combatentes) recalcular(c.e, k);
}

function cair(c: Ctx, k: Combatente, fonte?: Combatente): void {
  if (!k.vivo) return;
  k.vivo = false;
  k.hp = 0;
  k.escudo = 0;
  k.conds = k.conds.filter((q) => q.cond === 'doenca' || q.cond === 'aflicao');
  k.forma = undefined;
  k.selos = [];
  k.quebrado = 0;
  const x = xc(k);
  x.carga = undefined; x.ecos = undefined; x.guardando = undefined; x.defendendo = false;
  c.ev.push({ t: 'queda', id: k.id });
  const falaQueda = xc(k).falas?.queda;
  if (falaQueda) c.ev.push({ t: 'fala', id: k.id, texto: falaQueda });
  if (c.e.dominio?.dono === k.id) encerrarDominio(c);
  if (fonte && fonte.vivo && fonte.lado !== k.lado) gatilho(c, fonte, 'abate', k);
  for (const a of vivos(c.e, k.lado)) gatilho(c, a, 'aliadoCai', k);
  for (const a of vivos(c.e)) if (xc(a).invocador === k.id) cair(c, a); // invocações somem com o invocador
}

/** Tira HP (escudo primeiro). Empurra o evento criado por `ev` e depois trata limite, gatilhos e queda. */
function ferir(c: Ctx, alvo: Combatente, v: number, fonte: Combatente | undefined, ev: (hp: number, emEscudo: number) => Ev | null): number {
  if (!alvo.vivo) return 0;
  const emEscudo = Math.min(alvo.escudo, v);
  alvo.escudo -= emEscudo;
  const hp = Math.min(alvo.hp, v - emEscudo);
  alvo.hp -= hp;
  const evento = ev(hp, emEscudo);
  if (evento) c.ev.push(evento);
  if (hp > 0) {
    ganharLimite(c, alvo, (hp / alvo.hpMax) * 100 * N.LIMITE_POR_DANO);
    removerCond(c, alvo, 'sono');
  }
  if (alvo.hp <= 0) {
    const x = xc(alvo);
    const salva = !x.fatalUsado && passivasCom(alvo, 'golpeFatal').find((g) => sorte(c.rng, g.chance ?? 100));
    if (salva) {
      x.fatalUsado = true;
      alvo.hp = 1;
      // golpeFatal é um gatilho próprio: efeitos sem `em` caem no usuário
      aplicarLista(c, alvo, [alvo], salva.efeitos, tecnicaFalsa(alvo), true);
    } else cair(c, alvo, fonte);
  } else if (hp > 0 && alvo.hp / alvo.hpMax < N.HP_BAIXO && !xc(alvo).hpBaixo) {
    xc(alvo).hpBaixo = true;
    gatilho(c, alvo, 'hpBaixo', fonte);
  }
  return hp;
}

// =====================================================================================
// gatilhos de passivas
// =====================================================================================
function passivasCom(k: Combatente, em: Gatilho): { efeitos: Efeito[]; chance?: number }[] {
  const r: { efeitos: Efeito[]; chance?: number }[] = [];
  for (const id of k.nos) {
    const g = tecnica(id)?.passiva?.gatilho;
    if (g && g.em === em) r.push(g);
  }
  return r;
}
/** nó neutro para efeitos fora de uma técnica (gatilhos, pulso) */
function tecnicaFalsa(k: Combatente): NoGrafo {
  return { ...noAtacar(k), id: '__gatilho', alvo: 'inimigo' };
}
/** Gatilhos cujos efeitos sem `em` caem no próprio dono da passiva (golpeFatal é resolvido em ferir). */
const GATILHO_PROPRIO = new Set<Gatilho>(['golpeFatal', 'inicio', 'turno', 'hpBaixo', 'aliadoCai']);

/** Dispara as passivas de `dono` para o gatilho. `outro` é o alvo contextual (quem foi atingido, quem atacou). */
function gatilho(c: Ctx, dono: Combatente, em: Gatilho, outro?: Combatente): void {
  if (em === 'golpeFatal' || c.prof >= 3) return;
  if (!dono.vivo) return;
  const lista = passivasCom(dono, em);
  if (!lista.length) return;
  // próprios → o usuário; defensivos → quem atacou; ofensivos → o alvo atingido
  const principais = [GATILHO_PROPRIO.has(em) ? dono : (outro ?? dono)];
  c.prof++;
  for (const g of lista) {
    if (!sorte(c.rng, g.chance ?? 100)) continue;
    aplicarLista(c, dono, principais, g.efeitos, tecnicaFalsa(dono), true);
  }
  c.prof--;
}

// =====================================================================================
// efeitos
// =====================================================================================
function porCond(c: Ctx, alvo: Combatente, cond: Condicao, turnos: number, chance: number | undefined, origem: string): boolean {
  if (!alvo.vivo) return false;
  if (cond === 'doenca') { acumularDoenca(c, alvo, 1); return true; }
  let p = chance ?? 100;
  if (COND[cond].controle && alvo.patente && alvo.quebrado === 0) p *= NC.CONTROLE_PATENTE[alvo.patente];
  if (!sorte(c.rng, p)) {
    c.ev.push({ t: 'cond', alvo: alvo.id, cond, turnos, aplicada: false });
    return false;
  }
  const atual = alvo.conds.find((q) => q.cond === cond) as CondX | undefined;
  const nova = c.e.daVez === alvo.id; // aplicada no próprio turno: não gasta duração no fim deste turno
  if (atual) {
    atual.turnos = Math.max(atual.turnos, turnos);
    if (nova) atual.nova = true;
  } else {
    const k: CondX = { cond, turnos, origem };
    if (nova) k.nova = true;
    alvo.conds.push(k);
  }
  if (COND[cond].perdeVez) xc(alvo).carga = undefined;
  if (cond === 'aflicao') c.ev.push({ t: 'aflicao', id: alvo.id });
  c.ev.push({ t: 'cond', alvo: alvo.id, cond, turnos, aplicada: true });
  return true;
}

function acumularDoenca(c: Ctx, alvo: Combatente, n: number): void {
  if (!alvo.vivo) return;
  let d = alvo.conds.find((q) => q.cond === 'doenca');
  if (!d) { d = { cond: 'doenca', turnos: NC.SEM_FIM, n: 0 }; alvo.conds.push(d); }
  d.n = prender((d.n ?? 0) + n, 0, N.DOENCA_MAX);
  if (d.n === 0) alvo.conds = alvo.conds.filter((q) => q !== d);
  recalcular(c.e, alvo);
  // `turnos` carrega o total acumulado (0..20) para a HUD
  c.ev.push({ t: 'cond', alvo: alvo.id, cond: 'doenca', turnos: d.n, aplicada: true });
}

/** Multiplicadores do lado de quem ataca (sem crítico, timing nem bônus por alvo). */
function escalaAtaque(c: Ctx, ator: Combatente, no: NoGrafo): number {
  const m = modsDe(c.e, ator, { no });
  let v = N.ESCALA_BASE + attrDe(c.e, ator, no.attr ?? 'FOR', { no }) / 100;
  v *= 1 + m.atk / 100;
  if (no.elemento !== 'fis') v *= 1 + m.danoAura / 100;
  v *= 1 + N.DOENCA_DANO * estagiosDoenca(ator);
  for (const k of ator.conds) v *= COND[k.cond].dano ?? 1;
  return Math.max(0.05, v);
}

interface Recebido { v: number; fraqueza: boolean; resistido: boolean }
/** Lado de quem recebe: defesa, fraqueza/resistência, Quebrado, condições, Defender. */
function receber(c: Ctx, alvo: Combatente, bruto: number, elemento: Elemento, o: { perfurar?: number; fracao?: number; no?: NoGrafo } = {}): Recebido {
  const def = defesaDe(c.e, alvo, { no: o.no, elemento }) * (1 - (o.perfurar ?? 0) / 100) * (o.fracao ?? 1);
  let v = Math.max(1, bruto - def);
  v *= reducaoDe(c.e, alvo, { no: o.no, elemento });
  const fraqueza = alvo.fraquezas.includes(elemento);
  const resistido = !fraqueza && alvo.resistencias.includes(elemento);
  if (fraqueza) v *= N.FRAQUEZA;
  if (resistido) v *= N.RESISTENCIA;
  if (alvo.quebrado > 0) v *= N.QUEBRADO_DANO;
  if (xc(alvo).defendendo) v *= N.DEFENDER_DANO;
  for (const k of alvo.conds) v *= COND[k.cond].recebe ?? 1;
  if (temCond(alvo, 'molhado')) {
    if (elemento === 'indra') v *= NC.MOLHADO_INDRA;
    else if (elemento === 'frio') v *= NC.MOLHADO_FRIO;
    else if (elemento === 'kagutsuchi') v *= NC.MOLHADO_FOGO;
  }
  return { v, fraqueza, resistido };
}

/** Dano sem rolagem (selos, detonações, contra-ataque, reflexo). Devolve o HP tirado. */
function danoDireto(c: Ctx, fonte: Combatente | undefined, alvo: Combatente, bruto: number, elemento: Elemento, ev: (v: number, r: Recebido, emEscudo: number) => Ev | null): number {
  if (!alvo.vivo) return 0;
  const r = receber(c, alvo, bruto, elemento);
  const v = Math.max(1, Math.round(r.v));
  return ferir(c, alvo, v, fonte, (_hp, emEscudo) => ev(v, r, emEscudo));
}

function quebrar(c: Ctx, ator: Combatente | undefined, alvo: Combatente, v: number): void {
  if (!alvo.vivo || !alvo.quebraMax || alvo.quebrado > 0 || v <= 0) return;
  const q = Math.round(v);
  alvo.quebra = Math.max(0, (alvo.quebra ?? alvo.quebraMax) - q);
  c.ev.push({ t: 'quebraDano', alvo: alvo.id, v: q, resta: alvo.quebra });
  if (alvo.quebra <= 0) {
    alvo.quebrado = N.QUEBRADO_TURNOS;
    xc(alvo).carga = undefined;
    c.ev.push({ t: 'quebrou', alvo: alvo.id });
    if (ator) gatilho(c, ator, 'quebrar', alvo);
  }
}

function invocar(c: Ctx, ator: Combatente, id: string): void {
  const def = inimigo(id);
  if (!def) return; // invocação desconhecida: efeito ignorado sem erro
  if (vivos(c.e, ator.lado).some((k) => xc(k).invocador === ator.id)) return; // uma invocação por invocador
  if (vivos(c.e, ator.lado).length >= N.INVOCADOS_MAX_LADO) return;
  const n = ++xe(c.e).seqInv;
  const novo = combatenteDeInimigo(def, `${def.id}-inv${n}`, def.nome, ator.lado);
  const x = xc(novo);
  x.xp = 0;
  x.invocador = ator.id;
  x.invocaTurnos = N.INVOCACAO_TURNOS; // dura N turnos do invocador
  x.invocaNova = true;
  novo.espera = turnoDe(c.e, novo);
  c.e.combatentes.push(novo);
  c.ev.push({ t: 'entrou', id: novo.id });
  // fila nova para o cliente criar o boneco ao ver o id novo no estado
  c.ev.push({ t: 'fila', ordem: previsaoFila(c.e, Math.max(8, vivos(c.e).length)) });
}

/** Aplica um efeito em um alvo. `dano` = HP tirado desse alvo nesta ação (para drenar). */
function aplicarEfeito(c: Ctx, fonte: Combatente, alvo: Combatente, f: Efeito, no: NoGrafo, dano: number): void {
  switch (f.t) {
    case 'cond': porCond(c, alvo, f.cond, f.turnos, f.chance, fonte.id); break;
    case 'acumular': acumularDoenca(c, alvo, f.n); break;
    case 'empurrar':
      if (alvo.vivo) alvo.espera += (f.v / 100) * turnoDe(c.e, alvo) * (alvo.patente ? N.EMPURRAR_PATENTE[alvo.patente] : 1);
      break;
    case 'acelerar':
      if (alvo.vivo) alvo.espera -= (f.v / 100) * turnoDe(c.e, alvo);
      break;
    case 'selo':
      if (!alvo.vivo) break;
      alvo.selos.push({ poder: Math.round(f.poder * escalaAtaque(c, fonte, no) * 10) / 10, turnos: f.turnos, elemento: no.elemento, origem: fonte.id });
      c.ev.push({ t: 'selo', alvo: alvo.id, detonou: false });
      break;
    case 'detonar': {
      if (!alvo.vivo) break;
      const extra = f.poder * escalaAtaque(c, fonte, no);
      if (f.oque === 'selo') {
        if (!alvo.selos.length) break;
        const soma = alvo.selos.reduce((s, k) => s + k.poder, 0);
        alvo.selos = [];
        danoDireto(c, fonte, alvo, soma + extra, no.elemento, (v) => ({ t: 'selo', alvo: alvo.id, detonou: true, v }));
      } else if (removerCond(c, alvo, f.oque)) {
        danoDireto(c, fonte, alvo, extra, no.elemento, (v, r, emEscudo) => ({
          t: 'dano', ator: fonte.id, alvo: alvo.id, v, elemento: no.elemento, golpe: Math.max(1, no.golpes ?? 1),
          fraqueza: r.fraqueza || undefined, resistido: r.resistido || undefined, emEscudo: emEscudo || undefined,
        }));
      }
      break;
    }
    case 'drenar': {
      if (f.rec === 'hp') {
        const v = Math.round((dano * f.pct) / 100);
        if (v > 0) curar(c, fonte, fonte, v);
        break;
      }
      const base = dano > 0 ? dano : alvo[f.rec];
      const v = Math.min(alvo[f.rec], Math.round((base * f.pct) / 100));
      if (v <= 0 || !alvo.vivo) break;
      if (f.rec === 'san') perderSan(c, alvo, v); else alvo.aura -= v;
      c.ev.push({ t: 'recurso', id: alvo.id, rec: f.rec, delta: -v });
      const max = f.rec === 'san' ? fonte.sanMax : fonte.auraMax;
      const g = Math.min(v, max - fonte[f.rec]);
      if (g > 0 && fonte.vivo && !(f.rec === 'san' && temCond(fonte, 'aflicao'))) {
        fonte[f.rec] += g;
        c.ev.push({ t: 'cura', ator: fonte.id, alvo: fonte.id, v: g, rec: f.rec });
      }
      break;
    }
    case 'ganhar': {
      if (!alvo.vivo) break;
      if (f.rec === 'hp') { curar(c, fonte, alvo, f.v); break; }
      if (f.rec === 'limite') {
        const antes = alvo.limite;
        ganharLimite(c, alvo, f.v);
        if (alvo.limite !== antes) c.ev.push({ t: 'recurso', id: alvo.id, rec: 'limite', delta: alvo.limite - antes });
        break;
      }
      if (f.rec === 'san' && temCond(alvo, 'aflicao')) break;
      const max = f.rec === 'san' ? alvo.sanMax : alvo.auraMax;
      const g = Math.min(f.v, max - alvo[f.rec]);
      if (g > 0) { alvo[f.rec] += g; c.ev.push({ t: 'recurso', id: alvo.id, rec: f.rec, delta: g }); }
      break;
    }
    case 'perder': {
      if (!alvo.vivo) break;
      let v: number;
      if (f.rec === 'hp') { v = Math.min(f.v, alvo.hp - 1); alvo.hp -= Math.max(0, v); }
      else if (f.rec === 'san') v = perderSan(c, alvo, f.v);
      else if (f.rec === 'limite') { v = Math.min(f.v, alvo.limite); alvo.limite -= v; }
      else { v = Math.min(f.v, alvo.aura); alvo.aura -= v; }
      if (v > 0) c.ev.push({ t: 'recurso', id: alvo.id, rec: f.rec, delta: -v });
      break;
    }
    case 'escudo':
      if (alvo.vivo) alvo.escudo = Math.min(Math.round(alvo.hpMax * N.ESCUDO_MAX_PCT), alvo.escudo + f.v);
      break;
    case 'purificar': {
      // remove todas as condições negativas, inclusive doenca (Aflição é um estado da luta, não uma condição)
      let tirouDoenca = false;
      for (const k of [...alvo.conds]) {
        if (!ehBonus(k.cond) && k.cond !== 'aflicao') {
          if (k.cond === 'doenca') tirouDoenca = true;
          removerCond(c, alvo, k.cond);
        }
      }
      if (tirouDoenca) recalcular(c.e, alvo); // Doença afeta os máximos
      break;
    }
    case 'dissipar':
      for (const k of [...alvo.conds]) if (ehBonus(k.cond)) removerCond(c, alvo, k.cond);
      break;
    case 'reviver':
      if (alvo.vivo) break;
      alvo.vivo = true;
      alvo.hp = Math.max(1, Math.round((alvo.hpMax * f.pct) / 100));
      alvo.espera = turnoDe(c.e, alvo);
      c.ev.push({ t: 'reviveu', id: alvo.id, hp: alvo.hp });
      break;
    case 'quebra': quebrar(c, fonte, alvo, f.v * (1 + modsDe(c.e, fonte, { no }).quebra / 100)); break;
    case 'guardar': {
      if (alvo.id !== fonte.id) {
        const turnos = f.turnos + (c.e.daVez === fonte.id ? 1 : 0);
        const g = xc(fonte).guardando;
        if (g) {
          if (!g.alvos.includes(alvo.id)) g.alvos.push(alvo.id);
          g.turnos = Math.max(g.turnos, turnos);
        } else xc(fonte).guardando = { alvos: [alvo.id], turnos };
      }
      break;
    }
    case 'invocar': invocar(c, fonte, f.id); break;
    case 'golpe': {
      // contra-golpe: acerto direto sem QTE nem rolagem; não dispara outros gatilhos de golpe (sem laço)
      if (!alvo.vivo || !fonte.vivo || c.emContra) break;
      const arma = { ...noAtacar(fonte), poder: f.poder, elemento: f.elemento ?? no.elemento };
      c.emContra = true;
      try {
        danoDireto(c, fonte, alvo, f.poder * escalaAtaque(c, fonte, arma), arma.elemento,
          (v) => ({ t: 'contraAtaque', ator: fonte.id, alvo: alvo.id, v }));
      } finally {
        c.emContra = false;
      }
      break;
    }
    // modificadores de golpe (perfurar, certeiro, executar, contra, furia, ricochete), união, eco e turnoExtra são tratados na execução
    default: break;
  }
}

const SO_UMA_VEZ = new Set<Efeito['t']>(['invocar']);
const DE_GOLPE = new Set<Efeito['t']>(['perfurar', 'certeiro', 'executar', 'contra', 'furia', 'ricochete', 'eco', 'turnoExtra', 'uniao']);

/**
 * Aplica uma lista de efeitos. `principais` = alvos da técnica (ou o alvo contextual do gatilho).
 * Sem `em`: efeitos próprios (ganhar, escudo, purificar, acelerar, bônus, Doença) recaem no usuário quando a ação é `ofensiva`;
 * o resto vai nos alvos principais. `dano` = HP tirado por alvo nesta ação.
 */
function aplicarLista(c: Ctx, fonte: Combatente, principais: Combatente[], efeitos: Efeito[] | undefined, no: NoGrafo, ofensiva: boolean, dano?: Map<string, number>, pular?: Set<Efeito['t']>): void {
  for (const f of efeitos ?? []) {
    if (DE_GOLPE.has(f.t) || pular?.has(f.t)) continue;
    const em = 'em' in f ? f.em : undefined;
    let alvos: Combatente[];
    if (em === 'self') alvos = [fonte];
    else if (em === 'aliados') alvos = vivos(c.e, fonte.lado);
    else if (em === 'inimigos') alvos = vivos(c.e, oposto(fonte.lado));
    else if (em === 'alvo') alvos = principais;
    else if (f.t === 'acumular' || (ofensiva && efeitoProprio(f))) alvos = [fonte];
    else alvos = principais;
    if (SO_UMA_VEZ.has(f.t)) alvos = alvos.slice(0, 1);
    for (const a of alvos) aplicarEfeito(c, fonte, a, f, no, dano?.get(a.id) ?? 0);
  }
}

// =====================================================================================
// golpe
// =====================================================================================
export function chanceAcerto(e: EstadoBatalha, ator: Combatente, alvo: Combatente, no: NoGrafo): number {
  const m = modsDe(e, ator, { no });
  const defAttr = no.tipo === 'mental' ? attrDe(e, alvo, 'SAB') : attrDe(e, alvo, 'AGI') + modsDe(e, alvo).agi;
  let ch = N.CHANCE_BASE + (attrDe(e, ator, no.attr ?? 'FOR', { no }) - defAttr) / 2 + m.acerto;
  for (const k of ator.conds) ch += COND[k.cond].acerto ?? 0;
  for (const k of alvo.conds) ch += COND[k.cond].acertoContra ?? 0;
  return Math.round(prender(ch, N.CHANCE_MIN, N.CHANCE_MAX));
}
function limiarCritico(e: EstadoBatalha, ator: Combatente, alvo: Combatente, no: NoGrafo, chance: number): number {
  let v = chance / 10 + attrDe(e, ator, 'SOR') / 10 + modsDe(e, ator, { no }).crit;
  for (const k of ator.conds) v += COND[k.cond].crit ?? 0;
  for (const k of alvo.conds) v += COND[k.cond].critContra ?? 0;
  return Math.min(chance, Math.floor(v));
}

interface OpGolpe { poder: number; fracao: number; idx: number; timing: Qualidade; defesa?: Defesa; primeiro: boolean; semTiming?: boolean }
interface ResGolpe { acertou: boolean; hp: number; aparoPerfeito: boolean }

function golpear(c: Ctx, ator: Combatente, alvo: Combatente, no: NoGrafo, o: OpGolpe): ResGolpe {
  const nada: ResGolpe = { acertou: false, hp: 0, aparoPerfeito: false };
  if (!alvo.vivo || !ator.vivo) return nada;
  const fx = no.efeitos ?? [];
  const certeiro = fx.some((f) => f.t === 'certeiro');
  const mental = no.tipo === 'mental';
  const chance = chanceAcerto(c.e, ator, alvo, no);
  const dado = d100(c.rng);
  const crit = limiarCritico(c.e, ator, alvo, no, chance);
  let res: ResultadoRolagem;
  if (dado >= N.DESASTRE_DE && !certeiro) res = 'desastre';
  else if (dado <= crit) res = 'critico';
  else if (dado <= chance || certeiro) res = 'acerto';
  else res = 'falha';
  c.ev.push({ t: 'rolagem', ator: ator.id, alvo: alvo.id, d100: dado, chance, res, golpe: o.idx });
  if (res === 'desastre') ator.espera += N.DESASTRE_ESPERA;
  if (res === 'desastre' || res === 'falha') {
    c.ev.push({ t: 'errou', ator: ator.id, alvo: alvo.id, golpe: o.idx });
    return nada;
  }

  // defesa em tempo real
  let defesa = o.defesa;
  if (defesa && (defesa.tipo === 'nenhuma' || defesa.q === 'falha' || incapaz(alvo))) defesa = undefined;
  if (defesa?.tipo === 'aparar' && mental) defesa = undefined;
  if (defesa?.tipo === 'esquivar' && (certeiro || temCond(alvo, 'enraizado'))) defesa = undefined;
  if (defesa && restricoesDe(alvo).some((r) => r.t === 'semDefender')) defesa = undefined; // voto: toda defesa vira 'nenhuma'
  let multDef = 1;
  if (defesa?.q === 'perfeito') {
    c.ev.push({ t: 'errou', ator: ator.id, alvo: alvo.id, golpe: o.idx, defesa });
    if (defesa.tipo === 'aparar') {
      ganharLimite(c, alvo, N.APARO_LIMITE);
      gatilho(c, alvo, 'aparoPerfeito', ator);
      return { acertou: false, hp: 0, aparoPerfeito: true };
    }
    ganharLimite(c, alvo, N.ESQUIVA_LIMITE);
    alvo.espera -= (N.ESQUIVA_ADIANTA / 100) * turnoDe(c.e, alvo);
    gatilho(c, alvo, 'esquivaPerfeita', ator);
    return nada;
  }
  if (defesa) multDef = defesa.tipo === 'aparar' ? N.APARAR_BOM : N.ESQUIVAR_BOM;

  // lado do atacante
  const critico = res === 'critico';
  let bruto = o.poder * escalaAtaque(c, ator, no);
  if (critico) bruto *= N.CRIT_MULT;
  const timing: Qualidade = o.semTiming || ator.controle === 'ia' ? 'falha' : o.timing;
  if (timing === 'perfeito') bruto *= N.TIMING_PERFEITO;
  else if (timing === 'bom') bruto *= N.TIMING_BOM;
  else bruto *= N.TIMING_FALHA;
  let perfurar = 0;
  for (const f of fx) {
    if (f.t === 'perfurar') perfurar = Math.max(perfurar, f.pct);
    else if (f.t === 'executar' && (alvo.hp / alvo.hpMax) * 100 <= f.hpPct) bruto *= f.mult;
    else if (f.t === 'contra' && temCond(alvo, f.cond)) bruto *= f.mult;
    else if (f.t === 'furia') bruto *= 1 + (f.mult - 1) * (1 - ator.hp / ator.hpMax);
  }

  let hp = 0;
  let fraqueza = false;
  const comTiming = timing === 'falha' ? undefined : timing;
  if (mental && alvo.sanMax > 0 && !temCond(alvo, 'aflicao')) {
    // ataque mental: fere a Sanidade
    let v = Math.max(1, bruto * N.MENTAL_ESCALA - attrDe(c.e, alvo, 'SAB') * N.MENTAL_DEF * o.fracao);
    fraqueza = alvo.fraquezas.includes(no.elemento);
    const resistido = !fraqueza && alvo.resistencias.includes(no.elemento);
    if (fraqueza) v *= N.FRAQUEZA;
    if (resistido) v *= N.RESISTENCIA;
    if (alvo.quebrado > 0) v *= N.QUEBRADO_DANO;
    if (xc(alvo).defendendo) v *= N.DEFENDER_DANO;
    const dano = Math.max(1, Math.round(v * multDef));
    c.ev.push({
      t: 'dano', ator: ator.id, alvo: alvo.id, v: dano, elemento: no.elemento, golpe: o.idx, mental: true, critico: critico || undefined,
      fraqueza: fraqueza || undefined, resistido: resistido || undefined, timing: comTiming, defesa,
    });
    perderSan(c, alvo, dano);
  } else {
    const r = receber(c, alvo, bruto, no.elemento, { perfurar, fracao: o.fracao, no });
    fraqueza = r.fraqueza;
    const dano = Math.max(1, Math.round(r.v * multDef));
    hp = ferir(c, alvo, dano, ator, (_hp, emEscudo) => ({
      t: 'dano', ator: ator.id, alvo: alvo.id, v: dano, elemento: no.elemento, golpe: o.idx, critico: critico || undefined,
      fraqueza: r.fraqueza || undefined, resistido: r.resistido || undefined, emEscudo: emEscudo || undefined, timing: comTiming, defesa,
      mental: mental || undefined,
    }));
    if (no.elemento === 'kagutsuchi') removerCond(c, alvo, 'congelado');
    if (hp > 0 && alvo.vivo && temCond(alvo, 'refletir') && ator.vivo) {
      const volta = Math.max(1, Math.round(hp * NC.REFLETIR));
      ferir(c, ator, volta, alvo, () => ({ t: 'dano', ator: alvo.id, alvo: ator.id, v: volta, elemento: no.elemento, golpe: o.idx }));
    }
  }

  // Quebra: fraquezas, críticos, timing perfeito e efeitos `quebra`
  let q = (fraqueza ? N.QUEBRA_FRAQUEZA : 0) + (critico ? N.QUEBRA_CRITICO : 0) + (timing === 'perfeito' ? N.QUEBRA_PERFEITO : 0);
  if (o.primeiro) for (const f of fx) if (f.t === 'quebra') q += f.v;
  if (fraqueza) q *= N.QUEBRA_FRAQUEZA_MULT;
  quebrar(c, ator, alvo, q * (1 + modsDe(c.e, ator, { no }).quebra / 100));

  if (fraqueza) { ganharLimite(c, ator, N.LIMITE_FRAQUEZA); gatilho(c, ator, 'fraqueza', alvo); }
  if (critico) { ganharLimite(c, ator, N.LIMITE_CRITICO); gatilho(c, ator, 'critico', alvo); }
  if (alvo.vivo && !c.feridos.has(alvo.id)) { c.feridos.add(alvo.id); gatilho(c, alvo, 'ferido', ator); }
  return { acertou: true, hp, aparoPerfeito: false };
}

// =====================================================================================
// execução de uma técnica
// =====================================================================================
function pagar(c: Ctx, ator: Combatente, no: NoGrafo): void {
  const k = custoDe(ator, no);
  if (k.aura) { ator.aura -= k.aura; c.ev.push({ t: 'recurso', id: ator.id, rec: 'aura', delta: -k.aura }); }
  if (k.hp) { ator.hp = Math.max(1, ator.hp - k.hp); c.ev.push({ t: 'recurso', id: ator.id, rec: 'hp', delta: -k.hp }); }
  if (no.limite) { const v = ator.limite; ator.limite = 0; c.ev.push({ t: 'recurso', id: ator.id, rec: 'limite', delta: -v }); }
  if (k.san) { c.ev.push({ t: 'recurso', id: ator.id, rec: 'san', delta: -k.san }); perderSan(c, ator, k.san); }
}

function encerrarForma(c: Ctx, k: Combatente): void {
  const f = k.forma;
  if (!f) return;
  k.forma = undefined;
  xc(k).formaNova = false;
  c.ev.push({ t: 'forma', id: k.id, no: f.no, ativa: false });
  recalcular(c.e, k);
  const no = tecnica(f.no);
  if (no?.forma?.fim && k.vivo) aplicarLista(c, k, [k], no.forma.fim, no, false);
}

function ativarDominio(c: Ctx, ator: Combatente, no: NoGrafo): void {
  const atual = c.e.dominio;
  const dono = atual ? c.e.combatentes.find((k) => k.id === atual.dono) : undefined;
  const ladoRival = !!(atual && dono && dono.vivo && dono.lado !== ator.lado);
  const atualReal = tecnica(atual?.no ?? '')?.tipo === 'dominio';
  const novoReal = no.tipo === 'dominio';
  if (ladoRival && atualReal) {
    // disputa contra Domínio verdadeiro: INT + SAB + Aura atual + dado; o Domínio Simples disputa com −30
    const forca = (k: Combatente): number => attrDe(c.e, k, 'INT') + attrDe(c.e, k, 'SAB') + k.aura + c.rng() * N.DOMINIO_DADO;
    const novo = forca(ator) - (novoReal ? 0 : N.DOMINIO_MENOR_PENAL);
    const velho = forca(dono);
    if (novo <= velho) {
      c.ev.push({ t: 'dominio', dono: ator.id, no: no.id, ativo: false });
      return;
    }
  }
  // domínio menor em campo é substituído por qualquer campo novo, sem disputa
  if (atual) encerrarDominio(c);
  c.e.dominio = { no: no.id, dono: ator.id, turnos: no.dominio?.turnos ?? 3 };
  xe(c.e).dominioNovo = true;
  c.ev.push({ t: 'dominio', dono: ator.id, no: no.id, ativo: true });
  for (const k of c.e.combatentes) recalcular(c.e, k);
}

/** Executa a técnica (ou o ataque básico). Devolve true se concede turno extra. */
function executar(c: Ctx, p: Plano, respostas: RespostaTiming[]): boolean {
  const ator = p.ator;
  const no = p.no!;
  const fx = no.efeitos ?? [];
  const dano = new Map<string, number>();
  const atingidos = new Set<string>();
  const rAtor = respostas.find((r) => r.combatente === ator.id);

  // fala de ápice (inimigos com `falas` na ficha do bestiário)
  if (no.limite || no.anim?.cutscene) {
    const apice = xc(ator).falas?.apice;
    if (apice) c.ev.push({ t: 'fala', id: ator.id, texto: apice });
  }

  if (p.ofensiva) {
    let multGolpe = 1;
    // união: +pct% de poder por aliado vivo que paga `aura`
    for (const f of fx) {
      if (f.t !== 'uniao') continue;
      for (const a of vivos(c.e, ator.lado)) {
        if (a.id === ator.id) continue;
        const custo = f.aura ?? 0;
        if (a.aura < custo) continue;
        if (custo) { a.aura -= custo; c.ev.push({ t: 'recurso', id: a.id, rec: 'aura', delta: -custo }); }
        multGolpe += f.pct / 100;
      }
    }
    let anulada = false;
    // Choque: técnica de feixe com alvo único — disputa de martelar
    const alvoQ = no.choque && p.alvos.length === 1 && p.alvos[0].lado !== ator.lado && p.alvos[0].vivo ? p.alvos[0] : undefined;
    if (alvoQ) {
      const forcaBase = (k: Combatente): number => N.CHOQUE_FORCA[k.patente ?? 'comum'] + (c.rng() - 0.5) * N.CHOQUE_FORCA_VAR;
      const forcaAtor = ator.controle === 'ia' ? forcaBase(ator) : (rAtor?.forca ?? 0);
      const rAlvo = respostas.find((r) => r.combatente === alvoQ.id);
      const ops = alvoQ.nos.filter((id) => !!tecnica(id)?.choque && !motivoBloqueio(c.e, alvoQ, tecnicaDe(alvoQ, id)));
      let noAlvo: NoGrafo | undefined;
      if (alvoQ.controle === 'ia') {
        if ((alvoQ.patente === 'elite' || alvoQ.patente === 'chefe') && ops.length) {
          noAlvo = tecnicaDe(alvoQ, ops.reduce((m, id) => ((tecnicaDe(alvoQ, id).poder ?? 0) > (tecnicaDe(alvoQ, m).poder ?? 0) ? id : m)));
        }
      } else if (rAlvo?.choque && ops.includes(rAlvo.choque)) noAlvo = tecnicaDe(alvoQ, rAlvo.choque);
      const forcaAlvo = alvoQ.controle === 'ia' ? forcaBase(alvoQ) : (rAlvo?.forca ?? 0);
      if (noAlvo) {
        pagar(c, alvoQ, noAlvo);
        const pA = (no.poder ?? 0) * (0.5 + forcaAtor);
        const pB = (noAlvo.poder ?? 0) * (0.5 + forcaAlvo);
        const atorVence = pA >= pB;
        const margem = Math.abs(pA - pB) / Math.max(pA, pB, 1e-9);
        const mult = 1 + Math.min(N.CHOQUE_MARGEM_MAX, margem);
        c.ev.push({ t: 'choque', ator: ator.id, alvo: alvoQ.id, noAtor: no.id, noAlvo: noAlvo.id, forcaAtor, forcaAlvo, vencedor: atorVence ? ator.id : alvoQ.id });
        if (atorVence) multGolpe *= mult;
        else {
          anulada = true;
          // a do perdedor é anulada; a do vencedor atinge com o bônus da margem
          const r = golpear(c, alvoQ, ator, noAlvo, { poder: (noAlvo.poder ?? 0) * mult, fracao: 1, idx: 0, timing: 'falha', primeiro: true, semTiming: true });
          if (r.acertou) aplicarLista(c, alvoQ, [ator], noAlvo.efeitos, noAlvo, true, new Map([[ator.id, r.hp]]));
        }
      } else if (ator.patente === 'chefe' || rAlvo?.choque === '') {
        // só resistiu (martela sem técnica): reduz o dano do ator
        multGolpe *= 1 - N.CHOQUE_RESISTE * prender(forcaAlvo, 0, 1);
        c.ev.push({ t: 'choque', ator: ator.id, alvo: alvoQ.id, noAtor: no.id, forcaAtor, forcaAlvo, vencedor: ator.id });
      } else {
        // ninguém chocou: resolve normal; a força do ator rende até +15%
        multGolpe *= 1 + N.FORCA_SEM_CHOQUE * prender(forcaAtor, 0, 1);
      }
    } else if (rAtor?.forca !== undefined) {
      // sem Choque: `forca` do ator dá até +15% de dano
      multGolpe *= 1 + N.FORCA_SEM_CHOQUE * prender(rAtor.forca, 0, 1);
    }
    const nGolpes = Math.max(1, no.golpes ?? 1);
    const ric = fx.find((f) => f.t === 'ricochete');
    const ordemDef = new Map<string, number>();
    const aparos = new Map<string, { n: number; perfeitos: number }>();
    const familia = animPadrao(no).familia;
    const certeiroFx = fx.some((f) => f.t === 'certeiro');
    const mentalFx = no.tipo === 'mental';
    (anulada ? [] : p.golpes).forEach((g, k) => {
      const alvo = achar(c.e, g.alvo);
      const iDef = ordemDef.get(alvo.id) ?? 0;
      ordemDef.set(alvo.id, iDef + 1);
      const humano = alvo.controle !== 'ia'; // defesa: alvos controlados por jogador/mestre, de qualquer lado
      let defesa = humano ? respostas.find((r) => r.combatente === alvo.id)?.defesa?.[iDef] : undefined;
      // defesa de tipo diferente do pedido no telégrafo vale 'nenhuma'
      const pedida = defesaPedida({ aparavel: mentalFx ? false : undefined, esquivavel: certeiroFx || temCond(alvo, 'enraizado') ? false : undefined }, familia);
      if (defesa && pedida && defesa.tipo !== 'nenhuma' && defesa.tipo !== pedida) defesa = undefined;
      const ap = aparos.get(alvo.id) ?? { n: 0, perfeitos: 0 };
      ap.n++;
      aparos.set(alvo.id, ap);
      const ricochete = g.i >= nGolpes && ric?.t === 'ricochete';
      const r = golpear(c, ator, alvo, no, {
        poder: (ricochete && ric?.t === 'ricochete' ? (no.poder ?? 0) * Math.pow(ric.mult, g.i - nGolpes + 1) : (no.poder ?? 0) / nGolpes) * multGolpe,
        fracao: ricochete ? 1 : 1 / nGolpes,
        idx: g.i, timing: rAtor?.ataque?.[k] ?? 'falha', defesa, primeiro: !atingidos.has(alvo.id),
      });
      if (defesa?.tipo === 'aparar' && defesa.q === 'perfeito' && no.tipo !== 'mental') ap.perfeitos++;
      if (r.acertou) { atingidos.add(alvo.id); dano.set(alvo.id, (dano.get(alvo.id) ?? 0) + r.hp); }
    });
    if (!anulada) {
      // efeitos nos alvos atingidos; efeitos próprios sempre
      const tocados = [...new Set(p.golpes.map((g) => g.alvo))].map((id) => achar(c.e, id)).filter((a) => atingidos.has(a.id));
      aplicarLista(c, ator, tocados, fx, no, true, dano, new Set<Efeito['t']>(['quebra']));
      const eco = fx.find((f) => f.t === 'eco');
      if (eco?.t === 'eco' && atingidos.size && ator.vivo) (xc(ator).ecos ??= []).push({ no: no.id, alvo: p.alvos[0].id, pct: eco.pct });
      // contra-ataque: todos os golpes da ação aparados com perfeição
      for (const [id, ap] of aparos) {
        const def = achar(c.e, id);
        if (ap.n > 0 && ap.perfeitos === ap.n && def.vivo && ator.vivo && !incapaz(def)) {
          const arma = noAtacar(def);
          const bruto = (arma.poder ?? 0) * escalaAtaque(c, def, arma) * N.CONTRA_ATAQUE_MULT;
          danoDireto(c, def, ator, bruto, 'fis', (v) => ({ t: 'contraAtaque', ator: def.id, alvo: ator.id, v }));
        }
      }
      // voto alvoJurado: trava a mira no primeiro inimigo atingido depois do voto, até ele cair
      if (!xc(ator).alvoJurado && restricoesDe(ator).some((r) => r.t === 'alvoJurado')) {
        const primeiro = p.golpes.map((g) => g.alvo).find((id) => atingidos.has(id) && achar(c.e, id).lado !== ator.lado);
        if (primeiro) xc(ator).alvoJurado = primeiro;
      }
    }
  } else {
    if (no.tipo === 'cura' && (no.poder ?? 0) > 0) {
      const m = modsDe(c.e, ator, { no });
      const v = (no.poder ?? 0) * (N.ESCALA_BASE + attrDe(c.e, ator, no.attr ?? 'SAB', { no }) / 100) * (1 + m.cura / 100);
      for (const a of p.alvos) curar(c, ator, a, v);
    }
    if (no.tipo === 'voto' && no.voto) {
      (ator.votos ??= []).push(no.id);
      c.ev.push({ t: 'voto', id: ator.id, no: no.id });
    }
    if (no.tipo === 'forma' && no.forma) {
      if (ator.forma) {
        const antiga = tecnica(ator.forma.no);
        if ((antiga?.forma?.estagio || no.forma.estagio) && mesmaCadeia(ator.forma.no, no.id)) {
          // troca de estágio na mesma cadeia: a nova substitui sem cobrar o `fim` da anterior
          const f = ator.forma;
          ator.forma = undefined;
          xc(ator).formaNova = false;
          c.ev.push({ t: 'forma', id: ator.id, no: f.no, ativa: false });
          recalcular(c.e, ator);
        } else encerrarForma(c, ator);
      }
      ator.forma = { no: no.id, turnos: no.forma.turnos };
      xc(ator).formaNova = true;
      c.ev.push({ t: 'forma', id: ator.id, no: no.id, ativa: true });
      recalcular(c.e, ator);
    }
    if (no.dominio) ativarDominio(c, ator, no); // também domínios menores (tipo não-'dominio' com campo `dominio`)
    aplicarLista(c, ator, p.alvos, fx, no, false);
  }
  return fx.some((f) => f.t === 'turnoExtra');
}

function rodarEcos(c: Ctx, ator: Combatente, ecos: NonNullable<ReturnType<typeof xc>['ecos']>): void {
  for (const eco of ecos) {
    if (!ator.vivo) return;
    const base = tecnica(eco.no);
    if (!base) continue;
    const no = tecnicaDe(ator, eco.no);
    let alvo = c.e.combatentes.find((k) => k.id === eco.alvo);
    if (!alvo?.vivo) alvo = vivos(c.e, oposto(ator.lado))[0];
    if (!alvo) return;
    const r = golpear(c, ator, alvo, no, { poder: ((no.poder ?? 0) * eco.pct) / 100, fracao: 1, idx: 0, timing: 'falha', primeiro: false, semTiming: true });
    if (r.acertou) {
      const semEco = (no.efeitos ?? []).filter((f) => f.t !== 'eco' && f.t !== 'turnoExtra');
      aplicarLista(c, ator, [alvo], semEco, no, true, new Map([[alvo.id, r.hp]]), new Set<Efeito['t']>(['quebra']));
    }
  }
}

// =====================================================================================
// fim de turno, fila, fim de batalha
// =====================================================================================
function fimDeTurno(c: Ctx, k: Combatente): void {
  if (!k.vivo) return;
  // tiques
  for (const q of [...k.conds]) {
    if (!k.vivo) return;
    const tq = COND[q.cond].tique;
    if (tq) {
      if (tq > 0) {
        const v = Math.max(1, Math.round(k.hpMax * tq * (k.patente ? NC.TIQUE_PATENTE[k.patente] : 1)));
        const origem = q.origem ? c.e.combatentes.find((o) => o.id === q.origem) : undefined;
        ferir(c, k, v, origem, (hp) => ({ t: 'tique', alvo: k.id, cond: q.cond, v: hp }));
      } else {
        const v = Math.min(k.hpMax - k.hp, Math.max(1, Math.round(k.hpMax * -tq)));
        k.hp += v;
        c.ev.push({ t: 'tique', alvo: k.id, cond: q.cond, v: -v }); // negativo = cura
      }
    }
    if (q.cond === 'maldicao' && k.san > 0) {
      const v = perderSan(c, k, NC.MALDICAO_SAN);
      if (v > 0) c.ev.push({ t: 'recurso', id: k.id, rec: 'san', delta: -v });
    }
  }
  if (!k.vivo) return;
  // selos
  for (const s of [...k.selos]) {
    if (!k.vivo) return;
    s.turnos--;
    if (s.turnos > 0) continue;
    k.selos = k.selos.filter((o) => o !== s);
    const origem = c.e.combatentes.find((o) => o.id === s.origem);
    danoDireto(c, origem, k, s.poder, s.elemento, (v) => ({ t: 'selo', alvo: k.id, detonou: true, v }));
  }
  if (!k.vivo) return;
  // durações
  for (const q of [...k.conds] as CondX[]) {
    if (q.nova) { delete q.nova; continue; }
    if (q.turnos >= NC.SEM_FIM) continue;
    q.turnos--;
    if (q.turnos <= 0) removerCond(c, k, q.cond);
  }
  // forma: dreno e duração
  const x = xc(k);
  if (k.forma) {
    if (x.formaNova) x.formaNova = false;
    else {
      const dreno = tecnica(k.forma.no)?.forma?.dreno;
      let acabou = false;
      if (dreno) {
        if (dreno.rec === 'hp') {
          if (k.hp <= dreno.v) acabou = true; else k.hp -= dreno.v;
        } else if (k[dreno.rec] < dreno.v) acabou = true;
        else if (dreno.rec === 'san') perderSan(c, k, dreno.v);
        else k.aura -= dreno.v;
        if (!acabou) c.ev.push({ t: 'recurso', id: k.id, rec: dreno.rec, delta: -dreno.v });
      }
      if (k.forma) {
        k.forma.turnos--;
        if (acabou || k.forma.turnos <= 0) encerrarForma(c, k);
      }
    }
  }
  // domínio: pulso e duração
  const d = c.e.dominio;
  if (d && d.dono === k.id) {
    const ex = xe(c.e);
    if (ex.dominioNovo) ex.dominioNovo = false;
    else {
      const no = tecnica(d.no);
      if (no?.dominio?.pulso) {
        // sem `em`: efeitos próprios caem nos aliados do dono; o resto, nos inimigos
        for (const f of no.dominio.pulso) {
          const em = 'em' in f ? f.em : undefined;
          if (em) aplicarLista(c, k, vivos(c.e, oposto(k.lado)), [f], no, false);
          else if (f.t === 'acumular' || efeitoProprio(f)) for (const a of vivos(c.e, k.lado)) aplicarEfeito(c, k, a, f, no, 0);
          else for (const a of vivos(c.e, oposto(k.lado))) aplicarEfeito(c, k, a, f, no, 0);
        }
      }
      d.turnos--;
      if (d.turnos <= 0 && c.e.dominio === d) encerrarDominio(c);
    }
  }
  if (x.guardando) {
    x.guardando.turnos--;
    if (x.guardando.turnos <= 0) x.guardando = undefined;
  }
  // votos com preço: cobrado a cada turno próprio
  for (const vid of k.votos ?? []) {
    const r = tecnica(vid)?.voto?.restricao;
    if (r?.t !== 'preco' || !k.vivo) continue;
    if (r.rec === 'hp') {
      const v = Math.min(r.v, k.hp - 1);
      k.hp -= Math.max(0, v);
      if (v > 0) c.ev.push({ t: 'recurso', id: k.id, rec: 'hp', delta: -v });
    } else if (r.rec === 'san') {
      const v = perderSan(c, k, r.v);
      if (v > 0) c.ev.push({ t: 'recurso', id: k.id, rec: 'san', delta: -v });
    } else {
      const v = Math.min(r.v, k.aura);
      k.aura -= v;
      if (v > 0) c.ev.push({ t: 'recurso', id: k.id, rec: 'aura', delta: -v });
    }
  }
  // invocações deste invocador: duram N turnos DELE
  let sumiuInvocacao = false;
  for (const a of [...c.e.combatentes]) {
    const ax = xc(a);
    if (!a.vivo || ax.invocador !== k.id) continue;
    if (ax.invocaNova) { delete ax.invocaNova; continue; }
    ax.invocaTurnos = (ax.invocaTurnos ?? 1) - 1;
    if (ax.invocaTurnos <= 0) {
      c.ev.push({ t: 'saiu', id: a.id });
      c.e.combatentes.splice(c.e.combatentes.indexOf(a), 1);
      sumiuInvocacao = true;
    }
  }
  if (sumiuInvocacao) c.ev.push({ t: 'fila', ordem: previsaoFila(c.e, Math.max(8, vivos(c.e).length)) });
  recalcular(c.e, k);
}

function verificarFim(c: Ctx): boolean {
  const e = c.e;
  if (e.fim) return true;
  const h = vivos(e, 'herois').length;
  const i = vivos(e, 'inimigos').length;
  if (h > 0 && i > 0) return false;
  encerrar(c, h > 0 ? 'vitoria' : 'derrota');
  return true;
}
function encerrar(c: Ctx, resultado: 'vitoria' | 'derrota' | 'fuga'): void {
  const e = c.e;
  e.fim = resultado;
  e.daVez = null;
  // XP: soma dos inimigos caídos; é o valor que CADA herói recebe
  const xp = resultado === 'vitoria' ? e.combatentes.filter((k) => k.lado === 'inimigos' && !k.vivo).reduce((s, k) => s + xc(k).xp, 0) : 0;
  for (const k of e.combatentes) {
    if (temCond(k, 'aflicao')) k.san = Math.max(k.san, Math.round(k.sanMax * N.AFLICAO_VOLTA));
  }
  c.ev.push({ t: 'fim', resultado, xp });
}

/** Avança a fila até alguém que possa agir (ou até o fim). Emite 'fila' e 'turno'. */
function avancar(c: Ctx): void {
  const e = c.e;
  for (let guarda = 0; guarda < 500; guarda++) {
    if (verificarFim(c)) return;
    const k = proximo(e)!;
    const base = k.espera;
    for (const o of e.combatentes) if (o.vivo) o.espera -= base;
    e.daVez = k.id;
    const ex = xe(e);
    if (xc(k).extraUsado) { /* turno extra: mesma rodada */ } else if (ex.agiram.includes(k.id)) { e.rodada++; ex.agiram = [k.id]; } else ex.agiram.push(k.id);
    const x = xc(k);
    x.defendendo = false;

    let perdeu: string | null = null;
    const inc = incapaz(k);
    if (inc === 'quebrado') perdeu = 'Quebrado';
    else if (inc) perdeu = ROTULO[inc] ?? inc;
    else {
      const par = COND.paralisia.chancePerderVez ?? 0;
      if (temCond(k, 'paralisia') && sorte(c.rng, par)) perdeu = ROTULO.paralisia!;
      else if (x.carga && x.carga.turnos > 0) { x.carga.turnos--; perdeu = 'Concentrando'; }
    }
    if (!perdeu) {
      c.ev.push({ t: 'fila', ordem: previsaoFila(e, Math.max(8, vivos(e).length)) });
      c.ev.push({ t: 'turno', id: k.id, rodada: e.rodada });
      gatilho(c, k, 'turno');
      if (!k.vivo || e.fim) continue;
      return;
    }
    c.ev.push({ t: 'turno', id: k.id, rodada: e.rodada });
    c.ev.push({ t: 'acao', ator: k.id, tipo: 'passar', nome: perdeu, alvos: [] });
    if (perdeu !== 'Concentrando') x.carga = undefined;
    if (inc === 'quebrado') {
      k.quebrado--;
      if (k.quebrado <= 0) { k.quebrado = 0; k.quebra = k.quebraMax; c.ev.push({ t: 'recuperou', alvo: k.id }); }
    }
    x.extraUsado = false;
    fimDeTurno(c, k);
    if (k.vivo) k.espera += ((perdeu === 'Concentrando' ? N.CT_CARGA : N.CT_PERDEU_VEZ) * 100) / velocidade(e, k);
  }
  throw new Error('motor: fila não avançou (laço de turnos perdidos)');
}
const ROTULO: Partial<Record<Condicao, string>> = {
  atordoado: 'Atordoado', congelado: 'Congelado', derrubado: 'Derrubado', sono: 'Dormindo', paralisia: 'Paralisado',
};

// =====================================================================================
// resolver
// =====================================================================================
export function resolver(e: EstadoBatalha, cmd: Comando, respostas: RespostaTiming[], rng: Rng): EventoBatalha[] {
  const p = planejar(e, cmd);
  const c = novoCtx(e, rng);
  const ator = p.ator;
  const x = xc(ator);
  const ecos = x.ecos ?? [];
  x.ecos = undefined;
  const cargaAntiga = x.carga;
  x.carga = undefined;
  let ct: number = N.CT_PADRAO;
  let extra = false;

  c.ev.push({ t: 'acao', ator: ator.id, tipo: cmd.tipo, no: cmd.tipo === 'tecnica' ? cmd.no : undefined, nome: p.nome, alvos: p.no ? p.alvos.map((a) => a.id) : [] });
  if (cmd.tipo === 'defender') {
    x.defendendo = true;
    ganharLimite(c, ator, N.DEFENDER_LIMITE);
    ct = N.CT_DEFENDER;
  } else if (cmd.tipo === 'passar') ct = N.CT_PASSAR;
  else if (cmd.tipo === 'fugir') {
    if (sorte(rng, chanceFuga(e, ator))) { encerrar(c, 'fuga'); return c.ev; }
    ct = N.CT_FUGIR_FALHA;
  } else {
    const no = p.no!;
    if (p.concentrando) {
      pagar(c, ator, no);
      x.carga = { no: no.id, alvos: p.alvos.map((a) => a.id), turnos: (no.carga ?? 1) - 1 };
      ct = N.CT_CARGA;
    } else {
      if (!(p.cargaPronta && cargaAntiga) && cmd.tipo === 'tecnica') pagar(c, ator, no);
      if (ator.vivo) extra = executar(c, p, respostas);
      ct = no.ct ?? (no.tipo === 'voto' ? N.CT_VOTO : N.CT_PADRAO);
    }
  }
  if (ecos.length && ator.vivo && !e.fim) rodarEcos(c, ator, ecos);
  fimDeTurno(c, ator);
  if (ator.vivo) {
    if (extra && !x.extraUsado) {
      x.extraUsado = true;
      // turno extra: fica na frente de todos
      ator.espera = Math.min(...vivos(e).map((k) => k.espera)) - 0.001;
    } else {
      x.extraUsado = false;
      ator.espera += (ct * 100) / velocidade(e, ator);
    }
  }
  avancar(c);
  return c.ev;
}

// =====================================================================================
// criar batalha
// =====================================================================================
function combatenteDeInimigo(def: NonNullable<ReturnType<typeof inimigo>>, id: string, nome: string, lado: Combatente['lado']): Combatente {
  for (const n of def.nos) if (!tecnica(n)) throw new Error(`bestiário: inimigo '${def.id}' campo nos: técnica '${n}' não existe`);
  const san = Math.round(derivarAttrs(def.attrs).sanMax * N.SAN_PATENTE[def.patente]);
  const k: Combatente = {
    id, nome, lado, controle: 'ia', patente: def.patente, attrs: { ...def.attrs },
    hp: def.hpMax, hpMax: def.hpMax, aura: def.auraMax, auraMax: def.auraMax, san, sanMax: san, limite: 0,
    quebra: def.quebraMax, quebraMax: def.quebraMax, quebrado: 0, escudo: 0,
    fraquezas: [...def.fraquezas], resistencias: [...def.resistencias], nos: [...def.nos], arma: { ...def.arma },
    conds: [], selos: [], espera: 0, vivo: true, visual: { ...def.visual }, def: def.id,
  };
  const x = xc(k);
  x.xp = def.xp;
  x.def = def.id;
  x.falas = def.falas;
  recalcular(null, k);
  k.hp = k.hpMax; k.aura = k.auraMax; k.san = k.sanMax;
  return k;
}

export function criarBatalha(cfg: ConfigBatalha, rng: Rng): { estado: EstadoBatalha; eventos: EventoBatalha[] } {
  if (!cfg.herois.length) throw new Error('criarBatalha: campo herois vazio');
  if (!cfg.inimigos.length) throw new Error('criarBatalha: campo inimigos vazio');
  const combatentes: Combatente[] = [];
  for (const f of cfg.herois) {
    const d = derivarAttrs(f.attrs);
    const cheio = derivarFicha(f);
    const k: Combatente = {
      id: f.id, nome: f.nome, lado: 'herois', controle: 'jogador', dono: f.dono, attrs: { ...f.attrs },
      hp: f.hp, hpMax: d.hpMax, aura: f.aura, auraMax: d.auraMax, san: f.san, sanMax: d.sanMax, limite: 0,
      quebrado: 0, escudo: 0, fraquezas: [], resistencias: [],
      // ids que não existem (mais) no grafo são ignorados em combate
      nos: f.nos.filter((n) => tecnica(n)), arma: { ...f.arma }, conds: [], selos: [], espera: 0, vivo: true, visual: { ...f.visual },
    };
    const x = xc(k);
    x.vinculos = [...f.vinculos];
    recalcular(null, k);
    // ficha cheia entra cheia mesmo que passivas com escopo de forma etc. mudem o teto
    k.hp = f.hp >= cheio.hpMax ? k.hpMax : prender(f.hp, 1, k.hpMax);
    k.aura = f.aura >= cheio.auraMax ? k.auraMax : prender(f.aura, 0, k.auraMax);
    k.san = f.san >= cheio.sanMax ? k.sanMax : prender(f.san, 0, k.sanMax);
    combatentes.push(k);
  }
  const total = new Map<string, number>();
  for (const d of cfg.inimigos) total.set(d.id, (total.get(d.id) ?? 0) + 1);
  const visto = new Map<string, number>();
  cfg.inimigos.forEach((d, i) => {
    const n = (visto.get(d.id) ?? 0) + 1;
    visto.set(d.id, n);
    const nome = (total.get(d.id) ?? 1) > 1 ? `${d.nome} ${String.fromCharCode(64 + n)}` : d.nome;
    combatentes.push(combatenteDeInimigo(d, `${d.id}-${i + 1}`, nome, 'inimigos'));
  });
  const estado: EstadoBatalha = { id: cfg.id, rodada: 1, combatentes, daVez: null, cenario: cfg.cenario };
  xe(estado);
  for (const k of combatentes) {
    k.espera = turnoDe(estado, k) * (N.ESPERA_INI_MIN + rng() * N.ESPERA_INI_VAR) * (cfg.vantagem === k.lado ? N.VANTAGEM : 1);
  }
  const c = novoCtx(estado, rng);
  c.ev.push({ t: 'inicio', estado });
  // falas de entrada (elite/chefe com `falas.entrada` na ficha do bestiário)
  for (const k of combatentes) {
    const entrada = xc(k).falas?.entrada;
    if (entrada && (k.patente === 'elite' || k.patente === 'chefe')) c.ev.push({ t: 'fala', id: k.id, texto: entrada });
  }
  for (const k of combatentes) {
    if (k.san <= 0 && k.sanMax > 0) perderSan(c, k, 0);
    gatilho(c, k, 'inicio');
  }
  avancar(c);
  return { estado, eventos: c.ev };
}

export { ID_ATACAR };

/** Dano médio esperado de `no` contra `alvo` (para a IA e a simulação). Não altera o estado. */
export function estimarDano(e: EstadoBatalha, ator: Combatente, alvo: Combatente, no: NoGrafo): number {
  const c = novoCtx(e, () => 0.5);
  const chance = (no.efeitos?.some((f) => f.t === 'certeiro') ? 100 : chanceAcerto(e, ator, alvo, no)) / 100;
  const n = Math.max(1, no.golpes ?? 1);
  const perfurar = no.efeitos?.reduce((m, f) => (f.t === 'perfurar' ? Math.max(m, f.pct) : m), 0) ?? 0;
  const bruto = ((no.poder ?? 0) / n) * escalaAtaque(c, ator, no);
  const r = receber(c, alvo, bruto, no.elemento, { perfurar, fracao: 1 / n, no });
  return chance * r.v * n * (no.tipo === 'mental' ? 0.6 : 1);
}
export { ehOfensiva };
