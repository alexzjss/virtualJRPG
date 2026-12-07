// Gerador determinístico de masmorra: salas numa grade de lotes, ligadas por corredores em L.
// Mesma semente = mesma zona (o servidor e os clientes geram cada um a sua cópia).
import type { InimigoMundo, ObjetoZona, ZonaDef } from '../tipos';
import { Tela, andavel, criarRng, esquecerZona } from './util';

/** Onde o portal de volta deixa o grupo na floresta (ao lado do portal da masmorra). */
export const VOLTA_FLORESTA = { zona: 'floresta', x: 45, z: 8 };

const COLS = 4;
const LINS = 3;
const LOTE_L = 13;
const LOTE_P = 11;
// yokai da cripta: comuns nas salas da frente, elites no fundo, o Gashadokuro no estrado
const FRACOS = ['oni-menor', 'nure-onna', 'tengu-caido', 'jorogumo'];
const FORTES = ['oni-de-clava', 'onryo', 'tsuchigumo'];
/** Chefe da cripta. */
export const CHEFE_MASMORRA = 'gashadokuro';
const ACHADOS = [
  'Ossos pequenos embrulhados em seda. Um selo de papel ainda morno.',
  'Um frasco de aura coagulada. Pulsa quando você chega perto.',
  'Correntes partidas por dentro. O que estava preso aqui saiu sozinho.',
  'Um diário com todas as páginas iguais: "ele acorda quando a sétima tocha apagar".',
];

interface Sala { i: number; col: number; lin: number; x0: number; z0: number; l: number; p: number; cx: number; cz: number; viz: number[]; dist: number }

