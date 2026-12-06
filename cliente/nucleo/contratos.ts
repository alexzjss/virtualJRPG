// Contratos entre os módulos do cliente. Só o líder do projeto altera este arquivo.
import type * as THREE from 'three';
import type { EstadoBatalha, EstiloRig, EventoBatalha, Ficha, Grafo, OpcaoComando, Comando, RespostaTiming, Telegrafo, VisualPersonagem, ZonaDef, PosJogador, InimigoMundo, MotorRegras } from '../../shared/tipos';
import type { MsgCliente, MsgServidor, Sessao } from '../../shared/protocolo';

// ---------- personagens (cliente/personagens) ----------
export type AnimNome = 'parado' | 'andar' | 'correr' | 'guarda' | 'ataque' | 'conjurar' | 'investida' | 'atingido'
  | 'aparar' | 'esquivar' | 'caido' | 'vitoria' | 'erguer';
export type Ancora = 'pe' | 'peito' | 'cabeca' | 'mao' | 'arma';
export interface Rig {
  /** adicione à cena; origem nos pés, +Y para cima, frente em +Z, 1 unidade = 1 metro */
  raiz: THREE.Object3D;
  altura: number;
  estilo: EstiloRig;
  /** troca a animação. Em laço: parado/andar/correr/guarda/caido. As demais tocam uma vez e a Promise resolve ao fim. */
  tocar(anim: AnimNome, opts?: { velocidade?: number; variante?: number }): Promise<void>;
  /** gira o corpo para o ponto (só yaw) */
  olharPara(x: number, z: number): void;
  /** posição no mundo de um ponto do corpo (para prender efeitos e câmera) */
  ancora(a: Ancora, alvo?: THREE.Vector3): THREE.Vector3;
  /** piscar de dano, brilho de aura etc. cor #hex (null limpa), força 0..1 */
  tingir(cor: string | null, forca?: number): void;
  atualizar(dt: number, camera: THREE.Camera): void;
  descartar(): void;
}
/** cliente/personagens/index.ts exporta: criarRig(visual, estilo): Promise<Rig> (nunca rejeita: cai para o estilo mais simples) */
export type CriarRig = (visual: VisualPersonagem, estilo: EstiloRig) => Promise<Rig>;

// ---------- entrada (cliente/nucleo/entrada.ts) ----------
export type Acao = 'confirmar' | 'cancelar' | 'aparar' | 'esquivar' | 'interagir' | 'menu' | 'grafo' | 'estilo'
  | 'cima' | 'baixo' | 'esquerda' | 'direita' | 'correr';
export interface Entrada {
  /** eixo de movimento normalizado (WASD/setas): x direita, y frente */
  eixo(): { x: number; y: number };
  pressionada(a: Acao): boolean;
  /** dispara no instante da tecla (performance.now()); devolve função para cancelar a inscrição */
  aoPressionar(a: Acao, f: (tempoMs: number) => void): () => void;
  mouse: { x: number; y: number; dx: number; dy: number; botao: boolean; roda: number };
}
// Teclas: WASD/setas mover · Shift correr · E interagir · Espaço/Enter/clique = confirmar (e timing de ataque) · Esc cancelar/menu
//         F aparar · Espaço esquivar (no turno inimigo) · G grafo · V troca o estilo dos personagens

// ---------- rede (cliente/nucleo/rede.ts) ----------
export interface Rede {
  enviar(m: MsgCliente): void;
  em<T extends MsgServidor['t']>(t: T, f: (m: Extract<MsgServidor, { t: T }>) => void): () => void;
  sessao(): Sessao | null;
  login: string; papel: 'jogador' | 'mestre'; fichaId?: string;
}

