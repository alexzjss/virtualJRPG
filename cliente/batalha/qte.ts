// Plano de QTE de uma ação (skill qte-storm): quantos botões, quais teclas, em que instante, e como o resultado de cada
// passo vira a `Qualidade` de cada golpe na RespostaTiming. Puro e determinístico (mesma técnica + mesmo seq = mesmo ritmo);
// a cena (index.ts) só agenda os impactos nos instantes daqui e chama `ui.qte` uma vez por ação.
import type { PassoQTE, TeclaQTE } from '../nucleo/contratos';
import type { FamiliaAnim, Qualidade, Telegrafo, TipoDefesa } from '../../shared/tipos';

/** janelas em ms */
export const JANELA = {
  ataque: { perfeito: 70, bom: 160 },
  aparar: { perfeito: 80, bom: 170 },
  esquivar: { perfeito: 130, bom: 260 },
  misto: { perfeito: 100, bom: 200 },
};
/** aviso mínimo antes do primeiro botão */
export const AVISO_MS = 700;
/** espaço mínimo entre dois botões */
export const ESPACO_MS = 460;

export interface PlanoQTE {
  modo: 'ataque' | 'defesa' | 'apice';
  passos: PassoQTE[];
  /** instante real (ms desde a chamada de ui.qte) do impacto de cada batida */
  impactos: number[];
  /** passo que vale para cada batida (-1 = nenhum) */
  passoDaBatida: number[];
  perfeitoMs: number;
  bomMs: number;
  /** sequência longa (ápice): a qualidade é a média e as estrelas contam */
  sequencia: boolean;
}

