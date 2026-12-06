// Dados da demo de batalha (usados pelo motor de mentira): três heróis com kits que cobrem as 18 famílias de animação,
// um ápice com cutscene e um domínio; três inimigos e o boneco de treino.
import type { AlvoNo, AnimSpec, Atributo, DefInimigo, Elemento, FamiliaAnim, Ficha, NoGrafo, TipoNo } from '../../shared/tipos';

type Extra = Partial<Pick<NoGrafo, 'poder' | 'golpes' | 'custo' | 'limite' | 'efeitos' | 'forma' | 'dominio' | 'attr' | 'ct' | 'desc'>> & { anim?: Partial<AnimSpec>; tipo?: TipoNo };

const TECNICAS: Record<string, NoGrafo> = {};
function tec(id: string, nome: string, elemento: Elemento, familia: FamiliaAnim, alvo: AlvoNo, x: Extra = {}): string {
  const tipo: TipoNo = x.tipo ?? (familia === 'cura' ? 'cura' : familia === 'buff' ? 'suporte' : familia === 'forma' ? 'forma' : familia === 'dominio' ? 'dominio' : 'ataque');
  TECNICAS[id] = {
    id, nome, setor: 'marcial', ramo: 'Demo', tipo, desc: x.desc ?? nome, grau: 1, xp: 0, rel: 'raiz', requer: [],
    elemento, alvo, attr: x.attr ?? 'FOR', poder: x.poder, golpes: x.golpes, ct: x.ct, custo: x.custo, limite: x.limite,
    efeitos: x.efeitos, forma: x.forma, dominio: x.dominio,
    anim: { familia, ...x.anim },
  };
  return id;
}

// ----- kits dos heróis (cobrem as 18 famílias) -----
const KITS: string[][] = [
  [
    tec('d-faisca', 'Faísca', 'indra', 'raio', 'inimigo', { poder: 15, custo: { aura: 3 }, attr: 'INT', anim: { camera: 'corte-seco' } }),
    tec('d-corte-relampago', 'Corte Relâmpago', 'indra', 'corte', 'inimigo', { poder: 24, golpes: 3, custo: { aura: 5 }, attr: 'DES', anim: { cutin: true, kanji: '雷', camera: 'lateral' } }),
    tec('d-passo-trovao', 'Passo do Trovão', 'indra', 'investida', 'inimigo', { poder: 17, custo: { aura: 4 }, attr: 'AGI', anim: { camera: 'travelling' } }),
    tec('d-manto-raijin', 'Manto de Raijin', 'indra', 'forma', 'self', { custo: { aura: 6 }, forma: { turnos: 3, mods: { atk: 25 } }, anim: { cutin: true, kanji: '雷神' } }),
    tec('d-cao-trovao', 'Invocar Cão do Trovão', 'tsukuyomi', 'invocacao', 'inimigo', { poder: 20, custo: { aura: 7 }, attr: 'INT' }),
    tec('d-julgamento', 'Julgamento de Indra', 'indra', 'area', 'inimigos', { poder: 46, limite: true, attr: 'INT', anim: { cutscene: true, kanji: '天雷', camera: 'aerea' } }),
  ],
  [
    tec('d-tiro', 'Tiro Certeiro', 'fis', 'tiro', 'inimigo', { poder: 14, attr: 'DES', custo: { aura: 2 } }),
    tec('d-rajada', 'Rajada de Vento', 'fuhaku', 'rajada', 'inimigo', { poder: 22, golpes: 4, custo: { aura: 5 }, attr: 'DES' }),
    tec('d-lamina-vento', 'Lâmina de Vento', 'fuhaku', 'onda', 'inimigos', { poder: 15, custo: { aura: 6 }, attr: 'DES', anim: { cutin: true, kanji: '風' } }),
    tec('d-brisa', 'Brisa Curativa', 'amaterasu', 'cura', 'aliado', { poder: 24, custo: { aura: 5 }, attr: 'SAB' }),
    tec('d-selo-gelido', 'Selo Gélido', 'frio', 'selo', 'inimigo', { poder: 9, custo: { aura: 4 }, attr: 'INT', efeitos: [{ t: 'cond', cond: 'lento', turnos: 2, chance: 80 }] }),
    tec('d-olho-tufao', 'Domínio: Olho do Tufão', 'fuhaku', 'dominio', 'campo', { custo: { aura: 10 }, dominio: { turnos: 3, aliados: { atk: 20 } }, anim: { cutscene: true, kanji: '嵐域' } }),
  ],
  [
    tec('d-soco', 'Soco Mutante', 'hiruko', 'soco', 'inimigo', { poder: 15, custo: { aura: 2 } }),
    tec('d-chute', 'Chute Giratório', 'fis', 'chute', 'inimigo', { poder: 18, golpes: 2, custo: { aura: 3 } }),
    tec('d-agarrao', 'Agarrão Predador', 'hiruko', 'agarrao', 'inimigo', { poder: 23, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'atordoado', turnos: 1, chance: 35 }], anim: { cutin: true, kanji: '蛭' } }),
    tec('d-canhao', 'Canhão de Aura', 'aura', 'projetil', 'inimigo', { poder: 19, custo: { aura: 5 }, attr: 'INT' }),
    tec('d-ritual', 'Ritual do Sangue Negro', 'oculto', 'ritual', 'inimigo', { poder: 25, custo: { san: 4 }, attr: 'INT', efeitos: [{ t: 'cond', cond: 'maldicao', turnos: 2, chance: 60 }] }),
    tec('d-grito', 'Grito de Guerra', 'kagutsuchi', 'buff', 'aliados', { custo: { aura: 4 }, efeitos: [{ t: 'cond', cond: 'atkUp', turnos: 3 }] }),
  ],
];

