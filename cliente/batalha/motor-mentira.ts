// Motor de mentira da demo de batalha: usado só enquanto regras/ (o motor de verdade) não está pronto.
// Regras simplificadas (fila CTB, d100 rolar-baixo, QTE de ataque e defesa com botão indicado, Quebra, Limite, forma em estágios,
// domínio, condições, Votos, Choque, falas) nos contratos da rodada 2,
// que geram Telegrafo e EventoBatalha válidos. Não é referência de balanceamento.
import type {
  AlvoNo, Atributo, CategoriaArma, Combatente, Comando, Condicao, ConfigBatalha, EstadoBatalha, EventoBatalha, FamiliaAnim,
  Ficha, MotorRegras, NoGrafo, OpcaoComando, Qualidade, RespostaTiming, ResultadoRolagem, Rng, Telegrafo, TipoDefesa,
} from '../../shared/tipos';
import { BESTIARIO, BONECO_TREINO, KITS, TECNICAS } from './dados-demo';

/** famílias de contato pedem aparo (J); as demais, esquiva (K) */
const CONTATO: ReadonlySet<FamiliaAnim> = new Set(['corte', 'soco', 'chute', 'agarrao', 'investida', 'tiro']);
const FORCA_IA: Record<string, number> = { lacaio: 0.3, comum: 0.45, elite: 0.6, chefe: 0.75 };

const lim = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const FAMILIA_ARMA: Record<CategoriaArma, FamiliaAnim> = { corte: 'corte', impacto: 'soco', perfuracao: 'corte', distancia: 'tiro', desarmado: 'soco' };
const ATTR_ARMA: Record<CategoriaArma, Atributo> = { corte: 'DES', impacto: 'FOR', perfuracao: 'DES', distancia: 'DES', desarmado: 'FOR' };
const TIQUES: Partial<Record<Condicao, number>> = { queimadura: 6, veneno: 5, sangramento: 5, regen: -8 };

const derivar = (f: Pick<Ficha, 'attrs'>) => ({
  hpMax: Math.floor(30 + f.attrs.CON * 1.5),
  auraMax: Math.floor(10 + (f.attrs.INT + f.attrs.SAB) / 4),
  sanMax: Math.floor(10 + (f.attrs.SAB + f.attrs.CAR) / 4),
});

