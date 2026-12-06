// Um grafo sintético pequeno para cada regra do validar.ts.
import { describe, expect, it } from 'vitest';
import type { NoGrafo } from '../shared/tipos';
import { idAtual, slug } from './slug';
import { acharCiclos, avisos, validarGrafo, type KitAtual } from './validar';

const SEM_KIT: KitAtual = {};

/** Nó de ataque válido; `extra` sobrescreve campos. */
function no(id: string, extra: Partial<NoGrafo> = {}): NoGrafo {
  const setor = (extra.setor ?? id.split('-')[0]) as NoGrafo['setor'];
  return {
    id, nome: `Nome ${id}`, setor, ramo: 'Ramo', tipo: 'ataque', desc: 'x', grau: 1, xp: 10, rel: 'raiz', requer: [],
    elemento: 'fis', alvo: 'inimigo', anim: { familia: 'corte' }, ...extra,
  };
}
const filho = (id: string, pai: string, extra: Partial<NoGrafo> = {}): NoGrafo =>
  no(id, { rel: 'evolucao', requer: [pai], ...extra });
const erros = (nos: NoGrafo[], kit: KitAtual = SEM_KIT): string[] => validarGrafo(nos, kit);
const temErro = (lista: string[], id: string, trecho: string): boolean =>
  lista.some(e => e.startsWith(`${id}: `) && e.includes(trecho));

describe('slug', () => {
  it('tira acento, baixa a caixa e troca o resto por hífen', () => {
    expect(slug('Faísca Dupla')).toBe('faisca-dupla');
    expect(slug('Passo do Cão-de-Caça')).toBe('passo-do-cao-de-caca');
    expect(slug('  Ten: Envolver!  ')).toBe('ten-envolver');
    expect(slug('Ritual:  Gota -- de Icor')).toBe('ritual-gota-de-icor');
    expect(slug('Dente-de-leão')).toBe('dente-de-leao');
  });
  it('idAtual prefixa o setor', () => {
    expect(idAtual('indra', 'Lança de Trovão')).toBe('indra-lanca-de-trovao');
  });
});