// ----- técnicas e bestiário dos inimigos -----
const attrs = (base: number, x: Partial<Record<Atributo, number>> = {}): Record<Atributo, number> =>
  ({ FOR: base, CON: base, DES: base, AGI: base, INT: base, SAB: base, CAR: base, SOR: base, ...x });

const BESTIARIO: DefInimigo[] = [
  {
    id: 'd-oni', nome: 'Oni de Brasa', patente: 'comum', elemento: 'kagutsuchi', attrs: attrs(46, { FOR: 54, AGI: 44 }), hpMax: 95, auraMax: 20, quebraMax: 30,
    fraquezas: ['susanoo', 'frio', 'fuhaku'], resistencias: ['kagutsuchi'],
    nos: [
      tec('d-garra-brasa', 'Garras em Brasa', 'kagutsuchi', 'corte', 'inimigo', { poder: 16, golpes: 2, efeitos: [{ t: 'cond', cond: 'queimadura', turnos: 2, chance: 30 }] }),
      tec('d-bola-fogo', 'Bola de Fogo', 'kagutsuchi', 'projetil', 'inimigo', { poder: 17, attr: 'INT', anim: { cutin: true, kanji: '火' } }),
    ],
    arma: { nome: 'garras', cat: 'corte', poder: 6 }, xp: 30,
    visual: { nome: 'Oni de Brasa', cor: '#ff5a2a', forma: 'humanoide', escala: 1.15, arma: 'garras', pele: '#c8503a', cabelo: '#2a1a1a', roupa: '#5a2a2a' },
  },
  {
    id: 'd-espectro', nome: 'Espectro Lunar', patente: 'comum', elemento: 'tsukuyomi', attrs: attrs(44, { INT: 56, AGI: 52, CON: 38 }), hpMax: 75, auraMax: 30, quebraMax: 24,
    fraquezas: ['amaterasu', 'indra', 'aura'], resistencias: ['tsukuyomi', 'fis'],
    nos: [
      tec('d-lamina-lunar', 'Lâmina Lunar', 'tsukuyomi', 'onda', 'inimigos', { poder: 11, attr: 'INT' }),
      tec('d-toque-sombrio', 'Toque Sombrio', 'tsukuyomi', 'selo', 'inimigo', { poder: 13, attr: 'INT', efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 40 }] }),
      tec('d-chuva-crescentes', 'Chuva de Crescentes', 'tsukuyomi', 'rajada', 'inimigo', { poder: 18, golpes: 3, attr: 'INT' }),
    ],
    arma: { nome: 'foice', cat: 'corte', poder: 5 }, xp: 30,
    visual: { nome: 'Espectro Lunar', cor: '#7a5cff', forma: 'espectro', escala: 1.05, arma: 'nenhuma', pele: '#cfc8ff', cabelo: '#3a2a8a', roupa: '#2a1a5a' },
  },
  {
    id: 'd-colosso', nome: 'Colosso de Pedra', patente: 'elite', elemento: 'atlas', attrs: attrs(48, { FOR: 62, CON: 62, AGI: 34 }), hpMax: 150, auraMax: 20, quebraMax: 45,
    fraquezas: ['fuhaku', 'aura', 'hiruko'], resistencias: ['atlas', 'fis', 'indra'],
    nos: [
      tec('d-esmagar', 'Esmagar', 'atlas', 'soco', 'inimigo', { poder: 21 }),
      tec('d-tremor', 'Tremor de Atlas', 'atlas', 'area', 'inimigos', { poder: 14, anim: { cutin: true, kanji: '岩' } }),
    ],
    arma: { nome: 'punhos', cat: 'impacto', poder: 8 }, xp: 60,
    visual: { nome: 'Colosso de Pedra', cor: '#c9a04a', forma: 'colosso', escala: 1.55, arma: 'nenhuma', pele: '#8a7a6a', cabelo: '#5a4a3a', roupa: '#6a5a4a' },
  },
];

