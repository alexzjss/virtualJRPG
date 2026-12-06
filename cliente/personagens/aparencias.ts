// Aparência do boneco procedural. Shinkai, Mikhail e Thomas foram lidos dos PNGs de frente/retrato
// (cor de cabelo, roupa, silhueta). Os campos cabelo/roupa/pele do visual têm prioridade quando presentes.
import type { VisualPersonagem } from '../../shared/tipos';
import { tom } from './comum';

export type EstiloCabelo = 'espetado' | 'ondulado' | 'liso' | 'nenhum';
export interface Aparencia {
  pele: string;
  cabelo: string;
  estiloCabelo: EstiloCabelo;
  /** cor da íris (padrão: cor-tema) */
  olhos: string;
  rosto: 'anime' | 'monstro';
  cicatriz?: boolean;
  /** peça de cima (peito, abdômen, mangas) */
  roupa: string;
  /** faixa aberta na frente mostrando a peça de baixo */
  dentro?: string;
  /** debrum/botões/fivela */
  detalhe: string;
  mangas: 'curta' | 'longa' | 'larga';
  /** abas penduradas na cintura (túnica, haori) */
  abas?: string;
  /** capa longa nas costas, com gola alta */
  capa?: string;
  calca: string;
  calcaLarga?: boolean;
  /** faixas na canela (calça presa) */
  faixasCanela?: string;
  calcado: string;
  botaAlta?: boolean;
  cinto: string;
  /** faixas nas mãos */
  maos?: string;
  chifres?: boolean;
}

const NOMEADAS: Record<string, Partial<Aparencia>> = {
  // sobretudo/capa preta de gola alta, camisa branca aberta de manga dobrada, camiseta e calça escuras, tênis branco
  shinkai: {
    pele: '#f0c9a8', cabelo: '#16171d', estiloCabelo: 'espetado', olhos: '#3a3f4d',
    roupa: '#f4f2ee', dentro: '#1b1c22', detalhe: '#c9c4bb', mangas: 'curta', capa: '#1d1e2a',
    calca: '#23242c', calcado: '#f1efea', cinto: '#5a3a2a',
  },
  // haori branco de manga larga sobre uniforme verde-escuro abotoado, calça balão presa na canela, cicatriz no rosto
  mikhail: {
    pele: '#f3cdaa', cabelo: '#15161b', estiloCabelo: 'espetado', olhos: '#8a6fd6', cicatriz: true,
    roupa: '#f1ece6', dentro: '#1f3329', detalhe: '#d8d8d8', mangas: 'larga',
    calca: '#1f3329', calcaLarga: true, faixasCanela: '#efe9df', calcado: '#1c2622', cinto: '#f1ece6',
  },
  // cabelo prateado ondulado, túnica cinza-esverdeada com debrum dourado e abas, calça preta, bota marrom alta, mãos enfaixadas
  thomas: {
    pele: '#f2cfae', cabelo: '#c9cbd6', estiloCabelo: 'ondulado', olhos: '#d9a520',
    roupa: '#4e5b55', dentro: '#1c1b20', detalhe: '#c8a85a', mangas: 'longa', abas: '#4e5b55',
    calca: '#1e1d22', calcado: '#5b4336', botaAlta: true, cinto: '#6b4a32', maos: '#e9dcc6',
  },
};

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function aparenciaDe(v: VisualPersonagem): Aparencia {
  const chave = semAcento(v.nome);
  const nomeada = NOMEADAS[chave] ?? NOMEADAS[chave.split(/\s+/)[0]];
  let base: Aparencia;
  if (v.forma === 'colosso') {
    base = {
      pele: '#6f7486', cabelo: '#2a2c38', estiloCabelo: 'nenhum', olhos: v.cor, rosto: 'monstro',
      roupa: '#4a4f60', detalhe: v.cor, mangas: 'longa', calca: '#3b3f4e', calcado: '#2c2f3b', cinto: '#2c2f3b', chifres: true,
    };
  } else if (v.forma === 'espectro') {
    base = {
      pele: '#191630', cabelo: '#191630', estiloCabelo: 'nenhum', olhos: v.cor, rosto: 'monstro',
      roupa: tom(v.cor, -0.72), detalhe: v.cor, mangas: 'larga', calca: tom(v.cor, -0.72), calcado: '#191630', cinto: tom(v.cor, -0.5),
    };
  } else if (v.forma === 'besta') {
    base = {
      pele: tom(v.cor, -0.62), cabelo: tom(v.cor, -0.8), estiloCabelo: 'espetado', olhos: v.cor, rosto: 'monstro',
      roupa: tom(v.cor, -0.62), detalhe: v.cor, mangas: 'longa', calca: tom(v.cor, -0.62), calcado: '#20222c', cinto: '#20222c',
    };
  } else {
    base = {
      pele: '#f0cba8', cabelo: tom(v.cor, -0.7), estiloCabelo: 'liso', olhos: v.cor, rosto: 'anime',
      roupa: tom(v.cor, -0.45), dentro: '#ece7dc', detalhe: v.cor, mangas: 'longa', abas: tom(v.cor, -0.45),
      calca: '#262a38', calcado: '#3a2f2a', botaAlta: true, cinto: '#3a2f2a',
    };
  }
  // personagem nomeado parte de uma base neutra (sem abas/botas do genérico)
  const neutra: Aparencia = {
    pele: '#f0cba8', cabelo: '#16171d', estiloCabelo: 'liso', olhos: v.cor, rosto: 'anime',
    roupa: '#3a3f4d', detalhe: v.cor, mangas: 'longa', calca: '#23242c', calcado: '#2a2a30', cinto: '#3a2f2a',
  };
  const ap: Aparencia = nomeada ? { ...neutra, ...nomeada } : base;
  // dicas do visual têm prioridade
  if (v.pele) ap.pele = v.pele;
  if (v.cabelo) {
    ap.cabelo = v.cabelo;
    if (ap.estiloCabelo === 'nenhum' && v.forma === 'humanoide') ap.estiloCabelo = 'liso';
  }
  if (v.roupa) {
    ap.roupa = v.roupa;
    if (ap.abas) ap.abas = v.roupa;
    if (v.forma !== 'humanoide') ap.calca = v.roupa;
  }
  return ap;
}
