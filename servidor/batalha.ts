// Orquestração de uma batalha em rede: laço da vez, telegrafo, coleta de timing, resolução e fim.
// O motor de regras é INJETADO (MotorRegras); este arquivo não conhece nenhuma regra de combate.
import type {
  Combatente,
  Comando,
  ConfigBatalha,
  DefInimigo,
  EstadoBatalha,
  EventoBatalha,
  MotorRegras,
  Qualidade,
  RespostaTiming,
  Rng,
  Telegrafo,
  TipoComando,
  TipoDefesa,
} from '../shared/tipos';
import type { EdicaoCombatente, MsgServidor, Papel } from '../shared/protocolo';
import { motor as motorPadrao } from '../regras';

/** Erro que volta como `erro` só para quem enviou a mensagem (não derruba nada). */
export class ErroMesa extends Error {}

export interface Remetente {
  login: string;
  papel: Papel;
}

export interface TemposBatalha {
  /** espera antes de a IA decidir */
  iaMs: number;
  /** tempo limite do comando de um humano; vencido, o ator defende */
  humanoMs: number;
  prazoBaseMs: number;
  prazoGolpeMs: number;
  prazoCutsceneMs: number;
  prazoCutinMs: number;
  /** encenação estimada quando ninguém precisa responder */
  cenaBaseMs: number;
  cenaGolpeMs: number;
  /** tolerância de rede somada ao prazo do telegrafo */
  folgaMs: number;
  /** pausa entre os últimos `eventos` e o `batalha` com estado null */
  fimMs: number;
}

export const TEMPOS_BATALHA: TemposBatalha = {
  iaMs: 700,
  humanoMs: 90_000,
  prazoBaseMs: 5000,
  prazoGolpeMs: 1500,
  prazoCutsceneMs: 6000,
  prazoCutinMs: 1500,
  cenaBaseMs: 2000,
  cenaGolpeMs: 600,
  folgaMs: 400,
  fimMs: 1500,
};

export type ResultadoFim = 'vitoria' | 'derrota' | 'fuga' | 'encerrada';

export interface ResultadoBatalha {
  estado: EstadoBatalha;
  resultado: ResultadoFim;
  /** XP anunciado pelo evento `fim` do motor (0 se encerrada pelo mestre ou por falha) */
  xp: number;
}

/** O que a batalha precisa da mesa. */
export interface PortasBatalha {
  transmitir(msg: MsgServidor): void;
  /** o jogador com este login está conectado? */
  jogadorOnline(login: string): boolean;
  mestreOnline(): boolean;
  /** a ficha (id = id do combatente herói) está sob controle do mestre agora? */
  controlada?(ficha: string): boolean;
  aoTerminar(r: ResultadoBatalha): void;
  log(texto: string): void;
}

export interface OpcoesBatalha {
  motor?: MotorRegras;
  rng: Rng;
  tempos?: Partial<TemposBatalha>;
  portas: PortasBatalha;
}

const TAM_FILA = 10;
const TIPOS_COMANDO: TipoComando[] = ['atacar', 'tecnica', 'defender', 'passar', 'fugir'];
const QUALIDADES: Qualidade[] = ['perfeito', 'bom', 'falha'];
const DEFESAS: TipoDefesa[] = ['aparar', 'esquivar', 'nenhuma'];
const MAX_LISTA = 64;

