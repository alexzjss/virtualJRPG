// Bestiário yokai (rodada 2): 13 inimigos do folclore japonês e suas técnicas próprias (ids `inimigo-<slug>`).
// Números na MESMA escala-base de `regras/bestiario.ts`: HP, poder de técnica/arma e selos ainda NÃO passaram por
// `AJUSTE_PATENTE` (quem registra aplica o ajuste). Cada técnica pertence a um único inimigo.
import type { AnimSpec, Atributo, DefInimigo, Elemento, NoGrafo, Setor } from '../shared/tipos';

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

export const TECNICAS_YOKAI: NoGrafo[] = [
  // =============== LACAIOS ===============
  // ----- hitodama -----
  tec({
    id: 'inimigo-chama-de-alma', nome: 'Chama de Alma', tipo: 'ataque', elemento: 'aura', attr: 'INT', alvo: 'inimigo',
    poder: 10, efeitos: [{ t: 'cond', cond: 'queimadura', turnos: 2, chance: 25 }],
    desc: 'Encosta no peito de quem está vivo. A chama é fria e leva um pouco do calor embora.', anim: a('projetil', 'lateral'),
  }),
  tec({
    id: 'inimigo-lume-que-chama', nome: 'Lume que Chama', tipo: 'suporte', elemento: 'aura', alvo: 'inimigo',
    custo: { aura: 3 }, ct: 60, efeitos: [{ t: 'cond', cond: 'marcado', turnos: 2 }],
    desc: 'Paira sobre um ombro e fica. Os outros mortos sabem para onde olhar.', anim: a('buff', 'aproximacao'),
  }),
  // ----- kappa do brejo -----
  tec({
    id: 'inimigo-puxao-para-o-fundo', nome: 'Puxão para o Fundo', tipo: 'ataque', elemento: 'susanoo', attr: 'FOR', alvo: 'inimigo',
    poder: 10, efeitos: [{ t: 'cond', cond: 'molhado', turnos: 2 }, { t: 'cond', cond: 'lento', turnos: 2, chance: 25 }],
    desc: 'Mãos de membrana fecham no tornozelo. A água do brejo sobe até o joelho e pesa.', anim: a('agarrao', 'lateral'),
  }),
  tec({
    id: 'inimigo-arrancar-o-folego', nome: 'Arrancar o Fôlego', tipo: 'ataque', elemento: 'susanoo', attr: 'DES', alvo: 'inimigo',
    poder: 8, custo: { aura: 3 }, efeitos: [{ t: 'drenar', rec: 'aura', pct: 50 }],
    desc: 'Enfia o braço fino e puxa algo de dentro. O que sai não é sangue: é a vontade de respirar.', anim: a('agarrao', 'ombro'),
  }),
  // ----- noppera-bo -----
  tec({
    id: 'inimigo-virar-o-rosto', nome: 'Virar o Rosto', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo',
    poder: 12, custo: { aura: 3 }, efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 30 }],
    desc: 'Ele se vira devagar. Onde havia um rosto, a pele é lisa como ovo.', anim: a('onda', 'aproximacao'),
  }),
  tec({
    id: 'inimigo-voz-emprestada', nome: 'Voz Emprestada', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo',
    poder: 9, custo: { aura: 3 }, efeitos: [{ t: 'cond', cond: 'silencio', turnos: 1, chance: 30 }],
    desc: 'Chama pelo nome com a voz de alguém que você enterrou. A resposta trava na garganta.', anim: a('onda', 'ombro'),
  }),

  // =============== COMUNS ===============
  // ----- oni menor -----
  tec({
    id: 'inimigo-clava-de-cedro', nome: 'Clava de Cedro', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo',
    poder: 17, ct: 110, efeitos: [{ t: 'cond', cond: 'derrubado', turnos: 1, chance: 20 }],
    desc: 'Um tronco arrancado com raiz. Desce de cima, sem técnica, com o peso de quem nunca foi ensinado.', anim: a('soco', 'ombro'),
  }),
  tec({
    id: 'inimigo-pedra-do-caminho', nome: 'Pedra do Caminho', tipo: 'ataque', elemento: 'fis', attr: 'DES', alvo: 'inimigo',
    poder: 13, efeitos: [{ t: 'cond', cond: 'exposto', turnos: 2, chance: 25 }],
    desc: 'Arranca um marco de estrada e atira. Ninguém mais vai saber a que distância fica a vila.', anim: a('projetil', 'lateral'),
  }),
  tec({
    id: 'inimigo-rugido-de-fome', nome: 'Rugido de Fome', tipo: 'suporte', elemento: 'fis', alvo: 'self',
    custo: { aura: 3 }, ct: 60, efeitos: [{ t: 'cond', cond: 'atkUp', turnos: 3 }],
    desc: 'Bate no próprio peito e ruge. A fome é a única coisa que ele ainda sabe dizer.', anim: a('buff', 'lateral'),
  }),
  // ----- nure-onna -----
  tec({
    id: 'inimigo-cabelo-encharcado', nome: 'Cabelo Encharcado', tipo: 'ataque', elemento: 'susanoo', attr: 'DES', alvo: 'inimigo',
    poder: 13, efeitos: [{ t: 'cond', cond: 'molhado', turnos: 2 }, { t: 'cond', cond: 'enraizado', turnos: 2, chance: 30 }],
    desc: 'O cabelo sai da água antes dela. Enrola no pulso e não seca.', anim: a('agarrao', 'lateral'),
  }),
  tec({
    id: 'inimigo-lingua-bifida', nome: 'Língua Bífida', tipo: 'ataque', elemento: 'susanoo', attr: 'FOR', alvo: 'inimigo',
    poder: 14, custo: { aura: 4 }, efeitos: [{ t: 'drenar', rec: 'hp', pct: 50 }],
    desc: 'A língua acha a veia do pescoço e bebe. Ela fecha os olhos como quem mata a sede.', anim: a('investida', 'aproximacao'),
  }),
  tec({
    id: 'inimigo-embrulho-na-margem', nome: 'Embrulho na Margem', tipo: 'mental', elemento: 'susanoo', attr: 'INT', alvo: 'inimigo',
    poder: 13, custo: { aura: 4 }, efeitos: [{ t: 'cond', cond: 'lento', turnos: 2, chance: 40 }],
    desc: 'Estende um embrulho que chora e pede que o segurem. Nos braços, ele pesa como pedra de rio.', anim: a('ritual', 'aproximacao'),
  }),
  // ----- tengu caído -----
  tec({
    id: 'inimigo-corte-de-vendaval', nome: 'Corte de Vendaval', tipo: 'ataque', elemento: 'fuhaku', attr: 'DES', alvo: 'inimigo',
    poder: 16, golpes: 2,
    desc: 'A naginata gira uma vez. O vento corta primeiro; a lâmina confirma.', anim: a('corte', 'travelling'),
  }),
  tec({
    id: 'inimigo-leque-de-penas', nome: 'Leque de Penas', tipo: 'ataque', elemento: 'fuhaku', attr: 'INT', alvo: 'inimigos',
    poder: 10, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'cego', turnos: 2, chance: 25 }],
    desc: 'Abre o leque que sobrou. As penas negras da própria asa enchem o ar.', anim: a('rajada', 'aerea'),
  }),
  tec({
    id: 'inimigo-passo-da-montanha', nome: 'Passo da Montanha', tipo: 'suporte', elemento: 'fuhaku', alvo: 'self',
    custo: { aura: 3 }, ct: 50, efeitos: [{ t: 'cond', cond: 'evasao', turnos: 2 }, { t: 'cond', cond: 'agiUp', turnos: 2 }],
    desc: 'Um salto de quem já voou. A asa quebrada só o leva até o galho mais próximo.', anim: a('buff', 'orbita'),
  }),
  // ----- jorogumo -----
  tec({
    id: 'inimigo-fio-de-seda', nome: 'Fio de Seda', tipo: 'ataque', elemento: 'hiruko', attr: 'DES', alvo: 'inimigo',
    poder: 12, efeitos: [{ t: 'cond', cond: 'enraizado', turnos: 2, chance: 35 }, { t: 'cond', cond: 'lento', turnos: 2, chance: 35 }],
    desc: 'Um fio preso no tornozelo, fino como cabelo. Quando se percebe, já são cem.', anim: a('selo', 'lateral'),
  }),
  tec({
    id: 'inimigo-beijo-da-tecela', nome: 'Beijo da Tecelã', tipo: 'ataque', elemento: 'hiruko', attr: 'FOR', alvo: 'inimigo',
    poder: 15, custo: { aura: 4 }, efeitos: [{ t: 'cond', cond: 'veneno', turnos: 3, chance: 45 }, { t: 'contra', cond: 'enraizado', mult: 1.3 }],
    desc: 'Ela se inclina como noiva. As presas ficam atrás do sorriso.', anim: a('investida', 'aproximacao'),
  }),
  tec({
    id: 'inimigo-biwa-da-cachoeira', nome: 'Biwa da Cachoeira', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo',
    poder: 13, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'sono', turnos: 1, chance: 30 }],
    desc: 'Toca a canção que tocava para o marido. Quem escuta até o fim não levanta.', anim: a('onda', 'orbita'),
  }),

  // =============== ELITES ===============
  // ----- oni de clava -----
  tec({
    id: 'inimigo-kanabo-em-brasa', nome: 'Kanabō em Brasa', tipo: 'ataque', elemento: 'kagutsuchi', attr: 'FOR', alvo: 'inimigo',
    poder: 22, grau: 2, efeitos: [{ t: 'cond', cond: 'queimadura', turnos: 2, chance: 40 }],
    desc: 'Os cravos da clava ainda estão vermelhos da forja. Cada um deixa a sua marca.', anim: a('soco', 'ombro'),
  }),
  tec({
    id: 'inimigo-varrer-o-patio', nome: 'Varrer o Pátio', tipo: 'ataque', elemento: 'kagutsuchi', attr: 'FOR', alvo: 'inimigos',
    poder: 15, grau: 2, custo: { aura: 6 }, efeitos: [{ t: 'empurrar', v: 15 }],
    desc: 'Um arco baixo, da esquerda para a direita, como quem limpa cinza do chão de casa.', anim: a('area', 'lateral'),
  }),
  tec({
    id: 'inimigo-pele-de-forja', nome: 'Pele de Forja', tipo: 'forma', elemento: 'kagutsuchi', alvo: 'self', grau: 3,
    custo: { aura: 5 }, ct: 60, forma: { turnos: 3, mods: { atk: 25, def: -15, agi: 8 }, fim: [{ t: 'cond', cond: 'exausto', turnos: 2 }] },
    desc: 'A pele racha em placas e o fogo de dentro respira. Ele bate mais forte e para de se guardar.',
    anim: a('forma', 'orbita', { cutin: true, kanji: '鬼' }),
  }),
  tec({
    id: 'inimigo-queda-do-portao', nome: 'Queda do Portão', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', grau: 3,
    poder: 34, carga: 1, ct: 120, efeitos: [{ t: 'cond', cond: 'atordoado', turnos: 1, chance: 35 }, { t: 'perfurar', pct: 50 }],
    desc: 'Ergue a clava acima dos chifres e prende o ar. Ela desce como a trave de um portão que ninguém mais guarda.',
    anim: a('soco', 'aerea', { cutin: true, kanji: '砕' }),
  }),
  // ----- onryo -----
  tec({
    id: 'inimigo-cabelo-do-poco', nome: 'Cabelo do Poço', tipo: 'ataque', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo',
    poder: 21, grau: 2, efeitos: [{ t: 'cond', cond: 'enraizado', turnos: 2, chance: 35 }],
    desc: 'O cabelo sobe pela borda de pedra, molhado e sem pressa. Aperta onde o pulso bate.', anim: a('agarrao', 'ombro'),
  }),
  tec({
    id: 'inimigo-nome-riscado', nome: 'Nome Riscado', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigo', grau: 3,
    poder: 16, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'maldicao', turnos: 3, chance: 40 }],
    desc: 'Ela escreve o seu nome no ar com a unha e passa um traço por cima.', anim: a('selo', 'aproximacao', { cutin: true, kanji: '怨' }),
  }),
  tec({
    id: 'inimigo-rancor-que-volta', nome: 'Rancor que Volta', tipo: 'suporte', elemento: 'tsukuyomi', alvo: 'self', grau: 2,
    custo: { aura: 4 }, ct: 60, efeitos: [{ t: 'cond', cond: 'refletir', turnos: 2 }, { t: 'cond', cond: 'evasao', turnos: 2 }],
    desc: 'Abre os braços e deixa bater. O que lhe fizeram em vida, ela devolve aos poucos.', anim: a('buff', 'orbita'),
  }),
  tec({
    id: 'inimigo-grito-da-setima-noite', nome: 'Grito da Sétima Noite', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigos', grau: 3,
    poder: 13, custo: { aura: 7 }, efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 30 }],
    desc: 'Sete noites chamou e ninguém veio. O grito da última ainda não terminou.', anim: a('onda', 'aerea', { cutin: true, kanji: '哭' }),
  }),
  // ----- tsuchigumo -----
  tec({
    id: 'inimigo-presas-de-barro', nome: 'Presas de Barro', tipo: 'ataque', elemento: 'atlas', attr: 'FOR', alvo: 'inimigo',
    poder: 22, grau: 2, golpes: 2, efeitos: [{ t: 'cond', cond: 'veneno', turnos: 2, chance: 35 }],
    desc: 'Duas presas do tamanho de foices sobem do chão. A terra entra na ferida junto.', anim: a('investida', 'ombro'),
  }),
  tec({
    id: 'inimigo-teia-de-tumulo', nome: 'Teia de Túmulo', tipo: 'ataque', elemento: 'atlas', attr: 'INT', alvo: 'inimigos',
    poder: 14, grau: 2, custo: { aura: 6 }, efeitos: [{ t: 'cond', cond: 'lento', turnos: 2, chance: 40 }],
    desc: 'Cospe uma teia cinzenta sobre todos. Cheira a cova aberta e gruda como barro.', anim: a('rajada', 'aerea'),
  }),
  tec({
    id: 'inimigo-casca-de-monte', nome: 'Casca de Monte', tipo: 'suporte', elemento: 'atlas', alvo: 'self', grau: 2,
    custo: { aura: 4 }, ct: 70, efeitos: [{ t: 'cond', cond: 'defUp', turnos: 3 }, { t: 'cond', cond: 'regen', turnos: 2 }],
    desc: 'Encolhe as oito pernas e vira colina. Dentro, os ossos dos seus fazem companhia.', anim: a('buff', 'orbita'),
  }),
  tec({
    id: 'inimigo-toca-desabada', nome: 'Toca Desabada', tipo: 'ataque', elemento: 'atlas', attr: 'FOR', alvo: 'inimigo', grau: 3,
    poder: 12, custo: { aura: 6 }, efeitos: [{ t: 'selo', turnos: 2, poder: 28 }, { t: 'cond', cond: 'enraizado', turnos: 2, chance: 50 }],
    desc: 'Cava por baixo de um só e espera. Em dois fôlegos o chão cede, como cedeu sobre o clã dela.',
    anim: a('selo', 'aproximacao', { cutin: true, kanji: '土' }),
  }),

  // =============== CHEFES ===============
  // ----- gashadokuro -----
  tec({
    id: 'inimigo-mao-de-mil-ossos', nome: 'Mão de Mil Ossos', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo',
    poder: 26, grau: 3, golpes: 2, efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 2, chance: 40 }],
    desc: 'A mão fecha e abre. Cada dedo é feito das costelas de uma aldeia.', anim: a('agarrao', 'aerea'),
  }),
  tec({
    id: 'inimigo-chocalhar', nome: 'Chocalhar', tipo: 'mental', elemento: 'oculto', attr: 'INT', alvo: 'inimigos', grau: 3,
    poder: 13, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 30 }],
    desc: 'Os dentes batem: gachi, gachi. É o único som que os mortos de fome ainda sabem fazer.',
    anim: a('onda', 'aproximacao', { cutin: true, kanji: '餓' }),
  }),
  tec({
    id: 'inimigo-fome-do-campo', nome: 'Fome do Campo', tipo: 'ataque', elemento: 'oculto', attr: 'FOR', alvo: 'inimigo', grau: 3,
    poder: 20, custo: { aura: 6 }, efeitos: [{ t: 'drenar', rec: 'hp', pct: 50 }],
    desc: 'Ergue um vivo até a boca e morde. Não mastiga: só quer lembrar o gosto de comer.',
    anim: a('agarrao', 'aproximacao', { cutin: true, kanji: '喰' }),
  }),
  tec({
    id: 'inimigo-sopro-do-ossario', nome: 'Sopro do Ossário', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', grau: 4, choque: true,
    poder: 28, custo: { aura: 8 }, efeitos: [{ t: 'cond', cond: 'maldicao', turnos: 2, chance: 40 }],
    desc: 'Do crânio aberto sai um jorro de cinza e lascas de osso, reto como estrada. Quem aguenta de frente escuta os nomes dentro dele.',
    anim: a('rajada', 'travelling', { cutin: true, kanji: '骨' }),
  }),
  tec({
    id: 'inimigo-campo-dos-insepultos', nome: 'Campo dos Insepultos', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigos', grau: 6,
    poder: 30, limite: true, efeitos: [{ t: 'perfurar', pct: 30 }],
    desc: 'Ele se desfaz sobre o campo e cada osso procura um corpo para deitar junto. Ninguém cavou para eles; eles cavam para vocês.',
    anim: a('area', 'aerea', { cutscene: true, kanji: '骸' }),
  }),
  // ----- nue -----
  tec({
    id: 'inimigo-garra-de-tigre', nome: 'Garra de Tigre', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo',
    poder: 26, grau: 3, golpes: 2, efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 2, chance: 40 }],
    desc: 'Sai da nuvem só a pata listrada. Dois riscos, e a nuvem fecha de novo.', anim: a('corte', 'ombro'),
  }),
  tec({
    id: 'inimigo-cauda-de-serpente', nome: 'Cauda de Serpente', tipo: 'ataque', elemento: 'hiruko', attr: 'DES', alvo: 'inimigo', grau: 3,
    poder: 18, custo: { aura: 4 }, efeitos: [{ t: 'cond', cond: 'veneno', turnos: 3, chance: 45 }, { t: 'certeiro' }],
    desc: 'A cauda tem olhos próprios e morde por trás, enquanto a cara de macaco ainda sorri pela frente.', anim: a('investida', 'orbita'),
  }),
  tec({
    id: 'inimigo-canto-do-tordo-noturno', nome: 'Canto do Tordo Noturno', tipo: 'mental', elemento: 'tsukuyomi', attr: 'INT', alvo: 'inimigos', grau: 3,
    poder: 13, custo: { aura: 5 }, efeitos: [{ t: 'cond', cond: 'sono', turnos: 1, chance: 20 }, { t: 'cond', cond: 'fraco', turnos: 2, chance: 30 }],
    desc: 'Um pio fino sobre o telhado, toda noite, na hora do boi. Quem ouve adoece sem saber de quê.',
    anim: a('onda', 'aerea', { cutin: true, kanji: '夜' }),
  }),
  tec({
    id: 'inimigo-relampago-do-palacio', nome: 'Relâmpago do Palácio', tipo: 'ataque', elemento: 'indra', attr: 'INT', alvo: 'inimigo', grau: 4, choque: true,
    poder: 28, custo: { aura: 8 }, efeitos: [{ t: 'cond', cond: 'paralisia', turnos: 2, chance: 35 }],
    desc: 'A nuvem negra desce até a cumeeira e solta um só raio, grosso como pilar. Ele empurra até alguém ceder.',
    anim: a('raio', 'travelling', { cutin: true, kanji: '雷' }),
  }),
  tec({
    id: 'inimigo-raiju', nome: 'Raijū: Trovão Sem Dono', tipo: 'ataque', elemento: 'indra', attr: 'INT', alvo: 'inimigos', grau: 6,
    poder: 30, limite: true, efeitos: [{ t: 'cond', cond: 'paralisia', turnos: 1, chance: 25 }],
    desc: 'O corpo de quatro bichos se desfaz em um só clarão e cai sobre todos. Depois vem o silêncio, e um barco oco descendo o rio.',
    anim: a('raio', 'aerea', { cutscene: true, kanji: '鵺' }),
  }),
  // ----- shuten-doji -----
  tec({
    id: 'inimigo-corte-do-banquete', nome: 'Corte do Banquete', tipo: 'ataque', elemento: 'shukketsu', attr: 'FOR', alvo: 'inimigo',
    poder: 26, grau: 3, golpes: 2, efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 2, chance: 45 }],
    desc: 'Saca com a mão que não segura a taça. Dois cortes, e ele não derrama uma gota do que bebe.', anim: a('corte', 'ombro'),
  }),
  tec({
    id: 'inimigo-sake-de-sangue', nome: 'Sake de Sangue', tipo: 'ataque', elemento: 'shukketsu', attr: 'INT', alvo: 'inimigo', grau: 3,
    poder: 20, custo: { aura: 6 }, efeitos: [{ t: 'drenar', rec: 'hp', pct: 50 }],
    desc: 'Estende a taça vazia. O sangue da ferida aberta atravessa o ar e a enche até a borda.',
    anim: a('ritual', 'aproximacao', { cutin: true, kanji: '酒' }),
  }),
  tec({
    id: 'inimigo-embriaguez-do-rei', nome: 'Embriaguez do Rei', tipo: 'forma', elemento: 'shukketsu', alvo: 'self', grau: 4,
    custo: { aura: 6 }, ct: 60, forma: { turnos: 3, mods: { atk: 25, def: -15, crit: 10 }, fim: [{ t: 'cond', cond: 'exausto', turnos: 2 }] },
    desc: 'Vira a taça de uma vez. Os chifres crescem, o rosto de menino some, e ele ri sem lembrar de quê.',
    anim: a('forma', 'orbita', { cutin: true, kanji: '酔' }),
  }),
  tec({
    id: 'inimigo-torrente-rubra', nome: 'Torrente Rubra', tipo: 'ataque', elemento: 'shukketsu', attr: 'INT', alvo: 'inimigo', grau: 4, choque: true,
    poder: 28, custo: { aura: 8 }, efeitos: [{ t: 'cond', cond: 'fraco', turnos: 2, chance: 40 }],
    desc: 'Cospe de volta tudo o que bebeu em cem anos, num jorro só. Quem quiser passar, que empurre contra a corrente.',
    anim: a('rajada', 'travelling', { cutin: true, kanji: '血' }),
  }),
  tec({
    id: 'inimigo-hyakki-yagyo', nome: 'Hyakki Yagyō', tipo: 'ataque', elemento: 'shukketsu', attr: 'INT', alvo: 'inimigos', grau: 6,
    poder: 30, limite: true, efeitos: [{ t: 'cond', cond: 'medo', turnos: 2, chance: 30 }],
    desc: 'Bate a taça no chão e o monte Ōe responde. Cem onis descem em cortejo com lanternas, e o rei caminha no meio, sozinho.',
    anim: a('area', 'aerea', { cutscene: true, kanji: '百鬼' }),
  }),
];

