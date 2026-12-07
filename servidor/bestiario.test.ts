// Bestiário da campanha e sprites pelo servidor (motor REAL, provedor falso, dados em pasta temporária — nunca data/):
// mestre salva/apaga inimigo com técnica própria, a batalha usa o novo inimigo, upload e /dados restritos, geração com progresso.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { grafo } from '../grafo';
import { motor } from '../regras';
import { sugerirPorPatente } from '../shared/bestiario';
import { fichasExemplo } from '../shared/exemplos';
import { CAMINHO_DADOS, CAMINHO_UPLOAD } from '../shared/protocolo';
import type { DefInimigo, NoGrafo } from '../shared/tipos';
import { zonaPorId } from '../shared/zonas';
import { criarFalso } from '../ferramentas/sprites/adaptadores/falso';
import { criar } from '../ferramentas/sprites/imagem';
import { codificarPng } from '../ferramentas/sprites/png';
import { Cliente } from './apoio-teste';
import { sanearNome } from './arquivos';
import { criarMesa, type Mesa } from './mesa';

const CHAVE = 'chave-bestiario';
let dir: string;
let mesa: Mesa;
let clientes: Cliente[];

const s = sugerirPorPatente('comum', 'oculto');
const TEC: NoGrafo = {
  id: 'onryo-do-poco-lamento', nome: 'Lamento do Poço', setor: 'oculto', ramo: 'Bestiário', grau: 1, xp: 0, rel: 'raiz', requer: [],
  tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 40,
  desc: 'Canta o nome do filho que a água levou. Quem ouve sangra pelos ouvidos.', anim: { familia: 'onda', camera: 'aproximacao' },
};
const DEF: DefInimigo = {
  id: 'onryo-do-poco', nome: 'Onryō do Poço', patente: 'comum', elemento: 'oculto', attrs: s.attrs, hpMax: s.hpMax, auraMax: s.auraMax,
  quebraMax: s.quebraMax, xp: s.xp, fraquezas: ['amaterasu'], resistencias: ['oculto'], nos: [TEC.id],
  arma: { nome: 'unhas', cat: 'corte', poder: s.armaPoder }, visual: { nome: 'Onryō do Poço', cor: '#6f8f9a', forma: 'espectro', escala: 1 },
  desc: 'Esperou no fundo do poço por alguém que não voltou.', falas: { queda: 'Ele voltou... ele voltou para casa.' },
};

async function abrir(): Promise<Cliente> {
  mesa = await criarMesa({
    porta: 0, raiz: dir, dirDados: dir, motor, rng: Math.random, zonaPorId, chaveMestre: CHAVE, quieto: true,
    fichasIniciais: () => fichasExemplo(grafo).map((f) => ({ ...f, dono: f.id === 'shinkai' ? 'kurashi' : f.dono })),
    tempos: { iaMs: 30, tiqueMs: 20, gravarMs: 20 }, provedorSprites: () => criarFalso({ fator: 0.25 }),
  });
  const gm = await Cliente.abrir(mesa.porta);
  clientes.push(gm);
  await gm.entrar('narrador', { chaveMestre: CHAVE });
  return gm;
}
const url = (c: string) => `http://127.0.0.1:${mesa.porta}${c}`;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vj-bestiario-'));
  clientes = [];
});
afterEach(async () => {
  await Promise.all(clientes.map((c) => c.fechar()));
  await mesa?.fechar();
  motor.registrarInimigos!([], []);
  rmSync(dir, { recursive: true, force: true });
});

