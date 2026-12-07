// Integração ponta a ponta com o motor REAL (regras): mesa numa porta livre com dados temporários,
// um mestre e um jogador por ws de verdade. O mestre força a batalha, os dois jogam até o `fim`
// (comandos escolhidos pelas `opcoes` do próprio motor, timing "perfeito" de propósito) e conferimos
// o XP concedido e a sessão gravada em disco.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MsgCliente, MsgServidor } from '../shared/protocolo';
import type { Comando, EstadoBatalha, RespostaTiming, Telegrafo } from '../shared/tipos';
import { grafo } from '../grafo';
import { motor } from '../regras';
import { fichasExemplo } from '../shared/exemplos';
import { zonaPorId } from '../shared/zonas';
import { Cliente } from './apoio-teste';
import { criarMesa, type Mesa, type TemposMesa } from './mesa';

const CHAVE = 'chave-real';
const DONOS: Record<string, string> = { shinkai: 'kurashi', mikhail: 'flex', thomas: 'kizuya' };
const TEMPOS: Partial<TemposMesa> = {
  iaMs: 30, humanoMs: 15000, prazoBaseMs: 4000, prazoGolpeMs: 0, prazoCutsceneMs: 0, prazoCutinMs: 0,
  cenaBaseMs: 30, cenaGolpeMs: 0, folgaMs: 10, fimMs: 20, tiqueMs: 20, gravarMs: 20, gracaMs: 30,
};

let dir: string;
let mesa: Mesa;
let clientes: Cliente[];

function fichasReais() {
  return fichasExemplo(grafo).map((f) => ({ ...f, dono: DONOS[f.id] ?? f.dono }));
}

/** ids dos combatentes que este cliente comanda (mestre: os de controle 'mestre'; jogador: a ficha dele) */
function meus(estado: EstadoBatalha, papel: 'jogador' | 'mestre', fichaId: string | undefined): string[] {
  return estado.combatentes
    .filter((c) => (papel === 'mestre' ? c.controle === 'mestre' : c.id === fichaId))
    .map((c) => c.id);
}

function comandoDo(estado: EstadoBatalha, atorId: string): Comando {
  const opcoes = motor.opcoes(estado, atorId);
  const op = opcoes.find((o) => o.usavel && o.alvosValidos.length && (o.tipo === 'tecnica' || o.tipo === 'atacar')) ?? opcoes.find((o) => o.usavel);
  if (!op || !op.alvosValidos.length) return { ator: atorId, tipo: 'passar' };
  const alvos = op.alvo === 'inimigos' || op.alvo === 'aliados' ? op.alvosValidos : [op.alvosValidos[0]];
  return { ator: atorId, tipo: op.tipo, no: op.no, alvos };
}

function respostasDo(tel: Telegrafo, meusIds: string[]): RespostaTiming[] {
  const rs: RespostaTiming[] = [];
  for (const id of meusIds) {
    if (!tel.esperaDe.includes(id)) continue;
    if (id === tel.comando.ator) rs.push({ seq: tel.seq, combatente: id, ataque: tel.golpes.map(() => 'perfeito') });
    const defesa = tel.golpes.filter((g) => g.alvo === id).map(() => ({ tipo: 'esquivar' as const, q: 'perfeito' as const }));
    if (defesa.length) rs.push({ seq: tel.seq, combatente: id, defesa });
  }
  return rs;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vj-real-'));
  clientes = [];
});
afterEach(async () => {
  await Promise.all(clientes.map((c) => c.fechar()));
  await mesa?.fechar();
  rmSync(dir, { recursive: true, force: true });
});

