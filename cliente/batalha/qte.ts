// Plano de QTE de uma ação (skill qte-storm): quantos botões, quais teclas, em que instante, e como o resultado de cada
// passo vira a `Qualidade` de cada golpe na RespostaTiming. Puro e determinístico (mesma técnica + mesmo seq = mesmo ritmo);
// a cena (index.ts) só agenda os impactos nos instantes daqui e chama `ui.qte` uma vez por ação.
import type { PassoQTE, TeclaQTE } from '../nucleo/contratos';
import type { Elemento, FamiliaAnim, Qualidade, Telegrafo, TipoDefesa } from '../../shared/tipos';

export type TipoPasso = NonNullable<PassoQTE['tipo']>;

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

// ---------- tipos de passo por contexto (skill qte-storm) ----------
/** famílias de carga/conjuração: o passo vira 'segurar' (carrega e solta na faixa dourada) */
const FAM_CARGA = new Set<FamiliaAnim>(['ritual', 'selo', 'invocacao', 'dominio', 'onda', 'projetil', 'rajada', 'tiro', 'buff', 'cura', 'forma']);
/** taijutsu de vários golpes: toques no compasso de taiko */
const FAM_TAIJUTSU = new Set<FamiliaAnim>(['soco', 'chute', 'investida', 'agarrao']);
/** kanji do elemento para o traço do ápice (mesmo do cut-in quando `anim.kanji` existe) */
const KANJI_ELEMENTO: Record<Elemento, string> = {
  fis: '力', aura: '氣', oculto: '呪', frio: '氷',
  kagutsuchi: '火', susanoo: '嵐', atlas: '地', indra: '雷', fuhaku: '風',
  amaterasu: '光', tsukuyomi: '月', shukketsu: '血', hiruko: '蛭',
};

/** traço de corte (3 pts) ou de ápice (zigue-zague de 6 pts), em fração da tela, direção sorteada */
function tracoDe(rnd: () => number, apice: boolean): { x: number; y: number }[] {
  const espelhaX = rnd() < 0.5;
  const espelhaY = rnd() < 0.5;
  const base = apice
    ? [[0.3, 0.66], [0.42, 0.4], [0.5, 0.6], [0.58, 0.34], [0.66, 0.56], [0.74, 0.28]]
    : [[0.3, 0.7], [0.48, 0.5], [0.72, 0.26]];
  return base.map(([x, y]) => ({
    x: espelhaX ? 1 - x : x,
    y: espelhaY ? 1 - y : y,
  }));
}
const outraTecla = (tecla: TeclaQTE, leque: TeclaQTE[], rnd: () => number): TeclaQTE => {
  const i = leque.indexOf(tecla);
  return leque[(i + 1 + Math.floor(rnd() * (leque.length - 1))) % leque.length];
};

/** monta o PassoQTE completo (tipo, tecla2, traço, kanji, segurarMs) a partir da tecla e do instante */
function montarPasso(tecla: TeclaQTE, emMs: number, tipo: TipoPasso, tel: Telegrafo, sequencia: boolean, rnd: () => number, leque: TeclaQTE[]): PassoQTE {
  const p: PassoQTE = { tecla, emMs };
  if (tipo === 'toque') return p;
  p.tipo = tipo;
  if (tipo === 'segurar') {
    // a carga precisa caber entre um botão e o seguinte (420–520 ms na sequência)
    p.segurarMs = sequencia ? 300 : 360 + Math.floor(rnd() * 3) * 60;
  } else if (tipo === 'simultaneo') {
    p.tecla2 = outraTecla(tecla, leque, rnd);
  } else if (tipo === 'tracar') {
    p.traco = tracoDe(rnd, sequencia);
    if (sequencia) p.kanji = tel.anim?.kanji ?? KANJI_ELEMENTO[tel.elemento] ?? '斬';
  }
  return p;
}