// ---------- UI em DOM (cliente/ui) ----------
export interface UI {
  /** HUD de exploração: nome da zona, grupo, dica de interação */
  mundo(d: { zona: string; grupo: Ficha[]; dica?: string } | null): void;
  dialogo(texto: string | null, quem?: string): Promise<void>;
  /** HUD de batalha: barras, fila CTB, Quebra; chame a cada mudança de estado */
  batalha(d: { estado: EstadoBatalha; fila: string[]; meuId?: string } | null): void;
  /** leque de tinta: abre os comandos do ator; resolve com o comando escolhido SEM alvos (ou null se cancelado/fechado) */
  leque(d: { ator: string; opcoes: OpcaoComando[]; estado: EstadoBatalha; ancoraTela: () => { x: number; y: number } }): Promise<OpcaoComando | null>;
  fecharLeque(): void;
  /** d100 visível: anima o dado e para no valor */
  dado(d: { d100: number; chance: number; res: 'critico' | 'acerto' | 'falha' | 'desastre'; quem: string }): Promise<void>;
  /** número flutuante/carimbo em coordenada de tela */
  numero(d: { x: number; y: number; texto: string; tipo: 'dano' | 'critico' | 'fraqueza' | 'cura' | 'errou' | 'aparado' | 'esquivou' | 'quebra' | 'timing' }): void;
  /** faixa com o nome da técnica */
  faixa(nome: string, elemento: string): void;
  /** anel de timing: aro fechando sobre o ponto; `ancora` (se vier) é relida a cada quadro e vence x/y; null esconde */
  anelTiming(d: { x: number; y: number; ancora?: () => { x: number; y: number }; duracaoMs: number; tipo: 'ataque' | 'defesa' } | null): void;
  /** mandala do grafo de habilidades; null fecha */
  grafo(d: { grafo: Grafo; ficha: Ficha; grupo: Ficha[]; aoAprender: (no: string) => void; aoFechar: () => void } | null): void;
  /** painel do mestre; null fecha */
  mestre(d: { sessao: Sessao; inimigos: { id: string; nome: string }[]; enviar: (m: MsgCliente) => void } | null): void;
  aviso(texto: string): void;
  resultado(d: { vitoria: boolean; xp: number } | null): Promise<void>;
}

// ---------- cenas 3D ----------
export interface Contexto {
  renderer: THREE.WebGLRenderer;
  ui: UI;
  entrada: Entrada;
  rede: Rede | null;           // null nas demos offline
  motor: MotorRegras;
  grafo: Grafo;
  criarRig: CriarRig;
  estilo(): EstiloRig;         // estilo atual dos personagens (tecla V alterna)
  som(nome: string, opts?: { volume?: number; laco?: boolean }): void; // 'fx/hit', 'amb/floresta' (arquivos de /audio, sem extensão)
}
export interface Cena {
  cena: THREE.Scene;
  camera: THREE.Camera;
  atualizar(dt: number): void;
  redimensionar(l: number, a: number): void;
  /** o estilo dos rigs mudou: recrie os personagens */
  trocarEstilo?(): void;
  descartar(): void;
}
export interface DadosMundo { zona: ZonaDef; fichas: Ficha[]; meuId?: string; posicoes: PosJogador[]; inimigos: InimigoMundo[] }
/** cliente/mundo/index.ts exporta criarCenaMundo(ctx: Contexto, d: DadosMundo): Promise<CenaMundo> */
export interface CenaMundo extends Cena {
  /** posições remotas e dos inimigos chegando do servidor */
  sincronizar(pos: PosJogador[], inimigos: { id: string; x: number; z: number }[]): void;
  /** eventos locais: a cena avisa o app, que fala com o servidor */
  aoMover?: (p: PosJogador) => void;
  aoEncontro?: (inimigo: string, vantagem: boolean) => void;
  aoInteragir?: (objeto: string) => void;
  pausar(p: boolean): void;
}

/** cliente/batalha/index.ts exporta criarCenaBatalha(ctx: Contexto, estado: EstadoBatalha): Promise<CenaBatalha> */
export interface CenaBatalha extends Cena {
  /** entrada da batalha (transição, formação, câmera de abertura) */
  abrir(eventos: EventoBatalha[]): Promise<void>;
  /** câmera de comando atrás do ombro do ator; devolve função com a âncora de tela para o leque */
  focarAtor(id: string): () => { x: number; y: number };
  /** destaca os alvos válidos e deixa escolher (A/D ou clique); resolve com os ids ou null se cancelou */
  escolherAlvos(validos: string[], todos: boolean): Promise<string[] | null>;
  /** encena o anúncio (cut-in, câmera, golpes) e colhe o timing local: `meus` = combatentes que este cliente controla */
  encenar(tel: Telegrafo, meus: string[]): Promise<RespostaTiming[]>;
  /** mostra o resultado resolvido (dado, números, quedas, quebra) e aplica o novo estado */
  resultado(eventos: EventoBatalha[], estado: EstadoBatalha): Promise<void>;
  fechar(vitoria: boolean): Promise<void>;
}
