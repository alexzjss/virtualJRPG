// Apoio dos testes do servidor: motor de mentira (determinístico e mínimo), zonas de teste e cliente ws.
import { WebSocket } from 'ws';
import { CAMINHO_WS, type MsgCliente, type MsgServidor } from '../shared/protocolo';
import type { Atributo, Combatente, DefInimigo, EstadoBatalha, EventoBatalha, Ficha, MotorRegras, ZonaDef } from '../shared/tipos';

const ATTRS: Record<Atributo, number> = { FOR: 50, CON: 50, DES: 50, AGI: 50, INT: 50, SAB: 50, CAR: 50, SOR: 50 };
const VISUAL = { nome: 'x', cor: '#fff', forma: 'humanoide' as const };
const ARMA = { nome: 'punho', cat: 'desarmado' as const, poder: 1 };

export function fichaTeste(id: string, dono?: string): Ficha {
  return {
    id, nome: id, dono, vinculos: ['indra'], despertares: [], attrs: { ...ATTRS }, xp: 50, xpGasto: 0, nos: [],
    arma: ARMA, visual: { ...VISUAL, nome: id }, hp: 100, aura: 20, san: 20,
  };
}

export function fichasTeste(): Ficha[] {
  return [fichaTeste('shinkai', 'kurashi'), fichaTeste('mikhail', 'flex'), fichaTeste('thomas', 'kizuya'), fichaTeste('livre')];
}

const LOBO: DefInimigo = {
  id: 'lobo', nome: 'Lobo', patente: 'comum', elemento: 'fis', attrs: { ...ATTRS }, hpMax: 20, auraMax: 0, quebraMax: 10,
  fraquezas: [], resistencias: [], nos: [], arma: ARMA, visual: { ...VISUAL, nome: 'Lobo', forma: 'besta' }, xp: 20,
};

function combatente(base: Pick<Combatente, 'id' | 'nome' | 'lado' | 'controle' | 'dono' | 'hp'>): Combatente {
  return {
    ...base, attrs: { ...ATTRS }, hpMax: base.hp, aura: 20, auraMax: 20, san: 20, sanMax: 20, limite: 0, quebrado: 0, escudo: 0,
    fraquezas: [], resistencias: [], nos: [], arma: ARMA, conds: [], selos: [], espera: 0, vivo: true, visual: VISUAL,
  };
}

function ordemViva(e: EstadoBatalha, apartir: string): string[] {
  const i = Math.max(0, e.combatentes.findIndex((c) => c.id === apartir));
  return [...e.combatentes.slice(i), ...e.combatentes.slice(0, i)].filter((c) => c.vivo).map((c) => c.id);
}

/** Motor de mentira: rodízio simples, ataque tira 10 (15 com timing perfeito; 0 se aparado com perfeição).
 *  Técnica 'tec-invalida' é recusada; 'tec-cutscene' pede cutscene. Não usa o Rng. */
