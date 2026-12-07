// Pipeline de sprites com o provedor falso: manifesto válido, pés alinhados, escala uniforme, retomada, regerar e atlas.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { validarManifesto } from '../../shared/sprites';
import type { PedidoSprite, ProgressoSprite } from '../../shared/tipos';
import { criarFalso } from './adaptadores/falso';
import { caixaAlfa } from './imagem';
import { gerarSprites, QUADRO } from './pipeline';
import { codificarPng, decodificarPng } from './png';

const dir = mkdtempSync(join(tmpdir(), 'vj-sprites-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const LADO = 192;
const pedido: PedidoSprite = {
  id: 'teste-onryo', nome: 'Onryō de Teste', descricao: 'mulher de quimono branco encharcado, cabelo longo', referencias: [],
  cor: '#6f8f9a', altura: 1.6, poses: ['parado', 'ataque', 'caido'], direcoes: ['frente', 'perfil'], provedor: 'falso',
};

describe('png', () => {
  it('codifica e decodifica sem perda', () => {
    const img = { l: 3, a: 2, px: new Uint8ClampedArray([1, 2, 3, 4, 50, 60, 70, 80, 255, 0, 9, 255, 0, 0, 0, 0, 9, 8, 7, 6, 200, 100, 50, 25]) };
    expect(decodificarPng(codificarPng(img)).px).toEqual(img.px);
  });
  it('lê os PNGs do usuário (RGBA 8 bits)', () => {
    const arq = 'public/enemies/satan-renascido-frente.png';
    if (!existsSync(arq)) return;
    const img = decodificarPng(readFileSync(arq));
    expect(img.l).toBeGreaterThan(100);
    expect(caixaAlfa(img)).not.toBeNull();
  });
});

describe('gerarSprites (falso)', { timeout: 30_000 }, () => {
  const saida = join(dir, 'onryo');
  const progresso: ProgressoSprite[] = [];
  it('gera ficha, quadros e retrato; manifesto válido com pés na mesma linha e escala uniforme', async () => {
    const r = await gerarSprites(pedido, { saida, urlBase: '/dados/sprites/teste-onryo', provedor: criarFalso({ fator: 0.2 }), lado: LADO, aoProgresso: (p) => progresso.push(p), paralelo: 2 });
    expect(validarManifesto(r.manifesto)).toEqual([]);
    expect(r.relatorio.erros).toEqual([]);
    expect(r.relatorio.geradas).toBe(1 + (2 + 3 + 1) * 2 + 1);
    expect(r.manifesto.poses.ataque?.perfil?.impacto).toBe(1);
    expect(r.manifesto.retrato).toMatch(/^\/dados\/sprites\/teste-onryo\/retrato\.png\?v=/);
    const pe = Math.round(LADO * QUADRO.chao);
    for (const [pose, dirs] of Object.entries(r.manifesto.poses)) for (const pd of Object.values(dirs ?? {})) for (const q of pd!.quadros) {
      expect(q.pe, pose).toEqual([LADO / 2, pe]);
      const img = decodificarPng(readFileSync(join(saida, q.arquivo.split('/').pop()!.split('?')[0])));
      expect(img.l).toBe(LADO);
      const cx = caixaAlfa(img, 64)!;
      // sola (descontado o contorno) na linha do chão
      expect(Math.abs(cx[1] + cx[3] - pe)).toBeLessThanOrEqual(QUADRO.contorno + 2);
      expect(cx[0]).toBeGreaterThan(0);
      expect(cx[1]).toBeGreaterThan(0);
      expect(cx[0] + cx[2]).toBeLessThan(LADO);
    }
    // o parado de frente tem a altura-padrão (o falso varia ±6% de propósito; o pipeline corrige)
    const alturas = r.manifesto.poses.parado!.frente!.quadros.map((q) => {
      const img = decodificarPng(readFileSync(join(saida, q.arquivo.split('/').pop()!.split('?')[0])));
      return caixaAlfa(img, 64)![3];
    });
    for (const a of alturas) expect(Math.abs(a - LADO * QUADRO.altura)).toBeLessThan(LADO * 0.06);
    expect(progresso.at(-1)).toMatchObject({ feito: progresso.at(-1)!.total, etapa: 'pronto', manifesto: '/dados/sprites/teste-onryo/manifesto.json' });
    expect(existsSync(join(saida, 'ref', 'perfil.png'))).toBe(true);
  });
  it('retoma sem pedir nada de novo; regerar pede só o quadro indicado', async () => {
    const r = await gerarSprites(pedido, { saida, urlBase: '/x', provedor: criarFalso({ fator: 0.2 }), lado: LADO });
    expect(r.relatorio.geradas).toBe(0);
    const r2 = await gerarSprites(pedido, { saida, urlBase: '/x', provedor: criarFalso({ fator: 0.2 }), lado: LADO, regerar: ['ataque-perfil-2'] });
    expect(r2.relatorio.geradas).toBe(1);
    expect(r2.relatorio.chamadas[0].chave).toBe('ataque-perfil-2');
  });
  it('atlas: quadros recortados em páginas, pé relativo ao recorte', async () => {
    const saidaAtlas = join(dir, 'atlas');
    const r = await gerarSprites({ ...pedido, poses: ['parado'], camadas: true }, { saida: saidaAtlas, urlBase: '/a', provedor: criarFalso({ transparente: true, fator: 0.2 }), lado: LADO, atlas: true, semRetrato: true });
    expect(validarManifesto(r.manifesto)).toEqual([]);
    const q = r.manifesto.poses.parado!.frente!.quadros[0];
    expect(q.arquivo).toMatch(/^\/a\/atlas-0\.png\?v=[0-9a-f]{8}$/);
    expect(q.rect).toBeDefined();
    expect(q.pe[0]).toBeLessThan(q.rect![2]);
    expect(q.pe[1]).toBeLessThanOrEqual(q.rect![3]);
    expect(q.camadas?.map((c) => c.parte).sort()).toEqual(['cabelo', 'capa']);
    expect(existsSync(join(saidaAtlas, 'atlas-0.png'))).toBe(true);
  });
  it('orçamento: recusa antes de começar', async () => {
    const caro = { ...criarFalso({ fator: 0.2 }), custoEstimado: () => 1 };
    await expect(gerarSprites(pedido, { saida: join(dir, 'caro'), urlBase: '/c', provedor: caro, lado: LADO, orcamentoUsd: 2 })).rejects.toThrow(/orçamento/);
  });
});
