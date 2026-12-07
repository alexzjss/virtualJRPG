// Layout da mandala e índices, com grafos sintéticos.
import { describe, expect, it } from 'vitest';
import { SETORES, type Grafo, type NoGrafo, type Setor } from '../shared/tipos';
import { ANEL, DIST_MIN, fatiaDoSetor, montarGrafo, niveis } from './montar';

function no(id: string, extra: Partial<NoGrafo> = {}): NoGrafo {
  const setor = (extra.setor ?? id.split('-')[0]) as Setor;
  return {
    id, nome: `Nome ${id}`, setor, ramo: 'Ramo', tipo: 'ataque', desc: 'x', grau: 1, xp: 10, rel: 'raiz', requer: [],
    elemento: 'fis', alvo: 'inimigo', anim: { familia: 'corte' }, ...extra,
  };
}
const filho = (id: string, pais: string[], extra: Partial<NoGrafo> = {}): NoGrafo =>
  no(id, { rel: 'evolucao', requer: pais, ...extra });
const grau = (n: number): NoGrafo['grau'] => Math.min(6, n) as NoGrafo['grau'];

/** Um ramo de 10 nós: raiz, bifurcações, uma fusão e um ápice. */
function ramo(setor: Setor, nome: string): NoGrafo[] {
  const id = (i: number): string => `${setor}-${nome}-${i}`;
  const f = (i: number, pais: number[], g: number): NoGrafo => filho(id(i), pais.map(id), { ramo: nome, grau: grau(g) });
  return [
    no(id(0), { ramo: nome }),
    f(1, [0], 2), f(2, [0], 2), f(3, [1], 3), f(4, [1], 3), f(5, [2], 3), f(6, [3], 4), f(7, [5], 4), f(8, [6, 7], 5), f(9, [8], 6),
  ];
}
/** Grafo cheio: 12 setores × 4 ramos × 10 nós, mais duplas entre vizinhos, não vizinhos e com o Marcial. */
function grafoCheio(): NoGrafo[] {
  const nos = SETORES.flatMap(s => ['a', 'b', 'c', 'd'].flatMap(r => ramo(s, r)));
  const dupla = (a: Setor, b: Setor, slug: string, g: number): NoGrafo[] => [
    filho(`${a}-dupla-${b}-${slug}`, [`${a}-a-1`], { ramo: 'a', rel: 'dupla', grau: grau(g), dupla: { parceiro: `${b}-dupla-${a}-${slug}` } }),
    filho(`${b}-dupla-${a}-${slug}`, [`${b}-b-1`], { ramo: 'b', rel: 'dupla', grau: grau(g), dupla: { parceiro: `${a}-dupla-${b}-${slug}` } }),
  ];
  nos.push(
    ...dupla('fuhaku', 'hiruko', 'x', 3), ...dupla('fuhaku', 'hiruko', 'y', 3), ...dupla('fuhaku', 'hiruko', 'z', 4),
    ...dupla('tsukuyomi', 'kagutsuchi', 'x', 3),   // vizinhos pela emenda do anel
    ...dupla('indra', 'hiruko', 'x', 3),           // não vizinhos
    ...dupla('indra', 'marcial', 'x', 3),          // com o miolo
  );
  return nos;
}

