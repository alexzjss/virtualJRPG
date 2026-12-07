// Texto legível das regras: transforma efeitos e nós do grafo em frases em português.
import type { AlvoFx, Condicao, Efeito, Mods, NoGrafo, Gatilho, Restricao } from '../../shared/tipos';
import { NOME_ALVO, NOME_ATRIBUTO, NOME_COND, NOME_ELEMENTO, NOME_RECURSO, NOME_SETOR, NOME_TIPO, consultarTecnica, liberacaoExigida, nomeForma } from './base';

const EM: Record<AlvoFx, string> = { alvo: 'no alvo', self: 'em si', aliados: 'nos aliados', inimigos: 'nos inimigos' };
const em = (a?: AlvoFx): string => (a && a !== 'alvo' ? ` ${EM[a]}` : '');
const turnos = (n: number): string => (n === 1 ? '1 turno' : `${n} turnos`);
const vezes = (m: number): string => `×${String(Math.round(m * 100) / 100).replace('.', ',')}`;
const sinal = (v: number): string => (v > 0 ? `+${v}` : `${v}`);
const cond = (c: Condicao | 'selo'): string => (c === 'selo' ? 'Selo' : NOME_COND[c] ?? c);

/** Uma frase curta para cada tipo de Efeito do contrato. */
export function descreverEfeito(e: Efeito): string {
  switch (e.t) {
    case 'cond': {
      const chance = e.chance !== undefined && e.chance < 100 ? ` (${e.chance}% de chance)` : '';
      return `Aplica ${cond(e.cond)}${em(e.em)} por ${turnos(e.turnos)}${chance}`;
    }
    case 'acumular':
      return `Acumula ${e.n} de ${cond(e.cond)}${em(e.em ?? 'self')}`;
    case 'empurrar':
      return `Atrasa o alvo na fila em ${e.v}% de um turno`;
    case 'acelerar':
      return `Adianta${e.em && e.em !== 'self' ? ` ${EM[e.em].replace(/^n/, '')}` : ''} na fila em ${e.v}% de um turno`;
    case 'selo':
      return `Grava um Selo que detona em ${turnos(e.turnos)} (poder ${e.poder})`;
    case 'detonar':
      return `Consome ${cond(e.oque)} do alvo e causa dano extra (poder ${e.poder})`;
    case 'drenar':
      return `Drena ${e.pct}% do dano como ${NOME_RECURSO[e.rec]}`;
    case 'ganhar':
      return `Recupera ${e.v} de ${NOME_RECURSO[e.rec]}${em(e.em ?? 'self')}`;
    case 'perder':
      return `O alvo perde ${e.v} de ${NOME_RECURSO[e.rec]}`;
    case 'escudo':
      return `Escudo de ${e.v}${em(e.em ?? 'self')}`;
    case 'purificar':
      return `Remove condições negativas${em(e.em)}`;
    case 'dissipar':
      return 'Remove os bônus do alvo';
    case 'reviver':
      return `Revive um aliado caído com ${e.pct}% do HP`;
    case 'perfurar':
      return `Ignora ${e.pct}% da defesa`;
    case 'certeiro':
      return 'Certeiro: não erra nem pode ser esquivado (pode ser aparado)';
    case 'executar':
      return `Executa: ${vezes(e.mult)} contra alvos com ${e.hpPct}% de HP ou menos`;
    case 'contra':
      return `${vezes(e.mult)} contra alvos com ${cond(e.cond)}`;
    case 'ricochete':
      return `Ricocheteia em mais ${e.n} ${e.n === 1 ? 'alvo' : 'alvos'} (${vezes(e.mult)} a cada salto)`;
    case 'eco':
      return `Eco: repete o golpe com ${e.pct}% no próximo turno`;
    case 'furia':
      return `Fúria: até ${vezes(e.mult)} conforme o HP que falta`;
    case 'quebra':
      return `${sinal(e.v)} de dano na barra de Quebra`;
    case 'guardar':
      return `Recebe os golpes no lugar do alvo por ${turnos(e.turnos)}`;
    case 'turnoExtra':
      return 'Concede um turno extra';
    case 'invocar':
      return `Invoca ${consultarTecnica(e.id)?.nome ?? e.id.replace(/-/g, ' ')}`;
    case 'golpe': {
      const alvo = e.em === 'inimigos' ? 'em todos os inimigos' : e.em === 'alvo' ? 'no alvo' : 'em quem atacou';
      return `Golpe automático ${alvo} (poder ${e.poder}${e.elemento ? `, ${NOME_ELEMENTO[e.elemento] ?? e.elemento}` : ''})`;
    }
    case 'uniao':
      return `União: +${e.pct}% de poder por aliado de pé${e.aura ? ` que pague ${e.aura} de Aura` : ''}`;
    default: {
      // se o contrato ganhar um tipo novo, o TypeScript acusa aqui
      const nunca: never = e;
      return String((nunca as { t?: string }).t ?? 'efeito');
    }
  }
}

