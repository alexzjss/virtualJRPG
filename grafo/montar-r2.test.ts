// Mandala da rodada 2: ramos, linhas trancadas na borda do ramo de origem, filho além de todos os pais, ~800 nós.
import { describe, expect, it } from 'vitest';
import { SETORES, type Grafo, type NoGrafo, type Setor } from '../shared/tipos';
import { DIST_MIN, fatiaDoSetor, montarGrafo, trancasDe } from './montar';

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

/** 12 setores × 65 nós: 5 ramos de 10, 2 moldes × 3 linhas trancadas de 2 nós, 3 derivadas. */
function grafoGrande(): NoGrafo[] {
  const nos: NoGrafo[] = [];
  const vinc = ['kagutsuchi', 'susanoo', 'atlas'] as const;
  for (const s of SETORES) {
    for (const r of ['a', 'b', 'c', 'd', 'e']) nos.push(...ramo(s, r));
    for (const molde of ['a-1', 'c-3']) {
      vinc.forEach((v, k) => {
        const cab = `${s}-inf-${molde}-${k}`;
        nos.push(filho(cab, [`${s}-${molde}`], { ramo: molde[0]!, rel: 'infusao', infusao: v, requerLiberacao: v, grau: 3 }));
        nos.push(filho(`${cab}-b`, [cab], { ramo: molde[0]!, grau: 4 }));
      });
    }
    for (let k = 0; k < 3; k++) nos.push(filho(`${s}-x-${k}`, [`${s}-e-${k + 3}`], { ramo: 'e', rel: 'derivada', grau: 4 }));
  }
  return nos;
}

