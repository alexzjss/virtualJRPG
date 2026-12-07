// IA dos combatentes: cura quem está mal, usa bônus que ainda não tem, senão ataca pesando o dano esperado.
import type { Comando, Combatente, EstadoBatalha, NoGrafo, OpcaoComando, Rng } from '../shared/tipos';
import { achar, ehBonus, noAtacar, tecnicaDe, temCond, xc } from './base';
import { ehOfensiva, estimarDano, opcoes } from './motor';
import { N } from './numeros';

const escolher = <T>(rng: Rng, xs: T[]): T => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))];
const fracHp = (c: Combatente): number => c.hp / c.hpMax;

function sorteioPesado<T>(rng: Rng, itens: { item: T; peso: number }[]): T {
  const total = itens.reduce((s, i) => s + i.peso, 0);
  let r = rng() * total;
  for (const i of itens) {
    r -= i.peso;
    if (r < 0) return i.item;
  }
  return itens[itens.length - 1].item;
}

/** O bônus/efeito de suporte ainda faz falta? (usa buff "se não tem") */
function buffFazFalta(e: EstadoBatalha, c: Combatente, no: NoGrafo, alvos: Combatente[]): boolean {
  if (no.tipo === 'forma') return !c.forma;
  if (no.dominio) return !e.dominio || achar(e, e.dominio.dono).lado !== c.lado; // inclui domínios menores
  for (const f of no.efeitos ?? []) {
    const quem = 'em' in f && f.em === 'self' ? [c] : alvos;
    if (f.t === 'cond' && ehBonus(f.cond) && quem.some((a) => !temCond(a, f.cond))) return true;
    if (f.t === 'escudo' && quem.some((a) => a.escudo <= 0)) return true;
    if (f.t === 'guardar' && !xc(c).guardando) return true;
    if (f.t === 'ganhar' && f.rec === 'aura' && quem.some((a) => a.aura < a.auraMax * 0.5)) return true;
    if (f.t === 'ganhar' && f.rec === 'limite' && quem.some((a) => a.limite < N.LIMITE_MAX)) return true;
    if (f.t === 'purificar' && quem.some((a) => a.conds.some((k) => !ehBonus(k.cond) && k.cond !== 'aflicao'))) return true;
    if (f.t === 'invocar' || f.t === 'turnoExtra') return true;
  }
  return false;
}

export function decidirIA(e: EstadoBatalha, atorId: string, rng: Rng): Comando {
  const c = achar(e, atorId);
  const ops = opcoes(e, atorId).filter((o) => o.usavel);
  const cmd = (o: OpcaoComando, alvo?: string): Comando => ({
    ator: atorId, tipo: o.tipo, no: o.no,
    alvos: o.alvo === 'inimigo' || o.alvo === 'aliado' ? [alvo ?? o.alvosValidos[0]] : o.alvosValidos,
  });
  const tecs = ops.filter((o) => o.tipo === 'tecnica').map((o) => ({ o, no: tecnicaDe(c, o.no!) }));

  // carga pronta: solta
  const carga = xc(c).carga;
  if (carga && carga.turnos === 0) {
    const t = tecs.find((k) => k.o.no === carga.no);
    if (t) return cmd(t.o, carga.alvos.find((a) => t.o.alvosValidos.includes(a)));
  }

  // 1. cura aliado abaixo do limiar (ou levanta um caído)
  const curas = tecs.filter((k) => k.no.tipo === 'cura' || k.no.efeitos?.some((f) => f.t === 'reviver'));
  for (const k of curas) {
    const alvos = k.o.alvosValidos.map((id) => achar(e, id));
    const mal = alvos.filter((a) => !a.vivo || fracHp(a) < N.IA_CURA_ABAIXO).sort((a, b) => fracHp(a) - fracHp(b));
    if (mal.length && rng() < N.IA_CURA_CHANCE) return cmd(k.o, mal[0].id);
  }

  // 1b. Voto: no máximo um por luta, quando há um utilizável (bônus permanente compensa cedo)
  if (!(c.votos?.length)) {
    const voto = tecs.find((k) => k.no.tipo === 'voto');
    if (voto && rng() < N.IA_VOTO_CHANCE) return cmd(voto.o);
  }

  // 2. bônus que ainda não tem
  const buffs = tecs.filter((k) => !ehOfensiva(k.no) && k.no.tipo !== 'cura' && k.no.alvo !== 'inimigo' && k.no.alvo !== 'inimigos'
    && buffFazFalta(e, c, k.no, k.o.alvosValidos.map((id) => achar(e, id))));
  // "usa buff se não tem": sem nenhum bônus ativo a chance é alta; já com algum, baixa
  const temBonus = !!c.forma || c.conds.some((k) => ehBonus(k.cond)) || (!!e.dominio && achar(e, e.dominio.dono).lado === c.lado);
  if (buffs.length && rng() < (temBonus ? N.IA_BUFF_CHANCE_COM : N.IA_BUFF_CHANCE)) {
    const k = escolher(rng, buffs);
    const falta = k.o.alvosValidos.map((id) => achar(e, id)).filter((a) => buffFazFalta(e, c, k.no, [a]));
    return cmd(k.o, falta.length ? escolher(rng, falta).id : undefined);
  }

  // 3. ataque: peso pelo dano esperado; foca o alvo de menor HP com alguma aleatoriedade
  const candidatos: { item: Comando; peso: number }[] = [];
  const mira = (o: OpcaoComando): Combatente => {
    const alvos = o.alvosValidos.map((id) => achar(e, id));
    if (rng() < N.IA_FOCO_CHANCE) return alvos.reduce((m, a) => (a.hp < m.hp ? a : m));
    return escolher(rng, alvos);
  };
  const ataques: { o: OpcaoComando; no: NoGrafo }[] = tecs.filter((k) => ehOfensiva(k.no));
  const basico = ops.find((o) => o.tipo === 'atacar');
  if (basico) ataques.push({ o: basico, no: noAtacar(c) });
  for (const k of ataques) {
    let esperado: number;
    let alvo: string | undefined;
    if (k.no.alvo === 'inimigo') {
      const a = mira(k.o);
      alvo = a.id;
      esperado = estimarDano(e, c, a, k.no);
    } else esperado = k.o.alvosValidos.reduce((s, id) => s + estimarDano(e, c, achar(e, id), k.no), 0);
    if (k.no.limite) esperado *= 2;
    if (k.no.choque && c.patente === 'chefe') esperado *= 2; // chefes puxam o Choque
    candidatos.push({ item: cmd(k.o, alvo), peso: Math.max(0.1, esperado) ** 2 });
  }
  // penalidades sem dano (poder 0 em inimigos): valem um ataque médio se o alvo ainda não tem a condição
  const media = candidatos.length ? candidatos.reduce((s, k) => s + k.peso, 0) / candidatos.length : 1;
  for (const k of tecs) {
    if (ehOfensiva(k.no) || (k.no.alvo !== 'inimigo' && k.no.alvo !== 'inimigos')) continue;
    const conds = (k.no.efeitos ?? []).flatMap((f) => (f.t === 'cond' ? [f.cond] : []));
    const livres = k.o.alvosValidos.map((id) => achar(e, id)).filter((a) => conds.some((q) => !temCond(a, q)) || !conds.length);
    if (livres.length) candidatos.push({ item: cmd(k.o, escolher(rng, livres).id), peso: media * 0.6 });
  }
  if (candidatos.length) return sorteioPesado(rng, candidatos);
  return { ator: atorId, tipo: ops.some((o) => o.tipo === 'defender') ? 'defender' : 'passar' };
}
