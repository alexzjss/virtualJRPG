// Dados da demo de batalha (usados pelo motor de mentira): Shinkai (Indra), Mikhail (Fuhaku) e Thomas (Hiruko/Marcial/Aura) com
// Formas numeradas, transformação em estágios, Voto, técnica de Choque, ápice com cutscene e domínio; três yokai (um elite com
// falas, Choque e ápice) e o boneco de treino.
import type { AlvoNo, AnimSpec, Atributo, DefInimigo, Elemento, FamiliaAnim, Ficha, NoGrafo, Setor, TipoNo } from '../../shared/tipos';
import { SETORES } from '../../shared/tipos';

type Extra = Partial<Pick<NoGrafo, 'poder' | 'golpes' | 'custo' | 'limite' | 'efeitos' | 'forma' | 'dominio' | 'attr' | 'ct' | 'desc' | 'grau' | 'numero' | 'choque' | 'voto'>> & { anim?: Partial<AnimSpec>; tipo?: TipoNo };

const TECNICAS: Record<string, NoGrafo> = {};
function tec(id: string, nome: string, elemento: Elemento, familia: FamiliaAnim, alvo: AlvoNo, x: Extra = {}): string {
  const tipo: TipoNo = x.tipo ?? (familia === 'cura' ? 'cura' : familia === 'buff' ? 'suporte' : familia === 'forma' ? 'forma' : familia === 'dominio' ? 'dominio' : 'ataque');
  TECNICAS[id] = {
    id, nome, setor: (SETORES as string[]).includes(elemento) ? (elemento as Setor) : 'marcial', ramo: 'Demo', tipo, desc: x.desc ?? nome, grau: x.grau ?? 1, xp: 0, rel: 'raiz', requer: [],
    numero: x.numero, choque: x.choque, voto: x.voto,
    elemento, alvo, attr: x.attr ?? 'FOR', poder: x.poder, golpes: x.golpes, ct: x.ct, custo: x.custo, limite: x.limite,
    efeitos: x.efeitos, forma: x.forma, dominio: x.dominio,
    anim: { familia, ...x.anim },
  };
  return id;
}