function mensagem(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function objeto(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

/** Confere a forma de um `Comando` vindo da rede. Lança ErroMesa dizendo o campo. */
export function validarComando(bruto: unknown): Comando {
  const o = objeto(bruto);
  if (!o) throw new ErroMesa('comando: esperado um objeto');
  if (typeof o.ator !== 'string' || !o.ator) throw new ErroMesa('comando.ator: esperado o id do combatente');
  if (typeof o.tipo !== 'string' || !TIPOS_COMANDO.includes(o.tipo as TipoComando)) {
    throw new ErroMesa(`comando.tipo: inválido (${String(o.tipo)})`);
  }
  const cmd: Comando = { ator: o.ator, tipo: o.tipo as TipoComando };
  if (o.no !== undefined && o.no !== null) {
    if (typeof o.no !== 'string') throw new ErroMesa('comando.no: esperado o id da técnica');
    cmd.no = o.no;
  }
  if (o.alvos !== undefined && o.alvos !== null) {
    if (!Array.isArray(o.alvos) || o.alvos.length > MAX_LISTA || o.alvos.some((a) => typeof a !== 'string')) {
      throw new ErroMesa('comando.alvos: esperada uma lista de ids');
    }
    cmd.alvos = o.alvos as string[];
  }
  return cmd;
}

/** Confere a forma de uma `RespostaTiming` vinda da rede. Lança ErroMesa dizendo o campo. */
export function validarTiming(bruto: unknown): RespostaTiming {
  const o = objeto(bruto);
  if (!o) throw new ErroMesa('timing.resposta: esperado um objeto');
  if (typeof o.seq !== 'number' || !Number.isInteger(o.seq)) throw new ErroMesa('timing.seq: esperado um inteiro');
  if (typeof o.combatente !== 'string' || !o.combatente) throw new ErroMesa('timing.combatente: esperado um id');
  const r: RespostaTiming = { seq: o.seq, combatente: o.combatente };
  if (o.ataque !== undefined && o.ataque !== null) {
    if (!Array.isArray(o.ataque) || o.ataque.length > MAX_LISTA || o.ataque.some((q) => !QUALIDADES.includes(q as Qualidade))) {
      throw new ErroMesa('timing.ataque: esperada uma lista de qualidades (perfeito|bom|falha)');
    }
    r.ataque = o.ataque as Qualidade[];
  }
  if (o.defesa !== undefined && o.defesa !== null) {
    if (!Array.isArray(o.defesa) || o.defesa.length > MAX_LISTA) throw new ErroMesa('timing.defesa: esperada uma lista');
    r.defesa = o.defesa.map((d, i) => {
      const od = objeto(d);
      if (!od || !DEFESAS.includes(od.tipo as TipoDefesa) || !QUALIDADES.includes(od.q as Qualidade)) {
        throw new ErroMesa(`timing.defesa[${i}]: esperado {tipo: aparar|esquivar|nenhuma, q: perfeito|bom|falha}`);
      }
      return { tipo: od.tipo as TipoDefesa, q: od.q as Qualidade };
    });
  }
  if (o.forca !== undefined && o.forca !== null) {
    if (typeof o.forca !== 'number' || !Number.isFinite(o.forca) || o.forca < 0 || o.forca > 1) {
      throw new ErroMesa('timing.forca: esperado um número entre 0 e 1');
    }
    r.forca = o.forca;
  }
  if (o.choque !== undefined && o.choque !== null) {
    if (typeof o.choque !== 'string' || o.choque.length > 64) throw new ErroMesa('timing.choque: esperado um id de técnica');
    r.choque = o.choque;
  }
  return r;
}

interface Pendente {
  tel: Telegrafo;
  cmd: Comando;
  respostas: Map<string, RespostaTiming>;
  venceEm: number;
}

export class Batalha {
  readonly estado: EstadoBatalha;
  fila: string[];

  private readonly motor: MotorRegras;
  private readonly rng: Rng;
  private readonly tempos: TemposBatalha;
  private readonly portas: PortasBatalha;
  private readonly abertura: EventoBatalha[];
  /** dono (login) de cada herói, pela ficha: vale se o motor não preencher `Combatente.dono` */
  private readonly donos = new Map<string, string>();
  /** inimigos que o mestre assumiu (voltam a 'ia' ao soltar) */
  private readonly assumidos = new Set<string>();

  private seq = 0;
  private fase: 'aguardando' | 'telegrafo' | 'fim' = 'aguardando';
  private pendente?: Pendente;
  private relogio?: ReturnType<typeof setTimeout>;
  private terminou = false;
  private xpFim = 0;
  /** próximo d100 forçado pelo mestre (null = nenhum) */
  private dadoForcado: number | null = null;

  /** Cria o estado com o motor. Lança o erro do motor se a configuração for inválida. */
  constructor(cfg: ConfigBatalha, opcoes: OpcoesBatalha) {
    this.motor = opcoes.motor ?? motorPadrao;
    this.rng = opcoes.rng;
    this.tempos = { ...TEMPOS_BATALHA, ...opcoes.tempos };
    this.portas = opcoes.portas;
    for (const f of cfg.herois) if (f.dono) this.donos.set(f.id, f.dono);
    const { estado, eventos } = this.motor.criarBatalha(cfg, this.rng);
    this.estado = estado;
    this.abertura = eventos;
    this.fila = this.previsao();
  }

  /** Transmite a abertura e arma a primeira vez. */
  iniciar(): void {
    this.portas.transmitir({ t: 'batalha', estado: this.estado, fila: this.fila, eventos: this.abertura });
    this.proximaVez();
  }

  get acabou(): boolean {
    return this.terminou;
  }

  /** Telegrafo em curso, com o prazo que ainda resta (para quem reconecta). */
  telegrafoPendente(): Telegrafo | undefined {
    if (!this.pendente) return undefined;
    return { ...this.pendente.tel, prazoMs: Math.max(0, this.pendente.venceEm - Date.now()) };
  }

  // ---------- entradas ----------

  comando(quem: Remetente, bruto: unknown, eco?: string): void {
    const cmd = validarComando(bruto);
    if (this.terminou || this.fase === 'fim') throw new ErroMesa('a batalha já acabou');
    if (this.fase !== 'aguardando') throw new ErroMesa('aguarde: há uma ação em andamento');
    if (cmd.ator !== this.estado.daVez) throw new ErroMesa(`não é a vez de ${cmd.ator}`);
    const ator = this.combatente(cmd.ator);
    if (!ator) throw new ErroMesa(`combatente inexistente: ${cmd.ator}`);
    if (!this.podeComandar(quem, ator)) throw new ErroMesa(`você não controla ${ator.nome}`);
    this.executar(cmd, eco);
  }

  timing(quem: Remetente, bruto: unknown): void {
    const r = validarTiming(bruto);
    const p = this.pendente;
    // resposta atrasada (a ação já resolveu): descarta em silêncio, é corrida normal de rede
    if (!p || this.fase !== 'telegrafo' || r.seq !== p.tel.seq) return;
    if (!p.tel.esperaDe.includes(r.combatente)) throw new ErroMesa(`timing: ${r.combatente} não participa desta ação`);
    const c = this.combatente(r.combatente);
    if (!c) throw new ErroMesa(`combatente inexistente: ${r.combatente}`);
    if (!this.podeResponder(quem, c)) throw new ErroMesa(`você não controla ${c.nome}`);
    if (p.respostas.has(c.id)) return;
    p.respostas.set(c.id, r);
    if (this.aguardados().length === 0) this.resolver();
  }

  /** O mestre toma (ou solta) o controle de um combatente da IA. */
  assumir(combatente: unknown, assumir: unknown): void {
    if (typeof combatente !== 'string') throw new ErroMesa('mestre.assumir.combatente: esperado um id');
    if (this.terminou) throw new ErroMesa('a batalha já acabou');
    const c = this.combatente(combatente);
    if (!c) throw new ErroMesa(`combatente inexistente: ${combatente}`);
    if (assumir !== false) {
      if (c.controle === 'jogador') throw new ErroMesa(`${c.nome} é de um jogador (o mestre já pode comandá-lo)`);
      if (c.controle === 'mestre') return;
      this.assumidos.add(c.id);
      c.controle = 'mestre';
    } else {
      if (!this.assumidos.has(c.id)) return;
      this.assumidos.delete(c.id);
      c.controle = 'ia';
    }
    this.portas.transmitir({ t: 'batalha', estado: this.estado, fila: this.fila });
    // se é a vez dele e ninguém agiu ainda, rearma a espera com o novo controlador
    if (this.fase === 'aguardando' && this.estado.daVez === c.id) this.proximaVez();
  }

  /** O mestre força o próximo d100 de rolagem do motor (null cancela). Persiste até uma rolagem o consumir. */
  forcarDado(d100: number | null): void {
    if (this.terminou) throw new ErroMesa('a batalha já acabou');
    this.dadoForcado = d100;
  }

  /**
   * Resolve com o d100 forçado garantido na PRIMEIRA rolagem de acerto — não na primeira chamada
   * qualquer do Rng (fuga, paralisia, choque e força de domínio também usam o Rng).
   * Estratégia: replays determinísticos em clones do estado descobrem o índice da chamada do Rng
   * que produz a primeira rolagem; a execução real injeta o valor forçado só nesse índice, numa
   * fita de valores determinística (a mesma usada nos replays). Sem rolagem na resolução
   * (fuga, passar, paralisia), o dado fica guardado para a próxima.
   */
  private resolverComDado(v: number, p: Pendente): EventoBatalha[] {
    const respostas = [...p.respostas.values()];
    // valor de Rng que produz d100 = v no motor (floor(r*100)+1 = v)
    const inj = (v - 0.5) / 100;
    // fita determinística por índice: replays e a execução real compartilham a mesma sequência
    const tape = (i: number): number => {
      let t = (i + 1) * 0x6d2b79f5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const rngCom = (idx: number): (() => number) => {
      let i = -1;
      return () => (++i === idx ? inj : tape(i));
    };
    // descobre o índice da primeira rolagem: força v em cada posição e vê quando ela aparece
    for (let i = 0; i < 64; i++) {
      const copia = structuredClone(this.estado);
      const evs = this.motor.resolver(copia, p.cmd, respostas, rngCom(i));
      const rolagem = evs.find((e): e is Extract<EventoBatalha, { t: 'rolagem' }> => e.t === 'rolagem');
      if (rolagem?.d100 === v) return this.motor.resolver(this.estado, p.cmd, respostas, rngCom(i));
      if (!rolagem) break; // nenhuma rolagem nesta resolução: não insiste
    }
    // sem rolagem (ou índice não achado): resolve normalmente; o dado continua guardado
    return this.motor.resolver(this.estado, p.cmd, respostas, this.rng);
  }

  /** Edição ao vivo de um combatente (mestre.combatente). Retransmite 'batalha'. */
  editarCombatente(id: string, ed: EdicaoCombatente): void {
    if (this.terminou) throw new ErroMesa('a batalha já acabou');
    const c = this.combatente(id);
    if (!c) throw new ErroMesa(`combatente inexistente: ${id}`);
    if (ed.hp !== undefined) c.hp = Math.max(0, Math.min(ed.hp, c.hpMax));
    if (ed.aura !== undefined) c.aura = Math.max(0, Math.min(ed.aura, c.auraMax));
    if (ed.san !== undefined) c.san = Math.max(0, Math.min(ed.san, c.sanMax));
    if (ed.limite !== undefined) c.limite = Math.max(0, Math.min(ed.limite, 100));
    if (ed.quebra !== undefined && c.quebraMax !== undefined) c.quebra = Math.max(0, Math.min(ed.quebra, c.quebraMax));
    if (ed.escudo !== undefined) c.escudo = Math.max(0, ed.escudo);
    if (ed.espera !== undefined) c.espera = Math.max(0, ed.espera);
    if (ed.conds !== undefined) c.conds = ed.conds;
    if (ed.vivo !== undefined) {
      c.vivo = ed.vivo;
      if (!ed.vivo) c.hp = Math.min(c.hp, 0);
      else if (c.hp <= 0) c.hp = 1;
    }
    this.fila = this.previsao();
    this.portas.transmitir({ t: 'batalha', estado: this.estado, fila: this.fila });
  }

  /** Reordena a fila CTB (mestre.fila): `ordem` deve listar todos os combatentes vivos. */
  reordenarFila(ordem: string[]): void {
    if (this.terminou) throw new ErroMesa('a batalha já acabou');
    const vivos = this.estado.combatentes.filter((c) => c.vivo);
    const conjunto = new Set(ordem);
    if (conjunto.size !== vivos.length || vivos.some((c) => !conjunto.has(c.id))) {
      throw new ErroMesa('mestre.fila.ordem: liste todos os combatentes vivos, uma vez cada');
    }
    // redistribui as esperas existentes na nova ordem (o motor recalcula a partir daí)
    const esperas = vivos.map((c) => c.espera).sort((a, b) => a - b);
    ordem.forEach((id, i) => {
      const c = this.combatente(id);
      if (c) c.espera = esperas[i] ?? i;
    });
    if (this.fase === 'aguardando' && this.estado.daVez !== ordem[0]) {
      this.estado.daVez = ordem[0];
      this.proximaVez();
    } else if (this.estado.daVez === null && !this.estado.fim) {
      this.estado.daVez = ordem[0];
      this.proximaVez();
    }
    this.fila = this.previsao();
    this.portas.transmitir({ t: 'batalha', estado: this.estado, fila: this.fila });
  }

  /** Invoca inimigos do bestiário no meio da batalha (mestre.invocar). */
  invocar(defs: DefInimigo[]): void {
    if (this.terminou) throw new ErroMesa('a batalha já acabou');
    let n = this.estado.combatentes.filter((c) => c.lado === 'inimigos').length;
    const esperaMax = Math.max(0, ...this.estado.combatentes.filter((c) => c.vivo).map((c) => c.espera));
    const eventos: EventoBatalha[] = [];
    for (const d of defs) {
      const id = `${d.id}-i${n++}`;
      const c: Combatente = {
        id, nome: d.nome, lado: 'inimigos', controle: 'ia', patente: d.patente, def: d.id,
        attrs: { ...d.attrs }, hp: d.hpMax, hpMax: d.hpMax, aura: d.auraMax, auraMax: d.auraMax,
        san: 20, sanMax: 20, limite: 0, quebra: d.quebraMax, quebraMax: d.quebraMax, quebrado: 0, escudo: 0,
        fraquezas: [...d.fraquezas], resistencias: [...d.resistencias], nos: [...d.nos], arma: { ...d.arma },
        conds: [], selos: [], espera: esperaMax + 10 + n, vivo: true, visual: d.visual, x: { xp: d.xp },
      };
      this.estado.combatentes.push(c);
      eventos.push({ t: 'entrou', id });
    }
    this.fila = this.previsao();
    this.portas.transmitir({ t: 'batalha', estado: this.estado, fila: this.fila, eventos });
  }

  /** Termina sem XP (mestre: 'encerrada'; batalha órfã: 'fuga'). */
  encerrar(resultado: 'encerrada' | 'fuga' = 'encerrada'): void {
    if (!this.terminou) this.concluir(resultado, 0);
  }

  /** Para os relógios sem avisar ninguém (desligamento do servidor). */
  cancelar(): void {
    this.terminou = true;
    this.fase = 'fim';
    this.pendente = undefined;
    this.limparRelogio();
  }

  // ---------- laço da vez ----------

  private proximaVez(): void {
    this.limparRelogio();
    if (this.terminou) return;
    const e = this.estado;
    if (e.fim || e.daVez === null) {
      this.fase = 'fim';
      const resultado: ResultadoFim = e.fim ?? 'encerrada';
      this.relogio = setTimeout(() => this.concluir(resultado, this.xpFim), this.tempos.fimMs);
      return;
    }
    const ator = this.combatente(e.daVez);
    if (!ator) {
      this.falha(`o motor apontou a vez para um combatente inexistente: ${e.daVez}`);
      return;
    }
    this.fase = 'aguardando';
    const id = ator.id;
    this.relogio =
      ator.controle === 'ia'
        ? setTimeout(() => this.vezAutomatica(id, true), this.tempos.iaMs)
        : setTimeout(() => this.vezAutomatica(id, false), this.tempos.humanoMs);
  }

  /** IA decide; humano que estourou o tempo defende. Se nem 'passar' for aceito, a batalha é encerrada. */
  private vezAutomatica(id: string, ia: boolean): void {
    if (this.terminou || this.fase !== 'aguardando' || this.estado.daVez !== id) return;
    const tentativas: (() => Comando)[] = ia
      ? [() => this.motor.decidirIA(this.estado, id, this.rng), () => ({ ator: id, tipo: 'passar' })]
      : [() => ({ ator: id, tipo: 'defender' }), () => ({ ator: id, tipo: 'passar' })];
    let ultimo = '';
    for (const tentar of tentativas) {
      try {
        this.executar(tentar());
        if (!ia) this.portas.log(`tempo esgotado: ${id} age sozinho`);
        return;
      } catch (e) {
        ultimo = mensagem(e);
      }
    }
    this.falha(`${id} não conseguiu agir: ${ultimo}`);
  }

  /** Telegrafa e arma a coleta de timing. Lança ErroMesa se o motor recusar o comando. */
  private executar(cmd: Comando, eco?: string): void {
    let base: Omit<Telegrafo, 'seq' | 'prazoMs'>;
    try {
      base = this.motor.telegrafar(this.estado, cmd);
    } catch (e) {
      throw new ErroMesa(mensagem(e));
    }
    this.limparRelogio();
    const t = this.tempos;
    const golpes = base.golpes.length;
    const prazoMs =
      t.prazoBaseMs + t.prazoGolpeMs * golpes + (base.anim?.cutscene ? t.prazoCutsceneMs : 0) + (base.anim?.cutin ? t.prazoCutinMs : 0);
    const tel: Telegrafo = { ...base, seq: ++this.seq, prazoMs };
    this.pendente = { tel, cmd, respostas: new Map(), venceEm: Date.now() + prazoMs };
    this.fase = 'telegrafo';
    this.portas.transmitir({ t: 'telegrafo', tel, eco });
    // ninguém para responder (IA contra IA, ou os humanos esperados estão fora): só o tempo da encenação
    const espera = this.aguardados().length > 0 ? prazoMs + t.folgaMs : t.cenaBaseMs + t.cenaGolpeMs * golpes;
    this.relogio = setTimeout(() => this.resolver(), espera);
  }

  /** Combatentes de quem ainda se espera resposta: em `esperaDe`, com controlador humano conectado. */
  private aguardados(): string[] {
    const p = this.pendente;
    if (!p) return [];
    return p.tel.esperaDe.filter((id) => {
      if (p.respostas.has(id)) return false;
      const c = this.combatente(id);
      if (!c || c.controle === 'ia') return false;
      // ficha tomada pelo mestre: quem responde é ele
      if (c.controle === 'mestre' || this.portas.controlada?.(c.id)) return this.portas.mestreOnline();
      const dono = this.donoDe(c);
      return dono !== undefined && this.portas.jogadorOnline(dono);
    });
  }

  private resolver(): void {
    const p = this.pendente;
    if (!p || this.terminou) return;
    this.pendente = undefined;
    this.limparRelogio();
    let eventos: EventoBatalha[];
    try {
      eventos = this.dadoForcado !== null
        ? this.resolverComDado(this.dadoForcado, p)
        : this.motor.resolver(this.estado, p.cmd, [...p.respostas.values()], this.rng);
      if (eventos.some((e) => e.t === 'rolagem' && e.d100 === this.dadoForcado)) this.dadoForcado = null;
    } catch (e) {
      this.falha(`o motor falhou ao resolver: ${mensagem(e)}`);
      return;
    }
    for (const ev of eventos) if (ev.t === 'fim') this.xpFim = ev.xp;
    this.fila = this.previsao();
    this.portas.transmitir({ t: 'eventos', seq: p.tel.seq, eventos, estado: this.estado, fila: this.fila });
    this.proximaVez();
  }

  private concluir(resultado: ResultadoFim, xp: number): void {
    if (this.terminou) return;
    this.cancelar();
    this.portas.aoTerminar({ estado: this.estado, resultado, xp });
  }

  private falha(texto: string): void {
    this.portas.log(`batalha interrompida: ${texto}`);
    this.portas.transmitir({ t: 'erro', msg: `Batalha interrompida: ${texto}` });
    this.concluir('encerrada', 0);
  }

  // ---------- apoio ----------

  private combatente(id: string): Combatente | undefined {
    return this.estado.combatentes.find((c) => c.id === id);
  }

  private donoDe(c: Combatente): string | undefined {
    return c.dono ?? this.donos.get(c.id);
  }

  /** `comando`: o dono; o mestre, só se assumiu o combatente ou tomou a ficha (mestre.controlar). */
  private podeComandar(quem: Remetente, c: Combatente): boolean {
    if (c.controle === 'ia') return false;
    if (quem.papel === 'mestre') return true;
    return c.controle === 'jogador' && this.donoDe(c) === quem.login && !this.portas.controlada?.(c.id);
  }

  /** `timing`: só quem controla. O mestre responde pelos que assumiu ou cujas fichas tomou. */
  private podeResponder(quem: Remetente, c: Combatente): boolean {
    if (this.portas.controlada?.(c.id)) return quem.papel === 'mestre';
    if (c.controle === 'mestre') return quem.papel === 'mestre';
    if (c.controle === 'jogador') return quem.papel === 'jogador' && this.donoDe(c) === quem.login;
    return false;
  }

  private previsao(): string[] {
    if (this.estado.daVez === null || this.estado.fim) return [];
    try {
      return this.motor.previsaoFila(this.estado, TAM_FILA);
    } catch (e) {
      this.portas.log(`previsaoFila falhou: ${mensagem(e)}`);
      return [];
    }
  }

  private limparRelogio(): void {
    if (this.relogio) clearTimeout(this.relogio);
    this.relogio = undefined;
  }
}
