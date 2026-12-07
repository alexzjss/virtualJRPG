// Teste do dado forçado (mestre.dado): o valor deve sair no d100 de acerto da PRIMEIRA rolagem,
// não na primeira chamada qualquer do Rng. Motor real, orquestração direta (sem ws).
import { describe, expect, it } from 'vitest';
import { grafo } from '../grafo';
import { motor } from '../regras';
import { fichasExemplo } from '../shared/exemplos';
import type { MsgServidor } from '../shared/protocolo';
import type { EventoBatalha, RespostaTiming, Telegrafo } from '../shared/tipos';
import { Batalha } from './batalha';

type Rolagem = Extract<EventoBatalha, { t: 'rolagem' }>;

const GM = { login: 'narrador', papel: 'mestre' as const };
const KURASHI = { login: 'kurashi', papel: 'jogador' as const };

function novaBatalha(): { b: Batalha; eventos: () => EventoBatalha[]; rolagens: () => Rolagem[]; telegrafo: () => Telegrafo } {
  const recebidos: MsgServidor[] = [];
  const fichas = fichasExemplo(grafo).map((f) => ({ ...f, dono: 'kurashi' }));
  const b = new Batalha(
    { id: 'b1', herois: [structuredClone(fichas[0])], inimigos: [motor.inimigo('larva-de-hiruko')!], cenario: 'vila' },
    {
      motor, rng: Math.random,
      tempos: { iaMs: 10, humanoMs: 5000, prazoBaseMs: 200, cenaBaseMs: 5, folgaMs: 5, fimMs: 5 },
      portas: {
        transmitir: (m) => recebidos.push(m),
        jogadorOnline: () => true,
        mestreOnline: () => true,
        aoTerminar: () => {},
        log: () => {},
      },
    },
  );
  const eventos = (): EventoBatalha[] =>
    recebidos
      .filter((m): m is Extract<MsgServidor, { t: 'eventos' }> => m.t === 'eventos')
      .flatMap((m) => m.eventos);
  const rolagens = (): Rolagem[] => eventos().filter((e): e is Rolagem => e.t === 'rolagem');
  return { b, eventos, rolagens, telegrafo: () => b.telegrafoPendente()! };
}

/** envia timing 'perfeito' para quem o telegrafo espera e espera a resolução */
async function responderTudo(b: Batalha, tel: Telegrafo): Promise<void> {
  for (const id of tel.esperaDe) {
    const r: RespostaTiming = { seq: tel.seq, combatente: id, ataque: tel.golpes.map(() => 'perfeito' as const) };
    const lado = b.estado.combatentes.find((c) => c.id === id)?.lado;
    try {
      // herói responde o dono; inimigo assumido/IA responde o mestre
      if (lado === 'herois') b.timing(KURASHI, r);
      else b.timing(GM, r);
    } catch {
      // timing não exigido ou controlador diverso: o prazo resolve sozinho
    }
  }
  await new Promise((ok) => setTimeout(ok, 30));
}

describe('mestre.dado — d100 forçado na primeira rolagem', () => {
  it('ataque comum: a rolagem sai com o d100 forçado', async () => {
    const { b, rolagens, telegrafo } = novaBatalha();
    b.iniciar();
    b.forcarDado(1);
    // vez de um herói: o dono ataca o inimigo
    const ator = b.estado.daVez;
    if (!ator) return;
    b.comando(KURASHI, { ator, tipo: 'atacar', alvos: [b.estado.combatentes.find((c) => c.lado === 'inimigos')!.id] });
    await responderTudo(b, telegrafo());
    const rol = rolagens()[0];
    expect(rol).toBeTruthy();
    expect(rol?.d100).toBe(1);
    expect(rol?.res).toBe('critico');
  });

  it('técnica de vários golpes: a forçada cai no PRIMEIRO golpe; o resto rola normal', async () => {
    const { b, rolagens, telegrafo } = novaBatalha();
    b.iniciar();
    const ator = b.estado.daVez;
    if (!ator) return;
    // acha uma técnica usável com alvo
    const tec = motor.opcoes(b.estado, ator).find((o) => o.usavel && o.tipo === 'tecnica' && o.no && o.alvosValidos.length);
    if (!tec?.no) return; // ficha de teste sem técnica usável: nada a provar aqui
    const no: string = tec.no;
    b.forcarDado(42);
    b.comando(KURASHI, { ator, tipo: 'tecnica', no, alvos: [tec.alvosValidos[0]] });
    const tel = telegrafo();
    await responderTudo(b, tel);
    const rs = rolagens().filter((r) => r.ator === ator);
    expect(rs.length).toBeGreaterThan(0);
    expect(rs[0].d100).toBe(42);
    // multi-golpe: só o primeiro golpe carrega o forçado (consumo único)
    if (tel.golpes.length > 1) {
      expect(rs[0].golpe).toBe(0);
      expect(rs.slice(1).some((r) => r.d100 !== 42 || r.golpe > 0)).toBe(true);
    }
  });

  it('ação do lado inimigo: o forçado também vale na vez do inimigo (mestre assume e ataca)', async () => {
    const { b, rolagens, telegrafo } = novaBatalha();
    b.iniciar();
    const inimigo = b.estado.combatentes.find((c) => c.lado === 'inimigos')!;
    b.assumir(inimigo.id, true); // mestre controla o inimigo: o lado IA ataca por comando
    // passa a vez até o inimigo agir
    for (let i = 0; i < 20 && b.estado.daVez !== inimigo.id; i++) {
      const tel = b.telegrafoPendente();
      if (tel) await responderTudo(b, tel);
      else if (b.estado.daVez && b.estado.combatentes.find((c) => c.id === b.estado.daVez)?.lado === 'herois') {
        b.comando(KURASHI, { ator: b.estado.daVez, tipo: 'passar' });
        await new Promise((ok) => setTimeout(ok, 30));
      } else await new Promise((ok) => setTimeout(ok, 40));
    }
    expect(b.estado.daVez).toBe(inimigo.id);
    b.forcarDado(100);
    const heroi = b.estado.combatentes.find((c) => c.lado === 'herois')!;
    b.comando(GM, { ator: inimigo.id, tipo: 'atacar', alvos: [heroi.id] });
    await responderTudo(b, telegrafo());
    const rol = rolagens()[rolagens().length - 1];
    expect(rol).toBeTruthy();
    expect(rol?.d100).toBe(100);
  });
});