describe('integração com o motor real', () => {
  it('mestre força a batalha, jogador joga até o fim, XP cai e a sessão grava', { timeout: 90000 }, async () => {
    mesa = await criarMesa({
      porta: 0, raiz: dir, dirDados: dir, motor, rng: Math.random, fichasIniciais: fichasReais,
      zonaPorId, chaveMestre: CHAVE, tempos: TEMPOS, quieto: true,
    });
    const gm = await Cliente.abrir(mesa.porta);
    const jog = await Cliente.abrir(mesa.porta);
    clientes.push(gm, jog);
    const bm = await gm.entrar('narrador', { chaveMestre: CHAVE });
    const bj = await jog.entrar('kurashi');
    expect(bm.papel).toBe('mestre');
    expect(bj.ficha).toBe('shinkai');
    const xp0 = bj.sessao.fichas.find((f) => f.id === 'shinkai')?.xp ?? 0;

    gm.enviar({ t: 'mestre.batalha', inimigos: ['larva-de-hiruko'] });

    // laço de jogo: cada cliente responde telegrafo e comanda quando é a vez dele
    let fim: Extract<MsgServidor, { t: 'batalha' }> | null = null;
    let resultado: string | null = null;
    const pendenteComando = new Set<string>();
    const ouvir = (c: Cliente, papel: 'jogador' | 'mestre', fichaId: string | undefined) => {
      c.ws.on('message', (dados) => {
        const m = JSON.parse(dados.toString()) as MsgServidor;
        if (m.t === 'batalha' && !m.estado) fim = m;
        const estado = m.t === 'batalha' ? m.estado : m.t === 'eventos' ? m.estado : null;
        if (!estado) return;
        if (m.t === 'eventos') {
          const ev = m.eventos.find((e) => e.t === 'fim');
          if (ev) resultado = ev.resultado;
        }
        const ator = estado.daVez;
        if (ator && meus(estado, papel, fichaId).includes(ator) && !pendenteComando.has(ator)) {
          pendenteComando.add(ator);
          try {
            c.enviar({ t: 'comando', comando: comandoDo(estado, ator) });
          } finally {
            pendenteComando.delete(ator);
          }
        }
      });
    };
    ouvir(gm, 'mestre', undefined);
    ouvir(jog, 'jogador', 'shinkai');

    const ligarTiming = (c: Cliente, papel: 'jogador' | 'mestre', fichaId: string | undefined) => {
      c.ws.on('message', (dados) => {
        const m = JSON.parse(dados.toString()) as MsgServidor;
        if (m.t === 'batalha' || m.t === 'eventos') {
          const estado = m.t === 'batalha' ? m.estado : m.estado;
          if (estado) ultimos.set(c, meus(estado, papel, fichaId));
        } else if (m.t === 'telegrafo') {
          const meusIds = ultimos.get(c) ?? [];
          for (const r of respostasDo(m.tel, meusIds)) c.enviar({ t: 'timing', resposta: r });
        }
      });
    };
    const ultimos = new Map<Cliente, string[]>();
    ligarTiming(gm, 'mestre', undefined);
    ligarTiming(jog, 'jogador', 'shinkai');

    // espera o fim da batalha (estado null)
    const limite = Date.now() + 80000;
    while (!fim && Date.now() < limite) await new Promise((ok) => setTimeout(ok, 50));
    expect(fim, 'a batalha não terminou em 80 s').not.toBeNull();
    expect(resultado).toBe('vitoria');

    // XP concedido: a ficha voltou por broadcast `fichas`
    const fichasMsg = await jog.receber('fichas', () => true, 5000);
    const depois = fichasMsg.fichas.find((f) => f.id === 'shinkai');
    expect(depois && depois.xp > xp0).toBe(true);

    // sessão gravada em disco no diretório temporário
    await new Promise((ok) => setTimeout(ok, 200));
    expect(existsSync(mesa.arquivoSessao)).toBe(true);
    const gravado = JSON.parse(readFileSync(mesa.arquivoSessao, 'utf8')) as { fichas?: { id: string; xp: number }[] };
    expect(gravado.fichas?.find((f) => f.id === 'shinkai')?.xp).toBe(depois!.xp);
  });

  it('mestre libera elemento, jogador aprende nó requerLiberacao, e a batalha tem voto + choque certo', { timeout: 90000 }, async () => {
    // mikhail (Vínculo fuhaku): XP de sobra para aprender e um Voto injetado direto nos `nos`
    // (injetar nos`nos` contorna a validação de `aprender`, que o teste exercita só no nó liberado)
    const fichas = () => fichasReais().map((f) =>
      f.id === 'mikhail' ? { ...f, xp: 200, nos: [...f.nos, 'aura-voto-da-aura-pura', 'susanoo-invocar-kappa-de-poca'] } : f);
    mesa = await criarMesa({
      porta: 0, raiz: dir, dirDados: dir, motor, rng: Math.random, fichasIniciais: fichas,
      zonaPorId, chaveMestre: CHAVE, tempos: TEMPOS, quieto: true,
    });
    const gm = await Cliente.abrir(mesa.porta);
    const jog = await Cliente.abrir(mesa.porta);
    clientes.push(gm, jog);
    await gm.entrar('narrador', { chaveMestre: CHAVE });
    const bj = await jog.entrar('flex');
    expect(bj.ficha).toBe('mikhail');

    // sem liberação, o nó requerLiberacao é recusado (o erro vai para quem pediu)
    jog.enviar({ t: 'aprender', ficha: 'mikhail', no: 'aura-canhao-de-aura-trovejante' });
    const erro = await jog.receber('erro', () => true, 4000).catch(() => null);
    expect(erro, 'esperava recusa antes da liberação').not.toBeNull();

    // mestre libera o elemento → o jogador aprende o nó
    gm.enviar({ t: 'mestre.liberar', ficha: 'mikhail', elemento: 'indra', liberar: true });
    await jog.receber('fichas', (m) => m.fichas.find((f) => f.id === 'mikhail')?.liberados?.includes('indra') ?? false, 4000);
    jog.enviar({ t: 'aprender', ficha: 'mikhail', no: 'aura-canhao-de-aura-trovejante' });
    const aprendeu = await jog.receber('fichas', (m) => m.fichas.find((f) => f.id === 'mikhail')?.nos.includes('aura-canhao-de-aura-trovejante') ?? false, 4000);
    expect(aprendeu.fichas.find((f) => f.id === 'mikhail')?.nos).toContain('aura-canhao-de-aura-trovejante');

    // batalha contra um yokai chefe com técnica de Choque própria (certo)
    gm.enviar({ t: 'mestre.batalha', inimigos: ['nue'] });

    let fim: Extract<MsgServidor, { t: 'batalha' }> | null = null;
    let resultado: string | null = null;
    let viuVoto = false;
    let viuChoque = false;
    let viuEntrou = false;
    const pendenteComando = new Set<string>();
    // roteiro do mikhail: invocação (entrou), Forma numerada, técnica de Choque, e o Voto por último
    // (o voto `soElemento: aura` bloquearia as técnicas susanoo/fuhaku se viesse antes)
    let rodada = 0;
    const ROTEIRO: { tipo: 'tecnica'; no: string }[] = [
      { tipo: 'tecnica', no: 'susanoo-invocar-kappa-de-poca' },
      { tipo: 'tecnica', no: 'fuhaku-sopro-cortante' },
      { tipo: 'tecnica', no: 'aura-canhao-de-aura' },
      { tipo: 'tecnica', no: 'aura-voto-da-aura-pura' },
    ];
    const comandoDirigido = (estado: EstadoBatalha, atorId: string): Comando => {
      const opcoes = motor.opcoes(estado, atorId);
      if (rodada < ROTEIRO.length) {
        const passo = ROTEIRO[rodada];
        const op = opcoes.find((o) => o.usavel && o.tipo === passo.tipo && o.no === passo.no);
        rodada++;
        if (op) {
          const alvos = op.alvo === 'self' ? [atorId] : op.alvo === 'inimigos' || op.alvo === 'aliados' ? op.alvosValidos : [op.alvosValidos[0]];
          return { ator: atorId, tipo: op.tipo, no: op.no, alvos: alvos.filter(Boolean) };
        }
      }
      return comandoDo(estado, atorId);
    };
    const ouvir = (c: Cliente, papel: 'jogador' | 'mestre', fichaId: string | undefined) => {
      c.ws.on('message', (dados) => {
        const m = JSON.parse(dados.toString()) as MsgServidor;
        if (m.t === 'batalha' && !m.estado) fim = m;
        const estado = m.t === 'batalha' ? m.estado : m.t === 'eventos' ? m.estado : null;
        if (!estado) return;
        if (m.t === 'eventos') {
          if (m.eventos.some((e) => e.t === 'voto')) viuVoto = true;
          if (m.eventos.some((e) => e.t === 'choque')) viuChoque = true;
          if (m.eventos.some((e) => e.t === 'entrou')) viuEntrou = true;
          const ev = m.eventos.find((e) => e.t === 'fim');
          if (ev) resultado = ev.resultado;
        }
        const ator = estado.daVez;
        if (ator && meus(estado, papel, fichaId).includes(ator) && !pendenteComando.has(ator)) {
          pendenteComando.add(ator);
          try {
            c.enviar({ t: 'comando', comando: papel === 'jogador' ? comandoDirigido(estado, ator) : comandoDo(estado, ator) });
          } finally {
            pendenteComando.delete(ator);
          }
        }
      });
    };
    ouvir(gm, 'mestre', undefined);
    ouvir(jog, 'jogador', 'mikhail');

    const ultimos = new Map<Cliente, string[]>();
    const ligarTiming = (c: Cliente, papel: 'jogador' | 'mestre', fichaId: string | undefined) => {
      c.ws.on('message', (dados) => {
        const m = JSON.parse(dados.toString()) as MsgServidor;
        if (m.t === 'batalha' || m.t === 'eventos') {
          const estado = m.t === 'batalha' ? m.estado : m.estado;
          if (estado) ultimos.set(c, meus(estado, papel, fichaId));
        } else if (m.t === 'telegrafo') {
          const meusIds = ultimos.get(c) ?? [];
          for (const r of respostasDo(m.tel, meusIds)) {
            if (m.tel.choque && r.combatente === m.tel.comando.ator) r.forca = 0.8;
            c.enviar({ t: 'timing', resposta: r });
          }
        }
      });
    };
    ligarTiming(gm, 'mestre', undefined);
    ligarTiming(jog, 'jogador', 'mikhail');

    const limite = Date.now() + 80000;
    while (!fim && Date.now() < limite) await new Promise((ok) => setTimeout(ok, 50));
    expect(fim, 'a batalha não terminou em 80 s').not.toBeNull();
    expect(resultado).not.toBeNull();
    expect(viuVoto, 'nenhum evento voto chegou').toBe(true);
    expect(viuChoque, 'nenhum evento choque chegou').toBe(true);
    expect(viuEntrou, 'a invocação não emitiu entrou').toBe(true);
  });
});