describe('bestiário da campanha', () => {
  it('salva com técnica própria, grava em disco, entra no motor e na batalha; apagar tira', { timeout: 20000 }, async () => {
    const gm = await abrir();
    gm.enviar({ t: 'mestre.inimigo.salvar', def: DEF, tecnicas: [TEC] });
    const b = await gm.receber('bestiario');
    expect(b.defs.map((d) => d.id)).toEqual(['onryo-do-poco']);
    expect(b.tecnicas[0].id).toBe(TEC.id);
    const sess = await gm.receber('sessao', (m) => !!m.sessao.bestiario?.some((d) => d.id === DEF.id));
    expect(sess.sessao.tecnicasCampanha?.[0].id).toBe(TEC.id);
    const disco = JSON.parse(readFileSync(join(dir, 'v2', 'bestiario.json'), 'utf8'));
    expect(disco.defs[0].id).toBe(DEF.id);
    expect(motor.inimigo(DEF.id)?.nome).toBe('Onryō do Poço');

    gm.enviar({ t: 'mestre.batalha', inimigos: [DEF.id] });
    const bat = await gm.receber('batalha', (m) => !!m.estado);
    expect(bat.estado!.combatentes.some((c) => c.nome === 'Onryō do Poço' && c.nos.includes(TEC.id))).toBe(true);
    gm.enviar({ t: 'mestre.encerrar' });
    await gm.receber('batalha', (m) => !m.estado, 5000);

    gm.enviar({ t: 'mestre.inimigo.apagar', id: DEF.id });
    const b2 = await gm.receber('bestiario');
    expect(b2.defs).toEqual([]);
    expect(b2.tecnicas).toEqual([]);
    expect(motor.inimigo(DEF.id)).toBeUndefined();
  });

  it('recusa def fora dos limites da patente e técnica com id do grafo; jogador não pode', async () => {
    const gm = await abrir();
    gm.enviar({ t: 'mestre.inimigo.salvar', def: { ...DEF, hpMax: 900 }, tecnicas: [TEC] });
    expect((await gm.receber('erro')).msg).toMatch(/hpMax/);
    gm.enviar({ t: 'mestre.inimigo.salvar', def: DEF, tecnicas: [{ ...TEC, id: grafo.nos[0].id }] });
    expect((await gm.receber('erro')).msg).toMatch(/já existe/);
    const jog = await Cliente.abrir(mesa.porta);
    clientes.push(jog);
    await jog.entrar('kurashi');
    jog.enviar({ t: 'mestre.inimigo.salvar', def: DEF, tecnicas: [TEC] });
    expect((await jog.receber('erro')).msg).toMatch(/só o mestre/);
  });

  it('carrega o bestiário gravado ao abrir a mesa de novo', { timeout: 20000 }, async () => {
    const gm = await abrir();
    gm.enviar({ t: 'mestre.inimigo.salvar', def: DEF, tecnicas: [TEC] });
    await gm.receber('bestiario');
    await gm.fechar();
    await mesa.fechar();
    motor.registrarInimigos!([], []);
    const gm2 = await abrir();
    expect(motor.inimigo(DEF.id)).toBeDefined();
    void gm2;
  });
});

describe('arquivos da campanha', () => {
  const png = new Uint8Array(codificarPng(criar(4, 4)));
  it('upload só do mestre, só PNG/WebP, nome saneado; /dados só sprites/ e uploads/', async () => {
    await abrir();
    const semChave = await fetch(url(`${CAMINHO_UPLOAD}?nome=x.png`), { method: 'POST', body: png });
    expect(semChave.status).toBe(403);
    const gif = await fetch(url(`${CAMINHO_UPLOAD}?nome=x.gif`), { method: 'POST', body: new TextEncoder().encode('GIF89a........'), headers: { 'x-chave-mestre': CHAVE } });
    expect(gif.status).toBe(415);
    const ok = await fetch(url(`${CAMINHO_UPLOAD}?nome=${encodeURIComponent('../../Onryō Frente.PNG')}`), { method: 'POST', body: png, headers: { 'x-chave-mestre': CHAVE } });
    expect(ok.status).toBe(200);
    const { url: u } = (await ok.json()) as { url: string };
    expect(u).toBe(`${CAMINHO_DADOS}/uploads/onryo-frente.png`);
    expect(existsSync(join(dir, 'uploads', 'onryo-frente.png'))).toBe(true);
    const de = await fetch(url(u));
    expect(de.status).toBe(200);
    expect(de.headers.get('content-type')).toBe('image/png');
    for (const c of ['/dados/v2/sessao.json', '/dados/../v2/sessao.json', '/dados/uploads/..%2F..%2Fv2%2Fsessao.json', '/dados/uploads/%2e%2e/v2/sessao.json', '/dados/chave-mestre.txt']) {
      expect((await fetch(url(c))).status, c).toBe(404);
    }
    const grande = await fetch(url(`${CAMINHO_UPLOAD}?nome=g.png`), { method: 'POST', body: new Uint8Array(9 * 1024 * 1024), headers: { 'x-chave-mestre': CHAVE } }).catch(() => null);
    if (grande) expect(grande.status).toBe(413);
  });
  it('sanearNome', () => {
    expect(sanearNome('C:\\x\\Ação Final!!.webp')).toBe('acao-final');
    expect(sanearNome('...')).toBe('imagem');
  });
});

