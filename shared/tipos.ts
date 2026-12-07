// CONTRATO CENTRAL do virtualJRPG v2. Tipos puros, sem dependências. Só o líder do projeto altera este arquivo.
// Quem precisar de um campo novo: reporta no relatório final, não edita aqui.

// ---------- base ----------
export type Atributo = 'FOR' | 'CON' | 'DES' | 'AGI' | 'INT' | 'SAB' | 'CAR' | 'SOR';
export const ATRIBUTOS: Atributo[] = ['FOR', 'CON', 'DES', 'AGI', 'INT', 'SAB', 'CAR', 'SOR'];

export type Vinculo = 'kagutsuchi' | 'susanoo' | 'atlas' | 'indra' | 'fuhaku' | 'amaterasu' | 'tsukuyomi' | 'shukketsu' | 'hiruko';
export const VINCULOS: Vinculo[] = ['kagutsuchi', 'susanoo', 'atlas', 'indra', 'fuhaku', 'amaterasu', 'tsukuyomi', 'shukketsu', 'hiruko'];
/** Setores da mandala. marcial/aura/oculto são abertos a todos; cada Vínculo só a quem o possui (trancado). */
export type Setor = 'marcial' | 'aura' | 'oculto' | Vinculo;
export const SETORES: Setor[] = ['marcial', 'aura', 'oculto', ...VINCULOS];
/** Elemento do dano/efeito. fis = físico; frio = só por infusão (não tem setor). */
export type Elemento = 'fis' | 'aura' | 'oculto' | 'frio' | Vinculo;

export type Recurso = 'hp' | 'aura' | 'san' | 'limite';

// ---------- condições ----------
export type Condicao =
  // danos por turno
  | 'queimadura' | 'sangramento' | 'veneno'
  // controle
  | 'paralisia' | 'atordoado' | 'enraizado' | 'congelado' | 'derrubado' | 'medo' | 'silencio' | 'cego' | 'sono'
  // marcas e penalidades
  | 'molhado' | 'maldicao' | 'marcado' | 'exposto' | 'fraco' | 'lento' | 'exausto' | 'aflicao'
  // bônus
  | 'atkUp' | 'defUp' | 'agiUp' | 'foco' | 'evasao' | 'furtivo' | 'regen' | 'provocar' | 'refletir'
  // acumulável (estágios): Doença de Hiruko
  | 'doenca';

export type AlvoFx = 'alvo' | 'self' | 'aliados' | 'inimigos';

// ---------- efeitos de técnica ----------
export type Efeito =
  | { t: 'cond'; cond: Condicao; turnos: number; chance?: number; em?: AlvoFx }
  | { t: 'acumular'; cond: 'doenca'; n: number; em?: AlvoFx }
  | { t: 'empurrar'; v: number }                       // atrasa o alvo na fila (% de um turno)
  | { t: 'acelerar'; v: number; em?: AlvoFx }          // adianta na fila
  | { t: 'selo'; turnos: number; poder: number }       // detona sozinho depois de N turnos do alvo
  | { t: 'detonar'; oque: Condicao | 'selo'; poder: number } // consome a condição/selo e causa dano extra
  | { t: 'drenar'; rec: 'hp' | 'aura' | 'san'; pct: number }
  | { t: 'ganhar'; rec: Recurso; v: number; em?: AlvoFx }
  | { t: 'perder'; rec: Recurso; v: number; em?: AlvoFx }
  | { t: 'escudo'; v: number; em?: AlvoFx }
  | { t: 'purificar'; em?: AlvoFx }
  | { t: 'dissipar' }                                  // remove bônus do alvo
  | { t: 'reviver'; pct: number }
  | { t: 'perfurar'; pct: number }                     // ignora % da defesa
  | { t: 'certeiro' }                                  // não pode errar nem ser esquivado (pode ser aparado)
  | { t: 'executar'; hpPct: number; mult: number }
  | { t: 'contra'; cond: Condicao; mult: number }      // ×mult se o alvo tem a condição
  | { t: 'ricochete'; n: number; mult: number }
  | { t: 'eco'; pct: number }                          // repete o golpe com pct% no próximo turno do usuário
  | { t: 'furia'; mult: number }                       // escala com o HP que falta ao usuário
  | { t: 'quebra'; v: number }                         // dano extra na barra de Quebra
  | { t: 'guardar'; turnos: number }                   // o usuário recebe os golpes no lugar do alvo
  | { t: 'turnoExtra' }
  | { t: 'invocar'; id: string }
  /** golpe direto fora da ação (contra-ataque automático em gatilho aparoPerfeito/esquivaPerfeita/ferido). Sem `em`: quem atacou. */
  | { t: 'golpe'; poder: number; elemento?: Elemento; em?: AlvoFx }
  /** carga de grupo: +pct% de poder por aliado vivo; cada aliado paga `aura` (quem não tem, não soma) */
  | { t: 'uniao'; pct: number; aura?: number };

