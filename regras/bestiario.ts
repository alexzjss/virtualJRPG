// Bestiário: inimigos e suas técnicas próprias (ids `inimigo-<slug>`). Números ajustados por `regras/sim.ts`.
import type { AnimSpec, Atributo, DefInimigo, Elemento, NoGrafo, Setor } from '../shared/tipos';
import { AJUSTE_PATENTE } from './numeros';

const SETOR_DE: Partial<Record<Elemento, Setor>> = { fis: 'marcial', frio: 'aura' };

type Parcial = Pick<NoGrafo, 'id' | 'nome' | 'tipo' | 'desc' | 'elemento' | 'anim'> & Partial<NoGrafo>;
function tec(p: Parcial): NoGrafo {
  return {
    setor: SETOR_DE[p.elemento] ?? (p.elemento as Setor),
    ramo: 'Bestiário',
    grau: 1,
    xp: 0,
    rel: 'raiz',
    requer: [],
    ...p,
  };
}
const a = (familia: AnimSpec['familia'], camera: AnimSpec['camera'], extra: Partial<AnimSpec> = {}): AnimSpec => ({ familia, camera, ...extra });
function attrs(FOR: number, CON: number, DES: number, AGI: number, INT: number, SAB: number, CAR: number, SOR: number): Record<Atributo, number> {
  return { FOR, CON, DES, AGI, INT, SAB, CAR, SOR };
}