export function hashTexto(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function gerador(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}
const semente = (tel: Telegrafo): number => (hashTexto(tel.comando.no ?? tel.nome) ^ Math.imul(tel.seq + 1, 2654435761)) >>> 0;

/** teclas da sequência: nunca a mesma 3 vezes seguidas */
function sortearTeclas(n: number, rnd: () => number, leque: TeclaQTE[], ultima?: TeclaQTE): TeclaQTE[] {
  const t: TeclaQTE[] = [];
  for (let i = 0; i < n; i++) {
    let k = leque[Math.floor(rnd() * leque.length)];
    if (i >= 2 && t[i - 1] === k && t[i - 2] === k) k = leque[(leque.indexOf(k) + 1) % leque.length];
    t.push(k);
  }
  if (ultima && n > 0) {
    t[n - 1] = ultima;
    if (n >= 3 && t[n - 2] === ultima && t[n - 3] === ultima) t[n - 2] = leque.find((k) => k !== ultima) ?? ultima;
  }
  return t;
}

/** instantes dos impactos a partir do ritmo-base (ms depois do impacto anterior), com `antes` botões prévios */
function agendar(ritmo: number[], antes: number, rnd: () => number, comPasso: (b: number) => boolean): { previos: number[]; impactos: number[] } {
  const previos: number[] = [];
  let t = AVISO_MS;
  for (let i = 0; i < antes; i++) {
    previos.push(Math.round(t));
    t += 420 + Math.floor(rnd() * 101); // 420–520 ms entre os botões da sequência
  }
  const impactos: number[] = [];
  ritmo.forEach((r, b) => {
    if (b === 0) t = antes ? t : Math.max(AVISO_MS, r);
    else t += comPasso(b) && comPasso(b - 1) ? Math.max(ESPACO_MS, r) : r;
    impactos.push(Math.round(t));
  });
  return { previos, impactos };
}

/** plano de quem só assiste: os mesmos instantes de impacto, sem botões */
export function planoLivre(ritmo: number[]): PlanoQTE {
  let t = 0;
  const impactos = ritmo.map((r) => Math.round((t += r)));
  return { modo: 'ataque', passos: [], impactos, passoDaBatida: ritmo.map(() => -1), perfeitoMs: 0, bomMs: 0, sequencia: false };
}

/** ataque do jogador: grau 1–2 um botão no impacto; 3–4 dois a três; ápice 5 a 7 terminando no impacto */
export function planejarAtaque(tel: Telegrafo, fam: FamiliaAnim, ritmo: number[]): PlanoQTE {
  const B = ritmo.length;
  const rnd = gerador(semente(tel));
  const grau = tel.grau ?? 1;
  const sequencia = !!tel.apice || grau >= 5;
  const n = sequencia ? 5 + Math.floor(rnd() * 3) : grau >= 3 ? Math.min(3, Math.max(2, B)) : 1;
  const antes = Math.max(0, n - B);
  const nasBatidas = n - antes;
  const { previos, impactos } = agendar(ritmo, antes, rnd, (b) => b < nasBatidas);
  const teclas = n === 1
    ? [fam === 'investida' ? 'd' : fam === 'chute' ? 'w' : 'j'] as TeclaQTE[]
    : sortearTeclas(n, rnd, ['w', 'a', 's', 'd', 'j', 'k', 'l'], 'j');
  const passos: PassoQTE[] = teclas.map((tecla, i) => ({ tecla, emMs: i < antes ? previos[i] : impactos[i - antes] }));
  const passoDaBatida = ritmo.map((_, b) => (b < nasBatidas ? antes + b : n - 1));
  return { modo: sequencia ? 'apice' : 'ataque', passos, impactos, passoDaBatida, perfeitoMs: JANELA.ataque.perfeito, bomMs: JANELA.ataque.bom, sequencia };
}

/** defesa: botão indicado por `golpes[].defesa` em cada batida que acerta um dos `meus`; ápice inimigo = sequência de 4 a 6 */
export function planejarDefesa(tel: Telegrafo, batidas: number[][], meus: ReadonlySet<string>, ritmo: number[]): PlanoQTE {
  const rnd = gerador(semente(tel));
  if (tel.apice) {
    const n = 4 + Math.floor(rnd() * 3);
    const antes = Math.max(0, n - batidas.length);
    const nasBatidas = n - antes;
    const { previos, impactos } = agendar(ritmo, antes, rnd, (b) => b < nasBatidas);
    const teclas = sortearTeclas(n, rnd, ['w', 'a', 's', 'd', 'j', 'k']);
    const passos: PassoQTE[] = teclas.map((tecla, i) => ({ tecla, emMs: i < antes ? previos[i] : impactos[i - antes] }));
    return { modo: 'apice', passos, impactos, passoDaBatida: ritmo.map((_, b) => (b < nasBatidas ? antes + b : n - 1)), perfeitoMs: JANELA.misto.perfeito, bomMs: JANELA.misto.bom, sequencia: true };
  }
  const pedido = batidas.map((indices) => {
    for (const i of indices) {
      const g = tel.golpes[i];
      if (g && meus.has(g.alvo) && g.defesa) return g.defesa;
    }
    return undefined;
  });
  const { impactos } = agendar(ritmo, 0, rnd, (b) => !!pedido[b]);
  const passos: PassoQTE[] = [];
  const passoDaBatida = pedido.map((d, b) => {
    if (!d) return -1;
    passos.push({ tecla: d === 'aparar' ? 'j' : 'k', emMs: impactos[b] });
    return passos.length - 1;
  });
  const tipos = new Set(pedido.filter(Boolean));
  const j = tipos.size > 1 ? JANELA.misto : tipos.has('esquivar') ? JANELA.esquivar : JANELA.aparar;
  return { modo: 'defesa', passos, impactos, passoDaBatida, perfeitoMs: j.perfeito, bomMs: j.bom, sequencia: false };
}

/** medidor de estrelas: perfeito = 1, bom = meia (máx. 5) */
export const estrelas = (q: Qualidade[]): number => Math.min(5, q.reduce((s, x) => s + (x === 'perfeito' ? 1 : x === 'bom' ? 0.5 : 0), 0));
export function media(q: Qualidade[]): Qualidade {
  if (!q.length) return 'falha';
  const m = q.reduce((s, x) => s + (x === 'perfeito' ? 1 : x === 'bom' ? 0.5 : 0), 0) / q.length;
  return m >= 0.8 ? 'perfeito' : m >= 0.4 ? 'bom' : 'falha';
}

/** qualidade de ataque por golpe. Sequência: média para todos; 5 estrelas = final secreto (tudo 'perfeito'). */
export function respostaAtaque(tel: Telegrafo, plano: PlanoQTE, batidaDoGolpe: number[], q: Qualidade[]): { ataque: Qualidade[]; secreto: boolean } {
  if (plano.sequencia) {
    const secreto = q.length >= 5 && estrelas(q) >= 5;
    const m = secreto ? 'perfeito' : media(q);
    return { ataque: tel.golpes.map(() => m), secreto };
  }
  return { ataque: tel.golpes.map((_, i) => q[plano.passoDaBatida[batidaDoGolpe[i] ?? 0] ?? -1] ?? 'falha'), secreto: false };
}

/** defesa de um combatente: uma entrada por golpe que o atinge, na ordem do telégrafo */
export function respostaDefesa(tel: Telegrafo, plano: PlanoQTE, batidaDoGolpe: number[], id: string, q: Qualidade[]): { tipo: TipoDefesa; q: Qualidade }[] {
  const nada = { tipo: 'nenhuma' as TipoDefesa, q: 'falha' as Qualidade };
  const m = media(q);
  const lista: { tipo: TipoDefesa; q: Qualidade }[] = [];
  let k = 0;
  tel.golpes.forEach((g, i) => {
    if (g.alvo !== id) return;
    let qual: Qualidade;
    if (plano.sequencia) qual = k < q.length ? q[k] : m;
    else {
      const p = plano.passoDaBatida[batidaDoGolpe[i] ?? 0] ?? -1;
      const pedida = p >= 0 ? (plano.passos[p].tecla === 'j' ? 'aparar' : 'esquivar') : undefined;
      qual = p >= 0 && pedida === g.defesa ? q[p] ?? 'falha' : 'falha';
    }
    k++;
    lista.push(g.defesa && qual !== 'falha' ? { tipo: g.defesa, q: qual } : { ...nada });
  });
  return lista;
}