/** Restrição de um Voto (jurado por batalha). O motor a impõe: as opções proibidas ficam inutilizáveis até o fim da luta. */
export type Restricao =
  | { t: 'semDefender' }                       // não pode Defender nem aparar/esquivar (toda defesa vira 'nenhuma')
  | { t: 'semCura' }                           // não usa nem recebe cura
  | { t: 'semFugir' }
  | { t: 'soElemento'; elemento: Elemento }    // só técnicas deste elemento (e Atacar)
  | { t: 'soTipo'; tipo: TipoNo }              // só técnicas deste tipo (e Atacar)
  | { t: 'semTipo'; tipo: TipoNo }
  | { t: 'alvoJurado' }                        // só pode atacar o primeiro inimigo que atacar depois do voto, até ele cair
  | { t: 'hpAbaixo'; pct: number }             // os bônus só valem com HP abaixo de pct%
  | { t: 'preco'; rec: 'hp' | 'aura' | 'san'; v: number }; // paga v por turno próprio

export interface Mods {
  atk?: number; def?: number; agi?: number; acerto?: number; crit?: number;
  danoAura?: number; cura?: number; quebra?: number; limiteGanho?: number;
  hpMax?: number; auraMax?: number; sanMax?: number;
  attrs?: Partial<Record<Atributo, number>>;
}

export type Gatilho = 'inicio' | 'turno' | 'hpBaixo' | 'abate' | 'critico' | 'fraqueza' | 'ferido' | 'golpeFatal'
  | 'aparoPerfeito' | 'esquivaPerfeita' | 'aliadoCai' | 'quebrar';

// ---------- animação (lido pela cena de batalha) ----------
export type FamiliaAnim = 'corte' | 'soco' | 'chute' | 'agarrao' | 'investida' | 'projetil' | 'rajada' | 'raio' | 'onda'
  | 'area' | 'selo' | 'buff' | 'forma' | 'cura' | 'ritual' | 'dominio' | 'invocacao' | 'tiro';
export type CameraAnim = 'ombro' | 'lateral' | 'orbita' | 'aproximacao' | 'aerea' | 'corte-seco' | 'travelling';
export interface AnimSpec {
  familia: FamiliaAnim;
  camera?: CameraAnim;
  /** corte com retrato + kanji antes do golpe (técnicas fortes) */
  cutin?: boolean;
  /** cutscene completa e pulável (ápices, domínios, formas finais) */
  cutscene?: boolean;
  /** 1 a 2 kanji mostrados no cut-in, ex.: '雷' */
  kanji?: string;
}

// ---------- nó do grafo ----------
/** 'voto': ação curta que jura um Voto até o fim da batalha (campo `voto`). No máximo 2 Votos ativos por combatente. */
export type TipoNo = 'ataque' | 'mental' | 'cura' | 'suporte' | 'forma' | 'passiva' | 'dominio' | 'voto';
/** Como o nó se relaciona com os pais (`requer`). */
export type Relacao =
  | 'raiz'       // entrada do setor/ramo (sem pais, ou só o nó-raiz do setor)
  | 'evolucao'   // mesma técnica em grau maior (Faísca → Faísca Dupla)
  | 'derivada'   // técnica nova nascida de outra, com função diferente
  | 'infusao'    // técnica + outro elemento/sistema (campo `infusao`)
  | 'fusao'      // exige nós de dois ramos diferentes do mesmo personagem
  | 'dupla'      // técnica em dupla: exige um aliado com o nó `dupla.parceiro`
  | 'tripla'     // técnica tripla: exige dois aliados, com `dupla.parceiro` e `dupla.parceiro2`
  | 'maestria';  // passiva que amplia um nó ou um ramo

