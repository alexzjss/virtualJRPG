// Bestiário yokai: ids fixos, técnicas existentes e únicas, campos válidos e tom do texto.
import { describe, expect, it } from 'vitest';
import type { Condicao, Elemento, Patente } from '../shared/tipos';
import { ATRIBUTOS, SETORES } from '../shared/tipos';
import { TECNICAS_YOKAI, YOKAI } from './bestiario-yokai';

const ESPERADOS: Record<string, Patente> = {
  hitodama: 'lacaio', 'kappa-do-brejo': 'lacaio', 'noppera-bo': 'lacaio',
  'oni-menor': 'comum', 'nure-onna': 'comum', 'tengu-caido': 'comum', jorogumo: 'comum',
  'oni-de-clava': 'elite', onryo: 'elite', tsuchigumo: 'elite',
  gashadokuro: 'chefe', nue: 'chefe', 'shuten-doji': 'chefe',
};
const ELEMENTOS: Elemento[] = ['fis', 'aura', 'oculto', 'frio', 'kagutsuchi', 'susanoo', 'atlas', 'indra', 'fuhaku', 'amaterasu', 'tsukuyomi', 'shukketsu', 'hiruko'];
const CONDS: Condicao[] = ['queimadura', 'sangramento', 'veneno', 'paralisia', 'atordoado', 'enraizado', 'congelado', 'derrubado', 'medo', 'silencio',
  'cego', 'sono', 'molhado', 'maldicao', 'marcado', 'exposto', 'fraco', 'lento', 'exausto', 'atkUp', 'defUp', 'agiUp', 'foco', 'evasao', 'furtivo',
  'regen', 'provocar', 'refletir'];
const FORMAS = ['humanoide', 'besta', 'espectro', 'colosso'];
const ARMAS = ['katana', 'revolver', 'manoplas', 'nenhuma', 'garras', 'cajado', 'clava', 'naginata'];
const TRACOS = ['chifres', 'mascara', 'cauda', 'olhos', 'ossos', 'cabelo-longo', 'asas', 'presas', 'chamas'];
const CATS = ['corte', 'impacto', 'perfuracao', 'distancia', 'desarmado'];
const FAMILIAS = ['corte', 'soco', 'chute', 'agarrao', 'investida', 'projetil', 'rajada', 'raio', 'onda', 'area', 'selo', 'buff', 'forma', 'cura', 'ritual', 'dominio', 'invocacao', 'tiro'];
const HEX = /^#[0-9a-f]{6}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const VAZIOS = /\b(poderos[oa]s?|devastador[ae]?s?|incríve(l|is)|épic[oa]s?)\b/i;
/** teto de poder-base por patente (antes do AJUSTE_PATENTE), tirado de `regras/bestiario.ts` com folga */
const TETO: Record<Patente, { tec: number; arma: number; hp: [number, number]; xp: [number, number] }> = {
  lacaio: { tec: 12, arma: 6, hp: [20, 40], xp: [1, 3] },
  comum: { tec: 18, arma: 9, hp: [45, 95], xp: [3, 6] },
  elite: { tec: 34, arma: 11, hp: [140, 210], xp: [10, 15] },
  chefe: { tec: 30, arma: 13, hp: [450, 600], xp: [35, 50] },
};

const porId = new Map(TECNICAS_YOKAI.map((t) => [t.id, t]));
const tecsDe = (id: string) => YOKAI.find((y) => y.id === id)!.nos.map((n) => porId.get(n)!);