const TECNICAS: NoGrafo[] = [
  // ----- onryo -----
  tec({
    id: 'inimigo-lamento-do-afogado', nome: 'Lamento do Afogado', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo',
    poder: 12, custo: { aura: 3 }, efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 25 }],
    desc: 'O grito de quem morreu sem ser ouvido. Entra pelo ouvido e fica.', anim: a('onda', 'aproximacao'),
  }),
  tec({
    id: 'inimigo-toque-sem-pulso', nome: 'Toque Sem Pulso', tipo: 'ataque', elemento: 'frio', attr: 'INT', alvo: 'inimigo',
    poder: 9, efeitos: [{ t: 'cond', cond: 'lento', turnos: 2, chance: 30 }],
    desc: 'Dedos que atravessam a carne e esfriam o sangue por dentro.', anim: a('agarrao', 'ombro'),
  }),
  // ----- larva de hiruko -----
  tec({
    id: 'inimigo-mordida-podre', nome: 'Mordida Podre', tipo: 'ataque', elemento: 'hiruko', attr: 'FOR', alvo: 'inimigo',
    poder: 9, efeitos: [{ t: 'cond', cond: 'veneno', turnos: 2, chance: 30 }],
    desc: 'A boca não tem dentes: tem o que sobrou de outras presas.', anim: a('investida', 'lateral'),
  }),
  tec({
    id: 'inimigo-casulo-de-carne', nome: 'Casulo de Carne', tipo: 'suporte', elemento: 'hiruko', alvo: 'self',
    custo: { aura: 3 }, efeitos: [{ t: 'cond', cond: 'regen', turnos: 2 }, { t: 'cond', cond: 'defUp', turnos: 2 }],
    desc: 'Dobra-se sobre si mesma e costura as feridas com a própria pele.', anim: a('buff', 'orbita'),
  }),
  // ----- carniçal -----
  tec({
    id: 'inimigo-dilacerar', nome: 'Dilacerar', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo',
    poder: 16, golpes: 2, efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 2, chance: 35 }],
    desc: 'Duas garras, dois sulcos. O segundo sempre mais fundo.', anim: a('corte', 'ombro'),
  }),
  tec({
    id: 'inimigo-devorar', nome: 'Devorar', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo',
    poder: 13, custo: { aura: 4 }, efeitos: [{ t: 'drenar', rec: 'hp', pct: 50 }],
    desc: 'Arranca um pedaço e engole ali mesmo. A fome fecha as feridas dele.', anim: a('agarrao', 'aproximacao'),
  }),
  tec({
    id: 'inimigo-uivo-faminto', nome: 'Uivo Faminto', tipo: 'suporte', elemento: 'fis', alvo: 'self',
    custo: { aura: 3 }, ct: 60, efeitos: [{ t: 'cond', cond: 'atkUp', turnos: 3 }],
    desc: 'Um uivo rouco que lembra ao corpo o gosto de carne.', anim: a('buff', 'lateral'),
  }),
  // ----- acólito -----
  tec({
    id: 'inimigo-lanca-profana', nome: 'Lança Profana', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo',
    poder: 15, custo: { aura: 4 }, efeitos: [{ t: 'cond', cond: 'maldicao', turnos: 2, chance: 25 }],
    desc: 'Um verso dito ao contrário toma forma de ferro negro.', anim: a('projetil', 'ombro'),
  }),
  tec({
    id: 'inimigo-prece-negra', nome: 'Prece Negra', tipo: 'mental', elemento: 'oculto', attr: 'INT', alvo: 'inimigo',
    poder: 14, custo: { aura: 4 }, efeitos: [{ t: 'cond', cond: 'fraco', turnos: 2, chance: 30 }],
    desc: 'Ele reza pelo alvo. Ninguém deveria ser lembrado àquele que escuta.', anim: a('ritual', 'aproximacao'),
  }),
  tec({
    id: 'inimigo-dadiva-de-sangue', nome: 'Dádiva de Sangue', tipo: 'cura', elemento: 'oculto', attr: 'INT', alvo: 'aliado',
    poder: 18, custo: { aura: 5 },
    desc: 'Abre o próprio pulso sobre a ferida de outro. O culto cuida dos seus.', anim: a('cura', 'orbita'),
  }),
  // ----- golem de selo -----
  tec({
    id: 'inimigo-punho-de-lapide', nome: 'Punho de Lápide', tipo: 'ataque', elemento: 'atlas', attr: 'FOR', alvo: 'inimigo',
    poder: 18, ct: 120, efeitos: [{ t: 'cond', cond: 'derrubado', turnos: 1, chance: 20 }],
    desc: 'Pedra de túmulo fechada em punho. Cai devagar e não erra o chão.', anim: a('soco', 'lateral'),
  }),
  tec({
    id: 'inimigo-selo-de-peso', nome: 'Selo de Peso', tipo: 'ataque', elemento: 'atlas', attr: 'FOR', alvo: 'inimigo',
    poder: 8, custo: { aura: 4 }, efeitos: [{ t: 'selo', turnos: 2, poder: 18 }, { t: 'cond', cond: 'lento', turnos: 2, chance: 50 }],
    desc: 'Grava um glifo na pele do alvo. Em dois fôlegos, o glifo cobra.', anim: a('selo', 'aproximacao'),
  }),
  tec({
    id: 'inimigo-muralha-selada', nome: 'Muralha Selada', tipo: 'suporte', elemento: 'atlas', alvo: 'self',
    custo: { aura: 3 }, ct: 70, efeitos: [{ t: 'cond', cond: 'defUp', turnos: 3 }, { t: 'cond', cond: 'provocar', turnos: 2 }],
    desc: 'Os selos do peito acendem. Tudo que ataca é puxado para ele.', anim: a('buff', 'orbita'),
  }),
  // ----- oni menor -----
  tec({
    id: 'inimigo-clava-em-brasa', nome: 'Clava em Brasa', tipo: 'ataque', elemento: 'kagutsuchi', attr: 'FOR', alvo: 'inimigo',
    poder: 22, efeitos: [{ t: 'cond', cond: 'queimadura', turnos: 2, chance: 40 }],
    desc: 'Ferro que nunca esfriou desde a forja. O golpe cheira a cabelo queimado.', anim: a('soco', 'ombro'),
  }),
  tec({
    id: 'inimigo-bafo-do-inferno', nome: 'Bafo do Inferno', tipo: 'ataque', elemento: 'kagutsuchi', attr: 'INT', alvo: 'inimigos',
    poder: 15, custo: { aura: 6 }, efeitos: [{ t: 'cond', cond: 'queimadura', turnos: 2, chance: 25 }],
    desc: 'Ele ri, e o riso sai em chamas baixas que lambem o chão.', anim: a('rajada', 'aerea'),
  }),
  tec({
    id: 'inimigo-furia-do-oni', nome: 'Fúria do Oni', tipo: 'forma', elemento: 'kagutsuchi', alvo: 'self',
    custo: { aura: 5 }, ct: 60, forma: { turnos: 3, mods: { atk: 25, def: -15, agi: 8 }, fim: [{ t: 'cond', cond: 'exausto', turnos: 2 }] },
    desc: 'A pele racha e a brasa de dentro aparece. Bate mais forte e esquece de se guardar.', anim: a('forma', 'orbita', { cutin: true, kanji: '鬼' }),
  }),
  tec({
    id: 'inimigo-esmagar', nome: 'Esmagar', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo',
    poder: 34, carga: 1, ct: 120, efeitos: [{ t: 'cond', cond: 'atordoado', turnos: 1, chance: 35 }, { t: 'perfurar', pct: 50 }],
    desc: 'Ergue a clava com as duas mãos e espera. Quem ainda estiver ali quando ela descer, fica.', anim: a('soco', 'aerea', { cutin: true, kanji: '砕' }),
  }),
  // ----- kitsune sombria -----
  tec({
    id: 'inimigo-fogo-fatuo', nome: 'Fogo-Fátuo', tipo: 'ataque', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo',
    poder: 21, golpes: 3, custo: { aura: 4 },
    desc: 'Três chamas azuis que não esquentam. Cada uma leva um pouco do que você lembra.', anim: a('projetil', 'travelling'),
  }),
  tec({
    id: 'inimigo-olhar-da-lua-nova', nome: 'Olhar da Lua Nova', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo',
    poder: 16, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'sono', turnos: 1, chance: 30 }],
    desc: 'Um olho sem brilho. Quem encara esquece por que estava de pé.', anim: a('onda', 'aproximacao', { cutin: true, kanji: '眠' }),
  }),
  tec({
    id: 'inimigo-miragem', nome: 'Miragem', tipo: 'suporte', elemento: 'tsukuyomi', alvo: 'self',
    custo: { aura: 4 }, ct: 50, efeitos: [{ t: 'cond', cond: 'evasao', turnos: 3 }],
    desc: 'A sombra dela fica; ela, não.', anim: a('buff', 'lateral'),
  }),
  tec({
    id: 'inimigo-danca-das-nove-caudas', nome: 'Dança das Nove Caudas', tipo: 'ataque', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigos',
    poder: 14, custo: { aura: 7 }, efeitos: [{ t: 'cond', cond: 'cego', turnos: 2, chance: 25 }],
    desc: 'As caudas varrem o campo e apagam a luz por onde passam.', anim: a('area', 'aerea', { cutin: true, kanji: '狐' }),
  }),
  // ----- satã renascido -----
  tec({
    id: 'inimigo-garra-do-abismo', nome: 'Garra do Abismo', tipo: 'ataque', elemento: 'oculto', attr: 'FOR', alvo: 'inimigo',
    poder: 26, golpes: 2, efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 2, chance: 40 }],
    desc: 'A mão que foi cortada do céu desce duas vezes.', anim: a('corte', 'ombro'),
  }),
  tec({
    id: 'inimigo-chama-negra', nome: 'Chama Negra', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigos',
    poder: 17, custo: { aura: 6 }, efeitos: [{ t: 'cond', cond: 'maldicao', turnos: 2, chance: 30 }],
    desc: 'Fogo que não ilumina. Queima primeiro a esperança, depois a pele.', anim: a('rajada', 'aerea', { cutin: true, kanji: '黒' }),
  }),
  tec({
    id: 'inimigo-sussurro-da-queda', nome: 'Sussurro da Queda', tipo: 'mental', elemento: 'oculto', attr: 'INT', alvo: 'inimigos',
    poder: 13, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 30 }],
    desc: 'Ele conta, em voz baixa, como cada um de vocês vai cair.', anim: a('onda', 'aproximacao', { cutin: true, kanji: '堕' }),
  }),
  tec({
    id: 'inimigo-juizo-final', nome: 'Juízo Final', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigos',
    poder: 30, limite: true, efeitos: [{ t: 'perfurar', pct: 30 }],
    desc: 'O céu racha em sete selos e todos se abrem de uma vez. Não há veredito além da cinza.',
    anim: a('area', 'aerea', { cutscene: true, kanji: '終' }),
  }),
];


