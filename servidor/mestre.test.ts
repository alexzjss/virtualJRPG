// Testes das mensagens do mestre (servidor/mestre.ts): vistas, controle de fichas, edição ao vivo,
// dado forçado, fila, cena, invocação e inimigos do mapa. VJ_DADOS aponta para um tmpdir por teste.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Cliente, fichasTeste, motorFalso, zonaTeste } from './apoio-teste';
import { criarMesa, type Mesa, type TemposMesa } from './mesa';

const CHAVE = 'chave-mestre';
const TEMPOS: Partial<TemposMesa> = {
  iaMs: 40, humanoMs: 5000, prazoBaseMs: 300, prazoGolpeMs: 0, prazoCutsceneMs: 0, prazoCutinMs: 0,
  cenaBaseMs: 40, cenaGolpeMs: 0, folgaMs: 20, fimMs: 20, tiqueMs: 20, gravarMs: 20, gracaMs: 50,
};

let dir: string;
let mesa: Mesa;
let clientes: Cliente[];

async function subir(): Promise<Mesa> {
  mesa = await criarMesa({
    porta: 0, raiz: dir, dirDados: dir, motor: motorFalso, rng: () => 0.5, fichasIniciais: fichasTeste,
    zonaPorId: zonaTeste, chaveMestre: CHAVE, tempos: TEMPOS, quieto: true,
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
  return c.entrar('narrador', { chaveMestre: CHAVE }).then(() => c);
}
async function abrirBatalha(k: Cliente): Promise<void> {
  k.enviar({ t: 'mover', x: 6, z: 2.5, dir: 0, andando: true });
  await k.receber('pos');
  k.enviar({ t: 'encontro', inimigo: 'lobo-mapa', vantagem: true });
  await k.receber('batalha');
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vj-mestre-'));
  clientes = [];
});
afterEach(async () => {
  await Promise.all(clientes.map((c) => c.fechar()));
  await mesa?.fechar();
  rmSync(dir, { recursive: true, force: true });
});

describe('vista', () => {
  it('a vista do jogador chega só ao mestre, com o login de origem', async () => {
    await subir();
    const k = await jogador('kurashi');
    const f = await jogador('flex');
    const m = await mestre();
    k.enviar({ t: 'vista', vista: { tela: 'mundo', camera: { pos: [1, 2, 3], alvo: [4, 1, 5], fov: 30 } } });
    const v = await m.receber('vista');
    expect(v.login).toBe('kurashi');
    expect(v.vista.tela).toBe('mundo');
    await f.naoRecebe('vista', 80);
    await k.naoRecebe('vista', 80);
    // vista inválida vira erro só para quem mandou
    k.enviar({ t: 'vista', vista: { tela: 'narnia' as never } });
    expect((await k.receber('erro')).msg).toMatch(/vista\.tela/);
    // mestre novo recebe a última vista guardada
    const m2 = await cliente();
    const bv = await m2.entrar('segundo', { chaveMestre: CHAVE });
    expect(bv.papel).toBe('mestre');
    expect((await m2.receber('vista')).login).toBe('kurashi');
  });
});

describe('controlar e mover', () => {
  it('o mestre toma a ficha, move-a e o dono fica de fora', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    await k.receber('sessao'); // entrada do mestre
    m.enviar({ t: 'mestre.controlar', ficha: 'shinkai', controlar: true });
    const s = await k.receber('sessao', (x) => (x.sessao.controladas ?? []).includes('shinkai'));
    expect(s.sessao.controladas).toContain('shinkai');
    // o dono tenta mover: ignorado
    k.enviar({ t: 'mover', x: 9, z: 9, dir: 0, andando: true });
    await k.naoRecebe('pos', 120);
    // o mestre move a ficha (sem limite de velocidade)
    m.enviar({ t: 'mestre.mover', ficha: 'shinkai', x: 4, z: 3, dir: 1, andando: false });
    const pos = await m.receber('pos', (p) => p.posicoes.some((q) => q.id === 'shinkai' && q.x === 4));
    expect(pos.posicoes.find((q) => q.id === 'shinkai')).toMatchObject({ x: 4, z: 3 });
    // sem controlar, mestre.mover é recusado
    m.enviar({ t: 'mestre.mover', ficha: 'mikhail', x: 4, z: 3, dir: 0, andando: false });
    expect((await m.receber('erro')).msg).toMatch(/não está sob seu controle/);
    // devolver: o dono volta a mover
    m.enviar({ t: 'mestre.controlar', ficha: 'shinkai', controlar: false });
    await k.receber('sessao', (x) => !(x.sessao.controladas ?? []).includes('shinkai'));
    k.enviar({ t: 'mover', x: 5, z: 3, dir: 0, andando: true });
    await k.receber('pos', (p) => p.posicoes.some((q) => q.id === 'shinkai' && q.x === 5));
  });
});

