// Módulo do mestre: validação e aplicação das mensagens `mestre.*` novas (controle de personagens,
// edição ao vivo, dado forçado, fila CTB, direção de cena, invocação e inimigos do mapa) e o repasse
// das vistas dos jogadores. A mesa (servidor/mesa.ts) despacha para cá; este módulo não conhece ws.
import type { EdicaoCombatente, EdicaoFicha, MsgServidor } from '../shared/protocolo';
import {
  VINCULOS,
  type CategoriaArma,
  type Clima,
  type Condicao,
  type DirecaoCena,
  type Ficha,
  type InimigoMundo,
  type PosJogador,
  type VistaJogador,
  type Vinculo,
} from '../shared/tipos';
import type { Batalha } from './batalha';
import { ErroMesa } from './batalha';
import type { InimigoVivo } from './mundo';

const HORAS = ['dia', 'tarde', 'noite'] as const;
const CLIMAS: Clima[] = ['limpo', 'chuva', 'tempestade', 'neblina', 'neve', 'cinzas'];
const TELAS = ['mundo', 'batalha', 'grafo', 'dialogo', 'resultado', 'menu'];
const CATS: CategoriaArma[] = ['corte', 'impacto', 'perfuracao', 'distancia', 'desarmado'];
const CONDS = new Set<string>([
  'queimadura', 'sangramento', 'veneno', 'paralisia', 'atordoado', 'enraizado', 'congelado', 'derrubado', 'medo',
  'silencio', 'cego', 'sono', 'molhado', 'maldicao', 'marcado', 'exposto', 'fraco', 'lento', 'exausto', 'aflicao',
  'atkUp', 'defUp', 'agiUp', 'foco', 'evasao', 'furtivo', 'regen', 'provocar', 'refletir', 'doenca',
]);

/** O que o módulo pede à mesa. */
export interface PortasMestre {
  fichas(): Ficha[];
  posicao(ficha: string): PosJogador | undefined;
  garantirPosicao(ficha: string): PosJogador;
  andavel(x: number, z: number): boolean;
  batalha(): Batalha | null;
  inimigos(): InimigoVivo[];
  transmitir(msg: MsgServidor): void;
  /** 'sessao' novo para todo mundo (a versão do mestre leva bestiário) */
  transmitirSessao(): void;
  transmitirFichas(): void;
  /** posições sujas: o tique transmite 'pos' */
  sujarPos(): void;
  gravar(): void;
  log(t: string): void;
  motor(): { inimigo(id: string): { id: string } | undefined };
}

function objeto(v: unknown): Record<string, unknown> | undefined {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}
function finito(v: unknown, campo: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ErroMesa(`${campo}: esperado um número`);
  return v;
}
function cadeia(v: unknown, campo: string): string {
  if (typeof v !== 'string' || !v || v.length > 200) throw new ErroMesa(`${campo}: esperado um texto`);
  return v;
}
function numero(v: unknown, campo: string): number | undefined {
  return v === undefined || v === null ? undefined : finito(v, campo);
}

export class ModuloMestre {
  /** fichas sob controle do mestre agora (o dono assiste) */
  private readonly controladas = new Set<string>();
  /** última VistaJogador de cada login */
  private readonly vistas = new Map<string, VistaJogador>();
  /** último valor de cada campo de direção de cena */
  private cenaAtual: DirecaoCena = {};

  constructor(private readonly portas: PortasMestre) {}

  // ---------- consultas da mesa ----------
  controlada(ficha: string): boolean {
    return this.controladas.has(ficha);
  }
  listaControladas(): string[] {
    return [...this.controladas];
  }
  cenaAtualVal(): DirecaoCena {
    return this.cenaAtual;
  }
  restaurarCena(c: DirecaoCena | undefined): void {
    if (c && typeof c === 'object') this.cenaAtual = c;
  }
  /** vistas em cache, para mandar a um mestre que acabou de entrar */
  vistasGuardadas(): [string, VistaJogador][] {
    return [...this.vistas.entries()];
  }
  /** ficha do dono saiu da mesa: solta o controle */
  soltarDe(ficha: string): void {
    this.controladas.delete(ficha);
  }