const LISTA: DefInimigo[] = [
  {
    id: 'onryo', nome: 'Onryō', patente: 'lacaio', elemento: 'tsukuyomi',
    attrs: attrs(25, 20, 40, 50, 45, 40, 30, 30), hpMax: 30, auraMax: 12, quebraMax: 14,
    fraquezas: ['amaterasu', 'aura', 'indra'], resistencias: ['fis', 'tsukuyomi'],
    nos: ['inimigo-lamento-do-afogado', 'inimigo-toque-sem-pulso'],
    arma: { nome: 'unhas', cat: 'desarmado', poder: 6 },
    visual: { nome: 'Onryō', cor: '#9db4d8', forma: 'espectro', escala: 1, arma: 'garras' }, xp: 2,
  },
  {
    id: 'larva-de-hiruko', nome: 'Larva de Hiruko', patente: 'lacaio', elemento: 'hiruko',
    attrs: attrs(40, 30, 30, 35, 20, 25, 10, 30), hpMax: 36, auraMax: 8, quebraMax: 14,
    fraquezas: ['kagutsuchi', 'frio', 'fuhaku'], resistencias: ['hiruko'],
    nos: ['inimigo-mordida-podre', 'inimigo-casulo-de-carne'],
    arma: { nome: 'mandíbula', cat: 'perfuracao', poder: 6 },
    visual: { nome: 'Larva de Hiruko', cor: '#b5c94a', forma: 'besta', escala: 0.7, arma: 'nenhuma' }, xp: 2,
  },
  {
    id: 'carnical', nome: 'Carniçal', patente: 'comum', elemento: 'fis',
    attrs: attrs(50, 40, 40, 45, 20, 30, 15, 35), hpMax: 62, auraMax: 14, quebraMax: 24,
    fraquezas: ['kagutsuchi', 'amaterasu', 'indra'], resistencias: ['oculto'],
    nos: ['inimigo-dilacerar', 'inimigo-devorar', 'inimigo-uivo-faminto'],
    arma: { nome: 'garras', cat: 'corte', poder: 8 },
    visual: { nome: 'Carniçal', cor: '#7a5c4a', forma: 'besta', escala: 1.1, arma: 'garras' }, xp: 4,
  },
  {
    id: 'acolito', nome: 'Acólito', patente: 'comum', elemento: 'oculto',
    attrs: attrs(30, 30, 40, 40, 55, 50, 45, 35), hpMax: 52, auraMax: 30, quebraMax: 20,
    fraquezas: ['fis', 'amaterasu'], resistencias: ['oculto', 'tsukuyomi'],
    nos: ['inimigo-lanca-profana', 'inimigo-prece-negra', 'inimigo-dadiva-de-sangue'],
    arma: { nome: 'adaga ritual', cat: 'perfuracao', poder: 6 },
    visual: { nome: 'Acólito', cor: '#5b3b7a', forma: 'humanoide', escala: 1, arma: 'cajado', roupa: '#2a1b3a' }, xp: 4,
  },
  {
    id: 'golem-de-selo', nome: 'Golem de Selo', patente: 'comum', elemento: 'atlas',
    attrs: attrs(60, 60, 25, 25, 20, 35, 10, 25), hpMax: 90, auraMax: 16, quebraMax: 34,
    fraquezas: ['fuhaku', 'susanoo', 'hiruko'], resistencias: ['fis', 'atlas', 'indra'],
    nos: ['inimigo-punho-de-lapide', 'inimigo-selo-de-peso', 'inimigo-muralha-selada'],
    arma: { nome: 'punhos de pedra', cat: 'impacto', poder: 9 },
    visual: { nome: 'Golem de Selo', cor: '#8a8474', forma: 'colosso', escala: 1.5, arma: 'nenhuma' }, xp: 5,
  },
  {
    id: 'oni-menor', nome: 'Oni Menor', patente: 'elite', elemento: 'kagutsuchi',
    attrs: attrs(65, 55, 40, 40, 40, 35, 30, 40), hpMax: 190, auraMax: 30, quebraMax: 50,
    fraquezas: ['susanoo', 'frio', 'fuhaku'], resistencias: ['kagutsuchi'],
    nos: ['inimigo-clava-em-brasa', 'inimigo-bafo-do-inferno', 'inimigo-furia-do-oni', 'inimigo-esmagar'],
    arma: { nome: 'clava de ferro', cat: 'impacto', poder: 11 },
    visual: { nome: 'Oni Menor', cor: '#c8402a', forma: 'colosso', escala: 1.6, arma: 'nenhuma' }, xp: 12,
  },
  {
    id: 'kitsune-sombria', nome: 'Kitsune Sombria', patente: 'elite', elemento: 'tsukuyomi',
    attrs: attrs(40, 40, 55, 65, 60, 50, 55, 50), hpMax: 150, auraMax: 40, quebraMax: 40,
    fraquezas: ['amaterasu', 'indra', 'fis'], resistencias: ['tsukuyomi', 'oculto'],
    nos: ['inimigo-fogo-fatuo', 'inimigo-olhar-da-lua-nova', 'inimigo-miragem', 'inimigo-danca-das-nove-caudas'],
    arma: { nome: 'presas', cat: 'corte', poder: 9 },
    visual: { nome: 'Kitsune Sombria', cor: '#4a3f8c', forma: 'besta', escala: 1.3, arma: 'garras' }, xp: 12,
  },
  {
    id: 'satan-renascido', nome: 'Satã Renascido', patente: 'chefe', elemento: 'oculto',
    attrs: attrs(65, 60, 50, 45, 65, 60, 60, 45), hpMax: 520, auraMax: 60, quebraMax: 80,
    fraquezas: ['amaterasu', 'aura'], resistencias: ['oculto', 'kagutsuchi'],
    nos: ['inimigo-garra-do-abismo', 'inimigo-chama-negra', 'inimigo-sussurro-da-queda', 'inimigo-juizo-final'],
    arma: { nome: 'garras do abismo', cat: 'corte', poder: 12 },
    visual: {
      nome: 'Satã Renascido', cor: '#8c1c2c', forma: 'colosso', escala: 2.2, arma: 'garras',
      sprites: { frente: '/enemies/satan-renascido-frente.png', costas: '/enemies/satan-renascido-costas.png' },
    },
    xp: 40,
  },
];