export type AlvoNo = 'inimigo' | 'inimigos' | 'aliado' | 'aliados' | 'self' | 'campo';

export interface NoGrafo {
  /** slug único em kebab-case sem acento, prefixado pelo setor: 'indra-faisca' */
  id: string;
  nome: string;
  setor: Setor;
  /** nome do ramo dentro do setor (ex.: 'Descarga', 'Movimento', 'Selos') */
  ramo: string;
  tipo: TipoNo;
  /** 1 a 2 frases, tom shounen sombrio, em português */
  desc: string;
  /** grau 1 (básico) a 6 (ápice/domínio) */
  grau: 1 | 2 | 3 | 4 | 5 | 6;
  xp: number;
  rel: Relacao;
  /** ids dos pais: TODOS necessários. Vazio só em raiz. */
  requer: string[];
  /** alternativa: basta UM destes (além de `requer`) */
  requerUm?: string[];
  /** rel 'infusao': elemento ou sistema infundido */
  infusao?: Elemento;
  /** rel 'dupla': o parceiro precisa ter este nó (de outro setor) */
  dupla?: { parceiro: string; parceiro2?: string };
  /** infusão com elemento de OUTRO Vínculo: só aprende quem tem esse Vínculo ou recebeu a liberação do mestre
   *  (`Ficha.liberados`). Abre uma linha paralela: os descendentes herdam a tranca pelo `requer`. */
  requerLiberacao?: Vinculo;
  /** Forma numerada do estilo do setor (1 = Primeira Forma...). Única por setor; a cena mostra "Terceira Forma" antes do nome. */
  numero?: number;
  /** técnica de feixe/projétil grande que pode entrar em Choque (disputa de martelar tecla) */
  choque?: true;
  /** técnica que algum personagem da campanha já possui (docs/conceitos/kit-atual.json) */
  atual?: true;
  attrReq?: Partial<Record<Atributo, number>>;
  /** exige o Despertar do patrono, concedido pelo mestre */
  despertar?: true;

  // ----- combate (ausente em passivas puras) -----
  elemento: Elemento;
  attr?: Atributo;
  alvo?: AlvoNo;
  poder?: number;
  golpes?: number;
  /** custo de tempo na fila CTB (100 = normal; menor = age de novo mais cedo) */
  ct?: number;
  custo?: { aura?: number; san?: number; hpPct?: number };
  /** ápice: só com a barra de Limite cheia; consome toda */
  limite?: true;
  /** só utilizável com esta forma ativa (id do nó de forma) */
  naForma?: string;
  /** turnos de concentração antes de soltar */
  carga?: number;
  efeitos?: Efeito[];
  forma?: { turnos: number; mods: Mods; /** transformação em estágios: 1, 2, 3... (cada estágio é evolução do anterior e o substitui) */ estagio?: number; dreno?: { rec: 'hp' | 'aura' | 'san'; v: number }; fim?: Efeito[] };
  dominio?: { turnos: number; aliados?: Mods; inimigos?: Mods; pulso?: Efeito[] };
  passiva?: {
    mods?: Mods;
    /** restringe os mods: um elemento, 'forma' (só transformado), 'arma:corte' etc. */
    escopo?: string;
    gatilho?: { em: Gatilho; efeitos: Efeito[]; chance?: number };
    /** maestria: melhora outro nó */
    amplia?: { no: string; poder?: number; aura?: number; golpes?: number; efeitos?: Efeito[] };
  };
  /** tipo 'voto': bônus e restrição até o fim da batalha */
  voto?: { mods: Mods; restricao: Restricao };
  anim?: AnimSpec;
}

