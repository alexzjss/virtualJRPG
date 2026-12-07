// Condutor local da demo de batalha: faz o papel do servidor (fila, comandos, telegrafo, resolução) em cima de um MotorRegras.
// Tenta o motor de verdade (`ctx.motor`); se ele lançar "não implementado" ou vier sem inimigos/técnicas, cai para o motor de
// mentira (motor-mentira.ts). Também monta o modo de treino: qualquer família × elemento num boneco, com cut-in e cutscene.
import type { CenaBatalha, Contexto } from '../nucleo/contratos';
import type {
  CameraAnim, Comando, DefInimigo, Elemento, EstadoBatalha, EventoBatalha, FamiliaAnim, Ficha, MotorRegras, NoGrafo, OpcaoComando, Setor, Telegrafo,
} from '../../shared/tipos';
import { SETORES } from '../../shared/tipos';
import { fichasExemplo } from '../../shared/exemplos';
import { criarCenaBatalha, FAMILIAS } from './index';
import { BONECO_TREINO, heroisMentira } from './dados-demo';
import { criarMotorMentira } from './motor-mentira';
import { comTeto } from './util';

export interface OpcoesDemo {
  cenario: string;
  /** liga a cena ao laço de renderização; devolve a função de parada (rodar de cliente/nucleo/demo.ts) */
  rodar: (cena: CenaBatalha) => () => void;
  forcarMentira?: boolean;
  aoFim?: (resultado: 'vitoria' | 'derrota' | 'fuga') => void;
}
export interface BatalhaDemo {
  cena: CenaBatalha;
  /** true = motor de mentira embutido */
  mentira: boolean;
  parar(): void;
}

function fichasOuMentira(ctx: Contexto): Ficha[] {
  try {
    const f = fichasExemplo(ctx.grafo);
    if (f.length) return f;
  } catch (e) {
    console.warn('fichasExemplo indisponível, usando heróis embutidos', e);
  }
  return heroisMentira();
}

/** tenta montar a batalha com o motor de verdade; null se ele ainda não serve */
function tentarMotorReal(ctx: Contexto, cenario: string): { motor: MotorRegras; estado: EstadoBatalha; eventos: EventoBatalha[] } | null {
  try {
    const todos = ctx.motor.inimigos();
    if (!todos.length) return null;
    const herois = fichasExemplo(ctx.grafo);
    if (!herois.length) return null;
    const comuns = todos.filter((d) => d.patente !== 'chefe');
    const inimigos: DefInimigo[] = (comuns.length >= 3 ? comuns : todos).slice(0, 3);
    while (inimigos.length < 3) inimigos.push(inimigos[inimigos.length - 1]);
    const { estado, eventos } = ctx.motor.criarBatalha({ id: 'demo', herois, inimigos, cenario }, Math.random);
    // sem técnicas (grafo vazio) a demo não mostra nada: prefere o motor de mentira
    const heroi = estado.combatentes.find((c) => c.lado === 'herois');
    if (!heroi || !ctx.motor.opcoes(estado, heroi.id).some((o) => o.tipo === 'tecnica')) return null;
    return { motor: ctx.motor, estado, eventos };
  } catch (e) {
    console.warn('motor de regras indisponível, usando o motor de mentira:', (e as Error).message);
    return null;
  }
}