// ----- invocações: aliados chamados por efeitos `invocar` do grafo. Não entram em `motor.inimigos()` nem no ajuste de patente. -----
const TEC_INVOCACOES: NoGrafo[] = [
  tec({ id: 'inimigo-bico-de-kappa', nome: 'Bico de Kappa', tipo: 'ataque', elemento: 'susanoo', attr: 'FOR', alvo: 'inimigo', poder: 10,
    desc: 'Uma bicada curta, na altura do joelho, de quem aprendeu a afogar cavalos.', anim: a('investida', 'lateral') }),
  tec({ id: 'inimigo-agua-do-prato', nome: 'Água do Prato', tipo: 'cura', elemento: 'susanoo', attr: 'SAB', alvo: 'aliado', poder: 10, custo: { aura: 4 },
    desc: 'Derrama um pouco da água que carrega na cabeça. Faz isso de má vontade.', anim: a('cura', 'orbita') }),
  tec({ id: 'inimigo-bote-da-serpente', nome: 'Bote da Serpente', tipo: 'ataque', elemento: 'susanoo', attr: 'FOR', alvo: 'inimigo', poder: 16,
    efeitos: [{ t: 'cond', cond: 'molhado', turnos: 2 }], desc: 'Sobe da água funda de boca aberta e leva o alvo consigo por um instante.', anim: a('investida', 'travelling') }),
  tec({ id: 'inimigo-laco-de-escamas', nome: 'Laço de Escamas', tipo: 'ataque', elemento: 'susanoo', attr: 'FOR', alvo: 'inimigo', poder: 10, custo: { aura: 4 },
    efeitos: [{ t: 'cond', cond: 'enraizado', turnos: 2, chance: 60 }], desc: 'Enrola-se no alvo e aperta até as costelas reclamarem.', anim: a('agarrao', 'orbita') }),
  tec({ id: 'inimigo-mao-do-umibozu', nome: 'Mão do Umibōzu', tipo: 'ataque', elemento: 'susanoo', attr: 'FOR', alvo: 'inimigos', poder: 16,
    desc: 'Uma palma negra do tamanho de um barco desce sobre todos.', anim: a('onda', 'aerea') }),
  tec({ id: 'inimigo-rosto-sem-rosto', nome: 'Rosto Sem Rosto', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo', poder: 18, custo: { aura: 5 },
    efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 50 }], desc: 'Ele se inclina. Onde devia haver um rosto, há só o mar à noite.', anim: a('onda', 'aproximacao') }),
  tec({ id: 'inimigo-arpoes-afogados', nome: 'Arpões Afogados', tipo: 'ataque', elemento: 'susanoo', attr: 'DES', alvo: 'inimigo', poder: 18, golpes: 3,
    desc: 'Três arpões enferrujados, lançados por mãos que não lembram por quê.', anim: a('projetil', 'lateral') }),
  tec({ id: 'inimigo-canto-do-naufragio', nome: 'Canto do Naufrágio', tipo: 'mental', elemento: 'oculto', attr: 'INT', alvo: 'inimigos', poder: 12, custo: { aura: 5 },
    efeitos: [{ t: 'cond', cond: 'fraco', turnos: 2, chance: 40 }], desc: 'A tripulação canta a última canção que cantou. Quem ouve sente a água subir.', anim: a('onda', 'aerea') }),
  tec({ id: 'inimigo-mordida-da-matilha', nome: 'Mordida da Matilha', tipo: 'ataque', elemento: 'tsukuyomi', attr: 'FOR', alvo: 'inimigo', poder: 18,
    efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 2, chance: 50 }], desc: 'O cão não late. Só aparece já com os dentes fechados.', anim: a('investida', 'ombro') }),
  tec({ id: 'inimigo-faro-de-azazel', nome: 'Faro de Azazel', tipo: 'suporte', elemento: 'tsukuyomi', alvo: 'inimigo', custo: { aura: 3 }, ct: 60,
    efeitos: [{ t: 'cond', cond: 'marcado', turnos: 3 }], desc: 'Fareja o medo de um alvo e não o perde mais.', anim: a('buff', 'aproximacao') }),
  tec({ id: 'inimigo-sopro-do-rei-dragao', nome: 'Sopro do Rei-Dragão', tipo: 'ataque', elemento: 'susanoo', attr: 'INT', alvo: 'inimigos', poder: 24, custo: { aura: 8 },
    efeitos: [{ t: 'cond', cond: 'molhado', turnos: 3 }], desc: 'A maré inteira sai pela garganta do dragão.', anim: a('rajada', 'aerea', { cutin: true, kanji: '龍' }) }),
  tec({ id: 'inimigo-presa-de-ryujin', nome: 'Presa de Ryūjin', tipo: 'ataque', elemento: 'susanoo', attr: 'FOR', alvo: 'inimigo', poder: 30,
    efeitos: [{ t: 'perfurar', pct: 40 }], desc: 'Uma presa do tamanho de um homem, cravada sem pressa.', anim: a('investida', 'travelling') }),
  tec({ id: 'inimigo-joia-das-mares', nome: 'Joia das Marés', tipo: 'cura', elemento: 'susanoo', attr: 'SAB', alvo: 'aliados', poder: 14, custo: { aura: 8 },
    desc: 'A joia que manda nas marés brilha, e as feridas dos seus recuam como a água.', anim: a('cura', 'orbita') }),
];
function invocacao(id: string, nome: string, elemento: Elemento, at: Record<Atributo, number>, hpMax: number, auraMax: number, nos: string[], poderArma: number, forma: DefInimigo['visual']['forma'], cor: string, escala: number): DefInimigo {
  return {
    id, nome, patente: 'lacaio', elemento, attrs: at, hpMax, auraMax, quebraMax: 0, fraquezas: [], resistencias: [elemento], nos,
    arma: { nome: 'corpo', cat: 'desarmado', poder: poderArma }, visual: { nome, cor, forma, escala, arma: 'nenhuma' }, xp: 0,
  };
}
const LISTA_INVOCACOES: DefInimigo[] = [
  invocacao('kappa-de-poca', 'Kappa de Poça', 'susanoo', attrs(40, 35, 40, 45, 30, 40, 20, 40), 40, 12, ['inimigo-bico-de-kappa', 'inimigo-agua-do-prato'], 6, 'besta', '#4f9a6a', 0.7),
  invocacao('serpente-do-mar', 'Serpente-do-Mar', 'susanoo', attrs(50, 45, 45, 50, 30, 35, 20, 40), 65, 14, ['inimigo-bote-da-serpente', 'inimigo-laco-de-escamas'], 8, 'besta', '#2f7f9a', 1.4),
  invocacao('umibozu', 'Umibōzu', 'susanoo', attrs(60, 55, 30, 30, 50, 45, 30, 35), 95, 20, ['inimigo-mao-do-umibozu', 'inimigo-rosto-sem-rosto'], 10, 'colosso', '#1b2b3a', 1.9),
  invocacao('tripulacao-afogada', 'Tripulação Afogada', 'oculto', attrs(45, 45, 50, 40, 45, 40, 30, 35), 85, 20, ['inimigo-arpoes-afogados', 'inimigo-canto-do-naufragio'], 8, 'espectro', '#6f8f9a', 1.1),
  invocacao('cao-de-caca-de-azazel', 'Cão-de-Caça de Azazel', 'tsukuyomi', attrs(55, 40, 50, 60, 30, 40, 20, 45), 80, 14, ['inimigo-mordida-da-matilha', 'inimigo-faro-de-azazel'], 9, 'besta', '#3a2a4a', 1.2),
  invocacao('ryujin', 'Ryūjin, o Rei-Dragão', 'susanoo', attrs(65, 60, 50, 50, 65, 60, 60, 50), 150, 40, ['inimigo-sopro-do-rei-dragao', 'inimigo-presa-de-ryujin', 'inimigo-joia-das-mares'], 12, 'colosso', '#2a6fd0', 2.4),
];
export const INVOCACOES: Record<string, DefInimigo> = Object.fromEntries(LISTA_INVOCACOES.map((d) => [d.id, d]));

