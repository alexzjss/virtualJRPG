// Testes de integração da mesa: servidor numa porta livre, motor de mentira injetado e clientes ws de verdade.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MsgCliente } from '../shared/protocolo';
import { Cliente, fichasTeste, motorFalso, zonaTeste } from './apoio-teste';
import { criarMesa, type Mesa, type TemposMesa } from './mesa';

const CHAVE = 'chave-de-teste';
const TEMPOS: Partial<TemposMesa> = {
  iaMs: 40, humanoMs: 5000, prazoBaseMs: 300, prazoGolpeMs: 0, prazoCutsceneMs: 0, prazoCutinMs: 0,
  cenaBaseMs: 40, cenaGolpeMs: 0, folgaMs: 20, fimMs: 20, tiqueMs: 20, gravarMs: 20, gracaMs: 50,
};

let dir: string;
let mesa: Mesa;
let clientes: Cliente[];

async function subir(tempos: Partial<TemposMesa> = {}, fichasIniciais: () => ReturnType<typeof fichasTeste> = fichasTeste): Promise<Mesa> {
  mesa = await criarMesa({
    porta: 0, raiz: dir, dirDados: dir, motor: motorFalso, rng: () => 0.5, fichasIniciais,
    zonaPorId: zonaTeste, chaveMestre: CHAVE, tempos: { ...TEMPOS, ...tempos }, quieto: true,
  });
  return mesa;
}
async function cliente(): Promise<Cliente> {
  const c = await Cliente.abrir(mesa.porta);
  clientes.push(c);
  return c;
}
async function jogador(login: string): Promise<Cliente> {
  const c = await cliente();
  await c.entrar(login);
  return c;
}
async function mestre(): Promise<Cliente> {
  const c = await cliente();
  await c.entrar('narrador', { chaveMestre: CHAVE });
  return c;
}
/** kurashi encosta no lobo do mapa e a batalha abre (shinkai × lobo-0, vez de shinkai). */
async function abrirBatalha(k: Cliente): Promise<void> {
  k.enviar({ t: 'mover', x: 6, z: 2.5, dir: 0, andando: true });
  await k.receber('pos');
  k.enviar({ t: 'encontro', inimigo: 'lobo-mapa', vantagem: true });
  const b = await k.receber('batalha');
  expect(b.estado?.daVez).toBe('shinkai');
}
const ATACAR: MsgCliente = { t: 'comando', comando: { ator: 'shinkai', tipo: 'atacar', alvos: ['lobo-0'] } };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vj-servidor-'));
  clientes = [];
});
afterEach(async () => {
  await Promise.all(clientes.map((c) => c.fechar()));
  await mesa?.fechar();
  rmSync(dir, { recursive: true, force: true });
});

describe('entrada', () => {
  it('jogador assume a ficha do seu login e o mestre entra com a chave', async () => {
    await subir();
    const k = await cliente();
    const bv = await k.entrar('Kurashi'); // login é normalizado
    expect(bv).toMatchObject({ login: 'kurashi', papel: 'jogador', ficha: 'shinkai' });
    expect(bv.sessao.zona.id).toBe('vila');
    expect(bv.sessao.fichas.map((f) => f.id)).toEqual(['shinkai', 'mikhail', 'thomas', 'livre']);
    expect(bv.sessao.batalha).toBeNull();
    expect(bv.sessao.jogadores).toContainEqual({ login: 'kurashi', papel: 'jogador', ficha: 'shinkai', online: true });
    expect(bv.sessao.jogadores).toContainEqual({ login: 'flex', papel: 'jogador', ficha: 'mikhail', online: false });
    expect(bv.sessao.posicoes.map((p) => p.id).sort()).toEqual(['mikhail', 'shinkai', 'thomas']);

    const m = await cliente();
    const bvM = await m.entrar('narrador', { chaveMestre: CHAVE });
    expect(bvM.papel).toBe('mestre');
    expect(bvM.ficha).toBeUndefined();
    const s = await k.receber('sessao');
    expect(s.sessao.jogadores).toContainEqual({ login: 'narrador', papel: 'mestre', online: true });
  });

  it('chave errada é recusada e a conexão continua de fora', async () => {
    await subir();
    const c = await cliente();
    c.enviar({ t: 'entrar', login: 'intruso', chaveMestre: 'errada' });
    expect((await c.receber('erro')).msg).toMatch(/chave/);
    c.enviar({ t: 'mestre.xp', ficha: 'shinkai', v: 999 });
    expect((await c.receber('erro')).msg).toMatch(/entrar/);
    // jogador comum não manda mensagem de mestre
    const k = await jogador('kurashi');
    k.enviar({ t: 'mestre.xp', ficha: 'shinkai', v: 999 });
    expect((await k.receber('erro')).msg).toMatch(/só o mestre/);
  });

  it('ficha livre pode ser pedida e ganha dono; ficha com dono não', async () => {
    await subir();
    const n = await cliente();
    n.enviar({ t: 'entrar', login: 'novato', ficha: 'shinkai' });
    expect((await n.receber('erro')).msg).toMatch(/já tem dono/);
    const bv = await n.entrar('novato', { ficha: 'livre' });
    expect(bv.ficha).toBe('livre');
    expect(bv.sessao.fichas.find((f) => f.id === 'livre')?.dono).toBe('novato');
    expect(bv.sessao.posicoes.some((p) => p.id === 'livre')).toBe(true);
    // sem ficha: entra como espectador
    const e = await cliente();
    expect((await e.entrar('visita')).ficha).toBeUndefined();
  });
});