const ROTULO_MOD: Record<Exclude<keyof Mods, 'attrs'>, { nome: string; pct?: boolean }> = {
  atk: { nome: 'Ataque' }, def: { nome: 'Defesa' }, agi: { nome: 'Velocidade' }, acerto: { nome: 'Acerto', pct: true },
  crit: { nome: 'Crítico', pct: true }, danoAura: { nome: 'Dano de Aura', pct: true }, cura: { nome: 'Cura', pct: true },
  quebra: { nome: 'Quebra', pct: true }, limiteGanho: { nome: 'Ganho de Limite', pct: true },
  hpMax: { nome: 'HP máx' }, auraMax: { nome: 'Aura máx' }, sanMax: { nome: 'Sanidade máx' },
};

/** "+10 Ataque, +5% Crítico, +3 Força" */
export function descreverMods(m: Mods | undefined): string {
  if (!m) return '';
  const partes: string[] = [];
  for (const k of Object.keys(ROTULO_MOD) as (keyof typeof ROTULO_MOD)[]) {
    const v = m[k];
    if (typeof v === 'number' && v !== 0) partes.push(`${sinal(v)}${ROTULO_MOD[k].pct ? '%' : ''} ${ROTULO_MOD[k].nome}`);
  }
  if (m.attrs) {
    for (const [a, v] of Object.entries(m.attrs)) {
      if (v) partes.push(`${sinal(v)} ${NOME_ATRIBUTO[a as keyof typeof NOME_ATRIBUTO] ?? a}`);
    }
  }
  return partes.join(', ');
}

/** A restrição de um Voto em uma frase: o preço do juramento. */
export function descreverRestricao(r: Restricao): string {
  switch (r.t) {
    case 'semDefender': return 'Não defende, não apara, não esquiva';
    case 'semCura': return 'Não usa nem recebe cura';
    case 'semFugir': return 'Não foge';
    case 'soElemento': return `Só técnicas de ${NOME_ELEMENTO[r.elemento] ?? r.elemento} (e Atacar)`;
    case 'soTipo': return `Só técnicas de ${(NOME_TIPO[r.tipo] ?? r.tipo).toLowerCase()} (e Atacar)`;
    case 'semTipo': return `Abre mão das técnicas de ${(NOME_TIPO[r.tipo] ?? r.tipo).toLowerCase()}`;
    case 'alvoJurado': return 'Alvo jurado: só ataca o primeiro inimigo que ferir, até ele cair';
    case 'hpAbaixo': return `Os bônus só valem com HP abaixo de ${r.pct}%`;
    case 'preco': return `Paga ${r.v} de ${NOME_RECURSO[r.rec]} a cada turno próprio`;
    default: {
      const nunca: never = r;
      return String((nunca as { t?: string }).t ?? 'restrição');
    }
  }
}

const NOME_GATILHO: Record<Gatilho, string> = {
  inicio: 'No início da batalha', turno: 'A cada turno', hpBaixo: 'Com HP baixo', abate: 'Ao abater um inimigo',
  critico: 'Ao acertar um crítico', fraqueza: 'Ao acertar uma fraqueza', ferido: 'Ao ser ferido', golpeFatal: 'Ao sofrer um golpe fatal',
  aparoPerfeito: 'Ao aparar com perfeição', esquivaPerfeita: 'Ao esquivar com perfeição', aliadoCai: 'Quando um aliado cai',
  quebrar: 'Ao quebrar um inimigo',
};

function descreverEscopo(escopo: string): string {
  if (escopo === 'forma') return 'enquanto transformado';
  if (escopo.startsWith('arma:')) return `com arma de ${escopo.slice(5)}`;
  const nome = (NOME_ELEMENTO as Record<string, string>)[escopo];
  return nome ? `em técnicas de ${nome}` : escopo;
}

/** "4 Aura · 2 San · 10% HP" (vazio se não custa nada) */
export function descreverCusto(c: { aura?: number; san?: number; hpPct?: number } | undefined): string {
  if (!c) return '';
  const p: string[] = [];
  if (c.aura) p.push(`${c.aura} Aura`);
  if (c.san) p.push(`${c.san} San`);
  if (c.hpPct) p.push(`${c.hpPct}% HP`);
  return p.join(' · ');
}