export function gerarMasmorra(semente: number): ZonaDef {
  const rng = criarRng(semente);
  const inteiro = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const escolher = <T>(lista: T[]): T => lista[Math.floor(rng() * lista.length)];

  // --- grafo de salas: árvore geradora por busca em profundidade + ligações extras ---
  const salas: Sala[] = [];
  for (let lin = 0; lin < LINS; lin++) {
    for (let col = 0; col < COLS; col++) salas.push({ i: salas.length, col, lin, x0: 0, z0: 0, l: 0, p: 0, cx: 0, cz: 0, viz: [], dist: -1 });
  }
  const em = (col: number, lin: number) => (col >= 0 && lin >= 0 && col < COLS && lin < LINS ? salas[lin * COLS + col] : undefined);
  const vizinhasDe = (s: Sala) => [em(s.col + 1, s.lin), em(s.col - 1, s.lin), em(s.col, s.lin + 1), em(s.col, s.lin - 1)].filter((v): v is Sala => !!v);
  const ligar = (a: Sala, b: Sala) => {
    if (a.viz.includes(b.i)) return;
    a.viz.push(b.i);
    b.viz.push(a.i);
  };
  const inicio = em(0, inteiro(0, LINS - 1))!;
  const visitadas = new Set<number>([inicio.i]);
  const pilha = [inicio];
  while (pilha.length) {
    const atual = pilha[pilha.length - 1];
    const livres = vizinhasDe(atual).filter((v) => !visitadas.has(v.i));
    if (!livres.length) {
      pilha.pop();
      continue;
    }
    const prox = escolher(livres);
    ligar(atual, prox);
    visitadas.add(prox.i);
    pilha.push(prox);
  }
  for (let k = 0; k < 2; k++) {
    const a = escolher(salas);
    ligar(a, escolher(vizinhasDe(a)));
  }
  // distância em salas a partir da entrada; o chefe fica na mais distante
  inicio.dist = 0;
  const fila = [inicio];
  for (let k = 0; k < fila.length; k++) {
    for (const v of fila[k].viz) {
      if (salas[v].dist < 0) {
        salas[v].dist = fila[k].dist + 1;
        fila.push(salas[v]);
      }
    }
  }
  const chefe = salas.reduce((m, s) => (s.dist > m.dist ? s : m), inicio);

  // --- tamanhos e posições ---
  for (const s of salas) {
    s.l = s === chefe ? 11 : s === inicio ? 7 : inteiro(6, 10);
    s.p = s === chefe ? 9 : s === inicio ? 6 : inteiro(5, 8);
    s.x0 = 1 + s.col * LOTE_L + inteiro(1, LOTE_L - s.l - 1);
    s.z0 = 1 + s.lin * LOTE_P + inteiro(1, LOTE_P - s.p - 1);
    s.cx = s.x0 + Math.floor(s.l / 2);
    s.cz = s.z0 + Math.floor(s.p / 2);
  }

  // --- grade ---
  const t = new Tela(COLS * LOTE_L + 2, LINS * LOTE_P + 2, '#');
  for (const s of salas) t.ret(s.x0, s.z0, s.l, s.p, '.');
  const faixaX = (xa: number, xb: number, z: number) => t.ret(Math.min(xa, xb), z, Math.abs(xb - xa) + 2, 2, '.', '#');
  const faixaZ = (za: number, zb: number, x: number) => t.ret(x, Math.min(za, zb), 2, Math.abs(zb - za) + 2, '.', '#');
  for (const a of salas) {
    for (const j of a.viz) {
      if (j < a.i) continue;
      const b = salas[j];
      if (a.lin === b.lin) {
        faixaX(a.cx, b.cx, a.cz);
        faixaZ(a.cz, b.cz, b.cx);
      } else {
        faixaZ(a.cz, b.cz, a.cx);
        faixaX(a.cx, b.cx, b.cz);
      }
    }
  }
  t.ret(chefe.cx - 2, chefe.cz - 2, 5, 5, '^'); // estrado do chefe

  // --- objetos ---
  const objetos: ObjetoZona[] = [];
  const por = (tipo: ObjetoZona['tipo'], x: number, z: number, extra?: Partial<ObjetoZona>) =>
    objetos.push({ id: `${tipo}-${objetos.length + 1}`, tipo, x, z, ...extra });
  let baus = 0;
  for (const s of salas) {
    const x1 = s.x0 + s.l;
    const z1 = s.z0 + s.p;
    por('tocha', s.x0 + 0.5, s.z0 + 0.5);
    por('tocha', x1 - 0.5, z1 - 0.5);
    if (s === chefe) {
      por('tocha', x1 - 0.5, s.z0 + 0.5);
      por('tocha', s.x0 + 0.5, z1 - 0.5);
    }
    const especial = s === chefe || s === inicio;
    if (s.l >= 9) {
      for (const [px, pz] of [[s.x0 + 2, s.z0 + 2], [x1 - 2, s.z0 + 2], [s.x0 + 2, z1 - 2], [x1 - 2, z1 - 2]]) por('pilar', px, pz);
    } else if (!especial && s.l >= 7 && s.p >= 6 && rng() < 0.5) {
      t.ret(s.cx - 1, s.cz - 1, 2, 2, '~'); // poço
    }
    // restos junto à parede (sem sorteio: não mexe na sequência do gerador)
    if (s !== inicio) por('pedra', s.x0 + 0.9, z1 - 0.9, { escala: 0.9, rot: s.i * 1.3 });
    if (!especial && rng() < 0.45) por('cristal', x1 - 1.5, s.z0 + 1.5, { escala: 0.7 + rng() * 0.5 });
    if (!especial && s.viz.length === 1) {
      por('bau', s.cx + 0.5, s.z0 + 0.8, { texto: ACHADOS[baus++ % ACHADOS.length] });
    }
  }
  if (baus === 0) {
    const s = salas.find((v) => v !== chefe && v !== inicio)!;
    por('bau', s.cx + 0.5, s.z0 + 0.8, { texto: ACHADOS[0] });
  }
  por('portal', inicio.x0 + 1.5, inicio.z0 + 1.5, { destino: { ...VOLTA_FLORESTA } });
  por('placa', inicio.x0 + inicio.l - 1.5, inicio.z0 + 0.6, { texto: 'As tochas daqui não foram acesas por mãos vivas. Conte-as na ida. Conte de novo na volta.' });
  // jizo de pedra atrás do estrado: quem selou a cripta deixou alguém de vigia
  por('estatua', chefe.cx + 0.5, chefe.z0 + 1.1);

  const zona: ZonaDef = {
    id: `masmorra-${semente}`,
    nome: 'Cripta dos Selos Partidos',
    tema: 'masmorra',
    grade: t.grade(),
    entrada: { x: inicio.cx + 0.5, z: inicio.cz + 0.5 },
    objetos,
    inimigos: [],
    hora: 'noite',
    semente,
  };

  // --- inimigos por sala ---
  const inimigos: InimigoMundo[] = zona.inimigos;
  const pontoLivre = (s: Sala): { x: number; z: number } | undefined => {
    for (let k = 0; k < 30; k++) {
      const x = s.x0 + 1 + rng() * (s.l - 2);
      const z = s.z0 + 1 + rng() * (s.p - 2);
      const ok = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([dx, dz]) => andavel(zona, x + dx, z + dz));
      if (ok) return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
    }
    return undefined;
  };
  for (const s of salas) {
    if (s === inicio || s === chefe) continue;
    const grupos = s.l * s.p >= 56 && rng() < 0.5 ? 2 : 1;
    for (let g = 0; g < grupos; g++) {
      const a = pontoLivre(s);
      const b = pontoLivre(s);
      if (!a) continue;
      const lista = s.dist >= 3 ? [...FORTES, ...FRACOS] : FRACOS;
      const def = s.dist >= 3 ? escolher(FORTES) : escolher(FRACOS);
      const grupo = [def];
      for (let k = inteiro(0, 2); k > 0; k--) grupo.push(escolher(lista));
      inimigos.push({ id: `m${semente}-s${s.i}-${g}`, def, x: a.x, z: a.z, patrulha: b ? [a, b] : undefined, grupo });
    }
  }
  inimigos.push({
    id: `m${semente}-chefe`, def: CHEFE_MASMORRA, x: chefe.cx + 0.5, z: chefe.cz + 0.5,
    grupo: [CHEFE_MASMORRA, 'onryo', 'onryo'],
  });
  esquecerZona(zona);
  return zona;
}