/** Texto de um ramo (uma "linha" da mandala): mostrado no painel do grafo. Cada setor exporta os seus. */
export interface RamoInfo {
  setor: Setor; ramo: string;
  /** do que trata a linha, 1 frase */
  tema: string;
  /** como ela progride do primeiro ao último nó, 1 a 2 frases */
  progressao: string;
}

/** Posição calculada do nó na mandala (unidades arbitrárias, centro em 0,0). */
export interface PosNo { id: string; x: number; y: number; ang: number; raio: number }
export interface Grafo { ramos: RamoInfo[]; nos: NoGrafo[]; porId: Record<string, NoGrafo>; pos: Record<string, PosNo>; filhos: Record<string, string[]> }

// ---------- personagens ----------
export type FormaCorpo = 'humanoide' | 'besta' | 'espectro' | 'colosso';
export type EstiloRig = 'billboard';
export interface VisualPersonagem {
  nome: string;
  cor: string;              // cor-tema (#hex)
  forma: FormaCorpo;
  escala?: number;          // 1 = humano adulto (1,7 m)
  /** URL (em /public ou /dados) do ManifestoSprite: 4 direções + poses. Tem prioridade sobre `sprites`. */
  manifesto?: string;
  /** formato antigo (1 PNG de frente e 1 de costas): o rig billboard converte num manifesto de 1 pose */
  sprites?: { frente: string; costas: string; retrato?: string }; // URLs em /public
  /** @deprecated rig VRM removido; ignorado */
  vrm?: string;             // URL de modelo .vrm/.glb
  /** @deprecated dicas do boneco procedural (removido); o billboard só usa como cor/silhueta de reserva */
  cabelo?: string; roupa?: string; pele?: string;
  arma?: 'katana' | 'revolver' | 'manoplas' | 'nenhuma' | 'garras' | 'cajado' | 'clava' | 'naginata';
  /** traços de yokai para o boneco procedural */
  tracos?: ('chifres' | 'mascara' | 'cauda' | 'olhos' | 'ossos' | 'cabelo-longo' | 'asas' | 'presas' | 'chamas')[];
}