describe('robustez', () => {
  it('mensagens inválidas viram erro e o servidor segue de pé', async () => {
    await subir();
    const k = await jogador('kurashi');
    k.enviarBruto('{isto não é json');
    expect((await k.receber('erro')).msg).toMatch(/JSON/);
    k.enviarBruto('[1,2,3]');
    expect((await k.receber('erro')).msg).toMatch(/campo `t`/);
    k.enviarBruto(JSON.stringify({ t: 'explodir' }));
    expect((await k.receber('erro')).msg).toMatch(/desconhecida/);
    k.enviarBruto(JSON.stringify({ t: 'mover', x: 'a', z: null }));
    expect((await k.receber('erro')).msg).toMatch(/mover\.x/);
    k.enviarBruto(JSON.stringify({ t: 'comando', comando: { ator: 'shinkai', tipo: 'atacar' } }));
    expect((await k.receber('erro')).msg).toMatch(/não há batalha/);
    const saude = await fetch(`http://127.0.0.1:${mesa.porta}/saude`);
    expect(saude.status).toBe(200);
    expect(await saude.text()).toBe('ok');
    expect((await fetch(`http://127.0.0.1:${mesa.porta}/../package.json`)).status).toBe(404);
  });

  it('mensagem grande demais derruba só aquela conexão', async () => {
    await subir();
    const k = await jogador('kurashi');
    const fechou = new Promise<number>((ok) => k.ws.once('close', (codigo) => ok(codigo)));
    k.enviarBruto(JSON.stringify({ t: 'interagir', objeto: 'x'.repeat(40_000) }));
    expect(await fechou).toBe(1009);
    const f = await jogador('flex');
    f.enviar({ t: 'interagir', objeto: 'placa' });
    expect((await f.receber('dialogo')).texto).toBe('Bem-vindo.');
  });
});

describe('mundo', () => {
  it('movimento é transmitido; teleporte e parede são recusados', async () => {
    await subir();
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    k.enviar({ t: 'mover', x: 3.5, z: 2.5, dir: 1.2, andando: true });
    const pos = await f.receber('pos');
    expect(pos.posicoes.find((p) => p.id === 'shinkai')).toEqual({ id: 'shinkai', x: 3.5, z: 2.5, dir: 1.2, andando: true });
    expect(pos.inimigos).toEqual([{ id: 'lobo-mapa', x: 8.5, z: 2.5 }]);
    await k.receber('pos');
    // parede (x = 0 é '#'): recusado, quem tentou recebe a posição que vale
    k.enviar({ t: 'mover', x: 0.2, z: 2.5, dir: 0, andando: true });
    expect((await k.receber('pos')).posicoes.find((p) => p.id === 'shinkai')).toMatchObject({ x: 3.5, z: 2.5 });
    // rápido demais: 7 m em poucos milissegundos
    k.enviar({ t: 'mover', x: 10.4, z: 2.5, dir: 0, andando: true });
    expect((await k.receber('pos')).posicoes.find((p) => p.id === 'shinkai')).toMatchObject({ x: 3.5, z: 2.5 });
    // nada mudou: ninguém mais recebe `pos`
    await f.naoRecebe('pos', 80);
  });

  it('placa responde com diálogo; portal troca a zona de todos', async () => {
    await subir();
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await k.receber('sessao'); // entrada de flex
    k.enviar({ t: 'interagir', objeto: 'placa' });
    expect(await k.receber('dialogo')).toEqual({ t: 'dialogo', objeto: 'placa', texto: 'Bem-vindo.' });
    k.enviar({ t: 'interagir', objeto: 'pedra' });
    expect((await k.receber('erro')).msg).toMatch(/nada acontece/);
    k.enviar({ t: 'interagir', objeto: 'portal' });
    for (const c of [k, f]) {
      const s = await c.receber('sessao');
      expect(s.sessao.zona.id).toBe('masmorra-7');
      expect(s.sessao.inimigos).toEqual([]);
      const p = s.sessao.posicoes.find((x) => x.id === 'shinkai');
      expect(Math.hypot((p?.x ?? 0) - 5, (p?.z ?? 0) - 3)).toBeLessThan(1.5);
    }
  });

  it('encontro exige proximidade', async () => {
    await subir();
    const k = await jogador('kurashi');
    k.enviar({ t: 'encontro', inimigo: 'lobo-mapa' });
    expect((await k.receber('erro')).msg).toMatch(/longe/);
    k.enviar({ t: 'encontro', inimigo: 'dragao' });
    expect((await k.receber('erro')).msg).toMatch(/inexistente/);
  });
});