describe('montarGrafo: rodada 2', () => {
  const nos = grafoGrande();
  const g = montarGrafo(nos);

  it('devolve os ramos recebidos (vazio por padrão)', () => {
    const ramos = [{ setor: 'indra' as const, ramo: 'a', tema: 't', progressao: 'p' }];
    expect(montarGrafo([no('indra-a')], ramos).ramos).toBe(ramos);
    expect(montarGrafo([no('indra-a')]).ramos).toEqual([]);
  });

  it('780 nós: todos postos, distância mínima, raio contido, determinístico', () => {
    expect(nos).toHaveLength(780);
    expect(Object.keys(g.pos)).toHaveLength(780);
    expect(menorDistancia(g)).toBeGreaterThanOrEqual(DIST_MIN);
    expect(Math.max(...Object.values(g.pos).map(p => p.raio))).toBeLessThan(2400);
    expect(montarGrafo(grafoGrande()).pos).toEqual(g.pos);
  });

  it('trancasDe: a tranca desce pelo requer', () => {
    const t = trancasDe(g.porId);
    expect(t['indra-inf-a-1-0']).toEqual(['kagutsuchi']);
    expect(t['indra-inf-a-1-0-b']).toEqual(['kagutsuchi']);
    expect(t['indra-a-1']).toEqual([]);
  });

  it('linhas trancadas ficam na borda final do ramo de origem, em colunas paralelas', () => {
    for (const setor of ['indra', 'aura', 'marcial'] as Setor[]) {
      // marcial ocupa 360° a partir de -90°: basta medir a partir daí
      const ang = (id: string): number => (setor === 'marcial' ? g.pos[id]!.ang + Math.PI / 2 : naFatia(setor, g.pos[id]!.ang));
      for (const [r, molde, seguinte] of [['a', 'a-1', 'b'], ['c', 'c-3', 'd']] as const) {
        const doRamo = (rm: string): number[] =>
          nos.filter(n => n.setor === setor && n.ramo === rm && !n.id.includes('-inf-')).map(n => ang(n.id));
        const linhas = [0, 1, 2].map(k => `${setor}-inf-${molde}-${k}`);
        // todas depois do último nó livre do ramo e antes do ramo seguinte
        for (const l of linhas) {
          expect(ang(l)).toBeGreaterThan(Math.max(...doRamo(r)));
          expect(ang(l)).toBeLessThan(Math.min(...doRamo(seguinte)));
        }
        // cada linha é uma coluna: a continuação fica no mesmo ângulo, mais para fora; as três seguem lado a lado
        for (const l of linhas) {
          expect(g.pos[`${l}-b`]!.ang).toBeCloseTo(g.pos[l]!.ang, 9);
          expect(g.pos[`${l}-b`]!.raio).toBeGreaterThan(g.pos[l]!.raio);
          expect(g.pos[l]!.raio).toBeGreaterThan(g.pos[`${setor}-${molde}`]!.raio);
        }
        expect(ang(linhas[0]!)).toBeLessThan(ang(linhas[1]!));
        expect(ang(linhas[1]!)).toBeLessThan(ang(linhas[2]!));
      }
    }
  });

  it('linha trancada com ramo próprio é desenhada junto do ramo do molde', () => {
    const base = [...ramo('indra', 'a'), ...ramo('indra', 'b')];
    const r = montarGrafo([...base,
      filho('indra-inf', ['indra-a-1'], { ramo: 'Infusões', rel: 'infusao', infusao: 'atlas', requerLiberacao: 'atlas', grau: 3 })]);
    const angs = (rm: string): number[] => base.filter(n => n.ramo === rm).map(n => r.pos[n.id]!.ang);
    expect(r.pos['indra-inf']!.ang).toBeGreaterThan(Math.max(...angs('a')));
    expect(r.pos['indra-inf']!.ang).toBeLessThan(Math.min(...angs('b')));
  });

  it('no anel, o filho fica além de todos os pais, inclusive de outro setor; dupla com filho também', () => {
    const extra = [
      ...ramo('aura', 'a'), ...ramo('indra', 'a'), ...ramo('fuhaku', 'a'), ...ramo('hiruko', 'a'), ...ramo('marcial', 'a'),
      filho('indra-fusao', ['indra-a-1', 'aura-a-9'], { ramo: 'a', rel: 'fusao', grau: 6 }),
      filho('fuhaku-dupla-hiruko-x', ['fuhaku-a-1'], { ramo: 'a', rel: 'dupla', grau: 3, dupla: { parceiro: 'hiruko-dupla-fuhaku-x' } }),
      filho('hiruko-dupla-fuhaku-x', ['hiruko-a-9'], { ramo: 'a', rel: 'dupla', grau: 6, dupla: { parceiro: 'fuhaku-dupla-hiruko-x' } }),
      filho('fuhaku-depois', ['fuhaku-dupla-hiruko-x'], { ramo: 'a', grau: 4 }),
      filho('indra-do-miolo', ['marcial-a-9'], { ramo: 'a', grau: 6 }),
    ];
    const r = montarGrafo(extra);
    for (const n of extra) {
      if (n.setor === 'marcial') continue;
      for (const p of n.requer) expect(r.pos[n.id]!.raio, `${p} → ${n.id}`).toBeGreaterThan(r.pos[p]!.raio);
    }
    expect(r.pos['fuhaku-dupla-hiruko-x']!.raio).toBe(r.pos['hiruko-dupla-fuhaku-x']!.raio);
    expect(menorDistancia(r)).toBeGreaterThanOrEqual(DIST_MIN);
  });

  it('tripla não vai para a pista de duplas: fica no ramo', () => {
    const tri = (s: Setor, a: Setor, b: Setor): NoGrafo => filho(`${s}-tripla-x`, [`${s}-a-3`],
      { ramo: 'a', rel: 'tripla', grau: 5, dupla: { parceiro: `${a}-tripla-x`, parceiro2: `${b}-tripla-x` } });
    const r = montarGrafo([...ramo('fuhaku', 'a'), ...ramo('hiruko', 'a'), ...ramo('indra', 'a'),
      tri('fuhaku', 'hiruko', 'indra'), tri('hiruko', 'fuhaku', 'indra'), tri('indra', 'fuhaku', 'hiruko')]);
    const { ini, fim } = fatiaDoSetor('fuhaku')!;
    const ang = r.pos['fuhaku-tripla-x']!.ang;
    expect(Math.min(ang - ini, fim - ang)).toBeGreaterThan(0.06); // a pista fica a 0,05 rad da divisa
  });
});
