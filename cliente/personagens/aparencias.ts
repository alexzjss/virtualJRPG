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
  /** anime = rosto de herói; monstro = olhos acesos; mascara = máscara de nô; vazio = sem rosto; caveira = órbitas e dentes */
  rosto: 'anime' | 'monstro' | 'mascara' | 'vazio' | 'caveira';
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
  /** traços de yokai (visual.tracos) */
  tracos: Traco[];
  /** nariz comprido de tengu */
  narizLongo?: boolean;
  /** pernas de aranha nas costas / no corpo */
  aranha?: boolean;
  /** corte da roupa desenhado no tronco */
  traje: 'camisa' | 'haori' | 'tunica' | 'kimono' | 'nu' | 'trapo';
  /** comprimento das abas/saia (m) */
  abasL?: number;
  /** tanga de pele de tigre (oni) */
  tanga?: boolean;
  /** tronco de gente sobre corpo de serpente (nure-onna) */
  serpente?: boolean;
  /** esqueleto gigante (gashadokuro): ossos no lugar do corpo */
  esqueleto?: boolean;
  /** cabeleira volumosa de oni; cabaça de sake na cintura; arma maior */
  volumoso?: boolean;
  cabaca?: boolean;
  /** cabelo caído sobre o rosto (onryō) */
  cabeloNoRosto?: boolean;
  /** corpo de tigre, cara de macaco (nue) */
  nue?: boolean;
  /** casco nas costas, prato na cabeça e bico (kappa) */
  casco?: boolean;
  /** pele que brilha no escuro (fogo-fátuo) */
  aceso?: boolean;
  /** coluna curvada para a frente (kappa, oni faminto) */
  corcunda?: boolean;
  /** chifres ainda curtos (oni menor) */
  chifreCurto?: boolean;
}
export type Traco = NonNullable<VisualPersonagem['tracos']>[number];

