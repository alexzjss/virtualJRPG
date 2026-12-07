// A mesa: uma sessão por processo. HTTP + WebSocket, entrada de jogadores e mestre, mundo vivo,
// batalha (servidor/batalha.ts), grafo e persistência. Tudo que depende de dados do jogo é injetável.
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { CAMINHO_WS, type MsgServidor, type Papel, type Sessao } from '../shared/protocolo';
import { VINCULOS, type DefInimigo, type Ficha, type Lado, type MotorRegras, type PosJogador, type Rng, type Vinculo, type ZonaDef } from '../shared/tipos';
import * as zonasPadrao from '../shared/zonas';
import { Batalha, ErroMesa, TEMPOS_BATALHA, type Remetente, type ResultadoBatalha, type TemposBatalha } from './batalha';
import { chaveConfere, resolverChaveMestre, type ChaveMestre } from './chave';
import { criarTratadorHttp } from './http';
import { ModuloMestre } from './mestre';
import { BestiarioCampanha } from './bestiario';
import { GeradorSprites, type PortasSprites } from './sprites';
import { criarTratadorArquivos } from './arquivos';
import { andavelGrade, criarVivos, passoInimigos, type InimigoVivo } from './mundo';
import { Cofre, type DadosSessao } from './persistencia';

export interface TemposMesa extends TemposBatalha {
  /** laço do mundo (10 Hz) */
  tiqueMs: number;
  /** debounce da gravação */
  gravarMs: number;
  /** depois de uma batalha, os inimigos do mapa não iniciam outra por este tempo */
  gracaMs: number;
  /** batalha órfã: tempo com todos os jogadores que controlam heróis fora antes de terminar em 'fuga' */
  orfaMs: number;
}

export const TEMPOS_MESA: TemposMesa = { ...TEMPOS_BATALHA, tiqueMs: 100, gravarMs: 400, gracaMs: 4000, orfaMs: 60_000 };

export interface OpcoesMesa {
  /** 0 = qualquer porta livre */
  porta: number;
  /** fichas de uma mesa nova (já com `dono`) */
  fichasIniciais: () => Ficha[];
  /** motor de regras; padrão: `motor` de ../regras (resolvido em batalha.ts) */
  motor: MotorRegras;
  /** fonte de acaso das batalhas */
  rng: Rng;
  /** raiz do projeto (dist/ e public/); padrão: diretório atual */
  raiz?: string;
  /** pasta de dados; padrão: env VJ_DADOS ou <raiz>/data. A sessão fica em <dados>/v2/sessao.json */
  dirDados?: string;
  zonaPorId?: (id: string) => ZonaDef | undefined;
  andavel?: (zona: ZonaDef, x: number, z: number) => boolean;
  zonaInicial?: string;
  /** força a chave do mestre (testes) */
  chaveMestre?: string;
  tempos?: Partial<TemposMesa>;
  quieto?: boolean;
  /** geração de sprites: troca o provedor (testes usam o falso) */
  provedorSprites?: PortasSprites['provedor'];
}

export interface Mesa {
  porta: number;
  chave: ChaveMestre;
  arquivoSessao: string;
  fechar(): Promise<void>;
}

const MAX_MENSAGEM = 16 * 1024; // bytes
// TESTE (nunca na mesa real): VJ_ATRASO_WS_MS segura cada mensagem ws nas duas direções,
// simulando a latência do túnel para as medições de desempenho.
const ATRASO_WS_MS = Math.max(0, Number(process.env.VJ_ATRASO_WS_MS) || 0);
const VEL_MAX_JOGADOR = 9; // m/s
const FOLGA_MOVER = 0.75; // m
const ALCANCE_INTERAGIR = 3; // m
const ALCANCE_ENCONTRO = 3.5; // m
const MAX_GRUPO = 8;
const LOGIN_VALIDO = /^[a-z0-9_.-]{1,24}$/;
const FALA_FOGUEIRA = 'As chamas baixas aquecem os ossos. O grupo descansa — os cortes fecham, a respiração volta.';
const VIZINHOS: [number, number][] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

interface Identidade {
  login: string;
  papel: Papel;
  conexao?: Conexao;
}
interface Conexao {
  ws: WebSocket;
  id?: Identidade;
  ultimoMover: number;
  vivo: boolean;
}

