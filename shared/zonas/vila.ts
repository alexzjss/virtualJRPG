// Vila de Kurogane: zona inicial feita à mão (grade desenhada por código para ficar legível e conferível).
import type { ObjetoZona, ZonaDef } from '../tipos';
import { Tela } from './util';

const L = 40;
const P = 30;

function desenhar(): string[] {
  const t = new Tela(L, P, '.');
  // encosta rochosa em volta, mais grossa nos cantos
  t.disco(0, 0, 4.2, '#');
  t.disco(L, 0, 5, '#');
  t.disco(0, P, 4.2, '#');
  t.disco(L, P, 4.4, '#');
  t.disco(12, 0, 2.2, '#');
  t.disco(28, P, 2.4, '#');
  // lagoa a oeste
  t.disco(6.5, 13.5, 2.6, '~');
  // capim alto
  t.disco(5.5, 5.5, 2.6, ',', '.');
  t.disco(33, 4.5, 3.2, ',', '.');
  t.disco(34.5, 24.5, 3.2, ',', '.');
  t.disco(25.5, 10.5, 1.8, ',', '.');
  t.disco(12.5, 11.5, 1.8, ',', '.');
  t.disco(3.5, 21, 2, ',', '.');
  t.ret(5, 24, 9, 4, ',', '.'); // roça cercada
  // praça calçada e caminhos
  t.disco(20, 15, 4.2, '=');
  t.traco([[20, 15], [38, 15]], 1.0, '=', '.,'); // saída para a floresta
  t.traco([[20, 15], [20, 25]], 0.9, '=', '.,');
  t.traco([[20, 15], [20, 7]], 0.9, '=', '.,');
  t.traco([[20, 15], [10, 15]], 0.9, '=', '.,');
  t.moldura('#');
  return t.grade();
}

function cercas(): ObjetoZona[] {
  const lista: ObjetoZona[] = [];
  let n = 0;
  const peca = (x: number, z: number, rot = 0) => lista.push({ id: `cerca-${++n}`, tipo: 'cerca', x, z, rot });
  // roça a sudoeste (abertura em x=9.5)
  for (let x = 5.5; x <= 13.5; x++) if (x !== 9.5) peca(x, 23.9);
  for (let z = 24.4; z <= 27.4; z++) {
    peca(5, z, Math.PI / 2);
    peca(14, z, Math.PI / 2);
  }
  // corredor da saída leste
  for (let x = 31.5; x <= 36.5; x++) {
    peca(x, 13.3);
    peca(x, 16.7);
  }
  return lista;
}

