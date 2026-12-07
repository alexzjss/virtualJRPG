// Catálogo de áudio: todo nome de evento e de trilha aponta para arquivos que existem em public/audio,
// cada arquivo tem crédito em CREDITOS.md e a pasta cabe no limite de 30 MB.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NOMES_ARQUIVO, NOMES_FX, NOMES_MUSICA, SONS_BATALHA, caminhosDe, origemSom, preCarregar, tocarMusica, tocarSom } from './som';

const PASTA = join(import.meta.dirname, '..', '..', 'public', 'audio');
const SKILL_FX = ['fx/corte', 'fx/impacto', 'fx/impacto-forte', 'fx/aparo', 'fx/aparo-perfeito', 'fx/esquiva', 'fx/critico', 'fx/quebra',
  'fx/queda', 'fx/cura', 'fx/buff', 'fx/forma', 'fx/dominio', 'fx/choque', 'fx/passo', 'fx/qte-aviso', 'fx/qte-perfeito', 'fx/qte-bom',
  'fx/qte-falha', 'fx/qte-estrela', 'fx/martelar', 'fx/qte-corte', 'fx/qte-segurar', 'fx/qte-traco', 'fx/qte-taiko', 'fx/qte-secreto', 'fx/ui-foco', 'fx/ui-ok', 'fx/ui-voltar', 'fx/ui-erro', 'fx/ui-aprender', 'fx/cutin',
  'fx/titulo-forma'];
const ELEMENTOS = ['fis', 'aura', 'oculto', 'frio', 'kagutsuchi', 'susanoo', 'atlas', 'indra', 'fuhaku', 'amaterasu', 'tsukuyomi',
  'shukketsu', 'hiruko'];
const SKILL_MUSICA = ['mundo/vila', 'mundo/floresta', 'mundo/masmorra', 'batalha/comum', 'batalha/elite', 'batalha/chefe', 'vitoria',
  'derrota', 'menu'];

function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(join(dir, e.name)) : [join(dir, e.name)]));
}

describe('catálogo de áudio', () => {
  it('cobre todos os nomes de evento da skill, um por elemento, e todas as trilhas', () => {
    for (const n of [...SKILL_FX, ...ELEMENTOS.map((e) => `fx/el-${e}`)]) expect(NOMES_FX, n).toContain(n);
    for (const n of SKILL_MUSICA) expect(NOMES_MUSICA, n).toContain(n);
  });
  it('todo nome resolve para arquivos que existem (nenhum fica mudo por falta)', () => {
    for (const n of [...NOMES_FX, ...NOMES_MUSICA, ...NOMES_ARQUIVO]) {
      const cs = caminhosDe(n);
      expect(cs.length, n).toBeGreaterThan(0);
      for (const c of cs) expect(existsSync(join(PASTA, c)), `${n} → ${c}`).toBe(true);
    }
  });
  it('efeitos de golpe alternam entre gravações', () => {
    for (const n of ['fx/corte', 'fx/impacto', 'fx/impacto-forte', 'fx/esquiva', 'fx/passo', 'fx/martelar']) {
      expect(new Set(caminhosDe(n)).size, n).toBeGreaterThanOrEqual(2);
    }
  });
  it('trilhas têm ponto de laço dentro do arquivo', () => {
    for (const n of NOMES_MUSICA) {
      const { laco, arquivos: [a] } = origemSom(n);
      expect(laco, n).not.toBeNull();
      const [ini, fim] = laco as [number, number];
      expect(ini, n).toBeGreaterThanOrEqual(0);
      expect(fim - ini, n).toBeGreaterThan(30);
      expect(a.endsWith('.ogg') || a.endsWith('.mp3'), n).toBe(true);
    }
  });
  it('cada arquivo tem crédito e a pasta cabe em 30 MB', () => {
    const creditos = readFileSync(join(PASTA, 'CREDITOS.md'), 'utf8');
    const todos = arquivos(PASTA).filter((f) => /\.(mp3|ogg)$/.test(f));
    let total = 0;
    for (const f of todos) {
      total += statSync(f).size;
      const nome = relative(PASTA, f).split(/[\\/]/).pop() as string;
      expect(creditos.includes(nome), `crédito de ${nome}`).toBe(true);
    }
    expect(total).toBeLessThan(30 * 1024 * 1024);
    // licença (última coluna das tabelas): só CC0 e CC BY
    for (const linha of creditos.split(/\r?\n/).filter((l) => l.startsWith('| `'))) {
      const licenca = linha.split('|').filter((x) => x.trim()).pop() as string;
      expect(/SA|NC/.test(licenca), linha).toBe(false);
    }
  });
  it('sem AudioContext (antes do gesto) tudo é no-op e não lança', async () => {
    expect(() => tocarSom('fx/corte')).not.toThrow();
    expect(() => tocarMusica('batalha/comum')).not.toThrow();
    await expect(preCarregar([...SONS_BATALHA, 'batalha/chefe'])).resolves.toBeUndefined();
    for (const n of ['fx/qte-perfeito', 'fx/qte-corte', 'fx/qte-segurar', 'fx/qte-traco', 'fx/qte-taiko', 'fx/qte-secreto']) expect(SONS_BATALHA).toContain(n);
    expect(SONS_BATALHA.some((n) => n.startsWith('fx/ui-'))).toBe(false);
  });
});