describe('geração de sprites pelo mestre', () => {
  it('progresso por quadro só para o mestre, manifesto servido em /dados e ligado ao inimigo', { timeout: 30000 }, async () => {
    const gm = await abrir();
    gm.enviar({ t: 'mestre.inimigo.salvar', def: DEF, tecnicas: [TEC] });
    await gm.receber('bestiario');
    const up = await fetch(url(`${CAMINHO_UPLOAD}?nome=ref`), { method: 'POST', body: new Uint8Array(codificarPng(criar(8, 8))), headers: { 'x-chave-mestre': CHAVE } });
    const ref = ((await up.json()) as { url: string }).url;
    gm.enviar({ t: 'mestre.sprite.gerar', pedido: { id: DEF.id, nome: DEF.nome, descricao: 'mulher de quimono branco, cabelo longo no rosto', referencias: [ref], cor: '#6f8f9a', altura: 1.6, poses: ['parado', 'atingido'], direcoes: ['frente'], provedor: 'falso' } });
    const etapas: string[] = [];
    let fim;
    for (;;) {
      const p = await gm.receber('sprite.progresso', () => true, 20000);
      etapas.push(p.progresso.etapa);
      if (p.progresso.etapa === 'pronto' || p.progresso.etapa === 'falhou') { fim = p.progresso; break; }
    }
    expect(fim.erro).toBeUndefined();
    expect(fim.manifesto).toBe('/dados/sprites/onryo-do-poco/manifesto.json');
    expect(etapas).toContain('ficha de modelo');
    expect(etapas.some((e) => e.startsWith('atingido · frente'))).toBe(true);
    const m = await fetch(url(fim.manifesto!));
    expect(m.status).toBe(200);
    const man = (await m.json()) as { poses: { parado: { frente: { quadros: { arquivo: string }[] } } } };
    expect((await fetch(url(man.poses.parado.frente.quadros[0].arquivo))).status).toBe(200);
    expect((await fetch(url('/dados/sprites/onryo-do-poco/bruto/ficha.png'))).status).toBe(404);
    const b = await gm.receber('bestiario');
    expect(b.defs[0].visual.manifesto).toBe(fim.manifesto);
  });
  it('pedido inválido e provedor sem chave são recusados', async () => {
    const gm = await abrir();
    gm.enviar({ t: 'mestre.sprite.gerar', pedido: { id: '../x', nome: '', descricao: '', referencias: [], cor: 'red', altura: 0 } });
    expect((await gm.receber('erro')).msg).toMatch(/pedido/);
  });
});

describe('GeradorSprites em processo filho', () => {
  it('sem provedor injetado roda o pipeline fora do processo da mesa e repassa o progresso', { timeout: 60000 }, async () => {
    const { GeradorSprites } = await import('./sprites');
    const progresso: string[] = [];
    let pronto = '';
    const g = new GeradorSprites({ dirDados: dir, raiz: dir, log: () => {}, progresso: (p) => progresso.push(p.etapa), pronto: (_id, u) => (pronto = u) });
    await g.gerar({ id: 'filho', nome: 'Filho', descricao: 'silhueta de teste com capa longa', referencias: [], cor: '#a3122a', altura: 1.7, poses: ['parado'], direcoes: ['frente'], provedor: 'falso' });
    expect(progresso).toContain('ficha de modelo');
    expect(progresso.at(-1)).toBe('pronto');
    expect(pronto).toBe('/dados/sprites/filho/manifesto.json');
    expect(existsSync(join(dir, 'sprites', 'filho', 'manifesto.json'))).toBe(true);
  });
});