// ----- ajuste por patente (regras/numeros.ts) + validação: erros de dados falham alto, já na carga do módulo -----
const porId: Record<string, NoGrafo> = Object.fromEntries(TECNICAS.map((t) => [t.id, t]));
const ajustadas: Record<string, NoGrafo> = {};
const FINAIS: DefInimigo[] = LISTA.map((d) => {
  const aj = AJUSTE_PATENTE[d.patente];
  for (const id of d.nos) {
    const t = porId[id];
    if (!t) throw new Error(`bestiário: inimigo '${d.id}' campo nos: técnica '${id}' não existe`);
    if (ajustadas[id]) throw new Error(`bestiário: técnica '${id}' usada por mais de um inimigo (o ajuste é por patente)`);
    const efeitos = t.efeitos?.map((f) => (f.t === 'selo' ? { ...f, poder: Math.round(f.poder * aj.poder) } : f));
    ajustadas[id] = { ...t, poder: t.poder === undefined ? undefined : Math.round(t.poder * aj.poder), efeitos };
  }
  return {
    ...d,
    hpMax: Math.round(d.hpMax * aj.hp),
    quebraMax: Math.round(d.quebraMax * aj.quebra),
    arma: { ...d.arma, poder: Math.round(d.arma.poder * aj.poder) },
  };
});
for (const t of TECNICAS) if (!ajustadas[t.id]) throw new Error(`bestiário: técnica '${t.id}' não pertence a nenhum inimigo`);

for (const t of TEC_INVOCACOES) {
  if (ajustadas[t.id]) throw new Error(`bestiário: técnica de invocação '${t.id}' repete um id`);
  ajustadas[t.id] = t;
}
for (const d of LISTA_INVOCACOES) {
  for (const id of d.nos) if (!ajustadas[id]) throw new Error(`bestiário: invocação '${d.id}' campo nos: técnica '${id}' não existe`);
}

export const TECNICAS_INIMIGAS: Record<string, NoGrafo> = ajustadas;
export const BESTIARIO: Record<string, DefInimigo> = Object.fromEntries(FINAIS.map((d) => [d.id, d]));
export const LISTA_INIMIGOS: DefInimigo[] = FINAIS;
