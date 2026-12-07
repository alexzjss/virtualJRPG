import { describe, expect, it } from 'vitest';
import { CHEFE_MASMORRA, ZONAS, andavel, alturaChao, celula, conectado, gerarMasmorra, resolverColisao, tamanhoZona, validarZona, zonaPorId } from './index';
import type { ZonaDef } from '../tipos';

// ids de regras/bestiario-yokai.ts (seção 7 da rodada 2), por patente
const LACAIOS = ['hitodama', 'kappa-do-brejo', 'noppera-bo'];
const COMUNS = ['oni-menor', 'nure-onna', 'tengu-caido', 'jorogumo'];
const ELITES = ['oni-de-clava', 'onryo', 'tsuchigumo'];
const CHEFES = ['gashadokuro', 'nue', 'shuten-doji'];
const BESTIARIO = [...LACAIOS, ...COMUNS, ...ELITES, ...CHEFES];
const opts = { existeZona: (id: string) => zonaPorId(id) !== undefined, existeInimigo: (id: string) => BESTIARIO.includes(id) };
const todas: ZonaDef[] = [...Object.values(ZONAS), gerarMasmorra(7), gerarMasmorra(1), gerarMasmorra(99)];

describe('zonas feitas à mão', () => {
  it('existem vila e floresta com os nomes e temas pedidos', () => {
    expect(ZONAS.vila.nome).toBe('Vila de Kurogane');
    expect(ZONAS.vila.tema).toBe('vila');
    expect(tamanhoZona(ZONAS.vila)).toEqual({ largura: 40, profundidade: 30 });
    expect(ZONAS.floresta.nome).toBe('Bosque dos Enforcados');
    expect(ZONAS.floresta.tema).toBe('floresta');
    // hora padrão: entardecer ou noite, nunca dia
    for (const z of todas) expect(['tarde', 'noite']).toContain(z.hora);
    expect(tamanhoZona(ZONAS.floresta)).toEqual({ largura: 50, profundidade: 40 });
  });
  it('vila tem 3 NPCs, casas, fogueira, placas e cerca', () => {
    const tipos = (t: string) => ZONAS.vila.objetos.filter((o) => o.tipo === t).length;
    expect(tipos('npc')).toBe(3);
    expect(tipos('casa')).toBeGreaterThanOrEqual(4);
    expect(tipos('fogueira')).toBe(1);
    expect(tipos('placa')).toBeGreaterThanOrEqual(2);
    expect(tipos('cerca')).toBeGreaterThan(10);
  });
  it('floresta tem rio com ponte, estátua, baú e inimigos só do bestiário permitido', () => {
    const f = ZONAS.floresta;
    expect(f.grade.join('')).toContain('~');
    expect(celula(f, 24.5, 13.5)).toBe('=');
    expect(f.objetos.some((o) => o.tipo === 'estatua')).toBe(true);
    expect(f.objetos.some((o) => o.tipo === 'bau')).toBe(true);
    expect(f.inimigos.length).toBeGreaterThanOrEqual(5);
    const defs = f.inimigos.flatMap((i) => [i.def, ...(i.grupo ?? [])]);
    // bosque: só lacaios e comuns, mais exatamente um encontro de elite; nenhum chefe
    for (const d of defs) expect([...LACAIOS, ...COMUNS, ...ELITES]).toContain(d);
    expect(f.inimigos.filter((i) => ELITES.includes(i.def))).toHaveLength(1);
    for (const l of LACAIOS) expect(defs).toContain(l);
    for (const c of COMUNS) expect(defs).toContain(c);
    for (const i of f.inimigos) expect(i.grupo?.[0] ?? i.def).toBe(i.def);
    // a ponte liga as duas margens
    expect(conectado(f, f.entrada.x, f.entrada.z, 30.5, 13.5)).toBe(true);
  });
  it('portais ligam vila ↔ floresta ↔ masmorra', () => {
    const destinos = (z: ZonaDef) => z.objetos.filter((o) => o.tipo === 'portal').map((o) => o.destino!.zona);
    expect(destinos(ZONAS.vila)).toContain('floresta');
    expect(destinos(ZONAS.floresta)).toEqual(expect.arrayContaining(['vila', 'gerar:masmorra:7']));
    expect(destinos(gerarMasmorra(7))).toContain('floresta');
  });
});

describe('todas as zonas', () => {
  for (const z of todas) {
    it(`${z.id} é válida`, () => {
      expect(validarZona(z, opts)).toEqual([]);
    });
    it(`${z.id}: entrada andável e portais chegam em chão andável de zonas existentes`, () => {
      expect(andavel(z, z.entrada.x, z.entrada.z)).toBe(true);
      for (const o of z.objetos) {
        if (o.tipo !== 'portal') continue;
        const destino = zonaPorId(o.destino!.zona);
        expect(destino, `destino de ${o.id}`).toBeDefined();
        expect(andavel(destino!, o.destino!.x, o.destino!.z), `chegada de ${o.id}`).toBe(true);
      }
    });
    it(`${z.id}: grade retangular`, () => {
      const { largura } = tamanhoZona(z);
      for (const l of z.grade) expect(l.length).toBe(largura);
    });
  }
});