const objetos: ObjetoZona[] = [
  // casas (frente em +Z, viradas para a câmera)
  { id: 'casa-anciao', tipo: 'casa', x: 20, z: 4.4, escala: 1.25 },
  { id: 'casa-ferreiro', tipo: 'casa', x: 29.5, z: 8.4 },
  { id: 'casa-oeste', tipo: 'casa', x: 10.5, z: 7 },
  { id: 'casa-sul-1', tipo: 'casa', x: 11, z: 20.6 },
  { id: 'casa-sul-2', tipo: 'casa', x: 29, z: 22, rot: -Math.PI / 2 },
  // praça
  { id: 'fogueira-praca', tipo: 'fogueira', x: 20, z: 15 },
  { id: 'tocha-praca-1', tipo: 'tocha', x: 17, z: 12 },
  { id: 'tocha-praca-2', tipo: 'tocha', x: 23, z: 12 },
  { id: 'tocha-praca-3', tipo: 'tocha', x: 17, z: 18 },
  { id: 'tocha-praca-4', tipo: 'tocha', x: 23, z: 18 },
  { id: 'placa-praca', tipo: 'placa', x: 22.6, z: 17.2, texto: 'Vila de Kurogane. O fogo da praça não se apaga: enquanto arder, os mortos ficam do lado de lá da cerca.' },
  { id: 'placa-saida', tipo: 'placa', x: 30.4, z: 13.2, texto: 'Bosque dos Enforcados, a leste. Quem entra depois do pôr do sol não volta inteiro.' },
  // gente
  { id: 'npc-otsune', tipo: 'npc', x: 18.1, z: 13.5, rot: 0.6, nome: 'Velha Otsune',
    visual: { nome: 'Velha Otsune', cor: '#8a7a68', forma: 'humanoide', escala: 0.92, roupa: '#4a3f33', cabelo: '#cfc9bd', arma: 'nenhuma' }, texto: 'Velha Otsune: Vocês carregam Vínculos... dá para sentir o cheiro. O último que passou por aqui com um desses virou adubo do Bosque.' },
  { id: 'npc-gantetsu', tipo: 'npc', x: 27.4, z: 10.8, nome: 'Ferreiro Gantetsu',
    visual: { nome: 'Ferreiro Gantetsu', cor: '#6b5a48', forma: 'humanoide', escala: 1.08, roupa: '#3a3130', cabelo: '#2a2222', pele: '#caa180', arma: 'nenhuma' }, texto: 'Ferreiro Gantetsu: Lâmina boa não salva ninguém. O que salva é saber a hora de não sacar. Vocês ainda não sabem.' },
  { id: 'npc-ren', tipo: 'npc', x: 30.2, z: 17.6, rot: -0.8, nome: 'Ren',
    visual: { nome: 'Ren', cor: '#5a7a4a', forma: 'humanoide', escala: 0.85, roupa: '#445a3a', cabelo: '#241a12', arma: 'nenhuma' }, texto: 'Ren: Meu irmão foi buscar lenha e voltou andando esquisito. A mãe trancou ele no celeiro. Ele ainda bate na porta à noite.' },
  // saída
  { id: 'portal-floresta', tipo: 'portal', x: 37.6, z: 15, rot: Math.PI / 2, destino: { zona: 'floresta', x: 4, z: 20.5 } },
  // natureza e achados
  { id: 'bau-vila', tipo: 'bau', x: 33.5, z: 2.8, texto: 'Três moedas de cobre e um talismã rasgado ao meio. Alguém saiu daqui às pressas.' },
  { id: 'arvore-1', tipo: 'arvore', x: 3.5, z: 9.5, escala: 1.1 },
  { id: 'arvore-2', tipo: 'arvore', x: 15.2, z: 3.4 },
  { id: 'arvore-3', tipo: 'arvore', x: 25, z: 3, escala: 1.2 },
  { id: 'arvore-4', tipo: 'arvore', x: 35.5, z: 6 },
  { id: 'arvore-5', tipo: 'arvore', x: 36.2, z: 10.6, escala: 0.9 },
  { id: 'arvore-6', tipo: 'arvore', x: 3.4, z: 18.6 },
  { id: 'arvore-7', tipo: 'arvore', x: 16.6, z: 23.6, escala: 1.15 },
  { id: 'arvore-8', tipo: 'arvore', x: 24, z: 26.4 },
  { id: 'arvore-9', tipo: 'arvore', x: 36, z: 21 },
  { id: 'arvore-10', tipo: 'arvore', x: 24.4, z: 20.6, escala: 0.9 },
  { id: 'arvore-11', tipo: 'arvore', x: 6.2, z: 17.6 },
  { id: 'arvore-12', tipo: 'arvore', x: 14.6, z: 12.6 },
  { id: 'pedra-1', tipo: 'pedra', x: 9.6, z: 16.9 },
  { id: 'pedra-2', tipo: 'pedra', x: 31, z: 3.4, escala: 0.8 },
  { id: 'pedra-3', tipo: 'pedra', x: 36.8, z: 25.6, escala: 1.2 },
  { id: 'pedra-4', tipo: 'pedra', x: 15.4, z: 17.6, escala: 0.6 },
  ...cercas(),
];

export const vila: ZonaDef = {
  id: 'vila',
  nome: 'Vila de Kurogane',
  tema: 'vila',
  grade: desenhar(),
  entrada: { x: 20, z: 22.5 },
  objetos,
  inimigos: [],
  hora: 'tarde',
};