// ---------- sprites do billboard (HD-2D) ----------
/** 4 direções na tela: frente, costas e perfil (o perfil esquerdo é o direito espelhado) */
export type DirecaoSprite = 'frente' | 'perfil' | 'costas';
/** poses desenhadas; o que faltar cai em 'parado' com animação procedural sobre o plano */
export type PoseSprite = 'parado' | 'andar' | 'ataque' | 'conjurar' | 'atingido' | 'aparar' | 'esquivar' | 'caido' | 'vitoria';
/** quantos quadros-chave cada pose deve ter (referência para geração e validação) */
export const QUADROS_POSE: Record<PoseSprite, number> = {
  parado: 2, andar: 4, ataque: 3, conjurar: 2, atingido: 1, aparar: 1, esquivar: 1, caido: 1, vitoria: 1,
};
/** parte separada que balança (estilo Live2D leve), desenhada por cima/atrás do corpo */
export interface CamadaSprite {
  parte: 'cabelo' | 'capa' | 'arma' | 'acessorio';
  arquivo: string;
  /** recorte [x, y, l, a] em px dentro de `arquivo` (atlas); ausente = imagem inteira */
  rect?: [number, number, number, number];
  /** ponto de fixação em px, nas coordenadas do quadro (0,0 = canto superior esquerdo) */
  ancora: [number, number];
  /** amplitude do balanço 0..1 (0 = presa) */
  balanco: number;
  atras?: boolean;
}
export interface QuadroSprite {
  arquivo: string;
  rect?: [number, number, number, number];
  /** pivô dos pés em px do quadro (centro entre os pés, no chão) */
  pe: [number, number];
  /** px do topo da cabeça até os pés: dá a escala (altura em metros / alturaPx) */
  alturaPx: number;
  /** px da mão da arma e do peito, para ancorar efeitos (opcional) */
  mao?: [number, number]; peito?: [number, number];
  camadas?: CamadaSprite[];
}
export interface PoseDirecao {
  quadros: QuadroSprite[];
  /** quadros por segundo aparentes (anime em dois = 12; pose segurada = 0) */
  fps: number;
  laco: boolean;
  /** índice do quadro de impacto (ataque/conjurar): a cena sincroniza o golpe nele */
  impacto?: number;
}
/** Arquivo JSON servido junto dos PNGs. Validação em `shared/sprites.ts` (validarManifesto). */
export interface ManifestoSprite {
  versao: 1;
  id: string;
  nome: string;
  /** altura do personagem em metros (1,7 = humano adulto) */
  altura: number;
  /** cor-tema (#hex) para rim light e efeitos */
  cor: string;
  retrato?: string;
  poses: Partial<Record<PoseSprite, Partial<Record<DirecaoSprite, PoseDirecao>>>>;
}
/** Pedido de geração de sprites por IA (ferramenta CLI e servidor usam o mesmo formato). */
export interface PedidoSprite {
  id: string;                     // id do personagem/inimigo (pasta de saída)
  nome: string;
  /** descrição visual em texto livre (roupa, cabelo, arma, silhueta) */
  descricao: string;
  /** URLs/caminhos das imagens de referência (frente obrigatória, o resto ajuda) */
  referencias: string[];
  cor: string;
  altura: number;
  poses?: PoseSprite[];           // ausente = todas
  direcoes?: DirecaoSprite[];     // ausente = todas
  provedor?: 'openai' | 'gemini' | 'comfyui' | 'falso';
  camadas?: boolean;              // tentar separar cabelo/capa/arma
}
export interface ProgressoSprite { id: string; feito: number; total: number; etapa: string; erro?: string; manifesto?: string }

export type CategoriaArma = 'corte' | 'impacto' | 'perfuracao' | 'distancia' | 'desarmado';

export interface Ficha {
  id: string;
  nome: string;
  dono?: string;            // login do jogador
  vinculos: Vinculo[];
  despertares: Vinculo[];
  /** elementos de outros Vínculos liberados pelo mestre (só para as linhas de infusão com `requerLiberacao`) */
  liberados?: Vinculo[];
  attrs: Record<Atributo, number>;
  xp: number;               // XP livre para gastar
  xpGasto: number;
  nos: string[];            // ids aprendidos
  arma: { nome: string; cat: CategoriaArma; poder: number };
  visual: VisualPersonagem;
  hp: number; aura: number; san: number;
}

// ---------- batalha ----------
export type Lado = 'herois' | 'inimigos';
export type Controle = 'jogador' | 'ia' | 'mestre';
export type Patente = 'lacaio' | 'comum' | 'elite' | 'chefe';
/** Resultado do QTE por golpe. Ataque: perfeito = bônus, bom = dano base, falha = enfraquecido. */
export type Qualidade = 'perfeito' | 'bom' | 'falha';
export type TipoDefesa = 'aparar' | 'esquivar' | 'nenhuma';

export interface CondAtiva { cond: Condicao; turnos: number; n?: number; origem?: string }

export interface Combatente {
  id: string;
  nome: string;
  lado: Lado;
  controle: Controle;
  dono?: string;
  patente?: Patente;
  attrs: Record<Atributo, number>;
  hp: number; hpMax: number;
  aura: number; auraMax: number;
  san: number; sanMax: number;
  limite: number;                 // 0..100
  /** só inimigos: barra de Quebra. Em 0 fica Quebrado. */
  quebra?: number; quebraMax?: number;
  quebrado: number;               // turnos restantes Quebrado (0 = não)
  escudo: number;
  fraquezas: Elemento[];
  resistencias: Elemento[];
  nos: string[];                  // ids de técnicas que conhece
  arma: { nome: string; cat: CategoriaArma; poder: number };
  conds: CondAtiva[];
  forma?: { no: string; turnos: number };
  selos: { poder: number; turnos: number; elemento: Elemento; origem: string }[];
  /** tempo até o próximo turno (menor age primeiro) */
  espera: number;
  vivo: boolean;
  /** inimigos: id da DefInimigo de origem (falas, traços) */
  def?: string;
  /** ids dos nós de Voto ativos nesta batalha */
  votos?: string[];
  /** estado interno do motor de regras (JSON puro; a cena e a UI não leem) */
  x?: Record<string, unknown>;
  visual: VisualPersonagem;
}

