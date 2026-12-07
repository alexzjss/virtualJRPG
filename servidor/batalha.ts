// Orquestração de uma batalha em rede: laço da vez, telegrafo, coleta de timing, resolução e fim.
// O motor de regras é INJETADO (MotorRegras); este arquivo não conhece nenhuma regra de combate.
import type {
  Combatente,
  Comando,
  ConfigBatalha,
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
import type { MsgServidor, Papel } from '../shared/protocolo';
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

  comando(quem: Remetente, bruto: unknown): void {
    const cmd = validarComando(bruto);
    if (this.terminou || this.fase === 'fim') throw new ErroMesa('a batalha já acabou');
    if (this.fase !== 'aguardando') throw new ErroMesa('aguarde: há uma ação em andamento');
    if (cmd.ator !== this.estado.daVez) throw new ErroMesa(`não é a vez de ${cmd.ator}`);
    const ator = this.combatente(cmd.ator);
    if (!ator) throw new ErroMesa(`combatente inexistente: ${cmd.ator}`);
    if (!this.podeComandar(quem, ator)) throw new ErroMesa(`você não controla ${ator.nome}`);
    this.executar(cmd);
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
  private executar(cmd: Comando): void {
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
    this.portas.transmitir({ t: 'telegrafo', tel });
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
      if (c.controle === 'mestre') return this.portas.mestreOnline();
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
      eventos = this.motor.resolver(this.estado, p.cmd, [...p.respostas.values()], this.rng);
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

  /** `comando`: o dono, ou o mestre para qualquer combatente que não seja da IA. */
  private podeComandar(quem: Remetente, c: Combatente): boolean {
    if (c.controle === 'ia') return false;
    if (quem.papel === 'mestre') return true;
    return c.controle === 'jogador' && this.donoDe(c) === quem.login;
  }

  /** `timing`: só quem controla. O mestre responde pelos que assumiu, não pelos dos jogadores. */
  private podeResponder(quem: Remetente, c: Combatente): boolean {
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