describe('validarGrafo', () => {
  it('aceita um grafo válido', () => {
    const nos = [
      no('indra-a'),
      filho('indra-b', 'indra-a', { grau: 2, xp: 25 }),
      no('marcial-m'),
      no('indra-c', { rel: 'fusao', requer: ['indra-b'], requerUm: ['marcial-m'], grau: 3, xp: 40 }),
    ];
    expect(erros(nos)).toEqual([]);
  });

  it('ids únicos e prefixados pelo setor', () => {
    expect(temErro(erros([no('indra-a'), no('indra-a', { nome: 'Outro' })]), 'indra-a', 'id repetido')).toBe(true);
    expect(temErro(erros([no('fuhaku-a', { setor: 'indra' })]), 'fuhaku-a', "'indra-'")).toBe(true);
    expect(temErro(erros([no('indra-', { setor: 'indra' })]), 'indra-', 'começar com o setor')).toBe(true);
  });

  it('nomes únicos', () => {
    const e = erros([no('indra-a', { nome: 'Igual' }), no('fuhaku-b', { nome: 'Igual' })]);
    expect(temErro(e, 'fuhaku-b', "nome 'Igual' repetido")).toBe(true);
  });

  it('referências existem (requer, requerUm, dupla.parceiro, naForma, passiva.amplia.no)', () => {
    const e = erros([
      no('indra-a', { rel: 'evolucao', requer: ['indra-x1'] }),
      no('indra-b', { rel: 'evolucao', requerUm: ['indra-x2'] }),
      no('indra-c', { dupla: { parceiro: 'fuhaku-x3' } }),
      no('indra-d', { naForma: 'indra-x4' }),
      no('indra-e', { tipo: 'passiva', alvo: undefined, anim: undefined, passiva: { amplia: { no: 'indra-x5', poder: 2 } } }),
    ]);
    expect(temErro(e, 'indra-a', "requer aponta para 'indra-x1'")).toBe(true);
    expect(temErro(e, 'indra-b', "requerUm aponta para 'indra-x2'")).toBe(true);
    expect(temErro(e, 'indra-c', "dupla.parceiro aponta para 'fuhaku-x3'")).toBe(true);
    expect(temErro(e, 'indra-d', "naForma aponta para 'indra-x4'")).toBe(true);
    expect(temErro(e, 'indra-e', "passiva.amplia.no aponta para 'indra-x5'")).toBe(true);
  });

  it('naForma tem de apontar para uma forma', () => {
    const e = erros([no('indra-a'), no('indra-b', { naForma: 'indra-a' })]);
    expect(temErro(e, 'indra-b', "não é do tipo 'forma'")).toBe(true);
  });

  it('sem ciclos', () => {
    const nos = [
      filho('indra-a', 'indra-c'), filho('indra-b', 'indra-a'), filho('indra-c', 'indra-b'), no('indra-d'),
    ];
    expect(acharCiclos(nos)).toHaveLength(1);
    expect(erros(nos).filter(e => e.includes('ciclo'))).toHaveLength(1);
    expect(erros(nos).some(e => e.includes('indra-a') && e.includes('indra-b') && e.includes('indra-c'))).toBe(true);
    expect(temErro(erros([filho('indra-a', 'indra-a')]), 'indra-a', 'exige a si mesmo')).toBe(true);
  });

  it("rel 'raiz' se e somente se não tem pais", () => {
    const e = erros([no('indra-a'), no('indra-b', { requer: ['indra-a'] }), no('indra-c', { requerUm: ['indra-a'] }),
      no('indra-d', { rel: 'derivada' })]);
    expect(temErro(e, 'indra-b', "rel 'raiz' mas tem pais")).toBe(true);
    expect(temErro(e, 'indra-c', "rel 'raiz' mas tem pais")).toBe(true);
    expect(temErro(e, 'indra-d', 'sem pais')).toBe(true);
    expect(e.some(x => x.startsWith('indra-a: '))).toBe(false);
  });

  it('grau: nunca abaixo de um pai, no máximo 1 acima do maior pai', () => {
    const e = erros([
      no('indra-a', { grau: 2, xp: 25 }),
      filho('indra-b', 'indra-a', { grau: 1, xp: 10 }),
      filho('indra-c', 'indra-a', { grau: 4, xp: 70, anim: { familia: 'corte', cutin: true } }),
      filho('indra-d', 'indra-a', { grau: 3, xp: 40 }),
      no('indra-r', { grau: 1 }),
      no('indra-e', { rel: 'fusao', requer: ['indra-r', 'indra-d'], grau: 4, xp: 70, anim: { familia: 'corte', cutin: true } }),
    ]);
    expect(temErro(e, 'indra-b', 'menor que o do pai indra-a')).toBe(true);
    expect(temErro(e, 'indra-c', 'sobe mais de 1')).toBe(true);
    expect(e.some(x => x.startsWith('indra-d: ') || x.startsWith('indra-e: '))).toBe(false);
  });

  it('xp na faixa do grau com 20% de tolerância', () => {
    const e = erros([
      no('indra-a', { xp: 8 }), no('indra-b', { xp: 18 }), no('indra-c', { xp: 7 }), no('indra-d', { xp: 19 }),
      no('indra-e', { grau: 7 as NoGrafo['grau'] }),
    ]);
    expect(e.some(x => x.startsWith('indra-a: ') || x.startsWith('indra-b: '))).toBe(false);
    expect(temErro(e, 'indra-c', 'xp 7 fora da faixa')).toBe(true);
    expect(temErro(e, 'indra-d', 'xp 19 fora da faixa')).toBe(true);
    expect(temErro(e, 'indra-e', 'grau 7 inválido')).toBe(true);
  });

  it("rel 'infusao' exige o campo infusao", () => {
    const e = erros([no('aura-a'), filho('aura-b', 'aura-a', { rel: 'infusao' }),
      filho('aura-c', 'aura-a', { rel: 'infusao', infusao: 'frio' })]);
    expect(temErro(e, 'aura-b', 'sem o campo infusao')).toBe(true);
    expect(e.some(x => x.startsWith('aura-c: '))).toBe(false);
  });

  it("rel 'dupla' exige parceiro que aponta de volta; auto-referência vale", () => {
    const base = [no('indra-a'), no('fuhaku-a')];
    const ok = [...base,
      filho('indra-dupla-fuhaku-x', 'indra-a', { rel: 'dupla', dupla: { parceiro: 'fuhaku-dupla-indra-x' } }),
      filho('fuhaku-dupla-indra-x', 'fuhaku-a', { rel: 'dupla', dupla: { parceiro: 'indra-dupla-fuhaku-x' } }),
      filho('indra-dupla-eco', 'indra-a', { rel: 'dupla', dupla: { parceiro: 'indra-dupla-eco' } }),
    ];
    expect(erros(ok)).toEqual([]);

    const e = erros([...base,
      filho('indra-d1', 'indra-a', { rel: 'dupla' }),
      filho('indra-d2', 'indra-a', { rel: 'dupla', dupla: { parceiro: 'fuhaku-d2' } }),
      filho('fuhaku-d2', 'fuhaku-a', { rel: 'dupla', dupla: { parceiro: 'indra-d1' } }),
      filho('indra-d3', 'indra-a', { rel: 'dupla', dupla: { parceiro: 'fuhaku-a' } }),
    ]);
    expect(temErro(e, 'indra-d1', 'sem dupla.parceiro')).toBe(true);
    expect(temErro(e, 'indra-d2', 'fuhaku-d2 não aponta de volta')).toBe(true);
    expect(temErro(e, 'fuhaku-d2', 'indra-d1 não aponta de volta')).toBe(true);
    expect(temErro(e, 'indra-d3', 'dupla.parceiro = ausente')).toBe(true);
  });

  it('pais de outro setor só de marcial/aura/oculto', () => {
    const e = erros([
      no('marcial-m'), no('aura-a'), no('oculto-o'), no('fuhaku-f'), no('indra-i'),
      filho('indra-b', 'marcial-m'), filho('indra-c', 'aura-a'), filho('indra-d', 'oculto-o'),
      filho('aura-e', 'marcial-m'),
      filho('indra-x', 'fuhaku-f'),
      no('indra-y', { rel: 'fusao', requer: ['indra-i'], requerUm: ['fuhaku-f'] }),
      filho('marcial-z', 'indra-i'),
    ]);
    for (const id of ['indra-b', 'indra-c', 'indra-d', 'aura-e']) expect(e.some(x => x.startsWith(`${id}: `))).toBe(false);
    expect(temErro(e, 'indra-x', 'Vínculo alheio é trancado')).toBe(true);
    expect(temErro(e, 'indra-y', 'Vínculo alheio é trancado')).toBe(true);
    expect(temErro(e, 'marcial-z', 'Vínculo alheio é trancado')).toBe(true);
  });

  it('campos exigidos por tipo', () => {
    const e = erros([
      no('indra-a', { alvo: undefined }),
      no('indra-b', { anim: undefined }),
      no('indra-c', { tipo: 'forma' }),
      no('indra-d', { tipo: 'passiva', alvo: undefined, anim: undefined }),
      no('indra-e', { tipo: 'dominio', grau: 5, xp: 110, anim: { familia: 'dominio', cutin: true } }),
      no('indra-f', { limite: true, anim: { familia: 'corte', cutin: true } }),
      no('indra-g', { grau: 4, xp: 70 }),
      // válidos
      no('indra-h', { tipo: 'passiva', alvo: undefined, anim: undefined, grau: 4, xp: 70, passiva: { mods: { atk: 1 } } }),
      no('indra-i', { tipo: 'forma', forma: { turnos: 3, mods: {} } }),
      no('indra-j', { tipo: 'dominio', grau: 6, xp: 200, despertar: true, limite: true, dominio: { turnos: 3 },
        anim: { familia: 'dominio', cutscene: true } }),
      no('indra-k', { grau: 4, xp: 70, anim: { familia: 'corte', cutin: true } }),
    ]);
    expect(temErro(e, 'indra-a', 'sem alvo')).toBe(true);
    expect(temErro(e, 'indra-b', 'sem anim')).toBe(true);
    expect(temErro(e, 'indra-c', 'sem o campo forma')).toBe(true);
    expect(temErro(e, 'indra-d', 'sem o campo passiva')).toBe(true);
    expect(temErro(e, 'indra-e', 'sem o campo dominio')).toBe(true);
    expect(temErro(e, 'indra-e', 'exige grau 6')).toBe(true);
    expect(temErro(e, 'indra-e', 'exige despertar')).toBe(true);
    expect(temErro(e, 'indra-f', 'exige anim.cutscene')).toBe(true);
    expect(temErro(e, 'indra-g', 'sem anim.cutin nem anim.cutscene')).toBe(true);
    for (const id of ['indra-h', 'indra-i', 'indra-j', 'indra-k']) expect(e.some(x => x.startsWith(`${id}: `))).toBe(false);
  });

  it('kit atual: mesmo nome, atual: true, grau até 3, só em setor que já tem nós', () => {
    const kit: KitAtual = {
      A: { skills: [{ name: 'Faísca', el: 'indra' }, { name: 'Golpe Pesado', el: 'fis' }, { name: 'Ten: Envolver', el: 'aura' }] },
      B: { skills: [{ name: 'Golpe Pesado', el: 'fis' }, { name: 'Mundo do Tsukuyomi', el: 'tsukuyomi' },
        { name: 'Ritual: Desfazer', el: 'oculto' }, { name: 'Suplex', el: 'hiruko' }, { name: 'Wakaze', el: 'fuhaku' }] },
    };
    // setores com nós: indra, marcial, oculto. aura/hiruko/fuhaku vazios: as técnicas deles não são cobradas.
    const e = erros([
      no('indra-faisca', { nome: 'Faisca' }),                                   // nome sem acento: não conta
      no('marcial-golpe-pesado', { nome: 'Golpe Pesado' }),                     // falta atual
      no('oculto-mundo-do-tsukuyomi', { nome: 'Mundo do Tsukuyomi', atual: true, grau: 4, xp: 70,
        anim: { familia: 'ritual', cutin: true } }),                            // grau alto
    ], kit);
    expect(temErro(e, "kit-atual 'Faísca'", "esperada no setor 'indra'")).toBe(true);
    expect(temErro(e, 'marcial-golpe-pesado', 'sem atual: true')).toBe(true);
    expect(temErro(e, 'oculto-mundo-do-tsukuyomi', 'grau 4')).toBe(true);
    expect(temErro(e, "kit-atual 'Ritual: Desfazer'", "esperada no setor 'oculto'")).toBe(true);
    expect(e).toHaveLength(4);

    const ok = erros([
      no('indra-faisca', { nome: 'Faísca', atual: true }),
      no('marcial-golpe-pesado', { nome: 'Golpe Pesado', atual: true }),
    ], kit);
    expect(ok).toEqual([]);
  });

  it('grafo vazio não tem erros', () => {
    expect(validarGrafo([])).toEqual([]);
  });
});

