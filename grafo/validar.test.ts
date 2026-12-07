// Um grafo sintético pequeno para cada regra do validar.ts.
import { describe, expect, it } from 'vitest';
import type { NoGrafo, RamoInfo } from '../shared/tipos';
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
  it('setor vazio vira aviso (o tamanho do setor agora é erro de conjunto)', () => {
    const a = avisos([no('indra-a')], SEM_KIT);
    expect(a).toContain('fuhaku: setor vazio');
    expect(a.some(x => x.startsWith('indra: 1 nós'))).toBe(false);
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

// ---------- rodada 2: tripla, voto, liberação, formas numeradas, estágios, choque, golpe, ramos, conjunto ----------

const passiva = (id: string, extra: Partial<NoGrafo> = {}): NoGrafo =>
  no(id, { tipo: 'passiva', alvo: undefined, anim: undefined, passiva: { mods: { atk: 1 } }, ...extra });

/** Três espelhos de uma tripla válida (indra/fuhaku/hiruko), cada um com seu pai de grau 3. */
function trio(extra: Partial<Record<'indra' | 'fuhaku' | 'hiruko', Partial<NoGrafo>>> = {}): NoGrafo[] {
  const setores = ['indra', 'fuhaku', 'hiruko'] as const;
  return setores.flatMap(s => {
    const [p1, p2] = setores.filter(x => x !== s).map(x => `${x}-tripla-juramento`);
    return [
      no(`${s}-base`, { grau: 3, xp: 40 }),
      no(`${s}-tripla-juramento`, {
        nome: 'Juramento dos Três', rel: 'tripla', requer: [`${s}-base`], grau: 5, xp: 110, poder: 60, custo: { aura: 20, san: 5 },
        dupla: { parceiro: p1!, parceiro2: p2! }, anim: { familia: 'area', cutin: true, kanji: '誓' }, ...extra[s],
      }),
    ];
  });
}

describe('validarGrafo: tripla', () => {
  it('aceita três espelhos mútuos com o mesmo nome, saltando do grau 3 ao 5', () => {
    expect(erros(trio())).toEqual([]);
  });
  it('exige os dois parceiros, diferentes e de setores diferentes', () => {
    expect(temErro(erros(trio({ indra: { dupla: { parceiro: 'fuhaku-tripla-juramento' } } })), 'indra-tripla-juramento',
      'sem dupla.parceiro e dupla.parceiro2')).toBe(true);
    const repetido = { parceiro: 'fuhaku-tripla-juramento', parceiro2: 'fuhaku-tripla-juramento' };
    expect(temErro(erros(trio({ indra: { dupla: repetido } })), 'indra-tripla-juramento', 'diferentes entre si')).toBe(true);
    const mesmoSetor = [...trio(), no('indra-outra', { rel: 'tripla', requer: ['indra-base'], grau: 5, xp: 110, poder: 60,
      custo: { aura: 20, san: 5 }, dupla: { parceiro: 'indra-tripla-juramento', parceiro2: 'fuhaku-tripla-juramento' },
      anim: { familia: 'area', cutin: true } })];
    expect(temErro(erros(mesmoSetor), 'indra-outra', 'é do mesmo setor')).toBe(true);
    expect(temErro(erros(mesmoSetor), 'indra-outra', 'não aponta para os outros dois')).toBe(true);
  });
  it('acusa espelho que não é tripla ou não aponta de volta', () => {
    const e = erros(trio({ fuhaku: { rel: 'dupla', dupla: { parceiro: 'indra-tripla-juramento' } } }));
    expect(temErro(e, 'indra-tripla-juramento', "tem rel 'dupla', não 'tripla'")).toBe(true);
    expect(temErro(e, 'indra-tripla-juramento', 'fuhaku-tripla-juramento não aponta para os outros dois')).toBe(true);
  });
  it('grau 5, pai de grau 3 ou 4 do próprio setor, mesmo poder e custo nos espelhos', () => {
    expect(temErro(erros(trio({ indra: { grau: 4, xp: 70 } })), 'indra-tripla-juramento', 'exige grau 5')).toBe(true);
    const paiFraco = trio().map(n => (n.id === 'indra-base' ? { ...n, grau: 2 as const, xp: 25 } : n));
    expect(temErro(erros(paiFraco), 'indra-tripla-juramento', 'grau 3 ou 4 do próprio setor')).toBe(true);
    expect(temErro(erros(trio({ hiruko: { poder: 70 } })), 'indra-tripla-juramento', 'poder 60 difere do espelho hiruko-tripla-juramento')).toBe(true);
    expect(temErro(erros(trio({ hiruko: { custo: { aura: 20 } } })), 'fuhaku-tripla-juramento', 'custo difere')).toBe(true);
  });
  it('parceiro2 fora de tripla é erro; nome repetido fora de espelho continua erro', () => {
    const e = erros([no('indra-a', { nome: 'Igual', dupla: { parceiro: 'indra-a', parceiro2: 'fuhaku-b' } }), no('fuhaku-b', { nome: 'Igual' }),
      no('hiruko-c', { nome: 'Igual' })]);
    expect(temErro(e, 'indra-a', "parceiro2 só vale em rel 'tripla'")).toBe(true);
    expect(temErro(e, 'fuhaku-b', "nome 'Igual' repetido")).toBe(false);
    expect(temErro(e, 'hiruko-c', "nome 'Igual' repetido")).toBe(true);
  });
});

describe('validarGrafo: voto', () => {
  const voto = { mods: { atk: 20 }, restricao: { t: 'semDefender' } } as const;
  const base = { tipo: 'voto', alvo: undefined, anim: { familia: 'selo' }, voto } as const;
  it('aceita voto sem alvo e sem poder', () => {
    expect(erros([no('indra-voto', { ...base })])).toEqual([]);
    expect(erros([no('indra-voto', { ...base, alvo: 'self', poder: 0 })])).toEqual([]);
  });
  it('exige o campo voto e anim, proíbe poder e alvo', () => {
    const e = erros([
      no('indra-a', { ...base, voto: undefined }), no('indra-b', { ...base, poder: 12 }),
      no('indra-c', { ...base, alvo: 'inimigo' }), no('indra-d', { ...base, anim: undefined }), no('indra-e', { voto }),
    ]);
    expect(temErro(e, 'indra-a', "tipo 'voto' sem o campo voto")).toBe(true);
    expect(temErro(e, 'indra-b', 'com poder 12')).toBe(true);
    expect(temErro(e, 'indra-c', "com alvo 'inimigo'")).toBe(true);
    expect(temErro(e, 'indra-d', "tipo 'voto' sem anim")).toBe(true);
    expect(temErro(e, 'indra-e', "campo voto em nó do tipo 'ataque'")).toBe(true);
  });
});

describe('validarGrafo: requerLiberacao', () => {
  const linha = (extra: Partial<NoGrafo> = {}): NoGrafo[] => [
    no('fuhaku-wakaze'),
    no('fuhaku-wakaze-trovejante', { rel: 'infusao', infusao: 'indra', requerLiberacao: 'indra', requer: ['fuhaku-wakaze'], grau: 2, xp: 25, ...extra }),
    filho('fuhaku-wakaze-relampago', 'fuhaku-wakaze-trovejante', { grau: 3, xp: 40 }),
    filho('fuhaku-wakaze-tempestade', 'fuhaku-wakaze-relampago', { grau: 4, xp: 70, requerLiberacao: 'indra', anim: { familia: 'corte', cutin: true } }),
  ];
  it('aceita a linha: infusão trancada na cabeça, descendentes com ou sem a tranca repetida', () => {
    expect(erros(linha())).toEqual([]);
  });
  it('a tranca é de outro Vínculo e nasce numa infusão do mesmo elemento', () => {
    expect(temErro(erros(linha({ requerLiberacao: 'fuhaku', infusao: 'fuhaku' })), 'fuhaku-wakaze-trovejante', 'é o próprio setor')).toBe(true);
    expect(temErro(erros(linha({ rel: 'derivada', infusao: undefined })), 'fuhaku-wakaze-trovejante', "exige rel 'infusao'")).toBe(true);
    expect(temErro(erros(linha({ infusao: 'atlas', requerLiberacao: 'indra' })), 'fuhaku-wakaze-trovejante', "difere de infusao 'atlas'")).toBe(true);
    expect(temErro(erros(linha({ requerLiberacao: 'aura' as never, infusao: 'aura' })), 'fuhaku-wakaze-trovejante', 'não é um Vínculo')).toBe(true);
  });
  it('infusão com outro Vínculo sem tranca é erro; frio e sistemas abertos são livres; herdar a tranca basta', () => {
    expect(temErro(erros(linha({ requerLiberacao: undefined })), 'fuhaku-wakaze-trovejante', "sem requerLiberacao: 'indra'")).toBe(true);
    expect(erros([no('fuhaku-a'), no('fuhaku-b', { rel: 'infusao', infusao: 'frio', requer: ['fuhaku-a'] })])).toEqual([]);
    expect(erros([no('aura-a'), no('aura-b', { rel: 'infusao', infusao: 'indra', requerLiberacao: 'indra', requer: ['aura-a'] })])).toEqual([]);
    const herdada = [...linha(), no('fuhaku-x', { rel: 'infusao', infusao: 'indra', requer: ['fuhaku-wakaze-relampago'], grau: 3, xp: 40 })];
    expect(erros(herdada)).toEqual([]);
  });
});

describe('validarGrafo: formas numeradas', () => {
  /** n formas em cadeia, numeradas 1..n, graus subindo até 6 */
  const estilo = (setor: string, n: number): NoGrafo[] => Array.from({ length: n }, (_, i) => {
    const grau = Math.min(6, i + 1) as NoGrafo['grau'];
    const xp = [10, 25, 40, 70, 110, 180][grau - 1]!;
    const anim = { familia: 'corte', kanji: '雷', cutin: true, cutscene: grau === 6 } as const;
    return i === 0 ? no(`${setor}-f1`, { numero: 1, anim }) : filho(`${setor}-f${i + 1}`, `${setor}-f${i}`, { numero: i + 1, grau, xp, anim });
  });
  it('aceita 1..N em ordem de grau', () => {
    expect(erros(estilo('indra', 8))).toEqual([]);
  });
  it('acusa buraco, repetição, grau que diminui, falta de kanji e número em passiva', () => {
    const buraco = estilo('indra', 5).map(n => (n.numero === 3 ? { ...n, numero: undefined } : n));
    expect(temErro(erros(buraco), 'setor indra', 'falta(m) 3 (vai até 5)')).toBe(true);
    const repetida = estilo('indra', 5).map(n => (n.numero === 3 ? { ...n, numero: 2 } : n));
    expect(temErro(erros(repetida), 'indra-f3', "numero 2 repetido no setor 'indra'")).toBe(true);
    const trocada = estilo('indra', 4).map(n => (n.numero === 1 ? { ...n, numero: 4 } : n.numero === 4 ? { ...n, numero: 1 } : n));
    expect(temErro(erros(trocada), 'indra-f2', 'menor que o da Forma 1')).toBe(true);
    expect(temErro(erros([no('indra-a', { numero: 1 })]), 'indra-a', 'sem anim.kanji')).toBe(true);
    expect(temErro(erros([passiva('indra-p', { numero: 1 })]), 'indra-p', "numero em nó do tipo 'passiva'")).toBe(true);
    expect(temErro(erros([no('indra-a', { numero: 0 })]), 'indra-a', 'numero 0 inválido')).toBe(true);
  });
  it('a numeração é por setor; com completo, Vínculo tem de 7 a 10 Formas', () => {
    expect(erros([...estilo('indra', 3), ...estilo('fuhaku', 2)])).toEqual([]);
    const completo = (nos: NoGrafo[]): string[] => validarGrafo(nos, SEM_KIT, { completo: true });
    expect(temErro(completo(estilo('indra', 6)), 'setor indra', '6 Formas numeradas')).toBe(true);
    expect(temErro(completo(estilo('indra', 7)), 'setor indra', 'Formas numeradas')).toBe(false);
    expect(temErro(completo([no('indra-a'), no('aura-a')]), 'setor indra', '0 Formas numeradas')).toBe(true);
    expect(temErro(completo([no('indra-a'), no('aura-a')]), 'setor aura', 'Formas numeradas')).toBe(false);
  });
});

describe('validarGrafo: estágios, choque e golpe', () => {
  const forma = (id: string, estagio: number | undefined, extra: Partial<NoGrafo> = {}): NoGrafo =>
    no(id, { tipo: 'forma', alvo: 'self', anim: { familia: 'forma', cutin: true }, forma: { turnos: 3, mods: { atk: 10 }, estagio }, ...extra });
  it('aceita a cadeia de estágios 1 → 2 → 3 por evolucao', () => {
    expect(erros([
      forma('indra-e1', 1),
      forma('indra-e2', 2, { rel: 'evolucao', requer: ['indra-e1'], grau: 2, xp: 25 }),
      forma('indra-e3', 3, { rel: 'evolucao', requer: ['indra-e2'], grau: 3, xp: 40 }),
    ])).toEqual([]);
  });
  it('acusa salto de estágio, rel errada, estágio fora de forma e valor inválido', () => {
    const e = erros([
      forma('indra-e1', 1),
      forma('indra-e3', 3, { rel: 'evolucao', requer: ['indra-e1'], grau: 2, xp: 25 }),
      forma('indra-d2', 2, { rel: 'derivada', requer: ['indra-e1'], grau: 2, xp: 25 }),
      forma('indra-z', 0),
      no('indra-atq', { forma: { turnos: 1, mods: {}, estagio: 1 } }),
    ]);
    expect(temErro(e, 'indra-e3', 'sem pai em requer com forma.estagio 2')).toBe(true);
    expect(temErro(e, 'indra-d2', "exige rel 'evolucao' do estágio 1")).toBe(true);
    expect(temErro(e, 'indra-z', 'forma.estagio 0 inválido')).toBe(true);
    expect(temErro(e, 'indra-atq', "forma.estagio em nó do tipo 'ataque'")).toBe(true);
  });
  it('choque: só ataque de alvo único com grau 3 ou mais', () => {
    const g3 = { grau: 3, xp: 40 } as const;
    expect(erros([no('indra-a', { ...g3, choque: true })])).toEqual([]);
    const e = erros([
      no('indra-b', { choque: true }), no('indra-c', { ...g3, choque: true, alvo: 'inimigos' }),
      no('indra-d', { ...g3, choque: true, tipo: 'suporte' }),
    ]);
    expect(temErro(e, 'indra-b', 'choque exige grau 3 ou mais')).toBe(true);
    expect(temErro(e, 'indra-c', "choque exige alvo 'inimigo'")).toBe(true);
    expect(temErro(e, 'indra-d', "choque em nó do tipo 'suporte'")).toBe(true);
  });
  it("efeito 'golpe' só dentro de passiva.gatilho", () => {
    const golpe = { t: 'golpe', poder: 10 } as const;
    expect(erros([passiva('indra-r', { passiva: { gatilho: { em: 'aparoPerfeito', efeitos: [golpe] } } })])).toEqual([]);
    const e = erros([
      no('indra-a', { efeitos: [golpe] }),
      forma('indra-f', undefined, { forma: { turnos: 2, mods: {}, fim: [golpe] } }),
      passiva('indra-p', { passiva: { amplia: { no: 'indra-a', efeitos: [golpe] } } }),
    ]);
    expect(temErro(e, 'indra-a', "efeito 'golpe' em efeitos")).toBe(true);
    expect(temErro(e, 'indra-f', "efeito 'golpe' em forma.fim")).toBe(true);
    expect(temErro(e, 'indra-p', "efeito 'golpe' em passiva.amplia.efeitos")).toBe(true);
  });
});

describe('validarGrafo: ramos e regras de conjunto', () => {
  const info = (setor: RamoInfo['setor'], ramo: string, extra: Partial<RamoInfo> = {}): RamoInfo =>
    ({ setor, ramo, tema: 'tema', progressao: 'progressão', ...extra });
  it('todo ramo usado tem RamoInfo, sem sobra, repetição ou texto vazio', () => {
    const nos = [no('indra-a', { ramo: 'Descarga' }), no('indra-b', { ramo: 'Selos' })];
    expect(validarGrafo(nos, SEM_KIT, { ramos: [info('indra', 'Descarga'), info('indra', 'Selos')] })).toEqual([]);
    expect(validarGrafo(nos, SEM_KIT)).toEqual([]); // sem `ramos`, não cobra
    const e = validarGrafo(nos, SEM_KIT, { ramos: [info('indra', 'Descarga', { tema: ' ' }), info('indra', 'Descarga'), info('fuhaku', 'Selos')] });
    expect(temErro(e, 'ramo indra/Selos', 'sem RamoInfo (exporte em RAMOS_INDRA)')).toBe(true);
    expect(temErro(e, 'ramo indra/Descarga', 'RamoInfo sem tema')).toBe(true);
    expect(temErro(e, 'ramo indra/Descarga', 'RamoInfo repetido')).toBe(true);
    expect(temErro(e, 'ramo fuhaku/Selos', 'nenhum nó usa')).toBe(true);
  });
  it('completo: setor de 60 a 70 nós, ramo de 5 a 14, nenhum nó órfão', () => {
    /** setor em ramos de 10 nós encadeados (grau 1) */
    const setor = (s: string, total: number): NoGrafo[] => Array.from({ length: total }, (_, i) =>
      (i % 10 === 0 ? no(`${s}-n${i}`, { ramo: `R${Math.floor(i / 10)}` }) : filho(`${s}-n${i}`, `${s}-n${i - 1}`, { ramo: `R${Math.floor(i / 10)}` })));
    const completo = (nos: NoGrafo[]): string[] => validarGrafo(nos, SEM_KIT, { completo: true });
    const ok = completo(setor('aura', 60));
    expect(ok.filter(x => x.startsWith('setor aura') || x.startsWith('ramo aura') || x.startsWith('aura-'))).toEqual([]);
    expect(temErro(ok, 'setor marcial', '0 nós (o setor tem de 60 a 70)')).toBe(true);
    expect(temErro(completo(setor('aura', 71)), 'setor aura', '71 nós')).toBe(true);
    expect(temErro(completo(setor('aura', 64)), 'ramo aura/R6', '4 nós (um ramo tem de 5 a 14)')).toBe(true);
    const gordo = setor('aura', 60).map(n => (n.ramo === 'R1' ? { ...n, ramo: 'R0' } : n));
    expect(temErro(completo(gordo), 'ramo aura/R0', '20 nós')).toBe(true);
    expect(temErro(completo([...setor('aura', 60), no('aura-solto', { ramo: 'R0' })]), 'aura-solto', 'nó órfão')).toBe(true);
    expect(temErro(validarGrafo([no('aura-solto')], SEM_KIT), 'aura-solto', 'nó órfão')).toBe(false);
  });
});

describe('avisos: peças obrigatórias da rodada 2', () => {
  const corpo = (s: string): NoGrafo[] => Array.from({ length: 12 }, (_, i) => no(`${s}-n${i}`));
  it('Vínculo sem Voto, tripla, estágios, Reação, choque e linhas trancadas', () => {
    const a = avisos(corpo('indra'), SEM_KIT);
    for (const trecho of ['0 Voto(s) (o mínimo é 1)', '0 triplas', 'transformação sem os estágios 1, 2 e 3', 'nenhuma Reação',
      'nenhuma técnica com choque', '0 linhas de infusão trancadas']) {
      expect(a.some(x => x.startsWith('indra: ') && x.includes(trecho)), trecho).toBe(true);
    }
  });
  it('as peças presentes calam os avisos correspondentes', () => {
    const nos = corpo('indra');
    nos.push(
      no('indra-voto', { tipo: 'voto', alvo: undefined, voto: { mods: {}, restricao: { t: 'semFugir' } } }),
      no('indra-feixe', { grau: 3, xp: 40, choque: true }),
      no('indra-reacao', { tipo: 'passiva', alvo: undefined, anim: undefined,
        passiva: { gatilho: { em: 'esquivaPerfeita', efeitos: [{ t: 'golpe', poder: 10 }] } } }),
    );
    const a = avisos(nos, SEM_KIT);
    expect(a.some(x => x.includes('Voto(s)') && x.startsWith('indra'))).toBe(false);
    expect(a.some(x => x.startsWith('indra: nenhuma técnica com choque'))).toBe(false);
    expect(a.some(x => x.startsWith('indra: nenhuma Reação'))).toBe(false);
  });
  it('estágios sem dreno de Sanidade ou sem sequela, última Forma que não é ápice, linha trancada sem continuação', () => {
    const nos = corpo('indra');
    nos.push(
      no('indra-e1', { tipo: 'forma', alvo: 'self', forma: { turnos: 3, mods: {}, estagio: 1, dreno: { rec: 'hp', v: 2 } } }),
      no('indra-f1', { numero: 1, grau: 2, xp: 25, anim: { familia: 'corte', kanji: '雷' } }),
      no('indra-inf', { rel: 'infusao', infusao: 'atlas', requerLiberacao: 'atlas', requer: ['indra-n0'] }),
      no('indra-g4', { grau: 4, xp: 70, anim: { familia: 'corte', cutin: true } }),
    );
    const a = avisos(nos, SEM_KIT);
    expect(a).toContain('indra: forma(s) em estágio sem dreno de Sanidade (indra-e1)');
    expect(a).toContain('indra: forma(s) em estágio sem sequela em forma.fim (indra-e1)');
    expect(a).toContain('indra: a última Forma numerada (indra-f1, grau 2) não é ápice (grau 5 ou 6)');
    expect(a).toContain('indra: 1 linha(s) trancada(s) sem evolução que a continue (indra-inf)');
    expect(a).toContain('indra: 1 técnica(s) de grau 4+ sem anim.kanji (indra-g4)');
  });
  it('setores abertos: Votos mínimos (Marcial 2, Oculto 5), matriz da Aura', () => {
    expect(avisos(corpo('marcial'), SEM_KIT)).toContain('marcial: 0 Voto(s) (o mínimo é 2)');
    expect(avisos(corpo('oculto'), SEM_KIT)).toContain('oculto: 0 Voto(s) (o mínimo é 5)');
    const a = avisos(corpo('aura'), SEM_KIT);
    expect(a.some(x => x.startsWith('aura: matriz de infusões incompleta'))).toBe(true);
    expect(a.some(x => x.startsWith('aura: ataques são'))).toBe(false); // proporção só vale para Vínculo
  });
});