describe('edição ao vivo', () => {
  it('mestre.ficha edita recursos e retransmite fichas', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    m.enviar({ t: 'mestre.ficha', ficha: 'shinkai', campos: { hp: 7, san: 3, attrs: { FOR: 61, CON: 10, DES: 10, AGI: 10, INT: 10, SAB: 10, CAR: 10, SOR: 10 } } });
    const f = await k.receber('fichas');
    const shinkai = f.fichas.find((x) => x.id === 'shinkai')!;
    expect(shinkai.hp).toBe(7);
    expect(shinkai.san).toBe(3);
    expect(shinkai.attrs.FOR).toBe(61);
    m.enviar({ t: 'mestre.ficha', ficha: 'shinkai', campos: { hp: 'muito' as never } });
    expect((await m.receber('erro')).msg).toMatch(/mestre\.ficha\.hp/);
  });

  it('mestre.combatente, mestre.fila, mestre.invocar e mestre.dado agem na batalha', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    await abrirBatalha(k);
    await m.receber('batalha');
    // fora de batalha as edições falham — aqui há batalha, então editamos
    m.enviar({ t: 'mestre.combatente', combatente: 'lobo-0', campos: { hp: 5, escudo: 4 } });
    let b = await m.receber('batalha', (x) => x.estado?.combatentes.some((c) => c.id === 'lobo-0' && c.hp === 5) ?? false);
    expect(b.estado?.combatentes.find((c) => c.id === 'lobo-0')).toMatchObject({ hp: 5, escudo: 4 });
    // invocar um segundo lobo
    m.enviar({ t: 'mestre.invocar', inimigos: ['lobo'] });
    b = await m.receber('batalha', (x) => (x.estado?.combatentes.filter((c) => c.lado === 'inimigos').length ?? 0) === 2);
    const invocado = b.estado!.combatentes.find((c) => c.lado === 'inimigos' && c.id !== 'lobo-0')!;
    expect(invocado.hp).toBe(20);
    expect(b.eventos?.some((e) => e.t === 'entrou' && e.id === invocado.id)).toBe(true);
    // fila: todos os vivos, na ordem dada — o lobo passa a agir primeiro
    const vivos = b.estado!.combatentes.filter((c) => c.vivo).map((c) => c.id);
    const ordem = [invocado.id, ...vivos.filter((id) => id !== invocado.id)];
    m.enviar({ t: 'mestre.fila', ordem });
    b = await m.receber('batalha', (x) => x.estado?.daVez === invocado.id);
    expect(b.estado?.daVez).toBe(invocado.id);
    m.enviar({ t: 'mestre.fila', ordem: ['lobo-0'] });
    expect((await m.receber('erro')).msg).toMatch(/todos os combatentes vivos/);
    // dado forçado vale no próximo resolver: o lobo (IA) ataca shinkai; d100=1 → crítico
    m.enviar({ t: 'mestre.dado', d100: 1 });
    // espera a vez do invocado (IA) agir — o motorFalso não rola d100, então só conferimos que não deu erro
    await m.receber('eventos', () => true, 2500).catch(() => undefined);
    m.enviar({ t: 'mestre.dado', d100: 101 });
    expect((await m.receber('erro')).msg).toMatch(/1 a 100/);
    m.enviar({ t: 'mestre.combatente', combatente: 'ninguem', campos: { hp: 1 } });
    expect((await m.receber('erro')).msg).toMatch(/inexistente/);
  });

  it('com a ficha controlada, o mestre comanda e o dono não', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    await abrirBatalha(k);
    await m.receber('batalha');
    m.enviar({ t: 'mestre.controlar', ficha: 'shinkai', controlar: true });
    await m.receber('sessao');
    // dono tenta comandar: recusado
    k.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'atacar', alvos: ['lobo-0'] } });
    expect((await k.receber('erro')).msg).toMatch(/não controla/);
    // mestre comanda por ele
    m.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'atacar', alvos: ['lobo-0'] } });
    const tel = await m.receber('telegrafo');
    expect(tel.tel.comando.ator).toBe('shinkai');
    // timing do mestre por shinkai vale; o do dono é recusado
    k.enviar({ t: 'timing', resposta: { seq: tel.tel.seq, combatente: 'shinkai', ataque: ['perfeito'] } });
    expect((await k.receber('erro')).msg).toMatch(/não controla/);
    m.enviar({ t: 'timing', resposta: { seq: tel.tel.seq, combatente: 'shinkai', ataque: ['perfeito'] } });
    await m.receber('eventos');
  });
});

