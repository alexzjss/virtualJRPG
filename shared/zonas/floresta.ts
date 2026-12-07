// Bosque dos Enforcados: trilha sinuosa, rio com ponte, clareira da estátua e a boca da masmorra.
import type { InimigoMundo, ObjetoZona, ZonaDef } from '../tipos';
import { Tela, criarRng, distanciaTraco } from './util';
import { gerarMasmorra } from './masmorra';

const L = 50;
const P = 40;
/** Masmorra ligada ao bosque. */
export const ID_MASMORRA = 'gerar:masmorra:7';

// espinhas das trilhas (metros): os inimigos patrulham sobre elas e as árvores ficam longe delas
const PRINCIPAL: [number, number][] = [[2, 20], [9, 20], [15, 15], [22, 13], [30, 13], [36, 15], [41, 20], [41, 28], [36, 32], [30, 32]];
const NORTE: [number, number][] = [[41, 20], [45, 13], [45, 6]];
const SUL: [number, number][] = [[9, 20], [8, 28], [13, 34]];
const TRILHAS = [PRINCIPAL, NORTE, SUL];

function desenhar(): string[] {
  const t = new Tela(L, P, '#');
  t.traco(PRINCIPAL, 2.4, '.');
  t.traco(NORTE, 2.0, '.');
  t.traco(SUL, 1.9, '.');
  t.disco(3.5, 20, 2.6, '.');   // chegada
  t.disco(30, 32, 5.6, '.');    // clareira da estátua
  t.disco(13, 34, 3.1, '.');    // recanto do baú
  t.disco(45, 6, 3.3, '.');     // boca da masmorra
  // capim alto em manchas
  const rng = criarRng(4107);
  for (let k = 0; k < 22; k++) t.disco(2 + rng() * (L - 4), 2 + rng() * (P - 4), 1.4 + rng() * 1.6, ',', '.');
  // trilha batida
  t.traco(PRINCIPAL, 0.55, '=', '.,');
  t.traco(NORTE, 0.5, '=', '.,');
  // rio serpenteando de norte a sul
  for (let z = 0; z < P; z++) {
    const cx = 25 + Math.round(1.5 * Math.sin(z * 0.35));
    t.ret(cx - 1, z, 3, 1, '~');
  }
  t.ret(22, 12, 5, 3, '=');      // ponte
  t.ret(28, 30, 5, 5, '^');      // estrado de pedra da estátua
  t.moldura('#');
  return t.grade();
}

const fixos: ObjetoZona[] = [
  { id: 'portal-vila', tipo: 'portal', x: 1.9, z: 20.5, rot: Math.PI / 2, destino: { zona: 'vila', x: 35.5, z: 15 } },
  { id: 'placa-bosque', tipo: 'placa', x: 4.6, z: 18.2, texto: 'Bosque dos Enforcados. Siga a trilha. Não olhe para cima.' },
  { id: 'tocha-ponte-1', tipo: 'tocha', x: 21.5, z: 11.5 },
  { id: 'tocha-ponte-2', tipo: 'tocha', x: 27.5, z: 14.6 },
  { id: 'estatua-juramento', tipo: 'estatua', x: 30.5, z: 32.5 },
  { id: 'placa-estatua', tipo: 'placa', x: 30.5, z: 35.7, texto: 'Aos que juraram e quebraram o juramento. O Bosque guarda os nomes. As cordas também.' },
  { id: 'bau-bosque', tipo: 'bau', x: 13.5, z: 35.3, texto: 'Um cordão de cânhamo com nove nós e um dente de leite. Melhor não desfazer os nós.' },
  { id: 'cristal-1', tipo: 'cristal', x: 43.1, z: 5 },
  { id: 'cristal-2', tipo: 'cristal', x: 46.9, z: 5.2, escala: 1.3 },
  { id: 'cristal-3', tipo: 'cristal', x: 46.6, z: 8.2, escala: 0.7 },
  { id: 'cristal-4', tipo: 'cristal', x: 26.2, z: 34.4, escala: 0.8 },
  { id: 'npc-andarilho', tipo: 'npc', x: 6.4, z: 21.9, rot: -1.2, nome: 'Andarilho',
    visual: { nome: 'Andarilho', cor: '#4a5a6a', forma: 'humanoide', escala: 1.0, roupa: '#33414e', cabelo: '#3a3a44', arma: 'cajado' }, texto: 'Andarilho: Contei as cordas penduradas na ida: quarenta. Na volta, quarenta e uma. Não fui eu que amarrei a última.' },
];