describe('batalha', () => {
  it('encontro → telegrafo → timing → eventos; prazo vencido resolve sozinho; fim aplica XP e marca o inimigo', async () => {
    await subir();
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await k.receber('sessao');
    // flex entrou depois e está longe; a batalha leva os dois (conectados)
    k.enviar({ t: 'mover', x: 6, z: 2.5, dir: 0, andando: true });
    await k.receber('pos');
    k.enviar({ t: 'encontro', inimigo: 'lobo-mapa', vantagem: true });
    const abertura = await f.receber('batalha');
    expect(abertura.estado?.combatentes.map((c) => c.id)).toEqual(['shinkai', 'mikhail', 'lobo-0']);
    expect(abertura.eventos?.[0].t).toBe('inicio');
    expect(abertura.fila).toEqual(['shinkai', 'mikhail', 'lobo-0']);
    await k.receber('batalha');

    // quem não é o dono não comanda; comando recusado pelo motor volta só para quem enviou
    f.enviar(ATACAR);
    expect((await f.receber('erro')).msg).toMatch(/não controla/);
    k.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'tecnica', no: 'tec-invalida', alvos: ['lobo-0'] } });
    expect((await k.receber('erro')).msg).toMatch(/tec-invalida/);
    expect(f.recebidas.some((m) => m.t === 'erro')).toBe(false);

    k.enviar(ATACAR);
    const tel = (await f.receber('telegrafo')).tel;
    expect(tel).toMatchObject({ seq: 1, prazoMs: 300, esperaDe: ['shinkai'], golpes: [{ alvo: 'lobo-0', i: 0 }] });
    // flex não responde por shinkai
    f.enviar({ t: 'timing', resposta: { seq: 1, combatente: 'shinkai', ataque: ['perfeito'] } });
    expect((await f.receber('erro')).msg).toMatch(/não controla/);
    k.enviar({ t: 'timing', resposta: { seq: 1, combatente: 'shinkai', ataque: ['perfeito'] } });
    const ev1 = await f.receber('eventos');
    expect(ev1.seq).toBe(1);
    expect(ev1.eventos).toContainEqual(expect.objectContaining({ t: 'dano', alvo: 'lobo-0', v: 15 }));
    expect(ev1.estado.combatentes.find((c) => c.id === 'lobo-0')?.hp).toBe(5);
    expect(ev1.estado.daVez).toBe('mikhail');
    expect(ev1.fila[0]).toBe('mikhail');

    // mikhail defende: ninguém a esperar, resolve depois da encenação
    f.enviar({ t: 'comando', comando: { ator: 'mikhail', tipo: 'defender' } });
    expect((await f.receber('telegrafo')).tel).toMatchObject({ seq: 2, esperaDe: [] });
    expect((await f.receber('eventos')).estado.daVez).toBe('lobo-0');

    // IA ataca shinkai; kurashi não responde: o prazo vence e resolve sozinho
    const tel3 = (await k.receber('telegrafo', (m) => m.tel.seq === 3)).tel;
    expect(tel3.comando.ator).toBe('lobo-0');
    expect(tel3.esperaDe).toEqual(['shinkai']);
    const antes = Date.now();
    const ev3 = await k.receber('eventos', (m) => m.seq === 3);
    expect(Date.now() - antes).toBeGreaterThanOrEqual(250);
    expect(ev3.estado.combatentes.find((c) => c.id === 'shinkai')?.hp).toBe(90);

    // golpe final
    k.enviar(ATACAR);
    await k.receber('telegrafo', (m) => m.tel.seq === 4);
    k.enviar({ t: 'timing', resposta: { seq: 4, combatente: 'shinkai', ataque: ['bom'] } });
    const ev4 = await k.receber('eventos', (m) => m.seq === 4);
    expect(ev4.eventos.at(-1)).toEqual({ t: 'fim', resultado: 'vitoria', xp: 20 });
    expect(ev4.estado.daVez).toBeNull();
    const fim = await k.receber('batalha', (m) => m.estado === null);
    expect(fim.fila).toEqual([]);
    const fichas = (await k.receber('fichas')).fichas;
    expect(fichas.find((x) => x.id === 'shinkai')).toMatchObject({ hp: 90, xp: 70 });
    expect(fichas.find((x) => x.id === 'mikhail')).toMatchObject({ hp: 100, xp: 70 });
    expect(fichas.find((x) => x.id === 'thomas')).toMatchObject({ xp: 50 }); // não lutou
    const s = await k.receber('sessao', (m) => m.sessao.inimigos.some((i) => i.derrotado));
    expect(s.sessao.inimigos).toEqual([expect.objectContaining({ id: 'lobo-mapa', derrotado: true })]);
    expect(s.sessao.batalha).toBeNull();
    // inimigo derrotado não dá novo encontro
    k.enviar({ t: 'encontro', inimigo: 'lobo-mapa' });
    expect((await k.receber('erro')).msg).toMatch(/derrotado/);
  });

  it('humano que não comanda dentro do tempo limite defende', async () => {
    await subir({ humanoMs: 120 });
    const k = await jogador('kurashi');
    await abrirBatalha(k);
    const tel = (await k.receber('telegrafo')).tel;
    expect(tel.comando).toEqual({ ator: 'shinkai', tipo: 'defender' });
  });

  it('cutscene estica o prazo do telegrafo', async () => {
    await subir({ prazoCutsceneMs: 6000, prazoGolpeMs: 1500 });
    const k = await jogador('kurashi');
    await abrirBatalha(k);
    k.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'tecnica', no: 'tec-cutscene', alvos: ['lobo-0'] } });
    expect((await k.receber('telegrafo')).tel.prazoMs).toBe(300 + 1500 + 6000);
  });

  it('mestre assume um inimigo: responde ao timing dele e comanda a vez dele', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    await abrirBatalha(k);
    await m.receber('batalha');
    k.enviar({ t: 'mestre.assumir', combatente: 'lobo-0', assumir: true });
    expect((await k.receber('erro')).msg).toMatch(/só o mestre/);
    m.enviar({ t: 'mestre.assumir', combatente: 'lobo-0', assumir: true });
    const b = await k.receber('batalha');
    expect(b.estado?.combatentes.find((c) => c.id === 'lobo-0')?.controle).toBe('mestre');
    expect(b.eventos).toBeUndefined();

    k.enviar(ATACAR);
    const tel = (await m.receber('telegrafo')).tel;
    expect(tel.esperaDe).toEqual(['shinkai', 'lobo-0']);
    await k.receber('telegrafo');
    k.enviar({ t: 'timing', resposta: { seq: 1, combatente: 'shinkai', ataque: ['perfeito'] } });
    // jogador não responde pelo inimigo assumido
    k.enviar({ t: 'timing', resposta: { seq: 1, combatente: 'lobo-0', defesa: [{ tipo: 'aparar', q: 'perfeito' }] } });
    expect((await k.receber('erro')).msg).toMatch(/não controla/);
    m.enviar({ t: 'timing', resposta: { seq: 1, combatente: 'lobo-0', defesa: [{ tipo: 'aparar', q: 'perfeito' }] } });
    const ev = await k.receber('eventos');
    expect(ev.eventos).toContainEqual(expect.objectContaining({ t: 'dano', alvo: 'lobo-0', v: 0 }));
    expect(ev.estado.daVez).toBe('lobo-0');

    // a IA não age pelo lobo: espera o mestre
    await k.naoRecebe('telegrafo', 150);
    k.enviar({ t: 'comando', comando: { ator: 'lobo-0', tipo: 'atacar', alvos: ['shinkai'] } });
    expect((await k.receber('erro')).msg).toMatch(/não controla/);
    m.enviar({ t: 'comando', comando: { ator: 'lobo-0', tipo: 'atacar', alvos: ['shinkai'] } });
    expect((await k.receber('telegrafo')).tel).toMatchObject({ seq: 2, esperaDe: ['lobo-0', 'shinkai'] });
    await k.receber('eventos', (x) => x.seq === 2);

    // soltar devolve à IA
    m.enviar({ t: 'mestre.assumir', combatente: 'lobo-0', assumir: false });
    expect((await k.receber('batalha')).estado?.combatentes.find((c) => c.id === 'lobo-0')?.controle).toBe('ia');
  });

  it('mestre força e encerra uma batalha (sem XP)', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    m.enviar({ t: 'mestre.batalha', inimigos: ['dragao'] });
    expect((await m.receber('erro')).msg).toMatch(/bestiário: dragao/);
    m.enviar({ t: 'mestre.batalha', inimigos: ['lobo', 'lobo'] });
    const b = await k.receber('batalha');
    expect(b.estado?.combatentes.map((c) => c.id)).toEqual(['shinkai', 'lobo-0', 'lobo-1']);
    // o mestre pode comandar a ficha de um jogador
    m.enviar(ATACAR);
    await k.receber('telegrafo');
    m.enviar({ t: 'mestre.encerrar' });
    expect((await k.receber('batalha', (x) => x.estado === null)).estado).toBeNull();
    expect((await k.receber('fichas')).fichas.find((f) => f.id === 'shinkai')?.xp).toBe(50);
    const s = await k.receber('sessao', (x) => x.sessao.batalha === null && x.sessao.jogadores.some((j) => j.papel === 'mestre'));
    expect(s.sessao.inimigos[0].derrotado).toBeUndefined();
  });

  it('reconexão no meio da batalha reassume a ficha e recebe o telegrafo pendente', async () => {
    await subir({ prazoBaseMs: 2000 });
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await abrirBatalha(k);
    k.enviar(ATACAR);
    await k.receber('telegrafo');
    await k.fechar();
    const fora = await f.receber('sessao', (m) => m.sessao.jogadores.some((j) => j.login === 'kurashi' && !j.online));
    expect(fora.sessao.batalha).not.toBeNull();

    const k2 = await cliente();
    const bv = await k2.entrar('kurashi');
    expect(bv.ficha).toBe('shinkai');
    expect(bv.sessao.batalha?.daVez).toBe('shinkai');
    expect(bv.sessao.fila.length).toBeGreaterThan(0);
    const tel = (await k2.receber('telegrafo')).tel;
    expect(tel.seq).toBe(1);
    expect(tel.prazoMs).toBeGreaterThan(0);
    expect(tel.prazoMs).toBeLessThanOrEqual(2000);
    k2.enviar({ t: 'timing', resposta: { seq: 1, combatente: 'shinkai', ataque: ['bom'] } });
    const ev = await k2.receber('eventos');
    expect(ev.estado.combatentes.find((c) => c.id === 'lobo-0')?.hp).toBe(10);
  });
});