export interface DominioAtivo { no: string; dono: string; turnos: number }

export interface EstadoBatalha {
  id: string;
  rodada: number;
  combatentes: Combatente[];
  /** id de quem age agora (null = batalha acabou) */
  daVez: string | null;
  dominio?: DominioAtivo;
  fim?: 'vitoria' | 'derrota' | 'fuga';
  cenario: string;                // tema visual da arena (vem da zona)
  /** estado interno do motor de regras (JSON puro) */
  x?: Record<string, unknown>;
}

export type TipoComando = 'atacar' | 'tecnica' | 'defender' | 'passar' | 'fugir';
export interface Comando { ator: string; tipo: TipoComando; no?: string; alvos?: string[] }

/** O que o leque mostra para o ator da vez. */
export interface OpcaoComando {
  tipo: TipoComando;
  no?: string;
  nome: string;
  usavel: boolean;
  motivo?: string;                // por que não dá para usar
  custo?: { aura?: number; san?: number; hpPct?: number };
  alvo: AlvoNo;
  alvosValidos: string[];
}

/** Anúncio da ação ANTES de resolver: todos os clientes encenam; participantes respondem com timing. */
export interface Telegrafo {
  seq: number;
  comando: Comando;
  nome: string;                   // nome mostrado na faixa
  elemento: Elemento;
  anim: AnimSpec;
  /** golpes na ordem em que acontecem */
  /** i = ordem do golpe neste alvo (0..); simultaneo = cai no mesmo instante do golpe anterior (área);
   *  aparavel/esquivavel = false quando a defesa não vale (mental não se apara; certeiro/enraizado não se esquiva) */
  golpes: { alvo: string; i: number; simultaneo?: boolean; aparavel?: boolean; esquivavel?: boolean;
    /** defesa que o QTE vai pedir neste golpe (botão indicado): J aparar ou K esquivar */ defesa?: 'aparar' | 'esquivar' }[];
  /** grau da técnica (1–6; Atacar = 1): dita o tamanho do QTE. apice = cutscene/Limite (sequência longa) */
  grau: number;
  apice?: boolean;
  /** Choque possível: `alvo` pode responder com uma técnica de `opcoes` (RespostaTiming.choque) e os dois martelam.
   *  forcado = chefe: o alvo martela de qualquer jeito (sem opção, só reduz o dano). certo = o alvo é IA e já decidiu chocar. */
  choque?: { alvo: string; opcoes: string[]; forcado?: boolean; certo?: boolean };
  /** quem pode responder: o ator (timing de ataque) e os alvos controlados por jogador/mestre (defesa) */
  esperaDe: string[];
  prazoMs: number;
}
/** Resposta de timing de um participante. Ausente = tudo 'falha' / defesa 'nenhuma'. */
export interface RespostaTiming {
  seq: number;
  combatente: string;
  /** do ator: uma qualidade por golpe */
  ataque?: Qualidade[];
  /** do alvo: por golpe que o atinge, na ordem */
  defesa?: { tipo: TipoDefesa; q: Qualidade }[];
  /** martelar 0..1: do ator em técnica com `choque`, ou do alvo que chocou/resistiu */
  forca?: number;
  /** do alvo: id da técnica com que entra no Choque ('' = só resistir, no choque forçado) */
  choque?: string;
}

export type ResultadoRolagem = 'critico' | 'acerto' | 'falha' | 'desastre';