// Encontros do bosque: lacaios perto da chegada, comuns pela trilha e um elite guardando a boca da cripta.
const inimigos: InimigoMundo[] = [
  { id: 'f-hitodama', def: 'hitodama', x: 12, z: 17.5, patrulha: [{ x: 12, z: 17.5 }, { x: 15, z: 15 }], grupo: ['hitodama', 'hitodama'] },
  { id: 'f-kappa', def: 'kappa-do-brejo', x: 19, z: 13.8, patrulha: [{ x: 19, z: 13.8 }, { x: 21.5, z: 13.2 }], grupo: ['kappa-do-brejo', 'kappa-do-brejo'] },
  { id: 'f-nure-onna', def: 'nure-onna', x: 30, z: 13, patrulha: [{ x: 30, z: 13 }, { x: 35, z: 14.5 }], grupo: ['nure-onna', 'kappa-do-brejo'] },
  { id: 'f-tengu', def: 'tengu-caido', x: 41, z: 21.5, patrulha: [{ x: 41, z: 21.5 }, { x: 41, z: 27 }], grupo: ['tengu-caido', 'hitodama'] },
  { id: 'f-oni', def: 'oni-menor', x: 37, z: 31.2, patrulha: [{ x: 37, z: 31.2 }, { x: 40.5, z: 28.5 }], grupo: ['oni-menor', 'noppera-bo'] },
  { id: 'f-jorogumo', def: 'jorogumo', x: 27.5, z: 28.5, patrulha: [{ x: 27.5, z: 28.5 }, { x: 33.5, z: 28.5 }], grupo: ['jorogumo', 'hitodama', 'hitodama'] },
  { id: 'f-oni-de-clava', def: 'oni-de-clava', x: 45, z: 10, grupo: ['oni-de-clava', 'oni-menor'] },
  { id: 'f-noppera', def: 'noppera-bo', x: 8.3, z: 26, patrulha: [{ x: 8.3, z: 26 }, { x: 10.5, z: 31 }], grupo: ['noppera-bo', 'noppera-bo'] },
];

/** Árvores e pedras espalhadas com semente fixa, longe das trilhas, dos objetos fixos e das patrulhas. */
function espalhar(grade: string[], portal: ObjetoZona): ObjetoZona[] {
  const rng = criarRng(1313);
  const postos: ObjetoZona[] = [];
  const evitar: { x: number; z: number }[] = [...fixos, portal, ...inimigos, ...inimigos.flatMap((i) => i.patrulha ?? [])];
  const tentar = (tipo: 'arvore' | 'pedra', max: number, folga: number) => {
    let n = 0;
    for (let k = 0; k < 900 && n < max; k++) {
      const x = Math.round((1.5 + rng() * (L - 3)) * 10) / 10;
      const z = Math.round((1.5 + rng() * (P - 3)) * 10) / 10;
      const escala = Math.round((0.8 + rng() * 0.5) * 100) / 100;
      const rot = Math.round(rng() * 628) / 100;
      const c = grade[Math.floor(z)][Math.floor(x)];
      if (c !== '.' && c !== ',') continue;
      if (TRILHAS.some((tr) => distanciaTraco(tr, x, z) < folga)) continue;
      if (evitar.some((e) => Math.hypot(e.x - x, e.z - z) < 2.3)) continue;
      if (postos.some((e) => Math.hypot(e.x - x, e.z - z) < 1.5)) continue;
      postos.push({ id: `${tipo}-${++n}`, tipo, x, z, escala, rot });
    }
  };
  tentar('arvore', 46, 1.55);
  tentar('pedra', 14, 1.7);
  return postos;
}

function montar(): ZonaDef {
  const grade = desenhar();
  const entradaMasmorra = gerarMasmorra(7).entrada;
  const portal: ObjetoZona = {
    id: 'portal-masmorra', tipo: 'portal', x: 45, z: 4.3,
    destino: { zona: ID_MASMORRA, x: entradaMasmorra.x, z: entradaMasmorra.z },
  };
  return {
    id: 'floresta',
    nome: 'Bosque dos Enforcados',
    tema: 'floresta',
    grade,
    entrada: { x: 4, z: 20.5 },
    objetos: [...fixos, portal, ...espalhar(grade, portal)],
    inimigos,
    hora: 'noite',
  };
}

export const floresta: ZonaDef = montar();