describe('grafo e mestre', () => {
  it('aprender desconta XP; só o dono ou o mestre; o motor decide', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    k.enviar({ t: 'aprender', ficha: 'shinkai', no: 'indra-faisca' });
    const f1 = (await m.receber('fichas')).fichas.find((f) => f.id === 'shinkai');
    expect(f1).toMatchObject({ xp: 35, xpGasto: 15, nos: ['indra-faisca'] });
    await k.receber('fichas');
    k.enviar({ t: 'aprender', ficha: 'mikhail', no: 'indra-faisca' });
    expect((await k.receber('erro')).msg).toMatch(/não é sua ficha/);
    k.enviar({ t: 'aprender', ficha: 'shinkai', no: 'no-proibido' });
    expect((await k.receber('erro')).msg).toMatch(/vínculo trancado/);
    k.enviar({ t: 'aprender', ficha: 'shinkai', no: 'no-caro' });
    expect((await k.receber('erro')).msg).toMatch(/XP insuficiente/);
    m.enviar({ t: 'aprender', ficha: 'mikhail', no: 'fuhaku-corte' });
    expect((await k.receber('fichas')).fichas.find((f) => f.id === 'mikhail')?.nos).toEqual(['fuhaku-corte']);
  });

  it('mestre.liberar tranca/destranca uma linha e libera o aprendizado do nó trancado', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    // nó trancado por requerLiberacao: recusado antes de liberar
    k.enviar({ t: 'aprender', ficha: 'shinkai', no: 'no-trancado' });
    expect((await k.receber('erro')).msg).toMatch(/liberação do mestre/);
    // mestre libera o elemento indra → ficha.liberados propagado por 'fichas'
    m.enviar({ t: 'mestre.liberar', ficha: 'shinkai', elemento: 'indra', liberar: true });
    expect((await k.receber('fichas')).fichas.find((f) => f.id === 'shinkai')?.liberados).toEqual(['indra']);
    await m.receber('fichas');
    k.enviar({ t: 'aprender', ficha: 'shinkai', no: 'no-trancado' });
    expect((await k.receber('fichas')).fichas.find((f) => f.id === 'shinkai')?.nos).toContain('no-trancado');
    await m.receber('fichas');
    // trancar de volta remove a liberação (o nó aprendido fica)
    m.enviar({ t: 'mestre.liberar', ficha: 'shinkai', elemento: 'indra', liberar: false });
    expect((await k.receber('fichas')).fichas.find((f) => f.id === 'shinkai')?.liberados).toEqual([]);
    // validações: elemento inexistente, liberar sem ficha e jogador comum não usa mestre.*
    m.enviar({ t: 'mestre.liberar', ficha: 'shinkai', elemento: 'zeus' as never, liberar: true });
    expect((await m.receber('erro')).msg).toMatch(/vínculo/);
    m.enviar({ t: 'mestre.liberar', ficha: 'ninguem', elemento: 'indra', liberar: true });
    expect((await m.receber('erro')).msg).toMatch(/ficha inexistente/);
    k.enviar({ t: 'mestre.liberar', ficha: 'shinkai', elemento: 'indra', liberar: true });
    expect((await k.receber('erro')).msg).toMatch(/mestre/);
  });

  it('mestre.xp, mestre.despertar e mestre.zona', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    m.enviar({ t: 'mestre.xp', ficha: 'thomas', v: 30 });
    expect((await k.receber('fichas')).fichas.find((f) => f.id === 'thomas')?.xp).toBe(80);
    m.enviar({ t: 'mestre.despertar', ficha: 'thomas', vinculo: 'hiruko' });
    expect((await k.receber('fichas')).fichas.find((f) => f.id === 'thomas')?.despertares).toEqual(['hiruko']);
    m.enviar({ t: 'mestre.despertar', ficha: 'thomas', vinculo: 'zeus' as never });
    expect((await m.receber('erro')).msg).toMatch(/vínculo/);
    m.enviar({ t: 'mestre.zona', zona: 'lugar-nenhum' });
    expect((await m.receber('erro')).msg).toMatch(/zona desconhecida/);
    m.enviar({ t: 'mestre.zona', zona: 'gerar:masmorra:7' });
    expect((await k.receber('sessao', (s) => s.sessao.zona.id === 'masmorra-7')).sessao.posicoes.length).toBe(3);
  });
});