/** Linhas legíveis com os números e os efeitos do nó (sem nome nem descrição). */
export function descreverNo(no: NoGrafo): string[] {
  const l: string[] = [];
  const numeros: string[] = [];
  if (no.numero) l.push(`${nomeForma(no.numero)} do Estilo de ${NOME_SETOR[no.setor] ?? no.setor}`);
  if (no.poder) numeros.push(`Poder ${no.poder}${no.golpes && no.golpes > 1 ? ` em ${no.golpes} golpes` : ''}`);
  else if (no.golpes && no.golpes > 1) numeros.push(`${no.golpes} golpes`);
  if (no.attr) numeros.push(`usa ${NOME_ATRIBUTO[no.attr]}`);
  numeros.push(`elemento ${NOME_ELEMENTO[no.elemento] ?? no.elemento}`);
  l.push(numeros.join(' · '));
  if (no.alvo) l.push(`Alvo: ${NOME_ALVO[no.alvo]}`);
  const custo = descreverCusto(no.custo);
  if (custo) l.push(`Custo: ${custo}`);
  if (no.ct !== undefined && no.ct !== 100) l.push(`Tempo na fila: ${no.ct} (${no.ct < 100 ? 'age de novo mais cedo' : 'demora a agir de novo'})`);
  if (no.carga) l.push(`Concentração: ${turnos(no.carga)} antes de soltar`);
  if (no.limite) l.push('Ápice: exige o Limite cheio e o consome inteiro');
  if (no.naForma) l.push(`Só na forma ${consultarTecnica(no.naForma)?.nome ?? no.naForma}`);
  if (no.infusao) l.push(`Infusão de ${NOME_ELEMENTO[no.infusao] ?? no.infusao}`);
  if (no.choque) l.push('Choque: disputa feixe contra feixe (martelar L)');
  if (no.dupla) {
    const p = [no.dupla.parceiro, no.dupla.parceiro2].filter((x): x is string => !!x).map((x) => consultarTecnica(x)?.nome ?? x);
    l.push(no.dupla.parceiro2 ? `Tripla: dois aliados de pé, com ${p.join(' e ')}` : `Dupla: um aliado de pé com ${p[0]}`);
  }
  for (const e of no.efeitos ?? []) l.push(descreverEfeito(e));
  if (no.voto) {
    const mods = descreverMods(no.voto.mods);
    l.push(`Voto até o fim da batalha${mods ? `: ${mods}` : ''}`);
    l.push(`Restrição: ${descreverRestricao(no.voto.restricao)}`);
  }

  if (no.forma) {
    const mods = descreverMods(no.forma.mods);
    l.push(`${no.forma.estagio ? `Estágio ${no.forma.estagio}` : 'Forma'} por ${turnos(no.forma.turnos)}${mods ? `: ${mods}` : ''}`);
    if (no.forma.estagio && no.forma.estagio > 1) l.push(`Substitui o estágio ${no.forma.estagio - 1}; ativado direto, custa ×1,5`);
    if (no.forma.dreno) l.push(`Dreno: ${no.forma.dreno.v} de ${NOME_RECURSO[no.forma.dreno.rec]} por turno`);
    for (const e of no.forma.fim ?? []) l.push(`Ao acabar: ${descreverEfeito(e)}`);
  }
  if (no.dominio) {
    l.push(`Domínio por ${turnos(no.dominio.turnos)}`);
    const a = descreverMods(no.dominio.aliados);
    if (a) l.push(`Aliados: ${a}`);
    const i = descreverMods(no.dominio.inimigos);
    if (i) l.push(`Inimigos: ${i}`);
    for (const e of no.dominio.pulso ?? []) l.push(`A cada turno: ${descreverEfeito(e)}`);
  }
  if (no.passiva) {
    const mods = descreverMods(no.passiva.mods);
    if (mods) l.push(`Passiva: ${mods}${no.passiva.escopo ? ` (${descreverEscopo(no.passiva.escopo)})` : ''}`);
    const g = no.passiva.gatilho;
    if (g) {
      const chance = g.chance !== undefined && g.chance < 100 ? ` (${g.chance}%)` : '';
      for (const e of g.efeitos) l.push(`${NOME_GATILHO[g.em] ?? g.em}${chance}: ${descreverEfeito(e)}`);
    }
    const amp = no.passiva.amplia;
    if (amp) {
      const partes: string[] = [];
      if (amp.poder) partes.push(`${sinal(amp.poder)} poder`);
      if (amp.golpes) partes.push(`${sinal(amp.golpes)} ${Math.abs(amp.golpes) === 1 ? 'golpe' : 'golpes'}`);
      if (amp.aura) partes.push(`${sinal(amp.aura)} de custo em Aura`);
      const alvo = consultarTecnica(amp.no)?.nome ?? amp.no;
      l.push(`Amplia ${alvo}${partes.length ? `: ${partes.join(', ')}` : ''}`);
      for (const e of amp.efeitos ?? []) l.push(`Amplia ${alvo}: ${descreverEfeito(e)}`);
    }
  }
  if (no.attrReq) {
    const req = Object.entries(no.attrReq).map(([a, v]) => `${NOME_ATRIBUTO[a as keyof typeof NOME_ATRIBUTO] ?? a} ${v}`);
    if (req.length) l.push(`Exige ${req.join(', ')}`);
  }
  if (no.despertar) l.push('Exige o Despertar do patrono');
  const tranca = liberacaoExigida(no.id);
  if (tranca) l.push(`Linha selada: exige o Vínculo de ${NOME_SETOR[tranca] ?? tranca} ou a liberação do mestre`);
  return l;
}