describe('bestiário yokai: inimigos', () => {
  it('são os 13 ids fixos, únicos, com a patente combinada', () => {
    expect(YOKAI).toHaveLength(13);
    expect(new Set(YOKAI.map((y) => y.id)).size).toBe(13);
    expect(Object.fromEntries(YOKAI.map((y) => [y.id, y.patente]))).toEqual(ESPERADOS);
  });

  it.each(YOKAI.map((y) => [y.id, y] as const))('%s: campos válidos', (_id, y) => {
    expect(y.nome.trim()).not.toBe('');
    expect(ELEMENTOS).toContain(y.elemento);
    for (const at of ATRIBUTOS) {
      expect(Number.isInteger(y.attrs[at])).toBe(true);
      expect(y.attrs[at]).toBeGreaterThanOrEqual(10);
      expect(y.attrs[at]).toBeLessThanOrEqual(80);
    }
    const teto = TETO[y.patente];
    expect(y.hpMax).toBeGreaterThanOrEqual(teto.hp[0]);
    expect(y.hpMax).toBeLessThanOrEqual(teto.hp[1]);
    expect(y.xp).toBeGreaterThanOrEqual(teto.xp[0]);
    expect(y.xp).toBeLessThanOrEqual(teto.xp[1]);
    expect(y.auraMax).toBeGreaterThan(0);
    expect(y.quebraMax).toBeGreaterThan(0);
    expect(CATS).toContain(y.arma.cat);
    expect(y.arma.poder).toBeGreaterThan(0);
    expect(y.arma.poder).toBeLessThanOrEqual(teto.arma);

    // fraquezas e resistências: válidas, sem repetição, sem contradição; resiste ao próprio elemento
    expect(y.fraquezas.length).toBeGreaterThanOrEqual(2);
    expect(y.resistencias.length).toBeGreaterThanOrEqual(1);
    for (const e of [...y.fraquezas, ...y.resistencias]) expect(ELEMENTOS).toContain(e);
    expect(new Set([...y.fraquezas, ...y.resistencias]).size).toBe(y.fraquezas.length + y.resistencias.length);
    expect(y.resistencias).toContain(y.elemento);

    // visual completo
    expect(y.visual.nome).toBe(y.nome);
    expect(y.visual.cor).toMatch(HEX);
    for (const cor of [y.visual.cabelo, y.visual.roupa, y.visual.pele]) if (cor !== undefined) expect(cor).toMatch(HEX);
    expect(FORMAS).toContain(y.visual.forma);
    expect(y.visual.escala).toBeGreaterThan(0);
    expect(ARMAS).toContain(y.visual.arma);
    expect(y.visual.tracos!.length).toBeGreaterThanOrEqual(1);
    for (const t of y.visual.tracos!) expect(TRACOS).toContain(t);
    expect(new Set(y.visual.tracos).size).toBe(y.visual.tracos!.length);

    // texto: descrição e fala de queda sempre; elites e chefes com as três falas
    expect(y.desc!.length).toBeGreaterThan(20);
    expect(y.falas?.queda).toBeTruthy();
    if (y.patente === 'elite' || y.patente === 'chefe') {
      expect(y.falas?.entrada).toBeTruthy();
      expect(y.falas?.apice).toBeTruthy();
    }
    for (const texto of [y.desc!, y.falas?.entrada, y.falas?.apice, y.falas?.queda]) {
      if (texto === undefined) continue;
      expect(texto).not.toContain('!');
      expect(texto).not.toMatch(VAZIOS);
    }
  });

  it('a patente sobe com o tamanho', () => {
    const media = (p: Patente) => {
      const l = YOKAI.filter((y) => y.patente === p).map((y) => y.visual.escala!);
      return l.reduce((s, v) => s + v, 0) / l.length;
    };
    expect(media('lacaio')).toBeLessThan(media('comum'));
    expect(media('comum')).toBeLessThan(media('elite'));
    expect(media('elite')).toBeLessThan(media('chefe'));
  });
});