describe('recuperação', () => {
  it('vitória levanta herói caído com 25% do HP; quem ficou de pé mantém o que tinha', async () => {
    await subir({}, () => fichasTeste().map((f) => (f.id === 'shinkai' ? { ...f, hp: 10 } : f)));
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await k.receber('sessao'); // entrada de flex
    k.enviar({ t: 'mover', x: 6, z: 2.5, dir: 0, andando: true });
    await k.receber('pos');
    k.enviar({ t: 'encontro', inimigo: 'lobo-mapa', vantagem: true });
    const b = await k.receber('batalha');
    expect(b.estado?.combatentes.map((c) => c.id)).toEqual(['shinkai', 'mikhail', 'lobo-0']);

    // shinkai (10 HP) defende; mikhail derruba shinkai com um golpe
    k.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'defender' } });
    await k.receber('eventos', (m) => m.seq === 1);
    f.enviar({ t: 'comando', comando: { ator: 'mikhail', tipo: 'atacar', alvos: ['shinkai'] } });
    await f.receber('telegrafo', (m) => m.tel.seq === 2);
    const ev2 = await f.receber('eventos', (m) => m.seq === 2); // prazo vence sem respostas
    expect(ev2.eventos).toContainEqual(expect.objectContaining({ t: 'queda', id: 'shinkai' }));
    // lobo bate em mikhail (−10)
    await f.receber('telegrafo', (m) => m.tel.seq === 3);
    await f.receber('eventos', (m) => m.seq === 3);
    // mikhail acaba com o lobo em dois perfeitos (15+15 > 20)
    f.enviar({ t: 'comando', comando: { ator: 'mikhail', tipo: 'atacar', alvos: ['lobo-0'] } });
    await f.receber('telegrafo', (m) => m.tel.seq === 4);
    f.enviar({ t: 'timing', resposta: { seq: 4, combatente: 'mikhail', ataque: ['perfeito'] } });
    await f.receber('eventos', (m) => m.seq === 4);
    await f.receber('telegrafo', (m) => m.tel.seq === 5); // lobo revida (−10)
    await f.receber('eventos', (m) => m.seq === 5);
    f.enviar({ t: 'comando', comando: { ator: 'mikhail', tipo: 'atacar', alvos: ['lobo-0'] } });
    await f.receber('telegrafo', (m) => m.tel.seq === 6);
    f.enviar({ t: 'timing', resposta: { seq: 6, combatente: 'mikhail', ataque: ['perfeito'] } });
    const ev6 = await f.receber('eventos', (m) => m.seq === 6);
    expect(ev6.eventos.at(-1)).toEqual({ t: 'fim', resultado: 'vitoria', xp: 20 });
    await f.receber('batalha', (x) => x.estado === null);
    const fichas = (await f.receber('fichas')).fichas;
    expect(fichas.find((x) => x.id === 'shinkai')).toMatchObject({ hp: 25, xp: 70 }); // caído: 25% do máximo
    expect(fichas.find((x) => x.id === 'mikhail')).toMatchObject({ hp: 80, xp: 70 }); // de pé: o que sobrou
  });

  it('derrota devolve o grupo à entrada com metade do HP e da Aura (Sanidade como ficou)', async () => {
    await subir({}, () => fichasTeste().map((f) => (f.id === 'shinkai' || f.id === 'mikhail' ? { ...f, hp: 10 } : f)));
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await k.receber('sessao');
    k.enviar({ t: 'mover', x: 6, z: 2.5, dir: 0, andando: true });
    await k.receber('pos');
    k.enviar({ t: 'encontro', inimigo: 'lobo-mapa', vantagem: true });
    await k.receber('batalha');
    // os dois só defendem; o lobo derruba shinkai e depois mikhail
    k.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'defender' } });
    await k.receber('eventos', (m) => m.seq === 1);
    f.enviar({ t: 'comando', comando: { ator: 'mikhail', tipo: 'defender' } });
    await f.receber('eventos', (m) => m.seq === 2);
    const ev3 = await f.receber('eventos', (m) => m.seq === 3); // lobo derruba shinkai
    expect(ev3.eventos).toContainEqual(expect.objectContaining({ t: 'queda', id: 'shinkai' }));
    f.enviar({ t: 'comando', comando: { ator: 'mikhail', tipo: 'defender' } });
    await f.receber('eventos', (m) => m.seq === 4);
    const fim = await f.receber('eventos', (m) => m.eventos.some((e) => e.t === 'fim'), 6000); // lobo derruba mikhail
    expect(fim.eventos.at(-1)).toEqual({ t: 'fim', resultado: 'derrota', xp: 0 });
    await f.receber('batalha', (x) => x.estado === null);
    const fichas = (await f.receber('fichas')).fichas;
    expect(fichas.find((x) => x.id === 'shinkai')).toMatchObject({ hp: 50, aura: 10, san: 20, xp: 50 });
    expect(fichas.find((x) => x.id === 'mikhail')).toMatchObject({ hp: 50, aura: 10, san: 20, xp: 50 });
    const s = await f.receber('sessao', (x) => x.sessao.batalha === null);
    // de volta à entrada da zona e o lobo do mapa continua de pé
    expect(s.sessao.posicoes.find((p) => p.id === 'shinkai')).toMatchObject({ x: 2, z: 2 });
    expect(s.sessao.inimigos[0].derrotado).toBeUndefined();
  });

  it('fogueira descansa o grupo inteiro', async () => {
    await subir({}, () => fichasTeste().map((f) => (f.id === 'shinkai' ? { ...f, hp: 30, aura: 5, san: 3 } : f)));
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await k.receber('sessao');
    k.enviar({ t: 'interagir', objeto: 'fogueira' });
    const d = await k.receber('dialogo');
    expect(d.objeto).toBe('fogueira');
    expect(d.texto.length).toBeGreaterThan(10);
    for (const c of [k, f]) {
      const fichas = (await c.receber('fichas')).fichas;
      for (const x of fichas) expect(x).toMatchObject({ hp: 100, aura: 20, san: 20 });
    }
  });

  it('mestre.descansar cura todas as fichas', async () => {
    await subir({}, () => fichasTeste().map((f) => (f.id === 'shinkai' ? { ...f, hp: 30, aura: 5, san: 3 } : f)));
    const k = await jogador('kurashi');
    const m = await mestre();
    await k.receber('sessao'); // entrada do mestre
    k.enviar({ t: 'mestre.descansar' });
    expect((await k.receber('erro')).msg).toMatch(/só o mestre/);
    m.enviar({ t: 'mestre.descansar' });
    const fichas = (await m.receber('fichas')).fichas;
    for (const x of fichas) expect(x).toMatchObject({ hp: 100, aura: 20, san: 20 });
  });
});