describe('avisos', () => {
  it('setor vazio e setor fora de 30–50 nós', () => {
    const a = avisos([no('indra-a')], SEM_KIT);
    expect(a).toContain('fuhaku: setor vazio');
    expect(a.some(x => x.startsWith('indra: 1 nós'))).toBe(true);
    const cheio = Array.from({ length: 35 }, (_, i) => no(`marcial-n${i}`));
    expect(avisos(cheio, SEM_KIT).some(x => x.startsWith('marcial: '))).toBe(false);
  });

  it('proporção de tipos, Domínio e Limite por Vínculo', () => {
    const soAtaques = Array.from({ length: 12 }, (_, i) => no(`indra-n${i}`));
    const a = avisos(soAtaques, SEM_KIT);
    expect(a.some(x => x.startsWith('indra: ataques são 100%'))).toBe(true);
    expect(a.some(x => x.startsWith('indra: passivas são 0%'))).toBe(true);
    expect(a).toContain('indra: 0 Domínios (o alvo é 1 por Vínculo)');
    expect(a).toContain('indra: nenhum ápice de Limite');
  });

  it('técnica atual sem filho e atual fora do kit', () => {
    const kit: KitAtual = { A: { skills: [{ name: 'Faísca', el: 'indra' }, { name: 'Selo', el: 'indra' }] } };
    const a = avisos([
      no('indra-faisca', { nome: 'Faísca', atual: true }),
      filho('indra-faisca-dupla', 'indra-faisca'),
      no('indra-selo', { nome: 'Selo', atual: true }),
      no('indra-inventada', { nome: 'Inventada', atual: true }),
    ], kit);
    expect(a.some(x => x.startsWith('indra-selo: técnica atual sem filho'))).toBe(true);
    expect(a.some(x => x.startsWith('indra-faisca: '))).toBe(false);
    expect(a.some(x => x.startsWith('indra-inventada: atual: true mas'))).toBe(true);
  });
});