describe('gerarMasmorra', () => {
  it('é determinístico', () => {
    expect(gerarMasmorra(7)).toEqual(gerarMasmorra(7));
    expect(zonaPorId('gerar:masmorra:7')).toEqual(gerarMasmorra(7));
    expect(gerarMasmorra(7).grade).not.toEqual(gerarMasmorra(8).grade);
  });
  it('liga a entrada ao chefe, aos baús e a todos os inimigos, em várias sementes', () => {
    for (let s = 0; s < 40; s++) {
      const m = gerarMasmorra(s);
      expect(validarZona(m, opts), `semente ${s}`).toEqual([]);
      const chefe = m.inimigos.find((i) => i.def === CHEFE_MASMORRA);
      expect(CHEFE_MASMORRA).toBe('gashadokuro');
      // cripta: comuns e elites nas salas, um único chefe; nada de lacaio
      for (const i of m.inimigos) for (const d of [i.def, ...(i.grupo ?? [])]) expect([...COMUNS, ...ELITES, CHEFE_MASMORRA]).toContain(d);
      expect(m.inimigos.filter((i) => CHEFES.includes(i.def))).toHaveLength(1);
      expect(m.inimigos.some((i) => ELITES.includes(i.def))).toBe(true);
      expect(chefe, `chefe da semente ${s}`).toBeDefined();
      expect(conectado(m, m.entrada.x, m.entrada.z, chefe!.x, chefe!.z), `caminho até o chefe, semente ${s}`).toBe(true);
      expect(m.tema).toBe('masmorra');
      expect(m.objetos.some((o) => o.tipo === 'tocha')).toBe(true);
      expect(m.objetos.some((o) => o.tipo === 'pilar')).toBe(true);
      expect(m.objetos.some((o) => o.tipo === 'bau')).toBe(true);
      expect(m.objetos.some((o) => o.tipo === 'portal' && o.destino?.zona === 'floresta')).toBe(true);
    }
  });
});

describe('utilitários', () => {
  const z: ZonaDef = {
    id: 't', nome: 't', tema: 'vila',
    grade: ['#######', '#..~..#', '#..=..#', '#.^^^.#', '#.^^^.#', '#.^^^.#', '#.....#', '#######'],
    entrada: { x: 1.5, z: 1.5 },
    objetos: [{ id: 'p', tipo: 'pilar', x: 1.5, z: 6.5 }, { id: 'portal', tipo: 'portal', x: 5.5, z: 6.5, destino: { zona: 'vila', x: 20, z: 22.5 } }],
    inimigos: [],
  };
  it('celula e andavel respeitam grade e objetos sólidos', () => {
    expect(celula(z, 3.2, 1.9)).toBe('~');
    expect(celula(z, -1, 0)).toBe(' ');
    expect(andavel(z, 3.5, 1.5)).toBe(false);
    expect(andavel(z, 3.5, 2.5)).toBe(true);
    expect(andavel(z, 1.5, 6.5)).toBe(false); // pilar
    expect(andavel(z, 5.5, 6.5)).toBe(true);  // portal não é sólido
  });
  it('degrau: borda a 0,5 m e miolo a 1 m', () => {
    expect(alturaChao(z, 2.5, 3.5)).toBe(0.5);
    expect(alturaChao(z, 3.5, 4.5)).toBe(1);
    expect(alturaChao(z, 1.5, 1.5)).toBe(0);
  });
  it('resolverColisao empurra para fora da parede e do objeto', () => {
    const a = resolverColisao(z, 1.1, 1.5, 0.3);
    expect(a.x).toBeCloseTo(1.3);
    const b = resolverColisao(z, 2.1, 6.5, 0.3);
    expect(Math.hypot(b.x - 1.5, b.z - 6.5)).toBeGreaterThanOrEqual(0.74);
  });
  it('validarZona acusa problemas', () => {
    const ruim: ZonaDef = { ...z, entrada: { x: 0.5, z: 0.5 }, objetos: [...z.objetos, { id: 'p', tipo: 'placa', x: 2.5, z: 6.5 }] };
    const erros = validarZona(ruim);
    expect(erros.some((e) => e.includes('entrada'))).toBe(true);
    expect(erros.some((e) => e.includes('repetido'))).toBe(true);
    expect(erros.some((e) => e.includes('sem texto'))).toBe(true);
  });
});