/** boneco de treino do painel de depuração (não ataca) */
export const BONECO_TREINO: DefInimigo = {
  id: 'd-boneco', nome: 'Boneco de Treino', patente: 'lacaio', elemento: 'fis', attrs: attrs(40), hpMax: 9999, auraMax: 0, quebraMax: 9999,
  fraquezas: [], resistencias: [], nos: [], arma: { nome: 'nada', cat: 'desarmado', poder: 0 }, xp: 0,
  visual: { nome: 'Boneco de Treino', cor: '#c9a04a', forma: 'humanoide', escala: 1, arma: 'nenhuma', pele: '#d8c8a0', cabelo: '#8a6a4a', roupa: '#a08050' },
};

/** heróis embutidos, para quando nem as fichas de exemplo estão disponíveis */
export function heroisMentira(): Ficha[] {
  const def = (id: string, nome: string, cor: string, arma: Ficha['arma'], visual: Partial<Ficha['visual']>, a: Record<Atributo, number>): Ficha => ({
    id, nome, vinculos: [], despertares: [], attrs: a, xp: 0, xpGasto: 0, nos: [], arma, hp: 0, aura: 0, san: 0,
    visual: { nome, cor, forma: 'humanoide', ...visual },
  });
  return [
    def('shinkai', 'Shinkai', '#f5c518', { nome: 'katana', cat: 'corte', poder: 8 }, { arma: 'katana', cabelo: '#2a2a3a', roupa: '#3a3a5a', sprites: { frente: '/personagens/shinkai/frente.png', costas: '/personagens/shinkai/costas.png', retrato: '/personagens/shinkai/retrato.png' } }, attrs(50, { DES: 60, AGI: 62, INT: 56 })),
    def('mikhail', 'Mikhail', '#3ddc97', { nome: 'revólver', cat: 'distancia', poder: 8 }, { arma: 'revolver', cabelo: '#d8d0b0', roupa: '#2a4a3a', sprites: { frente: '/personagens/mikhail-artes-batalha/frente.png', costas: '/personagens/mikhail-artes-batalha/costas.png', retrato: '/personagens/mikhail-artes-batalha/retrato.png' } }, attrs(50, { DES: 64, SAB: 58, AGI: 54 })),
    def('thomas', 'Thomas', '#8fd400', { nome: 'manoplas', cat: 'impacto', poder: 8 }, { arma: 'manoplas', cabelo: '#5a3a2a', roupa: '#4a5a2a', sprites: { frente: '/characters/thomas-frente-sem-capa-v2.png', costas: '/characters/thomas-costas-sem-capa-v2.png', retrato: '/characters/thomas-retrato-sem-capa-v2.png' } }, attrs(50, { FOR: 64, CON: 62, AGI: 46 })),
  ];
}

export { TECNICAS, KITS, BESTIARIO };