export async function iniciarBatalhaDemo(ctx: Contexto, o: OpcoesDemo): Promise<BatalhaDemo> {
  const real = o.forcarMentira ? null : tentarMotorReal(ctx, o.cenario);
  let motor: MotorRegras;
  let estado: EstadoBatalha;
  let eventosInicio: EventoBatalha[];
  if (real) ({ motor, estado, eventos: eventosInicio } = real);
  else {
    motor = criarMotorMentira();
    ({ estado, eventos: eventosInicio } = motor.criarBatalha({ id: 'demo', herois: fichasOuMentira(ctx), inimigos: motor.inimigos().slice(0, 3), cenario: o.cenario }, Math.random));
  }
  const ctxCena: Contexto = { ...ctx, motor };
  const cena = await criarCenaBatalha(ctxCena, estado);
  const pararLaco = o.rodar(cena);
  let parado = false;
  let seq = 0;

  const hud = () => {
    let fila: string[] = [];
    try {
      fila = motor.previsaoFila(estado, 8);
    } catch {
      /* fila é opcional */
    }
    const daVez = estado.combatentes.find((c) => c.id === estado.daVez);
    ctx.ui.batalha({ estado, fila, meuId: daVez?.lado === 'herois' ? daVez.id : undefined });
  };

  /** turno do jogador: leque → alvos; devolve o comando pronto */
  const comandoDoJogador = async (atorId: string): Promise<Comando | null> => {
    while (!parado) {
      const ancoraTela = cena.focarAtor(atorId);
      const opcoes = motor.opcoes(estado, atorId);
      const op: OpcaoComando | null = await ctx.ui.leque({ ator: atorId, opcoes, estado, ancoraTela });
      if (parado) return null;
      if (!op) continue; // cancelou: reabre
      if (!op.usavel) {
        ctx.ui.aviso(op.motivo ?? 'Indisponível');
        continue;
      }
      let alvos: string[] | null = op.alvosValidos;
      if (op.alvo === 'inimigo' || op.alvo === 'aliado') alvos = await cena.escolherAlvos(op.alvosValidos, false);
      else if (op.alvo === 'inimigos' || op.alvo === 'aliados') alvos = await cena.escolherAlvos(op.alvosValidos, true);
      if (parado) return null;
      if (!alvos) continue; // cancelou a mira: volta ao leque
      return { ator: atorId, tipo: op.tipo, no: op.no, alvos };
    }
    return null;
  };

  const laco = async () => {
    hud();
    // trilha pela patente mais alta em campo (no jogo, quem chama é o app)
    const patentes = estado.combatentes.filter((c) => c.lado === 'inimigos').map((c) => c.patente);
    try {
      ctx.musica?.(patentes.includes('chefe') ? 'batalha/chefe' : patentes.includes('elite') ? 'batalha/elite' : 'batalha/comum');
    } catch {
      /* trilha é opcional */
    }
    await cena.abrir(eventosInicio);
    while (!parado && !estado.fim && estado.daVez) {
      hud();
      const ator = estado.combatentes.find((c) => c.id === estado.daVez);
      if (!ator) break;
      let cmd: Comando | null;
      if (ator.lado === 'herois' && ator.controle === 'jogador') {
        ctx.som('fx/ui-foco', { volume: 0.5 });
        cmd = await comandoDoJogador(ator.id);
      } else {
        cmd = motor.decidirIA(estado, ator.id, Math.random);
      }
      if (parado || !cmd) return;
      let base: Omit<Telegrafo, 'seq' | 'prazoMs'>;
      try {
        base = motor.telegrafar(estado, cmd);
      } catch (e) {
        ctx.ui.aviso((e as Error).message);
        if (ator.lado !== 'herois') cmd = { ator: ator.id, tipo: 'passar' };
        else continue;
        base = motor.telegrafar(estado, cmd);
      }
      const tel: Telegrafo = { ...base, seq: ++seq, prazoMs: 8000 };
      const meus = estado.combatentes.filter((c) => c.lado === 'herois' && c.controle === 'jogador').map((c) => c.id);
      const respostas = await cena.encenar(tel, meus);
      if (parado) return;
      const eventos = motor.resolver(estado, tel.comando, respostas, Math.random);
      await cena.resultado(eventos, estado);
      if (parado) return;
      hud();
    }
    if (parado) return;
    const fim = estado.fim ?? 'fuga';
    const xp = fim === 'vitoria' ? estado.combatentes.filter((c) => c.lado === 'inimigos').length * 40 : 0;
    if (fim !== 'fuga') await cena.fechar(fim === 'vitoria');
    try {
      ctx.musica?.(fim === 'vitoria' ? 'vitoria' : fim === 'derrota' ? 'derrota' : null);
    } catch {
      /* trilha é opcional */
    }
    if (parado) return;
    await comTeto(ctx.ui.resultado({ vitoria: fim === 'vitoria', xp }), 6000);
    o.aoFim?.(fim);
  };

  void laco().catch((e) => {
    console.error('demo de batalha', e);
    if (!parado) ctx.ui.aviso(`Erro na batalha: ${(e as Error).message}`);
  });

  return {
    cena,
    mentira: !real,
    parar() {
      if (parado) return;
      parado = true;
      ctx.ui.fecharLeque();
      ctx.ui.cancelarQTE?.();
      ctx.ui.batalha(null);
      pararLaco();
      cena.descartar();
    },
  };
}