export const motorFalso: MotorRegras = {
  criarBatalha(cfg) {
    const estado: EstadoBatalha = {
      id: cfg.id, rodada: 1, cenario: cfg.cenario, daVez: null,
      combatentes: [
        ...cfg.herois.map((f) => combatente({ id: f.id, nome: f.nome, lado: 'herois', controle: 'jogador', dono: f.dono, hp: f.hp })),
        ...cfg.inimigos.map((d, i) => combatente({ id: `${d.id}-${i}`, nome: d.nome, lado: 'inimigos', controle: 'ia', hp: d.hpMax })),
      ],
    };
    const primeiro = estado.combatentes.find((c) => c.lado === (cfg.vantagem ?? 'herois'));
    estado.daVez = primeiro?.id ?? null;
    return { estado, eventos: [{ t: 'inicio', estado }] };
  },
  previsaoFila(e, n) {
    return e.daVez ? ordemViva(e, e.daVez).slice(0, n) : [];
  },
  opcoes() {
    return [];
  },
  telegrafar(e, cmd) {
    if (cmd.ator !== e.daVez) throw new Error('não é a vez dele');
    if (cmd.no === 'tec-invalida') throw new Error('técnica desconhecida: tec-invalida');
    const ator = e.combatentes.find((c) => c.id === cmd.ator);
    if (!ator) throw new Error('ator inexistente');
    const ataca = cmd.tipo === 'atacar' || cmd.tipo === 'tecnica';
    const alvos = ataca ? (cmd.alvos ?? []) : [];
    if (ataca && (alvos.length === 0 || alvos.some((a) => !e.combatentes.some((c) => c.id === a && c.vivo)))) {
      throw new Error('alvo inválido');
    }
    const humanos = [...(ataca ? [ator] : []), ...e.combatentes.filter((c) => alvos.includes(c.id))].filter((c) => c.controle !== 'ia').map((c) => c.id);
    return {
      comando: cmd, nome: cmd.tipo, elemento: 'fis',
      anim: { familia: 'soco', cutscene: cmd.no === 'tec-cutscene' || undefined },
      golpes: alvos.map((alvo, i) => ({ alvo, i, defesa: 'aparar' as const })),
      esperaDe: [...new Set(humanos)],
      grau: 1,
    };
  },
  resolver(e, cmd, respostas) {
    const eventos: EventoBatalha[] = [{ t: 'acao', ator: cmd.ator, tipo: cmd.tipo, nome: cmd.tipo, alvos: cmd.alvos ?? [] }];
    if (cmd.tipo === 'atacar' || cmd.tipo === 'tecnica') {
      const doAtor = respostas.find((r) => r.combatente === cmd.ator);
      for (const idAlvo of cmd.alvos ?? []) {
        const alvo = e.combatentes.find((c) => c.id === idAlvo);
        if (!alvo) continue;
        const defesa = respostas.find((r) => r.combatente === idAlvo)?.defesa?.[0];
        let v = doAtor?.ataque?.[0] === 'perfeito' ? 15 : 10;
        if (defesa?.tipo === 'aparar' && defesa.q === 'perfeito') v = 0;
        alvo.hp = Math.max(0, alvo.hp - v);
        eventos.push({ t: 'dano', ator: cmd.ator, alvo: idAlvo, v, elemento: 'fis', golpe: 0, defesa });
        if (alvo.hp === 0) {
          alvo.vivo = false;
          eventos.push({ t: 'queda', id: idAlvo });
        }
      }
    }
    const vivos = (lado: string): boolean => e.combatentes.some((c) => c.lado === lado && c.vivo);
    if (cmd.tipo === 'fugir') e.fim = 'fuga';
    else if (!vivos('inimigos')) e.fim = 'vitoria';
    else if (!vivos('herois')) e.fim = 'derrota';
    if (e.fim) {
      e.daVez = null;
      eventos.push({ t: 'fim', resultado: e.fim, xp: e.fim === 'vitoria' ? 20 : 0 });
    } else {
      const ordem = ordemViva(e, cmd.ator).filter((id) => id !== cmd.ator);
      e.daVez = ordem[0] ?? cmd.ator;
      eventos.push({ t: 'turno', id: e.daVez, rodada: e.rodada });
    }
    return eventos;
  },
  decidirIA(e, ator) {
    const eu = e.combatentes.find((c) => c.id === ator);
    const alvo = e.combatentes.find((c) => c.vivo && c.lado !== eu?.lado);
    return alvo ? { ator, tipo: 'atacar', alvos: [alvo.id] } : { ator, tipo: 'passar' };
  },
  tecnica() {
    return undefined;
  },
  inimigo(id) {
    return id === 'lobo' ? LOBO : undefined;
  },
  inimigos() {
    return [LOBO];
  },
  derivar() {
    return { hpMax: 100, auraMax: 20, sanMax: 20 };
  },
  podeAprender(f, no) {
    if (no === 'no-proibido') return { ok: false, motivo: 'vínculo trancado', custo: 0 };
    if (no === 'no-trancado' && !(f.liberados ?? []).includes('indra')) return { ok: false, motivo: 'Requer liberação do mestre: indra', custo: 0 };
    if (no === 'no-caro') return { ok: true, custo: 999 };
    if (f.nos.includes(no)) return { ok: false, motivo: 'já aprendido', custo: 0 };
    return { ok: true, custo: 15 };
  },
};

const GRADE = [
  '############',
  '#..........#',
  '#..........#',
  '#..........#',
  '#..........#',
  '############',
];