const NOMEADAS: Record<string, Partial<Aparencia>> = {
  // sobretudo/capa preta de gola alta, camisa branca aberta de manga dobrada, camiseta e calça escuras, tênis branco
  shinkai: {
    pele: '#f0c9a8', cabelo: '#16171d', estiloCabelo: 'espetado', olhos: '#3a3f4d',
    roupa: '#f4f2ee', dentro: '#1b1c22', detalhe: '#c9c4bb', mangas: 'curta', capa: '#1d1e2a', traje: 'camisa',
    calca: '#23242c', calcado: '#f1efea', cinto: '#5a3a2a',
  },
  // haori branco de manga larga sobre uniforme verde-escuro abotoado, calça balão presa na canela, cicatriz no rosto
  mikhail: {
    pele: '#f3cdaa', cabelo: '#15161b', estiloCabelo: 'espetado', olhos: '#8a6fd6', cicatriz: true,
    roupa: '#f1ece6', dentro: '#1f3329', detalhe: '#d8d8d8', mangas: 'larga', traje: 'haori',
    calca: '#1f3329', calcaLarga: true, faixasCanela: '#efe9df', calcado: '#1c2622', cinto: '#f1ece6',
  },
  // cabelo prateado ondulado, túnica cinza-esverdeada com debrum dourado e abas, calça preta, bota marrom alta, mãos enfaixadas
  thomas: {
    pele: '#f2cfae', cabelo: '#c9cbd6', estiloCabelo: 'ondulado', olhos: '#d9a520',
    roupa: '#4e5b55', dentro: '#1c1b20', detalhe: '#c8a85a', mangas: 'longa', abas: '#4e5b55', traje: 'tunica',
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
      roupa: '#4a4f60', detalhe: v.cor, mangas: 'longa', calca: '#3b3f4e', calcado: '#2c2f3b', cinto: '#2c2f3b', chifres: !v.tracos, tracos: [], traje: 'trapo',
    };
  } else if (v.forma === 'espectro') {
    base = {
      pele: '#191630', cabelo: '#191630', estiloCabelo: 'nenhum', olhos: v.cor, rosto: 'monstro',
      roupa: tom(v.cor, -0.72), detalhe: v.cor, mangas: 'larga', calca: tom(v.cor, -0.72), calcado: '#191630', cinto: tom(v.cor, -0.5), tracos: [], traje: 'kimono',
    };
  } else if (v.forma === 'besta') {
    base = {
      pele: tom(v.cor, -0.62), cabelo: tom(v.cor, -0.8), estiloCabelo: 'espetado', olhos: v.cor, rosto: 'monstro',
      roupa: tom(v.cor, -0.62), detalhe: v.cor, mangas: 'longa', calca: tom(v.cor, -0.62), calcado: '#20222c', cinto: '#20222c', tracos: [], traje: 'trapo',
    };
  } else {
    // gente comum: quimono com gola clara, obi e saia até a canela
    base = {
      pele: '#f0cba8', cabelo: tom(v.cor, -0.7), estiloCabelo: 'liso', olhos: v.cor, rosto: 'anime',
      roupa: tom(v.cor, -0.45), dentro: '#ece7dc', detalhe: v.cor, mangas: 'longa', abas: tom(v.cor, -0.45), abasL: 0.62,
      calca: '#262a38', calcado: '#3a2f2a', cinto: tom(v.cor, -0.7), tracos: [], traje: 'kimono',
    };
  }
  // personagem nomeado parte de uma base neutra (sem abas/botas do genérico)
  const neutra: Aparencia = {
    pele: '#f0cba8', cabelo: '#16171d', estiloCabelo: 'liso', olhos: v.cor, rosto: 'anime',
    roupa: '#3a3f4d', detalhe: v.cor, mangas: 'longa', calca: '#23242c', calcado: '#2a2a30', cinto: '#3a2f2a', tracos: [], traje: 'tunica',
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
  // ----- yokai: traços mudam rosto, cabelo e roupa -----
  const tr = v.tracos ?? [];
  ap.tracos = [...tr];
  const tem = (t: Traco) => tr.includes(t);
  if (tr.length) {
    if (tem('chifres')) ap.chifres = true;
    if (v.forma !== 'besta') {
      if (tem('mascara')) ap.rosto = 'mascara';
      else if (tem('ossos')) ap.rosto = 'caveira';
      else if (v.forma !== 'humanoide' || tem('chifres') || tem('presas') || tem('olhos') || tem('chamas')) ap.rosto = 'monstro';
    }
    if (tem('cabelo-longo')) {
      ap.estiloCabelo = 'liso';
      if (!v.cabelo) ap.cabelo = '#14121c';
    } else if (v.forma === 'humanoide' && (tem('chifres') || tem('mascara')) && !v.cabelo) ap.cabelo = '#17151c';
    if (tem('ossos')) {
      // osso exposto: sem roupa de gente, tudo cor de osso velho
      ap.pele = v.pele ?? '#d9d2bd';
      ap.estiloCabelo = tem('cabelo-longo') ? 'liso' : 'nenhum';
    }
    if (v.forma === 'humanoide') {
      // yokai de corpo humano: quimono escuro aberto no peito, barra em farrapos, descalço
      ap.botaAlta = false;
      ap.dentro = undefined;
      ap.calcado = ap.pele;
      ap.traje = 'kimono';
      ap.abas = ap.roupa;
      ap.abasL = 0.5;
      ap.cinto = tom(ap.roupa, -0.5);
      ap.mangas = tem('asas') || tem('mascara') || tem('cabelo-longo') ? 'larga' : 'curta';
    }
    if (v.forma === 'colosso' && !tem('ossos')) {
      // oni: corpo à mostra, tanga de pele de tigre
      ap.traje = 'nu';
      ap.tanga = true;
      ap.abas = '#c8a45a';
      ap.abasL = 0.3;
      ap.mangas = 'curta';
      ap.calcado = ap.pele;
      ap.cinto = '#3a2a22';
    }
    if (v.forma === 'espectro') {
      ap.traje = 'kimono';
      ap.dentro = undefined;
    }
  }
  // olhos acesos precisam destacar do corpo: cor-tema pálida ou igual à pele vira carmesim
  if (tr.length && (tem('ossos') || ap.olhos.toLowerCase() === ap.pele.toLowerCase())) ap.olhos = '#e0314a';
  if (/noppera/.test(chave)) ap.rosto = 'vazio';
  if (/tengu/.test(chave)) ap.narizLongo = true;
  if (/gumo/.test(chave)) ap.aranha = true;
  if (/hitodama/.test(chave)) ap.aceso = true;
  if (/nure/.test(chave)) { ap.serpente = true; ap.traje = 'kimono'; ap.mangas = 'larga'; ap.rosto = 'monstro'; if (!v.roupa) ap.roupa = '#22363a'; ap.cinto = '#a3122a'; }
  if (/gashadokuro/.test(chave) || (v.forma === 'colosso' && tem('ossos'))) ap.esqueleto = true;
  if (/shuten/.test(chave)) { ap.volumoso = true; ap.cabaca = true; ap.abasL = 0.66; ap.mangas = 'larga'; ap.cinto = '#c8a45a'; }
  if (/oni/.test(chave) && tem('cabelo-longo') === false && tem('chifres')) {
    ap.volumoso = true;
    if (v.forma === 'humanoide') {
      // oni de corpo humano: peito à mostra, tanga de pele de tigre, como os colossos
      ap.traje = 'nu';
      ap.tanga = true;
      ap.abas = '#c8a45a';
      ap.abasL = 0.34;
      ap.mangas = 'curta';
      ap.calcado = ap.pele;
      ap.cinto = '#3a2a22';
      ap.corcunda = true;
      ap.chifreCurto = true;
    }
  }
  if (/onryo/.test(chave)) { ap.cabeloNoRosto = true; ap.mangas = 'larga'; ap.cinto = ap.roupa; }
  if (/^nue$/.test(chave)) ap.nue = true;
  if (/kappa/.test(chave)) {
    // homem-tartaruga curvado: casco, prato e bico; corpo à mostra com um trapo na cintura
    ap.casco = true;
    ap.corcunda = true;
    ap.rosto = 'monstro';
    ap.estiloCabelo = 'liso';
    ap.traje = 'nu';
    ap.tanga = true;
    ap.abas = '#3d5240';
    ap.abasL = 0.34;
    ap.mangas = 'curta';
    ap.calcado = ap.pele;
    ap.cinto = '#22301f';
  }
  return ap;
}