const dist = (g: Grafo, a: string, b: string): number => Math.hypot(g.pos[a]!.x - g.pos[b]!.x, g.pos[a]!.y - g.pos[b]!.y);
function menorDistancia(g: Grafo): number {
  const ps = Object.values(g.pos);
  let menor = Infinity;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    menor = Math.min(menor, Math.hypot(ps[i]!.x - ps[j]!.x, ps[i]!.y - ps[j]!.y));
  }
  return menor;
}
/** ângulo relativo ao início da fatia, em [0, 2π) */
const naFatia = (setor: Setor, ang: number): number => {
  const { ini } = fatiaDoSetor(setor)!;
  return (((ang - ini) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
};

describe('montarGrafo: índices', () => {
  it('filhos inclui requer e requerUm, sem repetição, e ignora aresta quebrada', () => {
    const g = montarGrafo([
      no('indra-a'), no('indra-b'),
      filho('indra-c', ['indra-a', 'indra-a'], { requerUm: ['indra-b', 'indra-fantasma'] }),
      filho('indra-d', ['indra-nao-existe']),
    ]);
    expect(g.filhos['indra-a']).toEqual(['indra-c']);
    expect(g.filhos['indra-b']).toEqual(['indra-c']);
    expect(g.filhos['indra-c']).toEqual([]);
    expect(g.filhos['indra-nao-existe']).toBeUndefined();
    expect(Object.keys(g.pos).sort()).toEqual(['indra-a', 'indra-b', 'indra-c', 'indra-d']);
    expect(g.porId['indra-d']!.id).toBe('indra-d');
  });

  it('aguenta grafo vazio, setor vazio, id repetido e ciclo', () => {
    expect(montarGrafo([])).toEqual({ ramos: [], nos: [], porId: {}, pos: {}, filhos: {} });
    const nos = [
      no('indra-a', { nome: 'primeiro' }), no('indra-a', { nome: 'segundo' }),
      filho('indra-x', ['indra-z']), filho('indra-y', ['indra-x']), filho('indra-z', ['indra-y']),
      filho('indra-eu', ['indra-eu']),
    ];
    const g = montarGrafo(nos);
    expect(g.nos).toBe(nos);
    expect(g.porId['indra-a']!.nome).toBe('primeiro');
    expect(Object.keys(g.pos)).toHaveLength(5);
    expect(g.filhos['indra-eu']).toEqual([]);
    expect(menorDistancia(g)).toBeGreaterThanOrEqual(DIST_MIN);
  });

  it('nível = max(grau − 1, 1 + maior nível dos pais)', () => {
    const g = montarGrafo([no('indra-a'), filho('indra-b', ['indra-a']), no('indra-c', { grau: 3 }),
      filho('indra-d', ['indra-b', 'indra-c'], { grau: 3 })]);
    expect(niveis(g.porId)).toEqual({ 'indra-a': 0, 'indra-b': 1, 'indra-c': 2, 'indra-d': 3 });
  });
});

describe('montarGrafo: mandala', () => {
  const nos = grafoCheio();
  const g = montarGrafo(nos);
  const doSetor = (s: Setor): NoGrafo[] => nos.filter(n => n.setor === s);

  it('posiciona todos os nós, com x/y coerentes com ângulo e raio', () => {
    expect(Object.keys(g.pos)).toHaveLength(nos.length);
    for (const p of Object.values(g.pos)) {
      expect(p.x).toBeCloseTo(Math.cos(p.ang) * p.raio, 1);
      expect(p.y).toBeCloseTo(Math.sin(p.ang) * p.raio, 1);
    }
  });

  it('é determinístico', () => {
    expect(montarGrafo(grafoCheio()).pos).toEqual(g.pos);
  });

  it(`mantém ${DIST_MIN} unidades entre dois nós quaisquer`, () => {
    expect(menorDistancia(g)).toBeGreaterThanOrEqual(DIST_MIN);
  });

  it('a ordem do anel é a pedida, com Aura e Oculto intercalados', () => {
    expect(ANEL).toEqual(['kagutsuchi', 'amaterasu', 'atlas', 'susanoo', 'indra', 'aura', 'fuhaku', 'hiruko', 'shukketsu',
      'oculto', 'tsukuyomi']);
    expect([...ANEL, 'marcial'].sort()).toEqual([...SETORES].sort());
  });

  it('Marcial fica no miolo, em 360°, dentro de todas as fatias', () => {
    const marcial = doSetor('marcial').map(n => g.pos[n.id]!);
    const fora = nos.filter(n => n.setor !== 'marcial').map(n => g.pos[n.id]!);
    expect(Math.max(...marcial.map(p => p.raio))).toBeLessThan(Math.min(...fora.map(p => p.raio)) - DIST_MIN);
    const quadrantes = new Set(marcial.map(p => `${Math.sign(p.x)}${Math.sign(p.y)}`));
    expect(quadrantes.size).toBeGreaterThanOrEqual(4);
  });

  it('cada nó do anel fica dentro da fatia do seu setor', () => {
    const largura = (Math.PI * 2) / ANEL.length;
    for (const setor of ANEL) for (const n of doSetor(setor)) {
      const rel = naFatia(setor, g.pos[n.id]!.ang);
      expect(rel).toBeGreaterThan(0);
      expect(rel).toBeLessThan(largura);
    }
  });

  it('o raio cresce do pai para o filho no mesmo setor', () => {
    for (const n of nos) for (const p of n.requer) {
      if (g.porId[p]!.setor === n.setor) expect(g.pos[n.id]!.raio).toBeGreaterThan(g.pos[p]!.raio);
    }
  });

  it('o raio cresce com o grau entre raízes', () => {
    const r = montarGrafo([no('indra-a', { grau: 1 }), no('indra-b', { grau: 3 })]);
    expect(r.pos['indra-b']!.raio).toBeGreaterThan(r.pos['indra-a']!.raio);
  });

  it('cada ramo ocupa uma sub-fatia angular contígua', () => {
    for (const setor of SETORES) {
      const emOrdem = doSetor(setor).filter(n => n.rel !== 'dupla' || setor === 'marcial' || setor === 'indra')
        .sort((a, b) => g.pos[a.id]!.ang - g.pos[b.id]!.ang).map(n => n.ramo);
      const blocos = emOrdem.filter((r, i) => i === 0 || r !== emOrdem[i - 1]);
      expect(blocos, setor).toHaveLength(4);
    }
  });

  it('filhos ficam perto do ângulo do pai (dentro da sub-fatia do ramo)', () => {
    const sub = (Math.PI * 2) / ANEL.length / 4;
    for (const n of doSetor('atlas')) for (const p of n.requer) {
      expect(Math.abs(g.pos[n.id]!.ang - g.pos[p]!.ang)).toBeLessThan(sub);
    }
    // filho único fica no mesmo ângulo do pai
    expect(g.pos['atlas-a-9']!.ang).toBeCloseTo(g.pos['atlas-a-8']!.ang, 9);
  });

  it('duplas de setores vizinhos ficam frente a frente na divisa', () => {
    const angs = (s: Setor): number[] => doSetor(s).map(n => naFatia(s, g.pos[n.id]!.ang));
    for (const slug of ['x', 'y', 'z']) {
      const a = `fuhaku-dupla-hiruko-${slug}`;
      const b = `hiruko-dupla-fuhaku-${slug}`;
      // fuhaku vem antes de hiruko no anel: a dupla fica no fim da fatia de fuhaku e no começo da de hiruko
      expect(naFatia('fuhaku', g.pos[a]!.ang)).toBeCloseTo(Math.max(...angs('fuhaku')), 9);
      expect(naFatia('hiruko', g.pos[b]!.ang)).toBeCloseTo(Math.min(...angs('hiruko')), 9);
      expect(g.pos[a]!.raio).toBe(g.pos[b]!.raio);
      expect(dist(g, a, b)).toBeLessThan(DIST_MIN * 3);
    }
    // emenda do anel: tsukuyomi (última fatia) é vizinho de kagutsuchi (primeira)
    const t = 'tsukuyomi-dupla-kagutsuchi-x';
    const k = 'kagutsuchi-dupla-tsukuyomi-x';
    expect(naFatia('tsukuyomi', g.pos[t]!.ang)).toBeCloseTo(Math.max(...angs('tsukuyomi')), 9);
    expect(naFatia('kagutsuchi', g.pos[k]!.ang)).toBeCloseTo(Math.min(...angs('kagutsuchi')), 9);
    expect(g.pos[t]!.raio).toBe(g.pos[k]!.raio);
  });

  it('duplas de setores não vizinhos ou com o Marcial ficam no próprio ramo, perto do pai', () => {
    const sub = (Math.PI * 2) / ANEL.length / 4;
    for (const [id, pai] of [['indra-dupla-hiruko-x', 'indra-a-1'], ['indra-dupla-marcial-x', 'indra-a-1'],
      ['hiruko-dupla-indra-x', 'hiruko-b-1']] as const) {
      expect(Math.abs(g.pos[id]!.ang - g.pos[pai]!.ang)).toBeLessThan(sub);
    }
  });

  it('a mandala não explode: raio máximo razoável para 12 setores cheios', () => {
    expect(Math.max(...Object.values(g.pos).map(p => p.raio))).toBeLessThan(3000);
  });
});