  // ---------- 'vista' (jogador → mestres) ----------
  registrarVista(login: string, bruto: unknown): VistaJogador {
    const o = objeto(bruto);
    if (!o) throw new ErroMesa('vista.vista: esperado um objeto');
    if (typeof o.tela !== 'string' || !TELAS.includes(o.tela)) throw new ErroMesa(`vista.tela: inválida (${String(o.tela)})`);
    const v: VistaJogador = { tela: o.tela as VistaJogador['tela'] };
    if (o.ficha !== undefined) v.ficha = cadeia(o.ficha, 'vista.ficha');
    if (o.camera !== undefined) {
      const c = objeto(o.camera);
      const tripla = (a: unknown): a is [number, number, number] => Array.isArray(a) && a.length === 3 && a.every((n) => Number.isFinite(n));
      if (!c || !tripla(c.pos) || !tripla(c.alvo) || typeof c.fov !== 'number' || !Number.isFinite(c.fov)) {
        throw new ErroMesa('vista.camera: esperado {pos:[x,y,z], alvo:[x,y,z], fov}');
      }
      v.camera = { pos: [...c.pos], alvo: [...c.alvo], fov: c.fov };
    }
    if (o.foco !== undefined) v.foco = cadeia(o.foco, 'vista.foco');
    if (o.alvos !== undefined) {
      if (!Array.isArray(o.alvos) || o.alvos.length > 16 || o.alvos.some((a) => typeof a !== 'string')) {
        throw new ErroMesa('vista.alvos: esperada uma lista de ids');
      }
      v.alvos = o.alvos as string[];
    }
    if (o.qte !== undefined) {
      const q = objeto(o.qte);
      if (!q || typeof q.modo !== 'string' || typeof q.passo !== 'number' || typeof q.total !== 'number' || !Array.isArray(q.resultados)) {
        throw new ErroMesa('vista.qte: esperado {modo, passo, total, resultados}');
      }
      v.qte = {
        modo: String(q.modo).slice(0, 24),
        passo: q.passo,
        total: q.total,
        resultados: q.resultados.filter((r) => r === 'perfeito' || r === 'bom' || r === 'falha'),
      };
    }
    this.vistas.set(login, v);
    return v;
  }

  // ---------- controlar personagens ----------
  controlar(o: Record<string, unknown>): void {
    const f = this.fichaPorId(o.ficha, 'mestre.controlar.ficha');
    if (typeof o.controlar !== 'boolean') throw new ErroMesa('mestre.controlar.controlar: esperado true/false');
    if (o.controlar) this.controladas.add(f.id);
    else this.controladas.delete(f.id);
    this.portas.log(`mestre ${o.controlar ? 'conduz' : 'devolve'} ${f.id}`);
    this.portas.transmitirSessao();
  }

  mover(o: Record<string, unknown>): void {
    const f = this.fichaPorId(o.ficha, 'mestre.mover.ficha');
    if (!this.controladas.has(f.id)) throw new ErroMesa(`mestre.mover: ${f.nome} não está sob seu controle`);
    const x = finito(o.x, 'mestre.mover.x');
    const z = finito(o.z, 'mestre.mover.z');
    const dir = finito(o.dir, 'mestre.mover.dir');
    if (!this.portas.andavel(x, z)) throw new ErroMesa('mestre.mover: posição não andável');
    const pos = this.portas.garantirPosicao(f.id);
    pos.x = x;
    pos.z = z;
    pos.dir = dir;
    pos.andando = o.andando === true;
    this.portas.sujarPos();
  }

  // ---------- edição ao vivo ----------
  ficha(o: Record<string, unknown>): void {
    const f = this.fichaPorId(o.ficha, 'mestre.ficha.ficha');
    const campos = objeto(o.campos);
    if (!campos) throw new ErroMesa('mestre.ficha.campos: esperado um objeto');
    const ed: EdicaoFicha = {};
    if (campos.nome !== undefined) ed.nome = cadeia(campos.nome, 'mestre.ficha.nome').slice(0, 60);
    for (const rec of ['hp', 'aura', 'san', 'xp'] as const) {
      const v = numero(campos[rec], `mestre.ficha.${rec}`);
      if (v !== undefined) ed[rec] = Math.max(0, Math.round(v));
    }
    if (campos.attrs !== undefined) {
      const a = objeto(campos.attrs);
      if (!a) throw new ErroMesa('mestre.ficha.attrs: esperado um objeto');
      ed.attrs = { ...f.attrs };
      for (const [k, v] of Object.entries(a)) {
        if (!(k in f.attrs)) throw new ErroMesa(`mestre.ficha.attrs: atributo desconhecido (${k})`);
        ed.attrs[k as keyof Ficha['attrs']] = Math.max(0, Math.round(finito(v, `mestre.ficha.attrs.${k}`)));
      }
    }
    if (campos.nos !== undefined) {
      if (!Array.isArray(campos.nos) || campos.nos.length > 400 || campos.nos.some((n) => typeof n !== 'string')) {
        throw new ErroMesa('mestre.ficha.nos: esperada uma lista de ids');
      }
      ed.nos = campos.nos as string[];
    }
    if (campos.arma !== undefined) {
      const a = objeto(campos.arma);
      if (!a || typeof a.nome !== 'string' || !CATS.includes(a.cat as CategoriaArma) || !Number.isFinite(a.poder)) {
        throw new ErroMesa('mestre.ficha.arma: esperado {nome, cat, poder}');
      }
      ed.arma = { nome: a.nome.slice(0, 60), cat: a.cat as CategoriaArma, poder: a.poder as number };
    }
    if (campos.vinculos !== undefined) {
      if (!Array.isArray(campos.vinculos) || campos.vinculos.some((v) => !VINCULOS.includes(v as Vinculo))) {
        throw new ErroMesa('mestre.ficha.vinculos: lista de Vínculos inválida');
      }
      ed.vinculos = campos.vinculos as Vinculo[];
    }
    if (campos.visual !== undefined) {
      const v = objeto(campos.visual);
      if (!v || typeof v.nome !== 'string' || typeof v.cor !== 'string' || typeof v.forma !== 'string') {
        throw new ErroMesa('mestre.ficha.visual: esperado {nome, cor, forma, ...}');
      }
      ed.visual = { ...f.visual, ...(v as unknown as Ficha['visual']) };
    }
    Object.assign(f, ed);
    this.portas.log(`mestre editou ${f.id}: ${Object.keys(ed).join(', ')}`);
    this.portas.gravar();
    this.portas.transmitirFichas();
    this.portas.transmitirSessao();
  }