function objeto(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}
function texto(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
function finito(v: unknown, campo: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ErroMesa(`${campo}: esperado um número`);
  return v;
}
function cadeia(v: unknown, campo: string): string {
  if (typeof v !== 'string' || !v || v.length > 200) throw new ErroMesa(`${campo}: esperado um texto`);
  return v;
}

class MesaViva {
  private readonly motor: MotorRegras;
  private readonly rng: Rng;
  private readonly tempos: TemposMesa;
  private readonly quieto: boolean;
  private readonly zonaPorId: (id: string) => ZonaDef | undefined;
  private readonly andavelZona: (zona: ZonaDef, x: number, z: number) => boolean;
  private readonly cofre: Cofre;
  readonly chave: ChaveMestre;
  /** bestiário da campanha (servidor/bestiario.ts) e geração de sprites (servidor/sprites.ts) */
  readonly bestiarioCampanha: BestiarioCampanha;
  readonly sprites: GeradorSprites;

  private fichas: Ficha[] = [];
  private zonaRef = '';
  private zona!: ZonaDef;
  private derrotados: Record<string, string[]> = {};
  private readonly posicoes = new Map<string, PosJogador>();
  private vivos: InimigoVivo[] = [];

  private readonly conexoes = new Set<Conexao>();
  private readonly ids = new Map<string, Identidade>();

  private batalha: Batalha | null = null;
  private readonly mestreMod = new ModuloMestre({
    fichas: () => this.fichas,
    posicao: (f) => this.posicoes.get(f),
    garantirPosicao: (f) => {
      let p = this.posicoes.get(f);
      if (!p) {
        p = { id: f, x: this.zona.entrada.x, z: this.zona.entrada.z, dir: 0, andando: false };
        this.posicoes.set(f, p);
      }
      return p;
    },
    andavel: (x, z) => this.andavel(x, z),
    batalha: () => this.batalha,
    inimigos: () => this.vivos,
    transmitir: (m) => this.transmitir(m),
    transmitirSessao: () => this.transmitirSessao(),
    transmitirFichas: () => this.transmitir({ t: 'fichas', fichas: this.fichas }),
    sujarPos: () => {
      this.posSujo = true;
    },
    gravar: () => this.gravar(),
    log: (t) => this.log(t),
    motor: () => this.motor,
  });
  private origemBatalha?: string;
  private contadorBatalhas = 0;
  private gracaAte = 0;
  private posSujo = false;
  private ultimoTique = Date.now();
  private relogios: ReturnType<typeof setInterval>[] = [];
  private relogioOrfa: ReturnType<typeof setTimeout> | null = null;

  constructor(op: OpcoesMesa, dirDados: string) {
    this.motor = op.motor;
    this.rng = op.rng;
    this.tempos = { ...TEMPOS_MESA, ...op.tempos };
    this.quieto = op.quieto ?? false;
    this.zonaPorId = op.zonaPorId ?? zonasPadrao.zonaPorId;
    // `andavel` de shared/zonas, se o agente de mundo já o exportar; senão, a leitura simples da grade
    const daZona = (zonasPadrao as Record<string, unknown>).andavel;
    this.andavelZona =
      op.andavel ??
      (typeof daZona === 'function' ? (daZona as (zona: ZonaDef, x: number, z: number) => boolean) : andavelGrade);
    this.cofre = new Cofre(join(dirDados, 'v2', 'sessao.json'), this.tempos.gravarMs, (t) => this.log(t));
    this.bestiarioCampanha = new BestiarioCampanha(dirDados, this.motor, (t) => this.log(t));
    this.sprites = new GeradorSprites({
      dirDados, raiz: resolve(op.raiz ?? process.cwd()), provedor: op.provedorSprites, log: (t) => this.log(t),
      progresso: (progresso) => this.paraMestres({ t: 'sprite.progresso', progresso }),
      pronto: (idDef, url) => { if (this.bestiarioCampanha.ligarManifesto(idDef, url)) this.bestiarioMudou(); },
    });
    this.chave = op.chaveMestre
      ? { chave: op.chaveMestre, origem: 'opção chaveMestre', sorteada: false }
      : resolverChaveMestre(dirDados);

    const salvo = this.cofre.carregar();
    const inicial = op.zonaInicial ?? 'vila';
    if (salvo) {
      this.fichas = salvo.fichas;
      this.derrotados = salvo.derrotados;
      this.mestreMod.restaurarCena(salvo.cena);
      const zona = this.resolverZona(salvo.zona);
      if (zona) this.definirZona(salvo.zona, zona);
      else {
        this.log(`zona gravada não existe mais (${salvo.zona}); voltando para ${inicial}`);
        this.definirZona(inicial, this.zonaObrigatoria(inicial));
      }
      for (const p of salvo.posicoes) {
        if (zona && this.fichas.some((f) => f.id === p.id) && Number.isFinite(p.x) && Number.isFinite(p.z)) {
          this.posicoes.set(p.id, { id: p.id, x: p.x, z: p.z, dir: Number(p.dir) || 0, andando: false });
        }
      }
      this.log(`sessão carregada: ${this.fichas.length} fichas, zona ${this.zonaRef}`);
    } else {
      this.fichas = op.fichasIniciais();
      this.definirZona(inicial, this.zonaObrigatoria(inicial));
      this.log(`mesa nova: ${this.fichas.map((f) => `${f.id}→${f.dono ?? 'livre'}`).join(', ')}; zona ${this.zonaRef}`);
      this.gravar();
    }
    this.garantirPosicoes();
  }

  // ---------- ciclo de vida ----------

  ligar(): void {
    const tique = setInterval(() => this.tique(), this.tempos.tiqueMs);
    // derruba conexões mortas (sem pong há 30 s)
    const pulso = setInterval(() => {
      for (const c of this.conexoes) {
        if (!c.vivo) c.ws.terminate();
        else {
          c.vivo = false;
          c.ws.ping();
        }
      }
    }, 30_000);
    this.relogios = [tique, pulso];
  }

  desligar(): void {
    for (const r of this.relogios) clearInterval(r);
    this.relogios = [];
    if (this.relogioOrfa) {
      clearTimeout(this.relogioOrfa);
      this.relogioOrfa = null;
    }
    this.batalha?.cancelar();
    this.batalha = null;
    this.gravar();
    this.cofre.gravarAgora();
    for (const c of this.conexoes) c.ws.terminate();
  }

  get arquivoSessao(): string {
    return this.cofre.arquivo;
  }

  // ---------- conexões ----------

  conectar(ws: WebSocket): void {
    // Nagle fora: telegrafo/eventos são pequenos e interativos; cada ms de coalescência vira atraso de animação
    (ws as unknown as { _socket?: { setNoDelay?: (v: boolean) => void } })._socket?.setNoDelay?.(true);
    const c: Conexao = { ws, ultimoMover: 0, vivo: true };
    this.conexoes.add(c);
    ws.on('pong', () => (c.vivo = true));
    ws.on('message', (dados, binario) => {
      c.vivo = true;
      const agir = () => {
        try {
          if (binario) throw new ErroMesa('mensagem inválida: esperado texto JSON');
          this.tratar(c, dados.toString());
        } catch (e) {
          this.erroPara(c, e);
        }
      };
      if (ATRASO_WS_MS) setTimeout(agir, ATRASO_WS_MS);
      else agir();
    });
    ws.on('error', (e) => this.log(`conexão com erro: ${e.message}`)); // inclui mensagem grande demais (ws fecha com 1009)
    ws.on('close', () => {
      this.conexoes.delete(c);
      const id = c.id;
      if (id && id.conexao === c) {
        id.conexao = undefined;
        if (id.papel === 'mestre') this.ids.delete(`mestre:${id.login}`);
        const pos = this.posDoLogin(id);
        if (pos) pos.andando = false;
        this.log(`${id.login} (${id.papel}) saiu`);
        this.transmitirSessao();
        this.verificarBatalhaOrfa();
      }
    });
  }

  /** erro de protocolo para o cliente (não derruba a conexão) */
  private erroPara(c: Conexao, e: unknown): void {
    if (e instanceof ErroMesa) this.enviar(c, { t: 'erro', msg: e.message });
    else {
      this.log(`erro interno ao tratar mensagem: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
      this.enviar(c, { t: 'erro', msg: 'erro interno do servidor' });
    }
  }

  private enviar(c: Conexao, msg: MsgServidor): void {
    const dados = JSON.stringify(msg);
    const manda = () => { if (c.ws.readyState === c.ws.OPEN) c.ws.send(dados); };
    if (ATRASO_WS_MS) setTimeout(manda, ATRASO_WS_MS);
    else manda();
  }

  private transmitir(msg: MsgServidor, exceto?: Conexao): void {
    const dados = JSON.stringify(msg);
    for (const c of this.conexoes) {
      if (c.id && c !== exceto && c.ws.readyState === c.ws.OPEN) {
        const alvo = c.ws;
        const manda = () => { if (alvo.readyState === alvo.OPEN) alvo.send(dados); };
        if (ATRASO_WS_MS) setTimeout(manda, ATRASO_WS_MS);
        else manda();
      }
    }
  }

  private log(t: string): void {
    if (!this.quieto) console.log(`[mesa ${new Date().toTimeString().slice(0, 8)}] ${t}`);
  }

  // ---------- despacho ----------

  private tratar(c: Conexao, bruto: string): void {
    let msg: unknown;
    try {
      msg = JSON.parse(bruto);
    } catch {
      throw new ErroMesa('mensagem inválida: JSON malformado');
    }
    const o = objeto(msg);
    if (!o || typeof o.t !== 'string') throw new ErroMesa('mensagem inválida: falta o campo `t`');
    if (o.t === 'entrar') return this.entrar(c, o);
    const id = c.id;
    if (!id) throw new ErroMesa('envie `entrar` antes de qualquer outra mensagem');
    const quem: Remetente = { login: id.login, papel: id.papel };
    if (o.t === 'vista') {
      // jogador conta o que vê; repassado só ao(s) mestre(s), com o login de origem
      const vista = this.mestreMod.registrarVista(id.login, o.vista);
      for (const m of this.conexoes) {
        if (m.id?.papel === 'mestre' && m.ws.readyState === m.ws.OPEN) {
          m.ws.send(JSON.stringify({ t: 'vista', login: id.login, vista } satisfies MsgServidor));
        }
      }
      return;
    }
    if (o.t.startsWith('mestre.') && id.papel !== 'mestre') throw new ErroMesa(`${o.t}: só o mestre`);
    switch (o.t) {
      case 'mover':
        return this.mover(c, id, o);
      case 'mestre.controlar':
        return this.mestreMod.controlar(o);
      case 'mestre.mover':
        return this.mestreMod.mover(o);
      case 'mestre.ficha':
        return this.mestreMod.ficha(o);
      case 'mestre.combatente':
        return this.mestreMod.combatente(o);
      case 'mestre.dado':
        return this.mestreMod.dado(o);
      case 'mestre.fila':
        return this.mestreMod.fila(o);
      case 'mestre.cena':
        return this.mestreMod.cena(o);
      case 'mestre.invocar':
        return this.mestreMod.invocar(o);
      case 'mestre.inimigoMundo':
        return this.mestreMod.inimigoMundo(o);
      case 'interagir':
        return this.interagir(c, id, o);
      case 'encontro':
        return this.encontro(id, o);
      case 'comando': {
        // eco: id gerado pelo cliente que já antecipou a cena (predição); volta no `telegrafo`
        // e no `erro` quando o comando é recusado — assim a antecipação recua na hora
        const eco = typeof o.eco === 'string' ? o.eco.slice(0, 64) : undefined;
        try {
          return this.batalhaAtiva().comando(quem, o.comando, eco);
        } catch (e) {
          if (e instanceof ErroMesa && eco) return this.enviar(c, { t: 'erro', msg: e.message, eco });
          throw e;
        }
      }
      case 'ping': {
        const c0 = finito(o.c, 'ping.c');
        return this.enviar(c, { t: 'pong', c: c0, s: Date.now() });
      }
      case 'timing':
        // sem batalha, é só uma resposta atrasada: ignora
        return this.batalha?.timing(quem, o.resposta);
      case 'aprender':
        return this.aprender(id, o);
      case 'mestre.batalha':
        return this.mestreBatalha(o);
      case 'mestre.encerrar':
        return this.batalhaAtiva().encerrar();
      case 'mestre.assumir':
        this.batalhaAtiva().assumir(o.combatente, o.assumir);
        return this.verificarBatalhaOrfa();
      case 'mestre.zona':
        return this.trocarZona(cadeia(o.zona, 'mestre.zona.zona'));
      case 'mestre.xp':
        return this.mestreXp(o);
      case 'mestre.despertar':
        return this.mestreDespertar(o);
      case 'mestre.liberar':
        return this.mestreLiberar(o);
      case 'mestre.descansar':
        return this.descansarGrupo();
      case 'mestre.inimigo.salvar':
        this.bestiarioCampanha.salvar(o.def, o.tecnicas);
        return this.bestiarioMudou();
      case 'mestre.inimigo.apagar':
        this.bestiarioCampanha.apagar(o.id);
        return this.bestiarioMudou();
      case 'mestre.sprite.gerar':
        return void this.sprites.gerar(o.pedido);
      default:
        throw new ErroMesa(`mensagem desconhecida: ${o.t.slice(0, 40)}`);
    }
  }

  private batalhaAtiva(): Batalha {
    if (!this.batalha) throw new ErroMesa('não há batalha em curso');
    return this.batalha;
  }

  // ---------- entrada ----------

  private entrar(c: Conexao, o: Record<string, unknown>): void {
    if (typeof o.login !== 'string') throw new ErroMesa('entrar.login: esperado um texto');
    const login = o.login.trim().toLowerCase();
    if (!LOGIN_VALIDO.test(login)) throw new ErroMesa('entrar.login: use de 1 a 24 letras minúsculas, números, _ . ou -');
    const chave = typeof o.chaveMestre === 'string' && o.chaveMestre.trim() !== '' ? o.chaveMestre : undefined;
    let papel: Papel = 'jogador';
    let ficha: Ficha | undefined;
    if (chave !== undefined) {
      if (!chaveConfere(this.chave.chave, chave)) {
        this.log(`chave do mestre recusada para ${login}`);
        throw new ErroMesa('chave do mestre incorreta');
      }
      papel = 'mestre';
    } else {
      ficha = this.fichas.find((f) => f.dono === login);
      if (o.ficha !== undefined && o.ficha !== null && (!ficha || ficha.id !== o.ficha)) {
        const pedida = this.fichas.find((f) => f.id === o.ficha);
        if (!pedida) throw new ErroMesa(`entrar.ficha: ficha inexistente (${String(o.ficha).slice(0, 40)})`);
        if (ficha) throw new ErroMesa(`você já é dono de ${ficha.nome}`);
        if (pedida.dono) throw new ErroMesa(`${pedida.nome} já tem dono`);
        pedida.dono = login;
        ficha = pedida;
        this.garantirPosicoes();
        this.gravar();
      }
    }

    // solta a identidade anterior desta conexão e derruba a conexão antiga do mesmo login
    if (c.id && c.id.conexao === c) c.id.conexao = undefined;
    const chaveId = `${papel}:${login}`;
    let id = this.ids.get(chaveId);
    if (!id) {
      id = { login, papel };
      this.ids.set(chaveId, id);
    }
    const antiga = id.conexao;
    if (antiga && antiga !== c) {
      antiga.id = undefined;
      antiga.ws.close(4000, 'substituída por nova conexão');
    }
    id.conexao = c;
    c.id = id;
    c.ultimoMover = 0;

    this.log(`${login} entrou como ${papel}${ficha ? ` (${ficha.id})` : ''}`);
    this.verificarBatalhaOrfa(); // alguém voltou: cancela a fuga da batalha órfã
    this.enviar(c, { t: 'bemVindo', login, papel, ficha: ficha?.id, sessao: this.sessao(papel) });
    this.transmitirSessao(c);
    // mestre que entra recebe as vistas em cache e a cena dirigida
    if (papel === 'mestre') {
      for (const [l, vista] of this.mestreMod.vistasGuardadas()) this.enviar(c, { t: 'vista', login: l, vista });
      const cena = this.mestreMod.cenaAtualVal();
      if (Object.keys(cena).length) this.enviar(c, { t: 'cena', cena });
    }
    // reconexão no meio de uma ação: reenvia o telegrafo com o prazo que resta
    const tel = this.batalha?.telegrafoPendente();
    if (tel) this.enviar(c, { t: 'telegrafo', tel });
  }

  /** Sessão vista por um papel: o mestre recebe também o bestiário e as técnicas da campanha. */
  private sessao(papel: Papel = 'jogador'): Sessao {
    const jogadores: Sessao['jogadores'] = [];
    for (const f of this.fichas) {
      if (f.dono) jogadores.push({ login: f.dono, papel: 'jogador', ficha: f.id, online: this.jogadorOnline(f.dono) });
    }
    for (const id of this.ids.values()) {
      if (!id.conexao) continue;
      if (id.papel === 'jogador' && this.fichas.some((f) => f.dono === id.login)) continue;
      jogadores.push({ login: id.login, papel: id.papel, online: true });
    }
    const s: Sessao = {
      zona: this.zona,
      fichas: this.fichas,
      jogadores,
      posicoes: [...this.posicoes.values()],
      inimigos: this.vivos.map((v) => v.def),
      batalha: this.batalha?.estado ?? null,
      fila: this.batalha?.fila ?? [],
      cena: this.mestreMod.cenaAtualVal(),
      controladas: this.mestreMod.listaControladas(),
    };
    if (papel === 'mestre') s.bestiario = this.motor.inimigos();
    if (papel === 'mestre') s.tecnicasCampanha = this.bestiarioCampanha.tecnicas();
    return s;
  }

  /** Só para os mestres conectados (bestiário, progresso dos sprites). */
  private paraMestres(msg: MsgServidor): void {
    const dados = JSON.stringify(msg);
    for (const m of this.conexoes) if (m.id?.papel === 'mestre' && m.ws.readyState === m.ws.OPEN) m.ws.send(dados);
  }
  /** Bestiário da campanha mudou: os mestres recebem a lista nova e a sessão (que leva o bestiário completo). */
  private bestiarioMudou(): void {
    this.paraMestres({ t: 'bestiario', defs: this.bestiarioCampanha.defs(), tecnicas: this.bestiarioCampanha.tecnicas() });
    this.transmitirSessao();
  }

  /** Manda 'sessao' para todos, cada papel com a sua versão (exceto `exceto`: quem entrou já tem a dele no bemVindo). */
  private transmitirSessao(exceto?: Conexao): void {
    const dados: Partial<Record<Papel, string>> = {};
    for (const c of this.conexoes) {
      if (!c.id || c === exceto || c.ws.readyState !== c.ws.OPEN) continue;
      const papel = c.id.papel;
      dados[papel] ??= JSON.stringify({ t: 'sessao', sessao: this.sessao(papel) } satisfies MsgServidor);
      c.ws.send(dados[papel]);
    }
  }

  private jogadorOnline(login: string): boolean {
    return this.ids.get(`jogador:${login}`)?.conexao !== undefined;
  }

  /** Batalha órfã: nenhum jogador (não-mestre) que controla herói está conectado — em `orfaMs` vira 'fuga' sem XP. */
  private verificarBatalhaOrfa(): void {
    const b = this.batalha;
    const controladores = b
      ? [
          ...new Set(
            b.estado.combatentes
              .filter((c) => c.lado === 'herois' && c.controle === 'jogador')
              .map((c) => c.dono)
              .filter((d): d is string => typeof d === 'string' && d.length > 0),
          ),
        ]
      : [];
    const orfa = !!b && controladores.length > 0 && controladores.every((l) => !this.jogadorOnline(l));
    if (orfa && !this.relogioOrfa) {
      this.log(`batalha órfã: ${controladores.join(', ')} fora — 'fuga' em ${this.tempos.orfaMs} ms se ninguém voltar`);
      this.relogioOrfa = setTimeout(() => {
        this.relogioOrfa = null;
        this.batalha?.encerrar('fuga');
      }, this.tempos.orfaMs);
    } else if (!orfa && this.relogioOrfa) {
      this.log('batalha órfã cancelada: um jogador voltou');
      clearTimeout(this.relogioOrfa);
      this.relogioOrfa = null;
    }
  }
  private mestreOnline(): boolean {
    for (const id of this.ids.values()) if (id.papel === 'mestre' && id.conexao) return true;
    return false;
  }
  private fichaDe(id: Identidade): Ficha | undefined {
    return id.papel === 'jogador' ? this.fichas.find((f) => f.dono === id.login) : undefined;
  }
  private posDoLogin(id: Identidade): PosJogador | undefined {
    const f = this.fichaDe(id);
    return f ? this.posicoes.get(f.id) : undefined;
  }

  // ---------- zona e posições ----------

  private resolverZona(ref: string): ZonaDef | undefined {
    try {
      return this.zonaPorId(ref);
    } catch (e) {
      this.log(`zonaPorId('${ref}') falhou: ${texto(e)}`);
      return undefined;
    }
  }
  private zonaObrigatoria(ref: string): ZonaDef {
    const z = this.resolverZona(ref);
    if (!z) throw new Error(`servidor: zona inicial inexistente em shared/zonas: '${ref}'`);
    return z;
  }

  private andavel = (x: number, z: number): boolean => {
    try {
      return this.andavelZona(this.zona, x, z);
    } catch {
      return false;
    }
  };

  private definirZona(ref: string, zona: ZonaDef, destino?: { x: number; z: number }): void {
    this.zonaRef = ref;
    this.zona = zona;
    this.vivos = criarVivos(zona.inimigos, this.derrotados[ref] ?? []);
    this.posicoes.clear();
    this.garantirPosicoes(destino);
    this.posSujo = false;
  }

  /** Toda ficha com dono tem posição; quem não tem nasce perto de `base` (padrão: entrada da zona). */
  private garantirPosicoes(base?: { x: number; z: number }): void {
    const b = base ?? this.zona.entrada;
    let i = this.posicoes.size;
    for (const f of this.fichas) {
      if (!f.dono || this.posicoes.has(f.id)) continue;
      let lugar = { x: b.x, z: b.z };
      for (let k = 0; k < VIZINHOS.length; k++) {
        const [dx, dz] = VIZINHOS[(i + k) % VIZINHOS.length];
        if (this.andavel(b.x + dx, b.z + dz)) {
          lugar = { x: b.x + dx, z: b.z + dz };
          break;
        }
      }
      this.posicoes.set(f.id, { id: f.id, x: lugar.x, z: lugar.z, dir: 0, andando: false });
      i++;
    }
  }

  private trocarZona(ref: string, destino?: { x: number; z: number }): void {
    if (this.batalha) throw new ErroMesa('não dá para trocar de zona durante a batalha');
    const zona = this.resolverZona(ref);
    if (!zona) throw new ErroMesa(`zona desconhecida: ${ref.slice(0, 60)}`);
    this.definirZona(ref, zona, destino);
    this.log(`zona: ${ref} (${zona.nome})`);
    this.gravar();
    this.transmitirSessao();
  }

  private msgPos(): MsgServidor {
    const r = (n: number): number => Math.round(n * 100) / 100;
    return {
      t: 'pos',
      posicoes: [...this.posicoes.values()],
      inimigos: this.vivos.filter((v) => !v.def.derrotado).map((v) => ({ id: v.def.id, x: r(v.def.x), z: r(v.def.z) })),
    };
  }

  // ---------- mundo vivo ----------

  private mover(c: Conexao, id: Identidade, o: Record<string, unknown>): void {
    const x = finito(o.x, 'mover.x');
    const z = finito(o.z, 'mover.z');
    const dir = finito(o.dir, 'mover.dir');
    const andando = o.andando === true;
    const pos = this.posDoLogin(id);
    if (!pos) throw new ErroMesa('mover: você não controla nenhuma ficha');
    if (this.mestreMod.controlada(pos.id)) return; // a ficha está nas mãos do mestre
    if (this.batalha) return; // parado durante a batalha
    const agora = Date.now();
    const dt = Math.min(1, Math.max(0.02, (agora - c.ultimoMover) / 1000));
    const d = Math.hypot(x - pos.x, z - pos.z);
    if (d > VEL_MAX_JOGADOR * dt + FOLGA_MOVER || !this.andavel(x, z)) {
      // recusa e devolve a posição que vale, só para quem tentou
      this.enviar(c, this.msgPos());
      return;
    }
    c.ultimoMover = agora;
    if (pos.x !== x || pos.z !== z || pos.dir !== dir || pos.andando !== andando) {
      pos.x = x;
      pos.z = z;
      pos.dir = dir;
      pos.andando = andando;
      this.posSujo = true;
    }
  }

  private tique(): void {
    const agora = Date.now();
    const dt = Math.min(0.25, (agora - this.ultimoTique) / 1000);
    this.ultimoTique = agora;
    if (!this.batalha) {
      const visiveis = [...this.posicoes.values()].filter((p) => {
        const f = this.fichas.find((x) => x.id === p.id);
        return f?.dono !== undefined && this.jogadorOnline(f.dono);
      });
      const r = passoInimigos(this.vivos, visiveis, this.andavel, dt);
      if (r.mudou) this.posSujo = true;
      const contato = r.contatos[0];
      if (contato && agora >= this.gracaAte) {
        const vivo = this.vivos.find((v) => v.def.id === contato.inimigo);
        try {
          if (vivo) this.iniciarBatalha(vivo.def.grupo ?? [vivo.def.def], vivo.def.id, undefined);
        } catch (e) {
          // bestiário incompleto etc.: não insiste a cada tique
          this.log(`encontro com ${contato.inimigo} falhou: ${texto(e)}`);
          if (vivo) {
            vivo.presa = undefined;
            vivo.descanso = 30;
          }
        }
      }
    }
    if (this.posSujo) {
      this.posSujo = false;
      this.transmitir(this.msgPos());
      this.gravar();
    }
  }

  private interagir(c: Conexao, id: Identidade, o: Record<string, unknown>): void {
    const idObj = cadeia(o.objeto, 'interagir.objeto');
    const obj = this.zona.objetos.find((x) => x.id === idObj);
    if (!obj) throw new ErroMesa(`interagir: objeto inexistente nesta zona (${idObj.slice(0, 40)})`);
    if (id.papel === 'jogador') {
      const pos = this.posDoLogin(id);
      if (!pos) throw new ErroMesa('interagir: você não controla nenhuma ficha');
      if (Math.hypot(pos.x - obj.x, pos.z - obj.z) > ALCANCE_INTERAGIR) throw new ErroMesa('interagir: longe demais');
    }
    if (obj.tipo === 'portal' && obj.destino) {
      this.trocarZona(obj.destino.zona, { x: obj.destino.x, z: obj.destino.z });
      return;
    }
    if (obj.tipo === 'fogueira') {
      this.descansarGrupo();
      this.enviar(c, { t: 'dialogo', objeto: obj.id, texto: obj.texto ?? FALA_FOGUEIRA });
      return;
    }
    if (obj.texto) {
      this.enviar(c, { t: 'dialogo', objeto: obj.id, texto: obj.texto });
      return;
    }
    throw new ErroMesa('interagir: nada acontece');
  }

  private encontro(id: Identidade, o: Record<string, unknown>): void {
    const idInimigo = cadeia(o.inimigo, 'encontro.inimigo');
    if (this.batalha) return; // outro jogador chegou primeiro: a batalha já foi transmitida
    const pos = this.posDoLogin(id);
    if (!pos) throw new ErroMesa('encontro: você não controla nenhuma ficha');
    const vivo = this.vivos.find((v) => v.def.id === idInimigo);
    if (!vivo || vivo.def.derrotado) throw new ErroMesa(`encontro: inimigo inexistente ou já derrotado (${idInimigo.slice(0, 40)})`);
    if (Math.hypot(pos.x - vivo.def.x, pos.z - vivo.def.z) > ALCANCE_ENCONTRO) throw new ErroMesa('encontro: longe demais do inimigo');
    this.iniciarBatalha(vivo.def.grupo ?? [vivo.def.def], vivo.def.id, o.vantagem === true ? 'herois' : undefined);
  }

  // ---------- batalha ----------

  private iniciarBatalha(grupo: string[], origem: string | undefined, vantagem: Lado | undefined): void {
    if (this.batalha) throw new ErroMesa('já há uma batalha em curso');
    const inimigos: DefInimigo[] = grupo.map((idDef) => {
      const def = this.motor.inimigo(idDef);
      if (!def) throw new ErroMesa(`inimigo desconhecido no bestiário: ${idDef}`);
      return def;
    });
    // heróis: fichas dos jogadores conectados; sem ninguém conectado, todas as que têm dono
    const comDono = this.fichas.filter((f) => f.dono);
    const online = comDono.filter((f) => this.jogadorOnline(f.dono as string));
    const herois = online.length ? online : comDono.length ? comDono : this.fichas;
    if (!herois.length) throw new ErroMesa('não há fichas para lutar');
    let batalha: Batalha;
    try {
      batalha = new Batalha(
        { id: `batalha-${++this.contadorBatalhas}`, herois: structuredClone(herois), inimigos, cenario: this.zona.tema, vantagem },
        {
          motor: this.motor,
          rng: this.rng,
          tempos: this.tempos,
          portas: {
            transmitir: (m) => this.transmitir(m),
            jogadorOnline: (l) => this.jogadorOnline(l),
            mestreOnline: () => this.mestreOnline(),
            controlada: (f) => this.mestreMod.controlada(f),
            aoTerminar: (r) => this.fimDaBatalha(r),
            log: (t) => this.log(t),
          },
        },
      );
    } catch (e) {
      throw new ErroMesa(`não foi possível criar a batalha: ${texto(e)}`);
    }
    this.batalha = batalha;
    this.origemBatalha = origem;
    for (const p of this.posicoes.values()) p.andando = false;
    this.log(`batalha: ${herois.map((f) => f.id).join(', ')} × ${grupo.join(', ')}${origem ? ` (mapa: ${origem})` : ''}`);
    batalha.iniciar();
    this.verificarBatalhaOrfa();
  }

  private fimDaBatalha(r: ResultadoBatalha): void {
    if (this.relogioOrfa) {
      clearTimeout(this.relogioOrfa);
      this.relogioOrfa = null;
    }
    const vitoria = r.resultado === 'vitoria';
    const derrota = r.resultado === 'derrota';
    for (const c of r.estado.combatentes) {
      if (c.lado !== 'herois') continue;
      const f = this.fichas.find((x) => x.id === c.id);
      if (!f) continue;
      let max = { hpMax: c.hpMax, auraMax: c.auraMax, sanMax: c.sanMax };
      try {
        max = this.motor.derivar(f);
      } catch {
        /* fica com os máximos do combatente */
      }
      if (derrota) {
        // o grupo acorda na entrada com metade do fôlego (Sanidade como ficou)
        f.hp = Math.max(1, Math.ceil(max.hpMax / 2));
        f.aura = Math.ceil(max.auraMax / 2);
        f.san = Math.max(0, Math.min(Math.round(c.san), max.sanMax));
      } else {
        // vitória (ou fuga): caídos se levantam com um quarto do HP; quem ficou de pé mantém
        const caiu = !c.vivo || c.hp <= 0;
        f.hp = vitoria && caiu ? Math.max(1, Math.ceil(max.hpMax / 4)) : Math.max(1, Math.min(Math.round(c.hp), max.hpMax));
        f.aura = Math.max(0, Math.min(Math.round(c.aura), max.auraMax));
        f.san = Math.max(0, Math.min(Math.round(c.san), max.sanMax));
      }
      if (vitoria && r.xp > 0) f.xp += Math.round(r.xp);
    }
    if (vitoria && this.origemBatalha) {
      const vivo = this.vivos.find((v) => v.def.id === this.origemBatalha);
      if (vivo) vivo.def.derrotado = true;
      const lista = (this.derrotados[this.zonaRef] ??= []);
      if (!lista.includes(this.origemBatalha)) lista.push(this.origemBatalha);
    }
    if (r.resultado === 'derrota') {
      // o grupo acorda na entrada da zona
      this.posicoes.clear();
      this.garantirPosicoes();
    }
    for (const v of this.vivos) v.presa = undefined;
    this.gracaAte = Date.now() + this.tempos.gracaMs;
    this.batalha = null;
    this.origemBatalha = undefined;
    this.log(`batalha terminou: ${r.resultado}${vitoria ? ` (+${r.xp} XP)` : ''}`);
    this.gravar();
    this.transmitir({ t: 'batalha', estado: null, fila: [] });
    this.transmitir({ t: 'fichas', fichas: this.fichas });
    // snapshot: inimigos derrotados e posições depois da luta
    this.transmitirSessao();
  }

  /** Descanso completo do grupo (fogueira ou `mestre.descansar`): HP/Aura/Sanidade no máximo. */
  private descansarGrupo(): void {
    for (const f of this.fichas) {
      const d = this.motor.derivar(f);
      f.hp = d.hpMax;
      f.aura = d.auraMax;
      f.san = d.sanMax;
    }
    this.gravar();
    this.transmitir({ t: 'fichas', fichas: this.fichas });
  }

  private mestreBatalha(o: Record<string, unknown>): void {
    const lista = o.inimigos;
    if (!Array.isArray(lista) || lista.length < 1 || lista.length > MAX_GRUPO || lista.some((i) => typeof i !== 'string')) {
      throw new ErroMesa(`mestre.batalha.inimigos: esperada uma lista de 1 a ${MAX_GRUPO} ids do bestiário`);
    }
    this.iniciarBatalha(lista as string[], undefined, undefined);
  }

  // ---------- grafo e mestre ----------

  private fichaPorId(v: unknown, campo: string): Ficha {
    const idFicha = cadeia(v, campo);
    const f = this.fichas.find((x) => x.id === idFicha);
    if (!f) throw new ErroMesa(`${campo}: ficha inexistente (${idFicha.slice(0, 40)})`);
    return f;
  }

  private aprender(id: Identidade, o: Record<string, unknown>): void {
    const f = this.fichaPorId(o.ficha, 'aprender.ficha');
    const no = cadeia(o.no, 'aprender.no');
    if (id.papel !== 'mestre' && f.dono !== id.login) throw new ErroMesa(`aprender: ${f.nome} não é sua ficha`);
    if (this.batalha) throw new ErroMesa('aprender: não durante a batalha');
    let r: { ok: boolean; motivo?: string; custo: number };
    try {
      r = this.motor.podeAprender(f, no, this.fichas);
    } catch (e) {
      throw new ErroMesa(`aprender: ${texto(e)}`);
    }
    if (!r.ok) throw new ErroMesa(`aprender: ${r.motivo ?? 'requisitos não cumpridos'}`);
    if (f.nos.includes(no)) throw new ErroMesa('aprender: nó já aprendido');
    if (!Number.isFinite(r.custo) || r.custo < 0) throw new ErroMesa(`aprender: custo inválido para o nó ${no}`);
    if (r.custo > f.xp) throw new ErroMesa(`aprender: XP insuficiente (custa ${r.custo}, tem ${f.xp})`);
    f.xp -= r.custo;
    f.xpGasto += r.custo;
    f.nos.push(no);
    this.log(`${f.id} aprendeu ${no} (−${r.custo} XP)`);
    this.gravar();
    this.transmitir({ t: 'fichas', fichas: this.fichas });
  }

  private mestreXp(o: Record<string, unknown>): void {
    const f = this.fichaPorId(o.ficha, 'mestre.xp.ficha');
    const v = Math.round(finito(o.v, 'mestre.xp.v'));
    f.xp = Math.max(0, f.xp + v);
    this.log(`mestre: ${f.id} ${v >= 0 ? '+' : ''}${v} XP`);
    this.gravar();
    this.transmitir({ t: 'fichas', fichas: this.fichas });
  }

  private mestreDespertar(o: Record<string, unknown>): void {
    const f = this.fichaPorId(o.ficha, 'mestre.despertar.ficha');
    if (typeof o.vinculo !== 'string' || !VINCULOS.includes(o.vinculo as Vinculo)) {
      throw new ErroMesa('mestre.despertar.vinculo: vínculo inexistente');
    }
    const vinculo = o.vinculo as Vinculo;
    if (!f.despertares.includes(vinculo)) f.despertares.push(vinculo);
    this.log(`mestre: despertar de ${vinculo} para ${f.id}`);
    this.gravar();
    this.transmitir({ t: 'fichas', fichas: this.fichas });
  }

  private mestreLiberar(o: Record<string, unknown>): void {
    const f = this.fichaPorId(o.ficha, 'mestre.liberar.ficha');
    if (typeof o.elemento !== 'string' || !VINCULOS.includes(o.elemento as Vinculo)) {
      throw new ErroMesa('mestre.liberar.elemento: vínculo inexistente');
    }
    if (typeof o.liberar !== 'boolean') throw new ErroMesa('mestre.liberar.liberar: esperado true/false');
    const elemento = o.elemento as Vinculo;
    f.liberados ??= [];
    const tem = f.liberados.includes(elemento);
    if (o.liberar && !tem) f.liberados.push(elemento);
    if (!o.liberar && tem) f.liberados = f.liberados.filter((v) => v !== elemento);
    this.log(`mestre: ${o.liberar ? 'liberou' : 'trancou'} ${elemento} para ${f.id}`);
    this.gravar();
    this.transmitir({ t: 'fichas', fichas: this.fichas });
  }

  // ---------- persistência ----------

  private gravar(): void {
    this.cofre.agendar(
      (): DadosSessao => ({
        versao: 1,
        zona: this.zonaRef,
        fichas: this.fichas,
        derrotados: this.derrotados,
        posicoes: [...this.posicoes.values()],
        cena: this.mestreMod.cenaAtualVal(),
      }),
    );
  }
}

/** Sobe HTTP + WebSocket e devolve a mesa pronta (a porta real em `porta`). */
export async function criarMesa(op: OpcoesMesa): Promise<Mesa> {
  const raiz = resolve(op.raiz ?? process.cwd());
  const dirDados = resolve(op.dirDados ?? process.env.VJ_DADOS ?? join(raiz, 'data'));
  const mesa = new MesaViva(op, dirDados);
  const estatico = criarTratadorHttp(raiz);
  // /mestre/upload e /dados/... (servidor/arquivos.ts) antes dos estáticos
  const arquivos = criarTratadorArquivos({ dirDados, chave: () => mesa.chave.chave, log: op.quieto ? undefined : (t) => console.log(`[mesa] ${t}`) });
  const http = createServer((req, res) => { if (!arquivos(req, res)) estatico(req, res); });
  await new Promise<void>((ok, falha) => {
    http.once('error', falha);
    http.listen(op.porta, () => {
      http.off('error', falha);
      ok();
    });
  });
  // só depois de escutar: o WebSocketServer repassaria o erro de porta ocupada como evento sem tratador
  const wss = new WebSocketServer({
    server: http,
    path: CAMINHO_WS,
    maxPayload: MAX_MENSAGEM,
    // deflate só para mensagens que compensam o CPU: sessao/batalha (snapshots) cruzam o túnel grandes;
    // telegrafo/timing/ping ficam abaixo do limiar e não pagam compressão nem latência
    perMessageDeflate: { threshold: 2048 },
  });
  wss.on('connection', (ws) => mesa.conectar(ws));
  mesa.ligar();
  const endereco = http.address();
  const porta = typeof endereco === 'object' && endereco ? endereco.port : op.porta;
  return {
    porta,
    chave: mesa.chave,
    arquivoSessao: mesa.arquivoSessao,
    fechar: () =>
      new Promise<void>((ok) => {
        mesa.desligar();
        wss.close();
        http.close(() => ok());
        http.closeAllConnections();
      }),
  };
}