/** Zonas de teste: 'vila' (placa, portal e um lobo parado, de costas para a entrada) e a masmorra do portal. */
export function zonaTeste(id: string): ZonaDef | undefined {
  if (id === 'vila') {
    return {
      id: 'vila', nome: 'Vila de teste', tema: 'vila', grade: GRADE, entrada: { x: 2, z: 2 },
      objetos: [
        { id: 'placa', tipo: 'placa', x: 3, z: 2, texto: 'Bem-vindo.' },
        { id: 'portal', tipo: 'portal', x: 4, z: 3, destino: { zona: 'gerar:masmorra:7', x: 5, z: 3 } },
        { id: 'pedra', tipo: 'pedra', x: 2, z: 3 },
        { id: 'fogueira', tipo: 'fogueira', x: 4, z: 2 },
      ],
      inimigos: [{ id: 'lobo-mapa', def: 'lobo', x: 8.5, z: 2.5 }],
    };
  }
  if (id === 'gerar:masmorra:7') {
    return { id: 'masmorra-7', nome: 'Masmorra 7', tema: 'masmorra', grade: GRADE, entrada: { x: 1, z: 1 }, objetos: [], inimigos: [], semente: 7 };
  }
  return undefined;
}

/** Cliente ws de teste: guarda tudo o que chega e deixa esperar por um tipo de mensagem. */
export class Cliente {
  readonly recebidas: MsgServidor[] = [];
  private espera: (() => void)[] = [];

  private constructor(readonly ws: WebSocket) {
    ws.on('message', (dados) => {
      this.recebidas.push(JSON.parse(dados.toString()) as MsgServidor);
      for (const f of this.espera.splice(0)) f();
    });
  }

  static abrir(porta: number): Promise<Cliente> {
    return new Promise((ok, falha) => {
      const ws = new WebSocket(`ws://127.0.0.1:${porta}${CAMINHO_WS}`);
      const c = new Cliente(ws);
      ws.once('open', () => ok(c));
      ws.once('error', falha);
    });
  }

  enviar(msg: MsgCliente): void {
    this.ws.send(JSON.stringify(msg));
  }
  enviarBruto(dados: string): void {
    this.ws.send(dados);
  }

  /** Retira e devolve a primeira mensagem do tipo `t` (que passe em `filtro`); espera até `ms`. */
  async receber<T extends MsgServidor['t']>(
    t: T,
    filtro: (m: Extract<MsgServidor, { t: T }>) => boolean = () => true,
    ms = 3000,
  ): Promise<Extract<MsgServidor, { t: T }>> {
    const limite = Date.now() + ms;
    for (;;) {
      const i = this.recebidas.findIndex((m) => m.t === t && filtro(m as Extract<MsgServidor, { t: T }>));
      if (i >= 0) return this.recebidas.splice(i, 1)[0] as Extract<MsgServidor, { t: T }>;
      const resta = limite - Date.now();
      if (resta <= 0) throw new Error(`esperava '${t}' em ${ms} ms; chegaram: ${this.recebidas.map((m) => m.t).join(', ') || 'nada'}`);
      await new Promise<void>((ok) => {
        const relogio = setTimeout(ok, resta);
        this.espera.push(() => {
          clearTimeout(relogio);
          ok();
        });
      });
    }
  }

  /** Entra e devolve o `bemVindo`. */
  async entrar(login: string, extra: { chaveMestre?: string; ficha?: string } = {}): Promise<Extract<MsgServidor, { t: 'bemVindo' }>> {
    this.enviar({ t: 'entrar', login, ...extra });
    return this.receber('bemVindo');
  }

  /** Garante que nenhuma mensagem do tipo `t` chega durante `ms`. */
  async naoRecebe(t: MsgServidor['t'], ms: number): Promise<void> {
    await new Promise((ok) => setTimeout(ok, ms));
    if (this.recebidas.some((m) => m.t === t)) throw new Error(`não esperava '${t}'`);
  }

  fechar(): Promise<void> {
    return new Promise((ok) => {
      if (this.ws.readyState === WebSocket.CLOSED) return ok();
      this.ws.once('close', () => ok());
      this.ws.close();
    });
  }
}