/** Eventos emitidos pelo motor ao resolver uma ação, na ordem em que a cena deve mostrá-los. */
export type EventoBatalha =
  | { t: 'inicio'; estado: EstadoBatalha }
  | { t: 'turno'; id: string; rodada: number }
  | { t: 'acao'; ator: string; tipo: TipoComando; no?: string; nome: string; alvos: string[] }
  | { t: 'rolagem'; ator: string; alvo: string; d100: number; chance: number; res: ResultadoRolagem; golpe: number }
  | { t: 'dano'; ator: string; alvo: string; v: number; elemento: Elemento; golpe: number; critico?: boolean; fraqueza?: boolean;
      resistido?: boolean; emEscudo?: number; timing?: Qualidade; defesa?: { tipo: TipoDefesa; q: Qualidade }; mental?: boolean }
  | { t: 'errou'; ator: string; alvo: string; golpe: number; defesa?: { tipo: TipoDefesa; q: Qualidade } }
  | { t: 'cura'; ator: string; alvo: string; v: number; rec: 'hp' | 'aura' | 'san' }
  | { t: 'recurso'; id: string; rec: Recurso; delta: number }
  | { t: 'cond'; alvo: string; cond: Condicao; turnos: number; aplicada: boolean }   // aplicada=false: resistiu
  | { t: 'condFim'; alvo: string; cond: Condicao }
  | { t: 'tique'; alvo: string; cond: Condicao; v: number }                           // dano/cura por turno
  | { t: 'selo'; alvo: string; detonou: boolean; v?: number }
  | { t: 'quebraDano'; alvo: string; v: number; resta: number }
  | { t: 'quebrou'; alvo: string }
  | { t: 'recuperou'; alvo: string }
  | { t: 'contraAtaque'; ator: string; alvo: string; v: number }
  | { t: 'forma'; id: string; no: string; ativa: boolean }
  | { t: 'dominio'; dono: string; no: string; ativo: boolean }
  | { t: 'limitePronto'; id: string }
  | { t: 'aflicao'; id: string }
  | { t: 'queda'; id: string }
  | { t: 'reviveu'; id: string; hp: number }
  | { t: 'choque'; ator: string; alvo: string; noAtor: string; noAlvo?: string; forcaAtor: number; forcaAlvo: number; vencedor: string }
  | { t: 'voto'; id: string; no: string }
  | { t: 'fala'; id: string; texto: string }                                          // fala de inimigo (entrada, ápice, queda)
  | { t: 'entrou'; id: string }                                                       // combatente novo em campo (invocação)
  | { t: 'saiu'; id: string }
  | { t: 'fila'; ordem: string[] }
  | { t: 'fim'; resultado: 'vitoria' | 'derrota' | 'fuga'; xp: number };

export type Rng = () => number; // [0,1)

export interface DefInimigo {
  id: string; nome: string; patente: Patente; elemento: Elemento;
  attrs: Record<Atributo, number>; hpMax: number; auraMax: number; quebraMax: number;
  fraquezas: Elemento[]; resistencias: Elemento[];
  nos: string[];                  // ids do grafo OU de técnicas próprias do bestiário
  arma: { nome: string; cat: CategoriaArma; poder: number };
  visual: VisualPersonagem; xp: number;
  /** 1 frase de bestiário, tom trágico e solene */
  desc?: string;
  falas?: { entrada?: string; apice?: string; queda?: string };
}

export interface ConfigBatalha { id: string; herois: Ficha[]; inimigos: DefInimigo[]; cenario: string; vantagem?: Lado }