describe('batalha órfã', () => {
  it('todos os donos de herói fora por orfaMs → termina em fuga sem XP', async () => {
    await subir({ orfaMs: 80 });
    const m = await mestre();
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await abrirBatalha(k);
    await m.receber('batalha', (x) => x.estado !== null);
    // um controlador ainda dentro: a batalha segue
    await f.fechar();
    await m.naoRecebe('batalha', 200);
    // o último saiu: a batalha vira fuga
    await k.fechar();
    expect((await m.receber('batalha', (x) => x.estado === null, 2000)).estado).toBeNull();
    const fichas = (await m.receber('fichas')).fichas;
    expect(fichas.find((x) => x.id === 'shinkai')?.xp).toBe(50);
    expect(fichas.find((x) => x.id === 'mikhail')?.xp).toBe(50);
    // mesa liberada para outra batalha
    m.enviar({ t: 'mestre.batalha', inimigos: ['lobo'] });
    expect((await m.receber('batalha', (x) => x.estado !== null, 2000)).estado).not.toBeNull();
  });

  it('reconexão dentro do prazo cancela a fuga e a batalha continua', async () => {
    await subir({ orfaMs: 400, prazoBaseMs: 2000 });
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    await abrirBatalha(k);
    k.enviar(ATACAR);
    await k.receber('telegrafo');
    await k.fechar();
    await f.fechar();
    const k2 = await cliente();
    const bv = await k2.entrar('kurashi');
    expect(bv.sessao.batalha).not.toBeNull();
    await k2.receber('telegrafo'); // pendente reenviado
    await k2.naoRecebe('batalha', 700); // passou o orfaMs e a batalha segue viva
  });
});