export function criarMotorMentira(): MotorRegras {
  const vivos = (e: EstadoBatalha, lado?: Combatente['lado']) => e.combatentes.filter((c) => c.vivo && (!lado || c.lado === lado));
  const comb = (e: EstadoBatalha, id: string) => e.combatentes.find((c) => c.id === id);
  const tem = (c: Combatente, cond: Condicao) => c.conds.some((x) => x.cond === cond);
  const velocidade = (c: Combatente) => Math.max(10, c.attrs.AGI * (tem(c, 'lento') ? 0.7 : 1) * (tem(c, 'agiUp') ? 1.25 : 1));
  const passo = (c: Combatente, ct = 100) => (ct * 100) / velocidade(c);
  const proximo = (e: EstadoBatalha) => vivos(e).reduce<Combatente | null>((m, c) => (!m || c.espera < m.espera ? c : m), null);

  /** técnica efetiva de um comando (o ataque básico vira uma técnica física da arma) */
  const tecnicaDe = (ator: Combatente, cmd: Comando): NoGrafo | null => {
    if (cmd.tipo === 'tecnica') return (cmd.no && TECNICAS[cmd.no]) || null;
    if (cmd.tipo !== 'atacar') return null;
    return {
      id: '_atacar', nome: 'Atacar', setor: 'marcial', ramo: 'Básico', tipo: 'ataque', desc: '', grau: 1, xp: 0, rel: 'raiz', requer: [],
      elemento: 'fis', alvo: 'inimigo', attr: ATTR_ARMA[ator.arma.cat], poder: ator.arma.poder + 5, golpes: 1,
      anim: { familia: FAMILIA_ARMA[ator.arma.cat], camera: ator.arma.cat === 'distancia' ? 'ombro' : 'lateral' },
    };
  };

  const alvosValidos = (e: EstadoBatalha, ator: Combatente, alvo: AlvoNo): string[] => {
    const outro = ator.lado === 'herois' ? 'inimigos' : 'herois';
    switch (alvo) {
      case 'inimigo': case 'inimigos': return vivos(e, outro).map((c) => c.id);
      case 'aliado': case 'aliados': return vivos(e, ator.lado).map((c) => c.id);
      case 'self': return [ator.id];
      default: return [];
    }
  };
  /** alvos de fato de um comando */
  const alvosDe = (e: EstadoBatalha, ator: Combatente, t: NoGrafo, cmd: Comando): string[] => {
    const alvo = t.alvo ?? 'inimigo';
    const validos = alvosValidos(e, ator, alvo);
    if (alvo === 'inimigo' || alvo === 'aliado') {
      const pedido = cmd.alvos?.find((id) => validos.includes(id));
      return pedido ? [pedido] : validos.slice(0, 1);
    }
    if (alvo === 'campo') return [ator.id]; // o domínio é encenado a partir do dono
    return validos;
  };
  const golpesDe = (t: NoGrafo, alvos: string[]): Telegrafo['golpes'] => {
    const n = Math.max(1, t.golpes ?? 1);
    const ofensiva = t.tipo === 'ataque' || t.tipo === 'mental';
    const defesa = !ofensiva ? undefined : t.tipo === 'mental' ? ('esquivar' as const) : CONTATO.has(t.anim?.familia ?? 'soco') ? ('aparar' as const) : ('esquivar' as const);
    const lista: Telegrafo['golpes'] = [];
    for (let i = 0; i < n; i++) alvos.forEach((alvo, k) => lista.push({ alvo, i, simultaneo: k > 0 || undefined, aparavel: t.tipo === 'mental' ? false : undefined, defesa }));
    return lista;
  };
  const opcoesChoque = (c: Combatente): string[] =>
    c.nos.filter((id) => TECNICAS[id]?.choque && !motivo(c, TECNICAS[id])).sort((a, b) => (TECNICAS[b].poder ?? 0) - (TECNICAS[a].poder ?? 0));
  const defDe = (c: Combatente) => (c.def ? BESTIARIO.find((d) => d.id === c.def) : undefined);
  const motivo = (ator: Combatente, t: NoGrafo): string | undefined => {
    if (t.limite && ator.limite < 100) return 'Limite incompleto';
    if ((t.custo?.aura ?? 0) > ator.aura) return 'Aura insuficiente';
    if ((t.custo?.san ?? 0) > ator.san) return 'Sanidade insuficiente';
    if (tem(ator, 'silencio') && t.elemento !== 'fis') return 'Silenciado';
    if (t.tipo === 'voto' && ator.votos?.includes(t.id)) return 'Voto já jurado';
    if (t.tipo === 'voto' && (ator.votos?.length ?? 0) >= 2) return 'Dois Votos já pesam';
    // ápice de inimigo: uma vez por luta, só ferido
    if (ator.lado === 'inimigos' && t.anim?.cutscene && (ator.hp > ator.hpMax * 0.7 || ator.x?.apice)) return 'Ainda não';
    return undefined;
  };

  const paraCombatente = (id: string, nome: string, lado: Combatente['lado'], x: Partial<Combatente> & Pick<Combatente, 'attrs' | 'visual' | 'arma' | 'nos'>): Combatente => {
    const d = derivar(x);
    return {
      id, nome, lado, controle: lado === 'herois' ? 'jogador' : 'ia',
      hp: d.hpMax, hpMax: d.hpMax, aura: d.auraMax, auraMax: d.auraMax, san: d.sanMax, sanMax: d.sanMax,
      limite: 0, quebrado: 0, escudo: 0, fraquezas: [], resistencias: [], conds: [], selos: [], espera: 0, vivo: true, ...x,
    };
  };

  const motor: MotorRegras = {
    criarBatalha(cfg: ConfigBatalha, rng: Rng) {
      const combatentes: Combatente[] = [];
      cfg.herois.forEach((f, i) => {
        // os kits de demonstração substituem as técnicas da ficha (o grafo ainda está vazio)
        combatentes.push(paraCombatente(f.id, f.nome, 'herois', { attrs: f.attrs, visual: f.visual, arma: f.arma, nos: KITS[i % KITS.length], dono: f.dono }));
      });
      const contagem = new Map<string, number>();
      for (const d of cfg.inimigos) {
        const n = (contagem.get(d.id) ?? 0) + 1;
        contagem.set(d.id, n);
        combatentes.push(paraCombatente(`${d.id}-${n}`, n > 1 ? `${d.nome} ${n}` : d.nome, 'inimigos', {
          attrs: d.attrs, visual: d.visual, arma: d.arma, nos: d.nos, patente: d.patente, def: d.id,
          hp: d.hpMax, hpMax: d.hpMax, aura: d.auraMax, auraMax: d.auraMax, quebra: d.quebraMax, quebraMax: d.quebraMax,
          fraquezas: d.fraquezas, resistencias: d.resistencias,
        }));
      }
      for (const c of combatentes) c.espera = passo(c) * (0.7 + rng() * 0.5) * (cfg.vantagem && c.lado !== cfg.vantagem ? 1.5 : 1);
      const estado: EstadoBatalha = { id: cfg.id, rodada: 1, combatentes, daVez: null, cenario: cfg.cenario };
      estado.daVez = proximo(estado)?.id ?? null;
      const eventos: EventoBatalha[] = [{ t: 'inicio', estado }];
      for (const c of combatentes) {
        const fala = defDe(c)?.falas?.entrada;
        if (fala) eventos.push({ t: 'fala', id: c.id, texto: fala });
      }
      if (estado.daVez) eventos.push({ t: 'turno', id: estado.daVez, rodada: 1 });
      return { estado, eventos };
    },

    previsaoFila(e, n) {
      const esperas = new Map(vivos(e).map((c) => [c.id, c.espera] as const));
      const ordem: string[] = [];
      for (let i = 0; i < n && esperas.size; i++) {
        let melhor = '';
        let min = Infinity;
        for (const [id, v] of esperas) {
          if (v < min) {
            min = v;
            melhor = id;
          }
        }
        ordem.push(melhor);
        const c = comb(e, melhor);
        esperas.set(melhor, min + (c ? passo(c) : 100));
      }
      return ordem;
    },

    opcoes(e, atorId) {
      const ator = comb(e, atorId);
      if (!ator) return [];
      const basico = tecnicaDe(ator, { ator: atorId, tipo: 'atacar' });
      const ops: OpcaoComando[] = [];
      if (basico) ops.push({ tipo: 'atacar', nome: 'Atacar', usavel: true, alvo: 'inimigo', alvosValidos: alvosValidos(e, ator, 'inimigo') });
      for (const id of ator.nos) {
        const t = TECNICAS[id];
        if (!t) continue;
        const m = motivo(ator, t);
        const alvo = t.alvo ?? (t.tipo === 'voto' ? 'self' : 'inimigo');
        ops.push({ tipo: 'tecnica', no: id, nome: t.nome, usavel: !m, motivo: m, custo: t.custo, alvo, alvosValidos: alvosValidos(e, ator, alvo) });
      }
      ops.push({ tipo: 'defender', nome: 'Defender', usavel: true, alvo: 'self', alvosValidos: [atorId] });
      ops.push({ tipo: 'passar', nome: 'Passar', usavel: true, alvo: 'self', alvosValidos: [atorId] });
      if (ator.lado === 'herois') ops.push({ tipo: 'fugir', nome: 'Fugir', usavel: true, alvo: 'self', alvosValidos: [atorId] });
      return ops;
    },

    telegrafar(e, cmd): Omit<Telegrafo, 'seq' | 'prazoMs'> {
      const ator = comb(e, cmd.ator);
      if (!ator || !ator.vivo) throw new Error('ator inválido');
      const t = tecnicaDe(ator, cmd);
      if (!t) {
        const nome = cmd.tipo === 'defender' ? 'Defender' : cmd.tipo === 'fugir' ? 'Fugir' : 'Passar';
        return { comando: cmd, nome, elemento: 'fis', anim: { familia: 'buff' }, golpes: [], grau: 1, esperaDe: [] };
      }
      const m = motivo(ator, t);
      if (m) throw new Error(m);
      const alvos = alvosDe(e, ator, t, cmd);
      if (!alvos.length) throw new Error('sem alvo');
      const golpes = golpesDe(t, alvos);
      const esperaDe = new Set<string>();
      if (ator.controle !== 'ia') esperaDe.add(ator.id);
      for (const id of alvos) {
        const a = comb(e, id);
        if (a && a.lado !== ator.lado && a.controle !== 'ia') esperaDe.add(id);
      }
      // Choque: técnica de feixe em alvo único; o alvo pode responder com uma técnica de Choque
      let choque: Telegrafo['choque'];
      const unico = alvos.length === 1 ? comb(e, alvos[0]) : undefined;
      if (t.choque && unico && unico.lado !== ator.lado) {
        const opcoes = opcoesChoque(unico);
        const certo = unico.controle === 'ia' && (unico.patente === 'elite' || unico.patente === 'chefe') && opcoes.length > 0;
        choque = { alvo: unico.id, opcoes, forcado: ator.patente === 'chefe' || undefined, certo: certo || undefined };
      }
      return {
        comando: { ...cmd, alvos }, nome: t.nome, elemento: t.elemento, anim: t.anim ?? { familia: 'soco' }, golpes,
        grau: t.grau, apice: !!(t.anim?.cutscene || t.limite) || undefined, choque, esperaDe: [...esperaDe],
      };
    },

    resolver(e, cmd, respostas: RespostaTiming[], rng) {
      const ev: EventoBatalha[] = [];
      const ator = comb(e, cmd.ator);
      if (!ator) return ev;
      const t = tecnicaDe(ator, cmd);
      const nome = t?.nome ?? (cmd.tipo === 'defender' ? 'Defender' : cmd.tipo === 'fugir' ? 'Fugir' : 'Passar');
      const ganharLimite = (c: Combatente, v: number) => {
        if (c.lado !== 'herois' || !c.vivo || c.limite >= 100) return;
        c.limite = Math.min(100, Math.round(c.limite + v));
        if (c.limite >= 100) ev.push({ t: 'limitePronto', id: c.id });
      };
      const aplicarCond = (alvo: Combatente, cond: Condicao, turnos: number, chance = 100) => {
        const ok = rng() * 100 < chance;
        if (ok) {
          const atual = alvo.conds.find((x) => x.cond === cond);
          if (atual) atual.turnos = Math.max(atual.turnos, turnos);
          else alvo.conds.push({ cond, turnos });
        }
        ev.push({ t: 'cond', alvo: alvo.id, cond, turnos, aplicada: ok });
      };
      const ferir = (alvo: Combatente, v: number) => {
        alvo.hp = Math.max(0, alvo.hp - v);
        if (alvo.hp <= 0 && alvo.vivo) {
          alvo.vivo = false;
          alvo.conds = [];
          alvo.forma = undefined;
          const fala = defDe(alvo)?.falas?.queda;
          if (fala) ev.push({ t: 'fala', id: alvo.id, texto: fala });
          ev.push({ t: 'queda', id: alvo.id });
        }
      };

      if (!t) {
        const alvos = cmd.tipo === 'defender' || cmd.tipo === 'passar' ? [ator.id] : [];
        ev.push({ t: 'acao', ator: ator.id, tipo: cmd.tipo, nome, alvos });
        if (cmd.tipo === 'defender') {
          aplicarCond(ator, 'defUp', 1);
          ganharLimite(ator, 12);
        } else if (cmd.tipo === 'fugir' && rng() < 0.5) {
          e.fim = 'fuga';
        }
      } else {
        const alvos = alvosDe(e, ator, t, cmd);
        ev.push({ t: 'acao', ator: ator.id, tipo: cmd.tipo, no: cmd.no, nome, alvos });
        // custos
        if (t.custo?.aura) {
          ator.aura -= t.custo.aura;
          ev.push({ t: 'recurso', id: ator.id, rec: 'aura', delta: -t.custo.aura });
        }
        if (t.custo?.san) {
          ator.san -= t.custo.san;
          ev.push({ t: 'recurso', id: ator.id, rec: 'san', delta: -t.custo.san });
        }
        if (t.limite) {
          ator.limite = 0;
          ev.push({ t: 'recurso', id: ator.id, rec: 'limite', delta: -100 });
        }
        const attr = ator.attrs[t.attr ?? 'FOR'];
        if (ator.lado === 'inimigos' && t.anim?.cutscene) {
          ator.x = { ...ator.x, apice: true };
          const fala = defDe(ator)?.falas?.apice;
          if (fala) ev.push({ t: 'fala', id: ator.id, texto: fala });
        }
        if (t.tipo === 'voto') {
          ator.votos = [...(ator.votos ?? []), t.id];
          ev.push({ t: 'voto', id: ator.id, no: t.id });
        } else if (t.tipo === 'forma' && t.forma) {
          if (ator.forma) ev.push({ t: 'forma', id: ator.id, no: ator.forma.no, ativa: false });
          ator.forma = { no: t.id, turnos: t.forma.turnos + 1 };
          ev.push({ t: 'forma', id: ator.id, no: t.id, ativa: true });
        } else if (t.tipo === 'dominio' && t.dominio) {
          if (e.dominio) ev.push({ t: 'dominio', dono: e.dominio.dono, no: e.dominio.no, ativo: false });
          e.dominio = { no: t.id, dono: ator.id, turnos: t.dominio.turnos + 1 };
          ev.push({ t: 'dominio', dono: ator.id, no: t.id, ativo: true });
        } else if (t.tipo === 'cura') {
          for (const id of alvos) {
            const a = comb(e, id);
            if (!a || !a.vivo) continue;
            const v = Math.min(a.hpMax - a.hp, Math.round((t.poder ?? 10) * (0.5 + attr / 100)));
            a.hp += v;
            ev.push({ t: 'cura', ator: ator.id, alvo: id, v, rec: 'hp' });
          }
        } else if (t.tipo === 'suporte') {
          for (const id of alvos) {
            const a = comb(e, id);
            if (!a || !a.vivo) continue;
            for (const fx of t.efeitos ?? []) if (fx.t === 'cond') aplicarCond(a, fx.cond, fx.turnos + (a === ator ? 1 : 0), fx.chance);
          }
        } else {
          // ataque: cada golpe rola o d100
          const golpes = golpesDe(t, alvos);
          const n = Math.max(1, t.golpes ?? 1);
          const rAtor = respostas.find((r) => r.combatente === ator.id);
          const contagemDefesa = new Map<string, number>();
          const aparos = new Map<string, { total: number; perfeitos: number }>();
          // ----- Choque -----
          let multChoque = 1;
          let anulado = false;
          const alvoCh = t.choque && alvos.length === 1 ? comb(e, alvos[0]) : undefined;
          if (alvoCh && alvoCh.lado !== ator.lado) {
            const forcaIA = (c: Combatente) => lim((FORCA_IA[c.patente ?? 'comum'] ?? 0.45) + (rng() - 0.5) * 0.2, 0, 1);
            const rAlvoCh = respostas.find((r) => r.combatente === alvoCh.id);
            const fAtor = ator.controle === 'ia' ? forcaIA(ator) : lim(rAtor?.forca ?? 0, 0, 1);
            const ops = opcoesChoque(alvoCh);
            const noAlvo = alvoCh.controle === 'ia'
              ? ((alvoCh.patente === 'elite' || alvoCh.patente === 'chefe') && ops.length ? ops[0] : undefined)
              : (rAlvoCh?.choque && ops.includes(rAlvoCh.choque) ? rAlvoCh.choque : undefined);
            const fAlvo = alvoCh.controle === 'ia' ? forcaIA(alvoCh) : lim(rAlvoCh?.forca ?? 0, 0, 1);
            if (noAlvo) {
              const tb = TECNICAS[noAlvo];
              if (tb.custo?.aura) {
                alvoCh.aura -= tb.custo.aura;
                ev.push({ t: 'recurso', id: alvoCh.id, rec: 'aura', delta: -tb.custo.aura });
              }
              const pA = (t.poder ?? 10) * (0.5 + fAtor);
              const pB = (tb.poder ?? 10) * (0.5 + fAlvo);
              const venceuAtor = pA >= pB;
              const margem = Math.min(0.5, Math.abs(pA - pB) / Math.max(1, Math.max(pA, pB)));
              ev.push({ t: 'choque', ator: ator.id, alvo: alvoCh.id, noAtor: t.id, noAlvo, forcaAtor: fAtor, forcaAlvo: fAlvo, vencedor: venceuAtor ? ator.id : alvoCh.id });
              const [vz, pz, tz] = venceuAtor ? [ator, alvoCh, t] : [alvoCh, ator, tb];
              const v = Math.max(1, Math.round((tz.poder ?? 10) * (0.5 + vz.attrs[tz.attr ?? 'FOR'] / 100) * (1 + margem) - pz.attrs.CON / 10));
              ev.push({ t: 'dano', ator: vz.id, alvo: pz.id, v, elemento: tz.elemento, golpe: 0 });
              ferir(pz, v);
              anulado = true;
            } else if (ator.patente === 'chefe') multChoque = 1 - 0.5 * fAlvo;
            else multChoque = 1 + 0.15 * fAtor;
          }
          golpes.forEach((g, idx) => {
            const alvo = comb(e, g.alvo);
            if (!alvo) return;
            const k = contagemDefesa.get(g.alvo) ?? 0;
            contagemDefesa.set(g.alvo, k + 1);
            if (!alvo.vivo || !ator.vivo || anulado) return;
            const timing: Qualidade = (ator.controle !== 'ia' && rAtor?.ataque?.[idx]) || 'falha';
            const rAlvo = alvo.lado !== ator.lado ? respostas.find((r) => r.combatente === alvo.id) : undefined;
            let defesa: { tipo: TipoDefesa; q: Qualidade } = rAlvo?.defesa?.[k] ?? { tipo: 'nenhuma', q: 'falha' };
            // defesa de tipo diferente do pedido (ou jurada fora por um Voto) vale 'nenhuma'
            if (defesa.tipo !== 'nenhuma' && g.defesa && defesa.tipo !== g.defesa) defesa = { tipo: 'nenhuma', q: 'falha' };
            const ap = aparos.get(g.alvo) ?? { total: 0, perfeitos: 0 };
            ap.total++;
            if (defesa.tipo === 'aparar' && defesa.q === 'perfeito') ap.perfeitos++;
            aparos.set(g.alvo, ap);

            const chance = Math.round(lim(70 + (attr - alvo.attrs.AGI) / 2 + (tem(ator, 'medo') ? -15 : 0), 5, 95));
            const d100 = 1 + Math.floor(rng() * 100);
            const res: ResultadoRolagem = d100 >= 96 ? 'desastre' : d100 <= chance / 10 + ator.attrs.SOR / 10 ? 'critico' : d100 <= chance ? 'acerto' : 'falha';
            ev.push({ t: 'rolagem', ator: ator.id, alvo: alvo.id, d100, chance, res, golpe: g.i });
            const comDefesa = defesa.tipo !== 'nenhuma' ? defesa : undefined;
            if (res === 'falha' || res === 'desastre') {
              if (res === 'desastre') ator.espera += 20;
              ev.push({ t: 'errou', ator: ator.id, alvo: alvo.id, golpe: g.i, defesa: comDefesa });
              return;
            }
            if (defesa.tipo === 'esquivar' && defesa.q === 'perfeito') {
              alvo.espera = Math.max(0, alvo.espera - 10);
              ganharLimite(alvo, 10);
              ev.push({ t: 'errou', ator: ator.id, alvo: alvo.id, golpe: g.i, defesa });
              return;
            }
            const fraqueza = alvo.fraquezas.includes(t.elemento);
            const resistido = alvo.resistencias.includes(t.elemento);
            const critico = res === 'critico';
            let mult = (critico ? 1.5 : 1) * (fraqueza ? 1.5 : 1) * (resistido ? 0.5 : 1);
            mult *= ator.controle === 'ia' ? 1 : timing === 'perfeito' ? 1.25 : timing === 'bom' ? 1.0 : 0.8;
            mult *= multChoque * (1 + 0.2 * (ator.votos?.length ?? 0));
            if (ator.forma) mult *= 1.25;
            if (tem(ator, 'atkUp')) mult *= 1.2;
            if (e.dominio && comb(e, e.dominio.dono)?.lado === ator.lado) mult *= 1.2;
            if (alvo.quebrado > 0) mult *= 1.5;
            if (tem(alvo, 'maldicao')) mult *= 1.15;
            let v = ((t.poder ?? 10) / n) * (0.5 + attr / 100) * mult - (alvo.attrs.CON / 10 + (tem(alvo, 'defUp') ? 5 : 0)) / n;
            if (defesa.tipo === 'aparar') v = defesa.q === 'perfeito' ? 0 : defesa.q === 'bom' ? v * 0.5 : v;
            else if (defesa.tipo === 'esquivar' && defesa.q === 'bom') v *= 0.7;
            v = defesa.tipo === 'aparar' && defesa.q === 'perfeito' ? 0 : Math.max(1, Math.round(v));
            ev.push({ t: 'dano', ator: ator.id, alvo: alvo.id, v, elemento: t.elemento, golpe: g.i, critico: critico || undefined, fraqueza: fraqueza || undefined,
              resistido: resistido || undefined, timing: ator.controle !== 'ia' ? timing : undefined, defesa: comDefesa });
            if (v <= 0) {
              ganharLimite(alvo, 15);
              return;
            }
            // Quebra (só inimigos)
            if (alvo.quebraMax && alvo.quebrado <= 0) {
              const q = Math.round(v * 0.4 * (fraqueza ? 2 : 1) + (critico ? 5 : 0) + (timing === 'perfeito' ? 4 : 0));
              alvo.quebra = Math.max(0, (alvo.quebra ?? alvo.quebraMax) - q);
              ev.push({ t: 'quebraDano', alvo: alvo.id, v: q, resta: alvo.quebra });
              if (alvo.quebra <= 0) {
                alvo.quebrado = 1;
                ev.push({ t: 'quebrou', alvo: alvo.id });
              }
            }
            ferir(alvo, v);
            ganharLimite(alvo, (v / alvo.hpMax) * 70);
            ganharLimite(ator, 5 + (critico || fraqueza ? 8 : 0) + (timing === 'perfeito' ? 4 : 0));
            if (alvo.vivo && g.i === n - 1) for (const fx of t.efeitos ?? []) if (fx.t === 'cond') aplicarCond(alvo, fx.cond, fx.turnos, fx.chance);
          });
          // contra-ataque: todos os golpes aparados com perfeição
          for (const [id, ap] of aparos) {
            const alvo = comb(e, id);
            if (!alvo || !alvo.vivo || !ator.vivo || alvo.lado === ator.lado || ap.total === 0 || ap.perfeitos < ap.total) continue;
            const v = Math.max(1, Math.round((alvo.arma.poder + 8) * (0.5 + alvo.attrs[ATTR_ARMA[alvo.arma.cat]] / 100) * 1.5));
            ev.push({ t: 'contraAtaque', ator: alvo.id, alvo: ator.id, v });
            ferir(ator, v);
          }
        }
      }

      // ----- fim do turno do ator -----
      ator.espera += passo(ator, t?.ct ?? 100);
      if (ator.vivo) {
        for (const c of [...ator.conds]) {
          const tique = TIQUES[c.cond];
          if (tique) {
            ev.push({ t: 'tique', alvo: ator.id, cond: c.cond, v: tique });
            if (tique > 0) ferir(ator, tique);
            else ator.hp = Math.min(ator.hpMax, ator.hp - tique);
            if (!ator.vivo) break;
          }
          c.turnos--;
          if (c.turnos <= 0) {
            ator.conds = ator.conds.filter((x) => x !== c);
            ev.push({ t: 'condFim', alvo: ator.id, cond: c.cond });
          }
        }
        if (ator.forma && --ator.forma.turnos <= 0) {
          ev.push({ t: 'forma', id: ator.id, no: ator.forma.no, ativa: false });
          ator.forma = undefined;
        }
      }
      if (e.dominio && e.dominio.dono === ator.id && (--e.dominio.turnos <= 0 || !ator.vivo)) {
        ev.push({ t: 'dominio', dono: e.dominio.dono, no: e.dominio.no, ativo: false });
        e.dominio = undefined;
      }

      // ----- fim da batalha ou próximo da fila -----
      if (!e.fim) {
        if (!vivos(e, 'inimigos').length) e.fim = 'vitoria';
        else if (!vivos(e, 'herois').length) e.fim = 'derrota';
      }
      if (e.fim) {
        e.daVez = null;
        const xp = e.fim === 'vitoria' ? e.combatentes.filter((c) => c.lado === 'inimigos').length * 40 : 0;
        ev.push({ t: 'fim', resultado: e.fim, xp });
        return ev;
      }
      for (let guarda = 0; guarda < 30; guarda++) {
        const prox = proximo(e);
        if (!prox) break;
        const base = prox.espera;
        for (const c of e.combatentes) c.espera = Math.max(0, c.espera - base);
        e.rodada++;
        // quebrado ou atordoado: perde a vez
        if (prox.quebrado > 0) {
          prox.quebrado--;
          prox.espera += passo(prox);
          if (prox.quebrado <= 0) {
            prox.quebra = prox.quebraMax;
            ev.push({ t: 'recuperou', alvo: prox.id });
          }
          continue;
        }
        const atordoado = prox.conds.find((x) => x.cond === 'atordoado');
        if (atordoado) {
          prox.conds = prox.conds.filter((x) => x !== atordoado);
          prox.espera += passo(prox);
          ev.push({ t: 'condFim', alvo: prox.id, cond: 'atordoado' });
          continue;
        }
        e.daVez = prox.id;
        ev.push({ t: 'turno', id: prox.id, rodada: e.rodada });
        break;
      }
      ev.push({ t: 'fila', ordem: motor.previsaoFila(e, 8) });
      return ev;
    },

    decidirIA(e, atorId, rng) {
      const ator = comb(e, atorId);
      if (!ator) return { ator: atorId, tipo: 'passar' };
      const ops = motor.opcoes(e, atorId).filter((o) => o.usavel && (o.tipo === 'atacar' || o.tipo === 'tecnica') && o.alvosValidos.length);
      if (!ops.length) return { ator: atorId, tipo: 'passar' };
      const tecnicas = ops.filter((o) => o.tipo === 'tecnica');
      const op = tecnicas.length && rng() < 0.7 ? tecnicas[Math.floor(rng() * tecnicas.length)] : ops[0];
      const unico = op.alvo === 'inimigo' || op.alvo === 'aliado';
      const alvos = unico ? [op.alvosValidos[Math.floor(rng() * op.alvosValidos.length)]] : op.alvosValidos;
      return { ator: atorId, tipo: op.tipo, no: op.no, alvos };
    },

    tecnica: (id) => TECNICAS[id],
    inimigo: (id) => [...BESTIARIO, BONECO_TREINO].find((d) => d.id === id),
    inimigos: () => BESTIARIO,
    derivar,
    podeAprender: () => ({ ok: false, motivo: 'motor de mentira da demo', custo: 0 }),
  };
  return motor;
}
