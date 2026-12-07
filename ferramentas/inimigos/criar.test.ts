// CLI do criador: valida com o mesmo validador do servidor e importa no bestiário de uma pasta temporária (nunca data/).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { motor } from '../../regras';
import { criarInimigo } from './criar';

const dir = mkdtempSync(join(tmpdir(), 'vj-criar-'));
afterAll(() => { motor.registrarInimigos!([], []); rmSync(dir, { recursive: true, force: true }); });
const EXEMPLO = join(import.meta.dirname, 'onryo-do-poco.json');

describe('ferramentas/inimigos/criar', () => {
  it('o exemplo do repositório é válido', async () => {
    const r = await criarInimigo(EXEMPLO, { validar: true, dados: dir, log: () => {} });
    expect(r.erros).toEqual([]);
  });
  it('importa (sem sprites) no bestiário da pasta de dados', async () => {
    const r = await criarInimigo(EXEMPLO, { semSprites: true, dados: dir, log: () => {} });
    expect(r.erros).toEqual([]);
    const b = JSON.parse(readFileSync(join(dir, 'v2', 'bestiario.json'), 'utf8'));
    expect(b.defs[0].id).toBe('onryo-do-poco');
    expect(b.tecnicas).toHaveLength(3);
  });
  it('lista os problemas de um arquivo ruim', async () => {
    const a = JSON.parse(readFileSync(EXEMPLO, 'utf8'));
    a.def.patente = 'lacaio';
    const ruim = join(dir, 'ruim.json');
    writeFileSync(ruim, JSON.stringify(a));
    const r = await criarInimigo(ruim, { dados: dir, log: () => {} });
    expect(r.erros.join('\n')).toMatch(/hpMax/);
  });
});