  combatente(o: Record<string, unknown>): void {
    const b = this.batalhaAtiva('mestre.combatente');
    const campos = objeto(o.campos);
    if (!campos) throw new ErroMesa('mestre.combatente.campos: esperado um objeto');
    const ed: EdicaoCombatente = {};
    for (const rec of ['hp', 'aura', 'san', 'limite', 'quebra', 'escudo', 'espera'] as const) {
      const v = numero(campos[rec], `mestre.combatente.${rec}`);
      if (v !== undefined) ed[rec] = Math.round(v);
    }
    if (campos.vivo !== undefined) {
      if (typeof campos.vivo !== 'boolean') throw new ErroMesa('mestre.combatente.vivo: esperado true/false');
      ed.vivo = campos.vivo;
    }
    if (campos.conds !== undefined) {
      if (!Array.isArray(campos.conds) || campos.conds.length > 24) throw new ErroMesa('mestre.combatente.conds: esperada uma lista');
      ed.conds = campos.conds.map((c, i) => {
        const cc = objeto(c);
        if (!cc || !CONDS.has(cc.cond as string) || !Number.isFinite(cc.turnos)) {
          throw new ErroMesa(`mestre.combatente.conds[${i}]: esperado {cond, turnos}`);
        }
        const ativa: { cond: Condicao; turnos: number; n?: number; origem?: string } = {
          cond: cc.cond as Condicao,
          turnos: Math.round(cc.turnos as number),
        };
        if (cc.n !== undefined) ativa.n = Math.round(finito(cc.n, 'mestre.combatente.conds.n'));
        if (cc.origem !== undefined) ativa.origem = String(cc.origem).slice(0, 60);
        return ativa;
      });
    }
    b.editarCombatente(cadeia(o.combatente, 'mestre.combatente.combatente'), ed);
  }

  dado(o: Record<string, unknown>): void {
    const b = this.batalhaAtiva('mestre.dado');
    if (o.d100 === null || o.d100 === undefined) {
      b.forcarDado(null);
      this.portas.log('mestre: dado forçado cancelado');
      return;
    }
    const v = finito(o.d100, 'mestre.dado.d100');
    if (!Number.isInteger(v) || v < 1 || v > 100) throw new ErroMesa('mestre.dado.d100: esperado um inteiro de 1 a 100');
    b.forcarDado(v);
    this.portas.log(`mestre: próximo d100 = ${v}`);
  }

  fila(o: Record<string, unknown>): void {
    const b = this.batalhaAtiva('mestre.fila');
    if (!Array.isArray(o.ordem) || o.ordem.some((i) => typeof i !== 'string')) {
      throw new ErroMesa('mestre.fila.ordem: esperada uma lista de ids');
    }
    b.reordenarFila(o.ordem as string[]);
    this.portas.log(`mestre reordenou a fila: ${(o.ordem as string[]).join(' → ')}`);
  }