/** API do motor de regras (regras/index.ts exporta `motor: MotorRegras`). Puro e determinístico dado o Rng. */
export interface MotorRegras {
  criarBatalha(cfg: ConfigBatalha, rng: Rng): { estado: EstadoBatalha; eventos: EventoBatalha[] };
  previsaoFila(e: EstadoBatalha, n: number): string[];
  opcoes(e: EstadoBatalha, ator: string): OpcaoComando[];
  /** valida o comando e descreve a ação a encenar (não altera o estado). Lança Error se inválido. */
  telegrafar(e: EstadoBatalha, cmd: Comando): Omit<Telegrafo, 'seq' | 'prazoMs'>;
  /** resolve a ação com as respostas de timing, ALTERA o estado, avança a fila e devolve os eventos. */
  resolver(e: EstadoBatalha, cmd: Comando, respostas: RespostaTiming[], rng: Rng): EventoBatalha[];
  decidirIA(e: EstadoBatalha, ator: string, rng: Rng): Comando;
  /** técnica por id: nó do grafo ou técnica própria do bestiário */
  tecnica(id: string): NoGrafo | undefined;
  inimigo(id: string): DefInimigo | undefined;
  inimigos(): DefInimigo[];
  /** inimigos e técnicas próprias da campanha (criador do mestre): somam-se ao bestiário fixo; mesmo id substitui */
  registrarInimigos?(defs: DefInimigo[], tecnicas?: NoGrafo[]): void;
  /** valores máximos derivados da ficha (para HUD fora de combate) */
  derivar(f: Ficha): { hpMax: number; auraMax: number; sanMax: number };
  /** pode aprender? devolve motivo se não */
  podeAprender(f: Ficha, no: string, grupo: Ficha[]): { ok: boolean; motivo?: string; custo: number };
}

// ---------- mundo ----------
export type TemaZona = 'vila' | 'floresta' | 'masmorra' | 'caverna' | 'santuario' | 'ruinas';
export interface ObjetoZona {
  id: string;
  tipo: 'arvore' | 'pedra' | 'casa' | 'tocha' | 'bau' | 'placa' | 'npc' | 'portal' | 'pilar' | 'cristal' | 'cerca' | 'fogueira' | 'estatua';
  x: number; z: number; rot?: number; escala?: number;
  /** interação */
  texto?: string;             // placa/npc
  nome?: string;              // npc: nome mostrado no diálogo
  visual?: VisualPersonagem;  // npc: aparência
  destino?: { zona: string; x: number; z: number }; // portal
  solido?: boolean;
}
export interface InimigoMundo { id: string; def: string; x: number; z: number; patrulha?: { x: number; z: number }[]; grupo?: string[]; derrotado?: boolean }
export interface ZonaDef {
  id: string; nome: string; tema: TemaZona;
  /** grade: cada string é uma linha (eixo z), cada caractere uma célula de 1 m (eixo x).
   *  '.' chão  ',' grama alta  '#' parede/rocha  '~' água  '=' ponte/caminho  '^' degrau alto (+1 m)  ' ' vazio */
  grade: string[];
  entrada: { x: number; z: number };
  objetos: ObjetoZona[];
  inimigos: InimigoMundo[];
  hora?: 'dia' | 'tarde' | 'noite';
  semente?: number;
}
export interface PosJogador { id: string; x: number; z: number; dir: number; andando: boolean }

// ---------- mestre ----------
export type Clima = 'limpo' | 'chuva' | 'tempestade' | 'neblina' | 'neve' | 'cinzas';
/** direção de cena do mestre: o servidor guarda o último valor de cada campo e transmite a todos */
export interface DirecaoCena {
  hora?: 'dia' | 'tarde' | 'noite';
  clima?: Clima;
  /** nome de trilha ('mundo/vila', 'batalha/chefe'...) ou null = silêncio; ausente = automática */
  musica?: string | null;
  /** narração em faixa de texto (some sozinha); vazio limpa */
  narracao?: string;
  /** fala de NPC/inimigo em balão */
  fala?: { quem: string; texto: string };
}
/** O que cada jogador está vendo/fazendo, enviado ao servidor (~4 Hz, só quando muda) e repassado só ao mestre. */
export interface VistaJogador {
  ficha?: string;
  tela: 'mundo' | 'batalha' | 'grafo' | 'dialogo' | 'resultado' | 'menu';
  camera?: { pos: [number, number, number]; alvo: [number, number, number]; fov: number };
  /** item em foco no leque/submenu (tipo ou id do nó) e alvos destacados */
  foco?: string; alvos?: string[];
  /** QTE aberto: modo, passo atual e qualidades já obtidas */
  qte?: { modo: string; passo: number; total: number; resultados: Qualidade[] };
}