// ----- kits dos heróis (cobrem as 18 famílias) -----
const KITS: string[][] = [
  // Shinkai — Estilo de Indra (katana)
  [
    tec('d-faisca', 'Faísca', 'indra', 'raio', 'inimigo', { poder: 15, custo: { aura: 3 }, attr: 'INT', grau: 1, anim: { camera: 'corte-seco' } }),
    tec('d-passo-trovao', 'Passo do Trovão', 'indra', 'investida', 'inimigo', { poder: 18, custo: { aura: 4 }, attr: 'AGI', grau: 2, numero: 1, anim: { camera: 'travelling', kanji: '迅' } }),
    tec('d-corte-relampago', 'Corte Relâmpago', 'indra', 'corte', 'inimigo', { poder: 26, golpes: 3, custo: { aura: 5 }, attr: 'DES', grau: 3, numero: 3, anim: { cutin: true, kanji: '雷', camera: 'lateral' } }),
    tec('d-lanca-trovao', 'Lança de Trovão', 'indra', 'raio', 'inimigo', { poder: 30, custo: { aura: 7 }, attr: 'INT', grau: 4, numero: 5, choque: true, anim: { cutin: true, kanji: '槍' } }),
    tec('d-manto-raijin', 'Manto de Raijin', 'indra', 'forma', 'self', { custo: { aura: 6 }, grau: 3, forma: { turnos: 3, mods: { atk: 25 }, estagio: 1 }, anim: { cutin: true, kanji: '雷神' } }),
    tec('d-raijin-desperto', 'Raijin Desperto', 'indra', 'forma', 'self', { custo: { aura: 6, san: 3 }, grau: 4, forma: { turnos: 3, mods: { atk: 40 }, estagio: 2 }, anim: { cutin: true, kanji: '覚醒' } }),
    tec('d-voto-lamina', 'Voto da Lâmina Nua', 'fis', 'buff', 'self', {
      tipo: 'voto', grau: 2, desc: 'Jura não erguer a guarda. A lâmina pesa menos; o corpo, mais.',
      voto: { mods: { atk: 20 }, restricao: { t: 'semDefender' } }, anim: { kanji: '誓' },
    }),
    tec('d-julgamento', 'Julgamento de Indra', 'indra', 'area', 'inimigos', { poder: 46, limite: true, attr: 'INT', grau: 6, numero: 7, anim: { cutscene: true, kanji: '天雷', camera: 'aerea' } }),
  ],
  // Mikhail — Estilo de Fuhaku (revólver e lâminas de vento)
  [
    tec('d-tiro', 'Tiro Certeiro', 'fis', 'tiro', 'inimigo', { poder: 14, attr: 'DES', custo: { aura: 2 }, grau: 1 }),
    tec('d-wakaze', 'Wakaze', 'fuhaku', 'corte', 'inimigo', { poder: 20, golpes: 2, custo: { aura: 4 }, attr: 'DES', grau: 2, numero: 1, anim: { kanji: '若風' } }),
    tec('d-rajada', 'Rajada de Vento', 'fuhaku', 'rajada', 'inimigo', { poder: 24, golpes: 3, custo: { aura: 5 }, attr: 'DES', grau: 3, numero: 2, anim: { cutin: true, kanji: '疾' } }),
    tec('d-lamina-vento', 'Lâmina de Vento', 'fuhaku', 'onda', 'inimigos', { poder: 16, custo: { aura: 6 }, attr: 'DES', grau: 4, numero: 4, anim: { cutin: true, kanji: '風' } }),
    tec('d-brisa', 'Brisa Curativa', 'amaterasu', 'cura', 'aliado', { poder: 24, custo: { aura: 5 }, attr: 'SAB', grau: 2 }),
    tec('d-selo-gelido', 'Wakaze Gélido', 'frio', 'corte', 'inimigo', { poder: 19, custo: { aura: 4 }, attr: 'DES', grau: 3, efeitos: [{ t: 'cond', cond: 'lento', turnos: 2, chance: 80 }], anim: { cutin: true, kanji: '氷' } }),
    tec('d-olho-tufao', 'Domínio: Olho do Tufão', 'fuhaku', 'dominio', 'campo', { custo: { aura: 10 }, grau: 6, dominio: { turnos: 3, aliados: { atk: 20 } }, anim: { cutscene: true, kanji: '嵐域' } }),
  ],
  // Thomas — Hiruko, Marcial e Aura (manoplas)
  [
    tec('d-soco', 'Força Doentia', 'hiruko', 'soco', 'inimigo', { poder: 16, custo: { aura: 2 }, grau: 2, numero: 1, anim: { kanji: '蛭' } }),
    tec('d-chute', 'Chute Doentio', 'hiruko', 'chute', 'inimigo', { poder: 22, golpes: 2, custo: { aura: 4 }, grau: 3, numero: 2, anim: { cutin: true, kanji: '病' } }),
    tec('d-agarrao', 'Agarrão Predador', 'hiruko', 'agarrao', 'inimigo', { poder: 24, custo: { aura: 5 }, grau: 3, numero: 3, efeitos: [{ t: 'cond', cond: 'atordoado', turnos: 1, chance: 35 }], anim: { cutin: true, kanji: '喰' } }),
    tec('d-golpe-pesado', 'Golpe Pesado', 'fis', 'soco', 'inimigo', { poder: 15, grau: 1 }),
    tec('d-canhao', 'Canhão de Aura', 'aura', 'projetil', 'inimigo', { poder: 26, custo: { aura: 6 }, attr: 'INT', grau: 3, choque: true, anim: { cutin: true, kanji: '念' } }),
    tec('d-ritual', 'Ritual do Sangue Negro', 'oculto', 'ritual', 'inimigo', { poder: 25, custo: { san: 4 }, attr: 'INT', grau: 3, efeitos: [{ t: 'cond', cond: 'maldicao', turnos: 2, chance: 60 }] }),
    tec('d-grito', 'Grito de Guerra', 'kagutsuchi', 'buff', 'aliados', { custo: { aura: 4 }, grau: 2, efeitos: [{ t: 'cond', cond: 'atkUp', turnos: 3 }] }),
  ],
];

// ----- técnicas e bestiário dos inimigos (yokai) -----
const attrs = (base: number, x: Partial<Record<Atributo, number>> = {}): Record<Atributo, number> =>
  ({ FOR: base, CON: base, DES: base, AGI: base, INT: base, SAB: base, CAR: base, SOR: base, ...x });