/** escolhe o tipo de cada passo pelo contexto da técnica (determinístico: já vem de `rnd` semeada) */
function tiposAtaque(tel: Telegrafo, fam: FamiliaAnim, n: number, sequencia: boolean, batidas: number): TipoPasso[] {
  const grau = tel.grau ?? 1;
  const area = fam === 'area' || new Set(tel.golpes.map((g) => g.alvo)).size > 1 || tel.golpes.some((g) => g.simultaneo);
  const taijutsu = FAM_TAIJUTSU.has(fam) && batidas >= 3;
  const carga = FAM_CARGA.has(fam) || !!tel.apice;
  const corteAlto = fam === 'corte' && grau >= 4;
  const tipos: TipoPasso[] = new Array(n).fill('toque');
  if (sequencia) {
    // ápice/Limite: mistura Storm — o último é sempre o traço com o kanji do elemento
    tipos[n - 1] = 'tracar';
    if (n >= 4) tipos[n - 2] = 'segurar';
    if (n >= 5) tipos[1] = 'simultaneo';
    if (taijutsu) for (let i = 0; i < n - 1; i++) if (tipos[i] === 'toque') tipos[i] = 'ritmo';
  } else if (n === 1) {
    tipos[0] = carga ? 'segurar' : corteAlto ? 'tracar' : taijutsu ? 'ritmo' : 'toque';
  } else {
    if (carga) tipos.fill('segurar');
    else if (corteAlto) tipos[n - 1] = 'tracar';
    else if (area) tipos[0] = 'simultaneo';
    if (taijutsu) for (let i = 0; i < n; i++) if (tipos[i] === 'toque') tipos[i] = 'ritmo';
  }
  return tipos;
}

// ---------- pontuação (funções puras, usadas pela UI e testadas em qte.test.ts) ----------
/** toque/ritmo: erro ao instante-alvo → qualidade */
export function avaliarToque(dtMs: number, perfeitoMs: number, bomMs: number): Qualidade {
  const e = Math.abs(dtMs);
  return e <= perfeitoMs ? 'perfeito' : e <= bomMs ? 'bom' : 'falha';
}
/** segurar: precisa segurar ≥55% da carga e soltar na faixa dourada (mesma janela do toque) */
export function avaliarSegurar(dtSoltarMs: number, segurouMs: number, segurarMs: number, perfeitoMs: number, bomMs: number): Qualidade {
  if (segurouMs < segurarMs * 0.55) return 'falha';
  return avaliarToque(dtSoltarMs, perfeitoMs, bomMs);
}
/** simultâneo: as duas teclas até ±60 ms valem pleno; até 250 ms ainda conta, mas no máximo 'bom' */
export function avaliarSimultaneo(dtMs: number, gapMs: number, perfeitoMs: number, bomMs: number): Qualidade {
  if (gapMs > 250) return 'falha';
  const q = avaliarToque(dtMs, perfeitoMs, bomMs);
  return gapMs > 60 && q === 'perfeito' ? 'bom' : q;
}
/** traçar: cobertura do traço (0..1) + prazo (dtFimMs = fim − alvo; ≤ bomMs) */
export function avaliarTraco(cobertura: number, dtFimMs: number, bomMs: number): Qualidade {
  if (dtFimMs > bomMs || cobertura < 0.55) return 'falha';
  return cobertura >= 0.9 && dtFimMs <= bomMs * 0.6 ? 'perfeito' : cobertura >= 0.68 ? 'bom' : 'falha';
}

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
  const leque: TeclaQTE[] = ['w', 'a', 's', 'd', 'j', 'k', 'l'];
  const teclas = n === 1
    ? [fam === 'investida' ? 'd' : fam === 'chute' ? 'w' : 'j'] as TeclaQTE[]
    : sortearTeclas(n, rnd, leque, 'j');
  const tipos = tiposAtaque(tel, fam, n, sequencia, B);
  const passos: PassoQTE[] = teclas.map((tecla, i) => montarPasso(tecla, i < antes ? previos[i] : impactos[i - antes], tipos[i], tel, sequencia, rnd, leque));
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
    const leque: TeclaQTE[] = ['w', 'a', 's', 'd', 'j', 'k'];
    const teclas = sortearTeclas(n, rnd, leque);
    // sobreviver ao ápice inimigo: o último é um aparo segurado; um passo vira simultâneo
    const tipos: TipoPasso[] = new Array(n).fill('toque');
    tipos[n - 1] = 'segurar';
    if (n >= 5) tipos[1] = 'simultaneo';
    const passos: PassoQTE[] = teclas.map((tecla, i) => montarPasso(tecla, i < antes ? previos[i] : impactos[i - antes], tipos[i], tel, true, rnd, leque));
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