// ---------- treino: qualquer animação isolada num boneco ----------
export interface PedidoTreino {
  familia: FamiliaAnim;
  elemento: Elemento;
  cutin?: boolean;
  cutscene?: boolean;
  camera?: CameraAnim;
  golpes?: number;
  /** o jogador mede o timing (ataque, ou defesa se `bonecoAtaca`) */
  timing?: boolean;
  /** inverte: o boneco usa a técnica no herói (para treinar aparo e esquiva) */
  bonecoAtaca?: boolean;
  /** grau da técnica (1–6): dita a direção de cena e o tamanho do QTE */
  grau?: number;
  /** Forma numerada: mostra "Estilo de <Vínculo> · Nª Forma" */
  numero?: number;
  /** nome mostrado no título (padrão: família · elemento) */
  nome?: string;
  /** Choque: 'ia' = o outro lado responde (dois feixes); 'livre' = o alvo decide; 'forcado' = chefe */
  choque?: 'ia' | 'livre' | 'forcado';
  /** estágio da transformação (família forma) */
  estagio?: number;
}
export interface TreinoDemo {
  cena: CenaBatalha;
  ocupado(): boolean;
  tocar(p: PedidoTreino): Promise<void>;
  /** quebra/recupera o boneco */
  alternarQuebra(): Promise<void>;
  /** tira forma, domínio e condições */
  limpar(): Promise<void>;
  /** eventos avulsos da rodada 2: Voto do herói, fala do boneco, entrada e saída de uma invocação */
  evento(tipo: 'voto' | 'fala' | 'entrou' | 'saiu'): Promise<void>;
  parar(): void;
}

const KANJI_TREINO: Partial<Record<Elemento, string>> = {
  indra: '雷', fuhaku: '風', kagutsuchi: '火', susanoo: '嵐', atlas: '岩', amaterasu: '光', tsukuyomi: '月', shukketsu: '血', hiruko: '蛭', aura: '念', oculto: '呪', frio: '氷', fis: '撃',
};
const PRE_NO = 'treino:';