const BESTIARIO: DefInimigo[] = [
  {
    id: 'd-oni', nome: 'Oni Menor', patente: 'comum', elemento: 'kagutsuchi', attrs: attrs(46, { FOR: 54, AGI: 44 }), hpMax: 95, auraMax: 20, quebraMax: 30,
    fraquezas: ['susanoo', 'frio', 'fuhaku'], resistencias: ['kagutsuchi'],
    desc: 'Foi lenhador. A fome o encontrou antes do inverno acabar.',
    nos: [
      tec('d-garra-brasa', 'Garras em Brasa', 'kagutsuchi', 'corte', 'inimigo', { poder: 16, golpes: 2, grau: 2, efeitos: [{ t: 'cond', cond: 'queimadura', turnos: 2, chance: 30 }] }),
      tec('d-bola-fogo', 'Bola de Fogo', 'kagutsuchi', 'projetil', 'inimigo', { poder: 17, attr: 'INT', grau: 3, anim: { cutin: true, kanji: '火' } }),
    ],
    arma: { nome: 'garras', cat: 'corte', poder: 6 }, xp: 30,
    visual: { nome: 'Oni Menor', cor: '#c8402a', forma: 'humanoide', escala: 1.15, arma: 'garras', pele: '#a84a3a', cabelo: '#1a1418', roupa: '#3a2026', tracos: ['chifres', 'presas'] },
  },
  {
    id: 'd-espectro', nome: 'Onryo', patente: 'comum', elemento: 'tsukuyomi', attrs: attrs(44, { INT: 56, AGI: 52, CON: 38 }), hpMax: 75, auraMax: 30, quebraMax: 24,
    fraquezas: ['amaterasu', 'indra', 'aura'], resistencias: ['tsukuyomi', 'fis'],
    desc: 'Espera no poço por alguém que não volta.',
    nos: [
      tec('d-lamina-lunar', 'Lâmina Lunar', 'tsukuyomi', 'onda', 'inimigos', { poder: 11, attr: 'INT', grau: 2 }),
      tec('d-toque-sombrio', 'Toque Sombrio', 'tsukuyomi', 'selo', 'inimigo', { poder: 13, attr: 'INT', grau: 2, tipo: 'mental', efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 40 }] }),
      tec('d-chuva-crescentes', 'Chuva de Crescentes', 'tsukuyomi', 'rajada', 'inimigo', { poder: 18, golpes: 3, attr: 'INT', grau: 3 }),
    ],
    arma: { nome: 'unhas', cat: 'corte', poder: 5 }, xp: 30,
    visual: { nome: 'Onryo', cor: '#7a5cff', forma: 'espectro', escala: 1.05, arma: 'nenhuma', pele: '#cfc8e8', cabelo: '#14101e', roupa: '#d8d4e0', tracos: ['cabelo-longo'] },
  },
  {
    id: 'd-colosso', nome: 'Oni de Clava', patente: 'elite', elemento: 'atlas', attrs: attrs(48, { FOR: 62, CON: 62, AGI: 34 }), hpMax: 150, auraMax: 30, quebraMax: 45,
    fraquezas: ['fuhaku', 'aura', 'hiruko'], resistencias: ['atlas', 'fis'],
    desc: 'Guardava a ponte. Ainda guarda, sem lembrar de quê.',
    falas: { entrada: 'Ninguém passa. Foi o que me pediram.', apice: 'A ponte cai comigo.', queda: 'Diga a ela... que eu fiquei no posto.' },
    nos: [
      tec('d-esmagar', 'Esmagar', 'atlas', 'soco', 'inimigo', { poder: 21, grau: 2 }),
      tec('d-canhao-pedra', 'Rugido de Pedra', 'atlas', 'projetil', 'inimigo', { poder: 24, grau: 3, choque: true, custo: { aura: 5 }, anim: { cutin: true, kanji: '岩' } }),
      tec('d-tremor', 'Queda da Ponte', 'atlas', 'area', 'inimigos', { poder: 16, grau: 5, anim: { cutscene: true, kanji: '崩' } }),
    ],
    arma: { nome: 'clava', cat: 'impacto', poder: 8 }, xp: 60,
    visual: { nome: 'Oni de Clava', cor: '#c9a04a', forma: 'colosso', escala: 1.55, arma: 'clava', pele: '#6a7a8a', cabelo: '#1a1a22', roupa: '#3a3440', tracos: ['chifres', 'presas', 'mascara'] },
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
    def('shinkai', 'Shinkai', '#f5c518', { nome: 'katana', cat: 'corte', poder: 8 }, { arma: 'katana', manifesto: '/personagens/shinkai/manifesto.json', sprites: { frente: '/personagens/shinkai/frente.png', costas: '/personagens/shinkai/costas.png', retrato: '/personagens/shinkai/retrato.png' } }, attrs(50, { DES: 60, AGI: 62, INT: 56 })),
    def('mikhail', 'Mikhail', '#3ddc97', { nome: 'revólver', cat: 'distancia', poder: 8 }, { arma: 'revolver', manifesto: '/personagens/mikhail-artes-batalha/manifesto.json', sprites: { frente: '/personagens/mikhail-artes-batalha/frente.png', costas: '/personagens/mikhail-artes-batalha/costas.png', retrato: '/personagens/mikhail-artes-batalha/retrato.png' } }, attrs(50, { DES: 64, SAB: 58, AGI: 54 })),
    def('thomas', 'Thomas', '#8fd400', { nome: 'manoplas', cat: 'impacto', poder: 8 }, { arma: 'manoplas', manifesto: '/personagens/thomas/manifesto.json', sprites: { frente: '/characters/thomas-frente-sem-capa-v2.png', costas: '/characters/thomas-costas-sem-capa-v2.png', retrato: '/characters/thomas-retrato-sem-capa-v2.png' } }, attrs(50, { FOR: 64, CON: 62, AGI: 46 })),
  ];
}

export { TECNICAS, KITS, BESTIARIO };