describe('persistência', () => {
  it('grava em v2/sessao.json e recarrega fichas, zona, posições e derrotados', async () => {
    await subir();
    const k = await jogador('kurashi');
    k.enviar({ t: 'aprender', ficha: 'shinkai', no: 'indra-faisca' });
    await k.receber('fichas');
    // vence o lobo do mapa
    await abrirBatalha(k);
    for (const seq of [1, 3]) {
      k.enviar(ATACAR);
      await k.receber('telegrafo', (m) => m.tel.seq === seq);
      k.enviar({ t: 'timing', resposta: { seq, combatente: 'shinkai', ataque: ['bom'] } });
      await k.receber('eventos', (m) => m.seq === seq);
      if (seq === 1) await k.receber('eventos', (m) => m.seq === 2); // vez do lobo
    }
    await k.receber('batalha', (m) => m.estado === null);
    k.enviar({ t: 'mover', x: 7, z: 3.5, dir: 2, andando: false });
    await k.receber('pos', (m) => m.posicoes.some((p) => p.id === 'shinkai' && p.x === 7));
    await k.fechar();
    await mesa.fechar();

    const arquivo = join(dir, 'v2', 'sessao.json');
    expect(mesa.arquivoSessao).toBe(arquivo);
    expect(existsSync(arquivo)).toBe(true);
    expect(existsSync(`${arquivo}.tmp`)).toBe(false);
    const gravado = JSON.parse(readFileSync(arquivo, 'utf8')) as { zona: string; derrotados: Record<string, string[]> };
    expect(gravado.zona).toBe('vila');
    expect(gravado.derrotados).toEqual({ vila: ['lobo-mapa'] });

    await subir();
    const k2 = await cliente();
    const bv = await k2.entrar('kurashi');
    expect(bv.sessao.fichas.find((f) => f.id === 'shinkai')).toMatchObject({ xp: 55, xpGasto: 15, nos: ['indra-faisca'], hp: 90 });
    expect(bv.sessao.posicoes.find((p) => p.id === 'shinkai')).toMatchObject({ x: 7, z: 3.5 });
    expect(bv.sessao.inimigos[0]).toMatchObject({ id: 'lobo-mapa', derrotado: true });
  });

  it('zona trocada sobrevive ao reinício; sessão corrompida é posta de lado', async () => {
    await subir();
    const m = await mestre();
    m.enviar({ t: 'mestre.zona', zona: 'gerar:masmorra:7' });
    await m.receber('sessao', (s) => s.sessao.zona.id === 'masmorra-7');
    await m.fechar();
    await mesa.fechar();
    await subir();
    const k = await cliente();
    expect((await k.entrar('kurashi')).sessao.zona.id).toBe('masmorra-7');
    await k.fechar();
    await mesa.fechar();

    const { writeFileSync, readdirSync } = await import('node:fs');
    writeFileSync(join(dir, 'v2', 'sessao.json'), '{quebrado', 'utf8');
    await subir();
    const k2 = await cliente();
    expect((await k2.entrar('kurashi')).sessao.zona.id).toBe('vila');
    expect(readdirSync(join(dir, 'v2')).some((n) => n.includes('corrompida'))).toBe(true);
  });
});