export async function iniciarTreino(ctx: Contexto, o: Pick<OpcoesDemo, 'cenario' | 'rodar'> & { /** qual herói treina: 0 Shinkai, 1 Mikhail, 2 Thomas */ heroi?: number }): Promise<TreinoDemo> {
  const base = criarMotorMentira();
  /** nós fabricados a cada pedido (grau, número, estágio) para a cena ler como se fossem do grafo */
  const nosTreino = new Map<string, NoGrafo>();
  // nós de mentira "treino:<elemento>" para a cena descobrir a cor de formas e domínios
  const motor: MotorRegras = {
    ...base,
    tecnica: (id) => nosTreino.get(id) ?? (id.startsWith(PRE_NO) ? ({ id, nome: id, elemento: id.slice(PRE_NO.length).split(':')[0] as Elemento } as NoGrafo) : base.tecnica(id)),
  };
  const { estado } = motor.criarBatalha({ id: 'treino', herois: ((f) => f.slice(Math.min(f.length - 1, Math.max(0, o.heroi ?? 0))).slice(0, 1))(fichasOuMentira(ctx)), inimigos: [BONECO_TREINO], cenario: o.cenario }, Math.random);
  const heroi = estado.combatentes.find((c) => c.lado === 'herois');
  const boneco = estado.combatentes.find((c) => c.lado === 'inimigos');
  if (!heroi || !boneco) throw new Error('treino sem combatentes');
  estado.daVez = heroi.id;
  const cena = await criarCenaBatalha({ ...ctx, motor }, estado);
  const pararLaco = o.rodar(cena);
  let ocupado = false;
  let parado = false;
  let seq = 0;
  ctx.ui.batalha({ estado, fila: [heroi.id, boneco.id], meuId: heroi.id });

  const exclusivo = async (f: () => Promise<void>) => {
    if (ocupado || parado) return;
    ocupado = true;
    try {
      await f();
    } catch (e) {
      console.error('treino', e);
    } finally {
      ocupado = false;
    }
  };
  const aplicar = (eventos: EventoBatalha[]) => cena.resultado(eventos, estado);

  return {
    cena,
    ocupado: () => ocupado,
    tocar: (p) =>
      exclusivo(async () => {
        const def = FAMILIAS[p.familia];
        const ator = p.bonecoAtaca ? boneco : heroi;
        const outro = p.bonecoAtaca ? heroi : boneco;
        const emSi = !def.ofensiva || p.familia === 'dominio';
        const alvo = emSi ? ator : outro;
        const n = Math.max(1, Math.min(6, p.golpes ?? 1));
        const grau = Math.max(1, Math.min(6, p.grau ?? (p.cutscene ? 6 : p.cutin ? 3 : 1)));
        const no = `${PRE_NO}${p.elemento}:${p.familia}:${grau}:${p.numero ?? 0}:${p.estagio ?? 0}`;
        const setor = (SETORES as string[]).includes(p.elemento) ? (p.elemento as Setor) : 'marcial';
        nosTreino.set(no, {
          id: no, nome: p.nome ?? `${p.familia} · ${p.elemento}`, setor, ramo: 'Treino', tipo: p.familia === 'forma' ? 'forma' : 'ataque', desc: '', grau: grau as NoGrafo['grau'], xp: 0,
          rel: 'raiz', requer: [], elemento: p.elemento, numero: p.numero, choque: p.choque ? true : undefined, poder: 24,
          forma: p.familia === 'forma' ? { turnos: 9, mods: {}, estagio: p.estagio } : undefined,
        });
        const contato = ['corte', 'soco', 'chute', 'agarrao', 'investida', 'tiro'].includes(p.familia);
        const defesa = emSi ? undefined : contato ? ('aparar' as const) : ('esquivar' as const);
        // o outro lado do Choque responde com uma técnica de Aura fabricada
        const noRival = `${PRE_NO}aura:projetil:3:0:0`;
        if (p.choque) nosTreino.set(noRival, { id: noRival, nome: 'Canhão de Aura', setor: 'aura', ramo: 'Treino', tipo: 'ataque', desc: '', grau: 3, xp: 0, rel: 'raiz', requer: [], elemento: 'aura', choque: true, poder: 24 });
        const tel: Telegrafo = {
          seq: ++seq,
          comando: { ator: ator.id, tipo: 'tecnica', no, alvos: [alvo.id] },
          nome: p.nome ?? `${p.familia} · ${p.elemento}`,
          elemento: p.elemento,
          anim: { familia: p.familia, camera: p.camera, cutin: p.cutin, cutscene: p.cutscene, kanji: KANJI_TREINO[p.elemento] },
          golpes: Array.from({ length: n }, (_, i) => ({ alvo: alvo.id, i, defesa })),
          grau, apice: p.cutscene || undefined,
          choque: p.choque && !emSi ? { alvo: alvo.id, opcoes: [noRival], certo: p.choque === 'ia' || undefined, forcado: p.choque === 'forcado' || undefined } : undefined,
          esperaDe: p.timing ? [heroi.id] : [],
          prazoMs: 8000,
        };
        const respostas = await cena.encenar(tel, p.timing ? [heroi.id] : []);
        if (parado) return;
        const eventos: EventoBatalha[] = [{ t: 'acao', ator: ator.id, tipo: 'tecnica', no, nome: tel.nome, alvos: [alvo.id] }];
        if (p.familia === 'forma') {
          ator.forma = { no, turnos: 9 };
          eventos.push({ t: 'forma', id: ator.id, no, ativa: true });
        } else if (p.familia === 'dominio') {
          estado.dominio = { no, dono: ator.id, turnos: 9 };
          eventos.push({ t: 'dominio', dono: ator.id, no, ativo: true });
        } else if (p.familia === 'cura') {
          eventos.push({ t: 'cura', ator: ator.id, alvo: alvo.id, v: 24, rec: 'hp' });
        } else if (p.familia === 'buff') {
          eventos.push({ t: 'cond', alvo: alvo.id, cond: 'atkUp', turnos: 3, aplicada: true });
          if (!alvo.conds.some((c) => c.cond === 'atkUp')) alvo.conds.push({ cond: 'atkUp', turnos: 3 });
        } else if (p.choque && (p.choque === 'ia' || respostas.some((r) => r.combatente === alvo.id && r.choque))) {
          // Choque resolvido: vence quem martelou mais (o lado da IA martela 0,55)
          const fAtor = respostas.find((r) => r.combatente === ator.id)?.forca ?? 0.55;
          const fAlvo = respostas.find((r) => r.combatente === alvo.id)?.forca ?? 0.55;
          const vencedor = fAtor >= fAlvo ? ator : alvo;
          const perdedor = vencedor === ator ? alvo : ator;
          eventos.push({ t: 'choque', ator: ator.id, alvo: alvo.id, noAtor: no, noAlvo: noRival, forcaAtor: fAtor, forcaAlvo: fAlvo, vencedor: vencedor.id });
          eventos.push({ t: 'dano', ator: vencedor.id, alvo: perdedor.id, v: Math.round(30 + 20 * Math.abs(fAtor - fAlvo)), elemento: vencedor === ator ? p.elemento : 'aura', golpe: 0 });
        } else {
          const rAtq = respostas.find((r) => r.combatente === ator.id)?.ataque;
          const rDef = respostas.find((r) => r.combatente === alvo.id)?.defesa;
          for (let i = 0; i < n; i++) {
            const d100 = 1 + Math.floor(Math.random() * 100);
            const critico = d100 <= 8;
            const errou = d100 > 92;
            eventos.push({ t: 'rolagem', ator: ator.id, alvo: alvo.id, d100, chance: 80, res: critico ? 'critico' : errou ? 'falha' : 'acerto', golpe: i });
            const defesa = rDef?.[i] && rDef[i].tipo !== 'nenhuma' ? rDef[i] : undefined;
            if (errou || (defesa?.tipo === 'esquivar' && defesa.q === 'perfeito')) {
              eventos.push({ t: 'errou', ator: ator.id, alvo: alvo.id, golpe: i, defesa });
              continue;
            }
            const timing = rAtq?.[i];
            let v = Math.round((18 + Math.random() * 14) * (critico ? 1.5 : 1) * (timing === 'perfeito' ? 1.25 : timing === 'falha' ? 0.8 : 1) / Math.sqrt(n));
            if (defesa?.tipo === 'aparar') v = defesa.q === 'perfeito' ? 0 : defesa.q === 'bom' ? Math.round(v / 2) : v;
            eventos.push({ t: 'dano', ator: ator.id, alvo: alvo.id, v, elemento: p.elemento, golpe: i, critico: critico || undefined, timing, defesa });
          }
          if (rDef?.length && rDef.every((d) => d.tipo === 'aparar' && d.q === 'perfeito')) eventos.push({ t: 'contraAtaque', ator: alvo.id, alvo: ator.id, v: 30 });
        }
        await aplicar(eventos);
      }),
    alternarQuebra: () =>
      exclusivo(async () => {
        const quebrar = boneco.quebrado <= 0;
        boneco.quebrado = quebrar ? 9 : 0;
        await aplicar([quebrar ? { t: 'quebrou', alvo: boneco.id } : { t: 'recuperou', alvo: boneco.id }]);
      }),
    limpar: () =>
      exclusivo(async () => {
        const eventos: EventoBatalha[] = [];
        for (const c of [heroi, boneco]) {
          if (c.forma) eventos.push({ t: 'forma', id: c.id, no: c.forma.no, ativa: false });
          c.forma = undefined;
          c.conds = [];
        }
        if (estado.dominio) eventos.push({ t: 'dominio', dono: estado.dominio.dono, no: estado.dominio.no, ativo: false });
        estado.dominio = undefined;
        if (boneco.quebrado > 0) eventos.push({ t: 'recuperou', alvo: boneco.id });
        boneco.quebrado = 0;
        await aplicar(eventos);
      }),
    evento: (tipo) =>
      exclusivo(async () => {
        if (tipo === 'voto') {
          const no = `${PRE_NO}fis:voto`;
          nosTreino.set(no, { id: no, nome: 'Voto da Lâmina Nua', setor: 'marcial', ramo: 'Treino', tipo: 'voto', desc: '', grau: 2, xp: 0, rel: 'raiz', requer: [], elemento: 'fis', voto: { mods: { atk: 20 }, restricao: { t: 'semDefender' } } });
          heroi.votos = [no];
          await aplicar([{ t: 'voto', id: heroi.id, no }]);
        } else if (tipo === 'fala') {
          await aplicar([{ t: 'fala', id: boneco.id, texto: 'Diga a ela... que eu fiquei no posto.' }]);
        } else if (tipo === 'entrou') {
          if (estado.combatentes.some((c) => c.id === 'invocado')) return;
          estado.combatentes.push({ ...boneco, id: 'invocado', nome: 'Cão do Trovão', lado: 'herois', controle: 'ia', conds: [], visual: { nome: 'Cão do Trovão', cor: '#f5c518', forma: 'besta', escala: 0.9, tracos: ['presas'] } });
          await aplicar([{ t: 'entrou', id: 'invocado' }]);
        } else {
          if (!estado.combatentes.some((c) => c.id === 'invocado')) return;
          estado.combatentes = estado.combatentes.filter((c) => c.id !== 'invocado');
          await aplicar([{ t: 'saiu', id: 'invocado' }]);
        }
      }),
    parar() {
      if (parado) return;
      parado = true;
      ctx.ui.cancelarQTE?.();
      ctx.ui.batalha(null);
      pararLaco();
      cena.descartar();
    },
  };
}