describe('bestiário yokai: técnicas', () => {
  it('ids únicos, no formato inimigo-<slug>', () => {
    expect(new Set(TECNICAS_YOKAI.map((t) => t.id)).size).toBe(TECNICAS_YOKAI.length);
    for (const t of TECNICAS_YOKAI) {
      expect(t.id.startsWith('inimigo-')).toBe(true);
      expect(t.id).toMatch(SLUG);
    }
  });

  it('toda técnica citada existe e cada técnica pertence a exatamente um inimigo', () => {
    const uso = new Map<string, number>();
    for (const y of YOKAI) {
      expect(new Set(y.nos).size).toBe(y.nos.length);
      for (const n of y.nos) {
        expect(porId.has(n), `${y.id}: técnica '${n}' não existe`).toBe(true);
        uso.set(n, (uso.get(n) ?? 0) + 1);
      }
    }
    for (const t of TECNICAS_YOKAI) expect(uso.get(t.id), `técnica '${t.id}'`).toBe(1);
  });

  it('quantidade por patente: 2 a 4; chefes 4 a 5 com um ápice em cutscene e uma técnica de Choque', () => {
    for (const y of YOKAI) {
      const [min, max] = y.patente === 'chefe' ? [4, 5] : [2, 4];
      expect(y.nos.length, y.id).toBeGreaterThanOrEqual(min);
      expect(y.nos.length, y.id).toBeLessThanOrEqual(max);
      const tecs = tecsDe(y.id);
      const apices = tecs.filter((t) => t.anim?.cutscene);
      const choques = tecs.filter((t) => t.choque);
      if (y.patente === 'chefe') {
        expect(apices, y.id).toHaveLength(1);
        expect(apices[0].limite).toBe(true);
        expect(apices[0].grau).toBe(6);
        expect(choques, y.id).toHaveLength(1);
        expect(choques[0]).toMatchObject({ tipo: 'ataque', alvo: 'inimigo' });
        expect(choques[0].grau).toBeGreaterThanOrEqual(3);
        expect(choques[0].limite).toBeUndefined();
      } else {
        expect(apices, y.id).toHaveLength(0);
        expect(choques, y.id).toHaveLength(0);
      }
      // todo inimigo tem ao menos um golpe sem custo (nunca fica sem o que fazer além do básico)
      expect(tecs.some((t) => (t.tipo === 'ataque' || t.tipo === 'mental') && !t.limite) || y.patente === 'lacaio', y.id).toBe(true);
    }
  });

  it.each(TECNICAS_YOKAI.map((t) => [t.id, t] as const))('%s: campos válidos', (_id, t) => {
    const dono = YOKAI.find((y) => y.nos.includes(t.id))!;
    expect(t.nome.trim()).not.toBe('');
    expect(ELEMENTOS).toContain(t.elemento);
    expect(SETORES).toContain(t.setor);
    expect(t.ramo).toBe('Bestiário');
    expect(t.rel).toBe('raiz');
    expect(t.requer).toEqual([]);
    expect(t.xp).toBe(0);
    expect(['ataque', 'mental', 'cura', 'suporte', 'forma']).toContain(t.tipo);
    expect(['inimigo', 'inimigos', 'aliado', 'aliados', 'self']).toContain(t.alvo);

    if (t.tipo === 'ataque' || t.tipo === 'mental' || t.tipo === 'cura') {
      expect(ATRIBUTOS).toContain(t.attr);
      expect(t.poder).toBeGreaterThan(0);
      expect(t.poder).toBeLessThanOrEqual(TETO[dono.patente].tec);
    } else {
      expect(t.poder).toBeUndefined();
    }
    if (t.tipo === 'ataque' || t.tipo === 'mental') expect(['inimigo', 'inimigos']).toContain(t.alvo);
    if (t.tipo === 'forma') {
      expect(t.alvo).toBe('self');
      expect(t.forma!.turnos).toBeGreaterThan(0);
      expect(t.forma!.fim?.length, 'todo poder cobra algo').toBeGreaterThan(0);
    }
    if (t.tipo === 'suporte') expect(t.efeitos!.length).toBeGreaterThan(0);
    if (t.golpes !== undefined) expect(t.golpes).toBeGreaterThanOrEqual(2);
    if (t.ct !== undefined) { expect(t.ct).toBeGreaterThanOrEqual(30); expect(t.ct).toBeLessThanOrEqual(150); }
    if (t.custo?.aura !== undefined) { expect(t.custo.aura).toBeGreaterThan(0); expect(t.custo.aura).toBeLessThanOrEqual(dono.auraMax); }
    if (t.limite) expect(t.custo).toBeUndefined();

    for (const f of [...(t.efeitos ?? []), ...(t.forma?.fim ?? [])]) {
      if (f.t === 'cond') {
        expect(CONDS).toContain(f.cond);
        expect(f.turnos).toBeGreaterThanOrEqual(1);
        expect(f.turnos).toBeLessThanOrEqual(3);
        if (f.chance !== undefined) { expect(f.chance).toBeGreaterThan(0); expect(f.chance).toBeLessThanOrEqual(100); }
      }
      if (f.t === 'drenar' || f.t === 'perfurar') { expect(f.pct).toBeGreaterThan(0); expect(f.pct).toBeLessThanOrEqual(100); }
      if (f.t === 'selo') { expect(f.turnos).toBeGreaterThan(0); expect(f.poder).toBeLessThanOrEqual(TETO[dono.patente].tec); }
      if (f.t === 'invocar') throw new Error('yokai não invocam (ids de invocação ficam em bestiario.ts)');
    }

    // animação: toda técnica tem; cut-in/cutscene pedem kanji de 1 a 2 caracteres; grau 4+ pede cut-in ou cutscene
    expect(FAMILIAS).toContain(t.anim!.familia);
    expect(t.anim!.camera).toBeTruthy();
    if (t.anim!.cutin || t.anim!.cutscene) expect(t.anim!.kanji).toBeTruthy();
    if (t.anim!.kanji !== undefined) expect(t.anim!.kanji).toMatch(/^[\u4e00-\u9fff]{1,2}$/);
    if (t.grau >= 4) expect(t.anim!.cutin || t.anim!.cutscene).toBe(true);
    if (dono.patente === 'lacaio' || dono.patente === 'comum') expect(t.grau).toBe(1);

    // texto
    expect(t.desc.length).toBeGreaterThan(20);
    expect(t.desc).not.toContain('!');
    expect(t.desc).not.toMatch(VAZIOS);
  });
});