describe('cena e inimigos do mapa', () => {
  it('mestre.cena mescla campos, persiste e chega a todos', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    m.enviar({ t: 'mestre.cena', cena: { hora: 'noite', clima: 'chuva' } });
    const c1 = await k.receber('cena');
    expect(c1.cena).toMatchObject({ hora: 'noite', clima: 'chuva' });
    m.enviar({ t: 'mestre.cena', cena: { narracao: 'A chuva não perdoa.' } });
    const c2 = await k.receber('cena');
    expect(c2.cena).toMatchObject({ hora: 'noite', clima: 'chuva', narracao: 'A chuva não perdoa.' });
    // sessão carrega a cena
    const s = await k.receber('sessao', (x) => x.sessao.cena?.narracao === 'A chuva não perdoa.');
    expect(s.sessao.cena?.clima).toBe('chuva');
    m.enviar({ t: 'mestre.cena', cena: { clima: 'granizo' as never } });
    expect((await m.receber('erro')).msg).toMatch(/clima/);
  });

  it('mestre.inimigoMundo põe, move e remove inimigos', async () => {
    await subir();
    const k = await jogador('kurashi');
    const m = await mestre();
    m.enviar({ t: 'mestre.inimigoMundo', inimigo: { id: 'lobo-mapa', def: 'lobo', x: 3, z: 4 } });
    let s = await k.receber('sessao', (x) => x.sessao.inimigos.some((i) => i.id === 'lobo-mapa' && i.x === 3));
    expect(s.sessao.inimigos.find((i) => i.id === 'lobo-mapa')).toMatchObject({ x: 3, z: 4 });
    m.enviar({ t: 'mestre.inimigoMundo', inimigo: { id: 'lobo-novo', def: 'lobo', x: 5, z: 4 } });
    s = await k.receber('sessao', (x) => x.sessao.inimigos.some((i) => i.id === 'lobo-novo'));
    expect(s.sessao.inimigos).toHaveLength(2);
    m.enviar({ t: 'mestre.inimigoMundo', inimigo: { id: 'lobo-novo', remover: true } });
    s = await k.receber('sessao', (x) => !x.sessao.inimigos.some((i) => i.id === 'lobo-novo'));
    expect(s.sessao.inimigos).toHaveLength(1);
    m.enviar({ t: 'mestre.inimigoMundo', inimigo: { id: 'x', def: 'fantasma', x: 1, z: 1 } });
    expect((await m.receber('erro')).msg).toMatch(/bestiário/);
  });
});