  // ---------- direção de cena ----------
  cena(o: Record<string, unknown>): void {
    const c = objeto(o.cena);
    if (!c) throw new ErroMesa('mestre.cena.cena: esperado um objeto');
    const d: DirecaoCena = {};
    if (c.hora !== undefined) {
      if (!HORAS.includes(c.hora as never)) throw new ErroMesa('mestre.cena.hora: dia|tarde|noite');
      d.hora = c.hora as DirecaoCena['hora'];
    }
    if (c.clima !== undefined) {
      if (!CLIMAS.includes(c.clima as Clima)) throw new ErroMesa(`mestre.cena.clima: ${CLIMAS.join('|')}`);
      d.clima = c.clima as Clima;
    }
    if (c.musica !== undefined) {
      if (c.musica !== null && typeof c.musica !== 'string') throw new ErroMesa('mestre.cena.musica: texto ou null');
      d.musica = c.musica === null ? null : (c.musica as string).slice(0, 80);
    }
    if (c.narracao !== undefined) d.narracao = cadeia(c.narracao, 'mestre.cena.narracao');
    if (c.fala !== undefined) {
      const f = objeto(c.fala);
      if (!f || typeof f.quem !== 'string' || typeof f.texto !== 'string') {
        throw new ErroMesa('mestre.cena.fala: esperado {quem, texto}');
      }
      d.fala = { quem: f.quem.slice(0, 60), texto: f.texto.slice(0, 200) };
    }
    this.cenaAtual = { ...this.cenaAtual, ...d };
    this.portas.log(`mestre dirigiu a cena: ${Object.keys(d).join(', ')}`);
    this.portas.gravar();
    this.portas.transmitir({ t: 'cena', cena: this.cenaAtual });
    this.portas.transmitirSessao();
  }

  // ---------- invocar na batalha ----------
  invocar(o: Record<string, unknown>): void {
    const b = this.batalhaAtiva('mestre.invocar');
    if (!Array.isArray(o.inimigos) || o.inimigos.length < 1 || o.inimigos.length > 8 || o.inimigos.some((i) => typeof i !== 'string')) {
      throw new ErroMesa('mestre.invocar.inimigos: esperada uma lista de 1 a 8 ids do bestiário');
    }
    const defs = (o.inimigos as string[]).map((id) => {
      const def = this.portas.motor().inimigo(id);
      if (!def) throw new ErroMesa(`mestre.invocar: inimigo desconhecido no bestiário (${id})`);
      return def as never;
    });
    b.invocar(defs);
    this.portas.log(`mestre invocou: ${(o.inimigos as string[]).join(', ')}`);
  }

  // ---------- inimigos no mapa ----------
  inimigoMundo(o: Record<string, unknown>): void {
    const bruto = objeto(o.inimigo);
    if (!bruto) throw new ErroMesa('mestre.inimigoMundo.inimigo: esperado um objeto');
    const id = cadeia(bruto.id, 'mestre.inimigoMundo.id');
    const vivos = this.portas.inimigos();
    if (bruto.remover === true) {
      const i = vivos.findIndex((v) => v.def.id === id);
      if (i < 0) throw new ErroMesa(`mestre.inimigoMundo: inimigo inexistente no mapa (${id})`);
      vivos[i].def.derrotado = true;
      vivos.splice(i, 1);
      this.portas.log(`mestre removeu ${id} do mapa`);
    } else {
      const x = finito(bruto.x, 'mestre.inimigoMundo.x');
      const z = finito(bruto.z, 'mestre.inimigoMundo.z');
      if (!this.portas.andavel(x, z)) throw new ErroMesa('mestre.inimigoMundo: posição não andável');
      let vivo = vivos.find((v) => v.def.id === id);
      // ao criar é preciso dizer qual def do bestiário; ao mover, mantém a atual
      const def = bruto.def === undefined ? vivo?.def.def : cadeia(bruto.def, 'mestre.inimigoMundo.def');
      if (!def || !this.portas.motor().inimigo(def)) throw new ErroMesa(`mestre.inimigoMundo: def fora do bestiário (${String(bruto.def)})`);
      const patrulha = Array.isArray(bruto.patrulha)
        ? (bruto.patrulha.filter((p) => objeto(p) && Number.isFinite(p.x) && Number.isFinite(p.z)) as { x: number; z: number }[])
        : undefined;
      if (vivo) {
        vivo.def.x = x;
        vivo.def.z = z;
        vivo.def.def = def;
        vivo.def.derrotado = undefined;
        if (patrulha) vivo.def.patrulha = patrulha;
        vivo.presa = undefined;
      } else {
        const defMundo: InimigoMundo = { id, def, x, z, patrulha };
        vivo = { def: defMundo, rota: patrulha ?? [{ x, z }], indice: 0, dir: 0, descanso: 0 };
        vivos.push(vivo);
      }
      this.portas.log(`mestre ${vivo ? 'pôs/moveu' : 'pôs'} ${id} (${def}) no mapa`);
    }
    this.portas.gravar();
    this.portas.sujarPos();
    this.portas.transmitirSessao();
  }

  // ---------- apoio ----------
  private fichaPorId(v: unknown, campo: string): Ficha {
    const id = cadeia(v, campo);
    const f = this.portas.fichas().find((x) => x.id === id);
    if (!f) throw new ErroMesa(`${campo}: ficha inexistente (${id.slice(0, 40)})`);
    return f;
  }
  private batalhaAtiva(quem: string): Batalha {
    const b = this.portas.batalha();
    if (!b) throw new ErroMesa(`${quem}: não há batalha em curso`);
    return b;
  }
}