export const YOKAI: DefInimigo[] = [
  // =============== LACAIOS ===============
  {
    id: 'hitodama', nome: 'Hitodama', patente: 'lacaio', elemento: 'aura',
    attrs: attrs(15, 20, 35, 55, 45, 35, 25, 30), hpMax: 26, auraMax: 12, quebraMax: 12,
    fraquezas: ['susanoo', 'oculto'], resistencias: ['fis', 'aura'],
    nos: ['inimigo-chama-de-alma', 'inimigo-lume-que-chama'],
    arma: { nome: 'chama fria', cat: 'desarmado', poder: 5 },
    visual: { nome: 'Hitodama', cor: '#7f9fc4', forma: 'espectro', escala: 0.6, arma: 'nenhuma', tracos: ['chamas'] }, xp: 2,
    desc: 'A alma que saiu do corpo antes do enterro. Segue qualquer lanterna, na esperança de que seja a de casa.',
    falas: { queda: 'A luz de casa... era para lá.' },
  },
  {
    id: 'kappa-do-brejo', nome: 'Kappa do Brejo', patente: 'lacaio', elemento: 'susanoo',
    attrs: attrs(40, 30, 40, 40, 20, 25, 15, 30), hpMax: 34, auraMax: 10, quebraMax: 14,
    fraquezas: ['indra', 'frio'], resistencias: ['susanoo'],
    nos: ['inimigo-puxao-para-o-fundo', 'inimigo-arrancar-o-folego'],
    arma: { nome: 'bico', cat: 'perfuracao', poder: 6 },
    visual: { nome: 'Kappa do Brejo', cor: '#5c7d68', forma: 'humanoide', escala: 0.8, arma: 'garras', pele: '#5c7d68', roupa: '#2e4438', cabelo: '#1a241c', tracos: ['presas'] }, xp: 2,
    desc: 'Dizem que são as crianças que o rio levou. Ainda carrega água no alto da cabeça, para não esquecer de onde veio.',
    falas: { queda: 'A água... derramou.' },
  },
  {
    id: 'noppera-bo', nome: 'Noppera-bō', patente: 'lacaio', elemento: 'tsukuyomi',
    attrs: attrs(25, 25, 35, 40, 45, 40, 35, 30), hpMax: 30, auraMax: 14, quebraMax: 14,
    fraquezas: ['amaterasu', 'indra'], resistencias: ['tsukuyomi'],
    nos: ['inimigo-virar-o-rosto', 'inimigo-voz-emprestada'],
    arma: { nome: 'mãos frias', cat: 'desarmado', poder: 5 },
    visual: { nome: 'Noppera-bō', cor: '#b9b3a4', forma: 'humanoide', escala: 1, arma: 'nenhuma', roupa: '#2b2f3c', pele: '#d8d2c2', cabelo: '#14171f', tracos: ['mascara'] }, xp: 2,
    desc: 'Alguém cujo nome foi esquecido por todos, e depois o rosto. Usa a voz dos outros porque a sua não voltou.',
    falas: { queda: 'Como eu era? Alguém lembra?' },
  },

  // =============== COMUNS ===============
  {
    id: 'oni-menor', nome: 'Oni Menor', patente: 'comum', elemento: 'fis',
    attrs: attrs(55, 45, 35, 35, 20, 25, 15, 30), hpMax: 72, auraMax: 14, quebraMax: 28,
    fraquezas: ['susanoo', 'amaterasu', 'fuhaku'], resistencias: ['fis'],
    nos: ['inimigo-clava-de-cedro', 'inimigo-pedra-do-caminho', 'inimigo-rugido-de-fome'],
    arma: { nome: 'tronco de cedro', cat: 'impacto', poder: 9 },
    visual: { nome: 'Oni Menor', cor: '#8f4a3c', forma: 'humanoide', escala: 1.3, arma: 'clava', pele: '#8f4a3c', cabelo: '#14171f', roupa: '#3a2f25', tracos: ['chifres', 'presas'] }, xp: 5,
    desc: 'Um homem que comeu o que não devia num inverno sem arroz. Os chifres ainda são curtos; a fome, não.',
    falas: { queda: 'Ainda tenho fome. Mãe, ainda tenho fome.' },
  },
  {
    id: 'nure-onna', nome: 'Nure-onna', patente: 'comum', elemento: 'susanoo',
    attrs: attrs(40, 35, 50, 45, 45, 40, 45, 35), hpMax: 58, auraMax: 24, quebraMax: 22,
    fraquezas: ['indra', 'frio', 'kagutsuchi'], resistencias: ['susanoo', 'hiruko'],
    nos: ['inimigo-cabelo-encharcado', 'inimigo-lingua-bifida', 'inimigo-embrulho-na-margem'],
    arma: { nome: 'cauda', cat: 'impacto', poder: 7 },
    visual: { nome: 'Nure-onna', cor: '#4d6f7a', forma: 'besta', escala: 1.4, arma: 'nenhuma', pele: '#b8c4c0', cabelo: '#0b0d12', tracos: ['cabelo-longo', 'cauda', 'presas'] }, xp: 4,
    desc: 'Lava o cabelo na margem onde o filho se afogou. Do peito para baixo já é serpente; o rosto ainda espera por ele.',
    falas: { queda: 'Segure ele um pouco. Só até eu secar o cabelo.' },
  },
  {
    id: 'tengu-caido', nome: 'Tengu Caído', patente: 'comum', elemento: 'fuhaku',
    attrs: attrs(40, 30, 55, 60, 45, 40, 35, 40), hpMax: 54, auraMax: 22, quebraMax: 22,
    fraquezas: ['indra', 'atlas'], resistencias: ['fuhaku'],
    nos: ['inimigo-corte-de-vendaval', 'inimigo-leque-de-penas', 'inimigo-passo-da-montanha'],
    arma: { nome: 'naginata lascada', cat: 'corte', poder: 8 },
    visual: { nome: 'Tengu Caído', cor: '#6a4f5c', forma: 'humanoide', escala: 1.1, arma: 'naginata', roupa: '#2a2630', cabelo: '#d8d2c2', pele: '#a3122a', tracos: ['mascara', 'asas'] }, xp: 5,
    desc: 'Um monge da montanha que se orgulhou da própria santidade. Perdeu uma asa na queda e guarda a trilha de um templo que não o aceita mais.',
    falas: { queda: 'O sino do templo. Daqui ainda se ouve.' },
  },
  {
    id: 'jorogumo', nome: 'Jorōgumo', patente: 'comum', elemento: 'hiruko',
    attrs: attrs(40, 35, 55, 45, 50, 45, 55, 40), hpMax: 60, auraMax: 28, quebraMax: 22,
    fraquezas: ['kagutsuchi', 'fuhaku', 'amaterasu'], resistencias: ['hiruko', 'tsukuyomi'],
    nos: ['inimigo-fio-de-seda', 'inimigo-beijo-da-tecela', 'inimigo-biwa-da-cachoeira'],
    arma: { nome: 'pernas de aranha', cat: 'perfuracao', poder: 7 },
    visual: { nome: 'Jorōgumo', cor: '#7c7350', forma: 'humanoide', escala: 1.2, arma: 'garras', roupa: '#5a1626', cabelo: '#0b0d12', pele: '#d8d2c2', tracos: ['cabelo-longo', 'olhos', 'presas'] }, xp: 5,
    desc: 'Uma noiva deixada à espera sob a cachoeira. Teceu o véu por quatrocentos anos; hoje ele serve para guardar quem passa.',
    falas: { queda: 'Ele disse que voltava antes da neve.' },
  },

  // =============== ELITES ===============
  {
    id: 'oni-de-clava', nome: 'Oni de Clava', patente: 'elite', elemento: 'kagutsuchi',
    attrs: attrs(65, 55, 40, 40, 35, 35, 30, 40), hpMax: 195, auraMax: 30, quebraMax: 52,
    fraquezas: ['susanoo', 'frio', 'fuhaku'], resistencias: ['kagutsuchi', 'fis'],
    nos: ['inimigo-kanabo-em-brasa', 'inimigo-varrer-o-patio', 'inimigo-pele-de-forja', 'inimigo-queda-do-portao'],
    arma: { nome: 'kanabō', cat: 'impacto', poder: 11 },
    visual: { nome: 'Oni de Clava', cor: '#9c3b2e', forma: 'colosso', escala: 1.7, arma: 'clava', pele: '#9c3b2e', cabelo: '#e9e2d0', roupa: '#2a2219', tracos: ['chifres', 'presas', 'chamas'] }, xp: 12,
    desc: 'Foi ferreiro de uma vila que o senhor mandou queimar. Forjou a clava com os pregos das casas e nunca mais a largou.',
    falas: {
      entrada: 'Ninguém passa do portão. Foi o que prometi a eles.',
      apice: 'A forja ainda está acesa.',
      queda: 'Apaguem o fogo antes de sair. As crianças dormem.',
    },
  },
  {
    id: 'onryo', nome: 'Onryō', patente: 'elite', elemento: 'tsukuyomi',
    attrs: attrs(30, 40, 50, 55, 65, 55, 50, 45), hpMax: 150, auraMax: 44, quebraMax: 40,
    fraquezas: ['amaterasu', 'aura', 'indra'], resistencias: ['fis', 'tsukuyomi', 'oculto'],
    nos: ['inimigo-cabelo-do-poco', 'inimigo-nome-riscado', 'inimigo-rancor-que-volta', 'inimigo-grito-da-setima-noite'],
    arma: { nome: 'unhas', cat: 'desarmado', poder: 9 },
    visual: { nome: 'Onryō', cor: '#8fa3b8', forma: 'espectro', escala: 1.2, arma: 'garras', roupa: '#d8d2c2', cabelo: '#0b0d12', pele: '#c9d2d8', tracos: ['cabelo-longo', 'olhos'] }, xp: 12,
    desc: 'Jogada num poço por um nome que não era o dela. O rancor a manteve de pé; o quimono branco é o do próprio enterro.',
    falas: {
      entrada: 'Sete noites eu chamei. Agora vocês escutam.',
      apice: 'Digam o nome de quem me deixou lá.',
      queda: 'Estava tão escuro. Alguém acenda um incenso por mim.',
    },
  },
  {
    id: 'tsuchigumo', nome: 'Tsuchigumo', patente: 'elite', elemento: 'atlas',
    attrs: attrs(60, 60, 45, 35, 45, 45, 25, 35), hpMax: 205, auraMax: 32, quebraMax: 56,
    fraquezas: ['fuhaku', 'kagutsuchi', 'susanoo'], resistencias: ['atlas', 'fis', 'hiruko'],
    nos: ['inimigo-presas-de-barro', 'inimigo-teia-de-tumulo', 'inimigo-casca-de-monte', 'inimigo-toca-desabada'],
    arma: { nome: 'patas', cat: 'perfuracao', poder: 10 },
    visual: { nome: 'Tsuchigumo', cor: '#6e6455', forma: 'besta', escala: 1.9, arma: 'garras', pele: '#6e6455', tracos: ['olhos', 'presas', 'ossos'] }, xp: 13,
    desc: 'A corte chamou de aranha um clã que não se curvou e o enterrou vivo na própria toca. O que saiu de lá aceitou o nome.',
    falas: {
      entrada: 'Esta terra tem dono. Está embaixo dos seus pés.',
      apice: 'Vocês também vão caber na toca.',
      queda: 'Antes de sermos aranhas, plantávamos painço aqui.',
    },
  },

  // =============== CHEFES ===============
  {
    id: 'gashadokuro', nome: 'Gashadokuro', patente: 'chefe', elemento: 'oculto',
    attrs: attrs(70, 65, 40, 35, 60, 55, 40, 40), hpMax: 580, auraMax: 60, quebraMax: 90,
    fraquezas: ['amaterasu', 'atlas'], resistencias: ['oculto', 'tsukuyomi', 'hiruko'],
    nos: ['inimigo-mao-de-mil-ossos', 'inimigo-chocalhar', 'inimigo-fome-do-campo', 'inimigo-sopro-do-ossario', 'inimigo-campo-dos-insepultos'],
    arma: { nome: 'mãos de osso', cat: 'impacto', poder: 12 },
    visual: { nome: 'Gashadokuro', cor: '#cfc8b4', forma: 'colosso', escala: 3, arma: 'nenhuma', pele: '#cfc8b4', tracos: ['ossos', 'olhos'] }, xp: 42,
    desc: 'Os ossos de todos os que morreram de fome e ficaram sem cova, juntos num só esqueleto. Não odeia ninguém: só não consegue parar de ter fome.',
    falas: {
      entrada: 'Gachi. Gachi. Vocês cheiram a arroz cozido.',
      apice: 'Deitem conosco. Há lugar para todos no campo.',
      queda: 'Uma cova. Era só isso. E alguém para dizer os nomes.',
    },
  },
  {
    id: 'nue', nome: 'Nue', patente: 'chefe', elemento: 'indra',
    attrs: attrs(65, 50, 60, 60, 65, 55, 45, 50), hpMax: 480, auraMax: 64, quebraMax: 74,
    fraquezas: ['atlas', 'amaterasu'], resistencias: ['indra', 'tsukuyomi', 'fuhaku'],
    nos: ['inimigo-garra-de-tigre', 'inimigo-cauda-de-serpente', 'inimigo-canto-do-tordo-noturno', 'inimigo-relampago-do-palacio', 'inimigo-raiju'],
    arma: { nome: 'garras de tigre', cat: 'corte', poder: 12 },
    visual: { nome: 'Nue', cor: '#4a4560', forma: 'besta', escala: 2.4, arma: 'garras', pele: '#8a7a5c', cabelo: '#14171f', tracos: ['mascara', 'cauda', 'presas', 'olhos'] }, xp: 42,
    desc: 'Cara de macaco, patas de tigre, cauda de serpente, voz de pássaro. Dizem que foi uma mãe que pediu para virar monstro, para que o filho tivesse o que caçar.',
    falas: {
      entrada: 'Hyoo. Hyoo. É a hora do boi, e ninguém dorme nesta casa.',
      apice: 'Que a nuvem leve o que sobrou de mim.',
      queda: 'Então a flecha acertou. Que cantem o nome dele, não o meu.',
    },
  },
  {
    id: 'shuten-doji', nome: 'Shuten-dōji', patente: 'chefe', elemento: 'shukketsu',
    attrs: attrs(70, 60, 55, 50, 65, 55, 65, 45), hpMax: 540, auraMax: 66, quebraMax: 84,
    fraquezas: ['amaterasu', 'hiruko'], resistencias: ['shukketsu', 'kagutsuchi', 'oculto'],
    nos: ['inimigo-corte-do-banquete', 'inimigo-sake-de-sangue', 'inimigo-embriaguez-do-rei', 'inimigo-torrente-rubra', 'inimigo-hyakki-yagyo'],
    arma: { nome: 'ōdachi do monte Ōe', cat: 'corte', poder: 13 },
    visual: { nome: 'Shuten-dōji', cor: '#7a2434', forma: 'humanoide', escala: 1.9, arma: 'katana', pele: '#c9a79a', cabelo: '#a3122a', roupa: '#1a1418', tracos: ['chifres', 'cabelo-longo', 'presas'] }, xp: 45,
    desc: 'O rei dos onis do monte Ōe já foi um menino de templo, bonito demais para ter paz. Bebe para esquecer o rosto que tinha, e o que bebe é sangue.',
    falas: {
      entrada: 'Sentem. Há taça para todos. Depois eu bebo vocês.',
      apice: 'Venham, meus cem. O rei não quer beber sozinho esta noite.',
      queda: 'Havia uma prece que eu cantava de manhã. Não lembro o fim. Cantem por mim.',
    },
  },
];
