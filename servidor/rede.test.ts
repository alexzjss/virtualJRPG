// Testes de rede da predição: eco comando→telegrafo, ping/pong, compressão HTTP.
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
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

async function subir(): Promise<Mesa> {
  mesa = await criarMesa({
    porta: 0, raiz: dir, dirDados: dir, motor: motorFalso, rng: () => 0.5, fichasIniciais: fichasTeste,
    zonaPorId: zonaTeste, chaveMestre: CHAVE, tempos: TEMPOS, quieto: true,
  });
  return mesa;
}
async function jogador(login: string): Promise<Cliente> {
  const c = await Cliente.abrir(mesa.porta);
  clientes.push(c);
  await c.entrar(login);
  return c;
}
async function abrirBatalha(k: Cliente): Promise<void> {
  k.enviar({ t: 'mover', x: 6, z: 2.5, dir: 0, andando: true });
  await k.receber('pos');
  k.enviar({ t: 'encontro', inimigo: 'lobo-mapa', vantagem: true });
  const b = await k.receber('batalha');
  expect(b.estado?.daVez).toBe('shinkai');
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vj-rede-'));
  clientes = [];
});
afterEach(async () => {
  await Promise.all(clientes.map((c) => c.fechar()));
  await mesa?.fechar();
  rmSync(dir, { recursive: true, force: true });
});

describe('rede: eco, ping e compressão', () => {
  it('telegrafo volta com o eco do comando', async () => {
    await subir();
    const k = await jogador('kurashi');
    await abrirBatalha(k);
    const cmd: MsgCliente = { t: 'comando', comando: { ator: 'shinkai', tipo: 'atacar', alvos: ['lobo-0'] }, eco: 'eco-42' };
    k.enviar(cmd);
    const tel = await k.receber('telegrafo');
    expect(tel.eco).toBe('eco-42');
    expect(tel.tel.comando.ator).toBe('shinkai');
    k.enviar({ t: 'timing', resposta: { seq: tel.tel.seq, combatente: 'shinkai', ataque: ['bom'] } });
    const ev = await k.receber('eventos');
    expect(ev.seq).toBe(tel.tel.seq);
  });

  it('comando sem eco: telegrafo sem eco (compatível com clientes antigos)', async () => {
    await subir();
    const k = await jogador('kurashi');
    await abrirBatalha(k);
    k.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'passar' } });
    const tel = await k.receber('telegrafo');
    expect(tel.eco).toBeUndefined();
  });

  it('comando recusado responde erro (a antecipação do cliente recua)', async () => {
    await subir();
    const k = await jogador('kurashi');
    await abrirBatalha(k);
    k.enviar({ t: 'comando', comando: { ator: 'shinkai', tipo: 'tecnica', no: 'tec-invalida', alvos: ['lobo-0'] }, eco: 'eco-x' });
    const e = await k.receber('erro');
    expect(e.msg).toContain('tec-invalida');
    expect(e.eco).toBe('eco-x'); // o eco na recusa destrava a antecipação no cliente
    await k.naoRecebe('telegrafo', 120);
  });

  it('ping recebe pong com o c do cliente e o s do servidor', async () => {
    await subir();
    const k = await jogador('kurashi');
    k.enviar({ t: 'ping', c: 123.5 });
    const p = await k.receber('pong');
    expect(p.c).toBe(123.5);
    expect(p.s).toBeGreaterThan(0);
  });

  it('HTTP: texto grande sai em br/gzip, revalida por ETag e binário não comprime', async () => {
    await subir();
    const dist = join(dir, 'dist');
    mkdirSync(join(dist, 'assets'), { recursive: true });
    const grande = 'const x = "'.concat('ab'.repeat(4000)).concat('";\nconsole.log(x);');
    writeFileSync(join(dist, 'assets', 'app-abc123.js'), grande);
    writeFileSync(join(dist, 'img.png'), Buffer.from([137, 80, 78, 71, 1, 2, 3]));

    const get = async (path: string, headers: Record<string, string> = {}) => {
      const r = await fetch(`http://127.0.0.1:${mesa.porta}${path}`, { headers });
      return { r, corpo: Buffer.from(await r.arrayBuffer()) };
    };

    // o fetch do Node descomprime sozinho: o corpo já vem decodificado; o cabeçalho prova a compressão no fio
    const br = await get('/assets/app-abc123.js', { 'accept-encoding': 'gzip, br' });
    expect(br.r.headers.get('content-encoding')).toBe('br');
    expect(br.corpo.toString()).toBe(grande);
    expect(br.r.headers.get('cache-control')).toContain('immutable');

    const gz = await get('/assets/app-abc123.js', { 'accept-encoding': 'gzip' });
    expect(gz.r.headers.get('content-encoding')).toBe('gzip');
    expect(gz.corpo.toString()).toBe(grande);

    // sem aceitar compressão (fetch pede br/gzip por padrão: 'identity' desliga)
    const sem = await get('/assets/app-abc123.js', { 'accept-encoding': 'identity' });
    expect(sem.r.headers.get('content-encoding')).toBeNull();
    expect(sem.corpo.toString()).toBe(grande);

    const etag = sem.r.headers.get('etag');
    expect(etag).toBeTruthy();
    const r304 = await get('/assets/app-abc123.js', { 'if-none-match': etag! });
    expect(r304.r.status).toBe(304);

    const png = await get('/img.png', { 'accept-encoding': 'br, gzip' });
    expect(png.r.headers.get('content-encoding')).toBeNull();
    expect(png.r.headers.get('content-length')).toBe('7');
  });
});
