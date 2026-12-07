// Contratos entre os módulos do cliente. Só o líder do projeto altera este arquivo.
import type * as THREE from 'three';
import type { Qualidade, EstadoBatalha, EstiloRig, EventoBatalha, Ficha, Grafo, OpcaoComando, Comando, RespostaTiming, Telegrafo, VisualPersonagem, ZonaDef, PosJogador, InimigoMundo, MotorRegras, VistaJogador, DirecaoCena } from '../../shared/tipos';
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
  /** congela a pose atual por `ms` (impacto) */
  hitstop?(ms: number): void;
  descartar(): void;
}
/** cliente/personagens/index.ts exporta: criarRig(visual, estilo): Promise<Rig> (nunca rejeita: cai para o estilo mais simples) */
export type CriarRig = (visual: VisualPersonagem, estilo: EstiloRig) => Promise<Rig>;

// ---------- entrada (cliente/nucleo/entrada.ts) ----------
export type Acao = 'confirmar' | 'cancelar' | 'aparar' | 'esquivar' | 'especial' | 'interagir' | 'menu' | 'grafo' | 'estilo'
  | 'cima' | 'baixo' | 'esquerda' | 'direita' | 'correr';
export interface Entrada {
  /** eixo de movimento normalizado (WASD/setas): x direita, y frente */
  eixo(): { x: number; y: number };
  pressionada(a: Acao): boolean;
  /** dispara no instante da tecla (performance.now()); devolve função para cancelar a inscrição */
  aoPressionar(a: Acao, f: (tempoMs: number) => void): () => void;
  mouse: { x: number; y: number; dx: number; dy: number; botao: boolean; roda: number };
  /** tela cheia da UI (menu, mandala) toma a entrada: enquanto `dono` != null, eixo() é zero, pressionada() é falso,
   *  aoPressionar não dispara e a roda do mouse não acumula. A própria tela lê o teclado pela pilha da UI. null devolve. */
  capturar(dono: string | null): void;
  /** quem capturou a entrada agora (null = livre) */
  capturada(): string | null;
}
// Teclas: WASD/setas mover · Shift correr · E interagir · Espaço/Enter/clique = confirmar · Esc cancelar/menu
//         J aparar · K esquivar · L especial (ações 'aparar'/'esquivar'/'especial') · G grafo · V troca o estilo dos personagens
// QTE estilo Naruto Storm: W A S D + J K L, mostrados como ícones grandes; a UI captura as teclas enquanto um QTE está aberto.
export type TeclaQTE = 'w' | 'a' | 's' | 'd' | 'j' | 'k' | 'l';
/** um botão do QTE: `emMs` = instante-alvo, contado a partir da chamada de `ui.qte` */
export interface PassoQTE {
  tecla: TeclaQTE; emMs: number;
  /** toque (padrão) · segurar: aperta no aviso, solta na faixa dourada em `emMs` (segurarMs = duração da carga)
   *  simultaneo: `tecla` + `tecla2` juntas (±60 ms entre elas) · tracar: arrasta o mouse por `traco` até `emMs`
   *  ritmo: toque marcado no compasso de taiko (mesma janela, visual e som de tambor) */
  tipo?: 'toque' | 'segurar' | 'simultaneo' | 'tracar' | 'ritmo';
  segurarMs?: number;
  tecla2?: TeclaQTE;
  /** traçar: pontos em fração da tela (0..1), e o kanji/forma que o traço desenha */
  traco?: { x: number; y: number }[]; kanji?: string;
}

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
  /** há caixa de diálogo esperando o jogador? (menu e mandala não abrem por cima; um diálogo novo fecha os dois) */
  dialogoAberto(): boolean;
  /** HUD de batalha: barras, fila CTB, Quebra; chame a cada mudança de estado */
  batalha(d: { estado: EstadoBatalha; fila: string[]; meuId?: string } | null): void;
  /** menu de comando em ARCO (estilo Clair Obscur) ao lado do ator, com atalhos por tecla (o nome `leque` ficou). Resolve com o comando escolhido SEM alvos (ou null se cancelado/fechado) */
  leque(d: { ator: string; opcoes: OpcaoComando[]; estado: EstadoBatalha; ancoraTela: () => { x: number; y: number } }): Promise<OpcaoComando | null>;
  fecharLeque(): void;
  /** d100 visível: anima o dado e para no valor */
  dado(d: { d100: number; chance: number; res: 'critico' | 'acerto' | 'falha' | 'desastre'; quem: string }): Promise<void>;
  /** número flutuante/carimbo em coordenada de tela */
  numero(d: { x: number; y: number; texto: string; tipo: 'dano' | 'critico' | 'fraqueza' | 'cura' | 'errou' | 'aparado' | 'esquivou' | 'quebra' | 'timing' }): void;
  /** faixa com o nome da técnica */
  faixa(nome: string, elemento: string): void;
  /** QTE (substitui o anel de timing). Cada passo mostra o ícone da tecla fechando sobre o alvo; tecla errada = 'falha' no passo.
   *  Janelas padrão: perfeito ±70 ms, bom ±160 ms. modo 'apice' mostra a sequência inteira e o medidor de estrelas.
   *  Resolve depois da janela do último passo, com uma qualidade por passo. `ancora` é relida a cada quadro. */
  qte(d: { modo: 'ataque' | 'defesa' | 'apice'; passos: PassoQTE[]; ancora?: () => { x: number; y: number }; perfeitoMs?: number; bomMs?: number;
    /** espectador: mostra os mesmos ícones sem ler teclas (resolve tudo 'falha'; o resultado real chega pelos eventos) */ assistir?: boolean }): Promise<Qualidade[]>;
  /** martelar uma tecla (Choque): barra de disputa contra `rival` (0..1, força do outro lado, se já conhecida). Resolve com a força 0..1. */
  martelar(d: { tecla: TeclaQTE; duracaoMs: number; rival?: number; rotulo?: string;
    /** nomes nas pontas da barra de disputa */ lados?: { eu: string; rival: string };
    /** URLs dos retratos nas pontas da barra */ retratos?: { eu?: string; rival?: string }; assistir?: boolean }): Promise<number>;
  /** fecha qte/martelar abertos (resolvem com falha / 0) */
  cancelarQTE(): void;
  /** fala curta de um combatente em cena (inimigos e chefes), some sozinha */
  fala(quem: string, texto: string): void;
  /** menu do jogador (Esc, fora de combate): Status, Técnicas, Mandala (resumo), Grupo + Config; null fecha.
   *  `aoMandala` pede a mandala cheia (o menu já fechou); `aoFechar` avisa que o jogador fechou pelo próprio menu. */
  menu(d: { ficha: Ficha; grupo: Ficha[]; grafo: Grafo; motor: MotorRegras; aoMandala: () => void; aoFechar: () => void } | null): void;
  /** o menu está aberto? */
  menuAberto(): boolean;
  /** mandala do grafo de habilidades; null fecha */
  grafo(d: { grafo: Grafo; ficha: Ficha; grupo: Ficha[]; aoAprender: (no: string) => void; aoFechar: () => void } | null): void;
  /** painel do mestre; null fecha. `vistas` = última VistaJogador por login; `assistir` troca a câmera do mestre para a de um jogador (null = livre) */
  mestre(d: { sessao: Sessao; inimigos: { id: string; nome: string }[]; enviar: (m: MsgCliente) => void;
    vistas?: Record<string, VistaJogador>; assistir?: (login: string | null) => void } | null): void;
  /** narração do mestre em faixa (DirecaoCena.narracao); vazio limpa */
  narrar?(texto: string): void;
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
/** efeito sonoro por nome ('fx/corte', 'fx/qte-perfeito'...): arquivo de /audio; sem arquivo = silêncio (cliente/nucleo/som.ts) */
  som(nome: string, opts?: { volume?: number; laco?: boolean }): void;
  /** trilha/ambiência em laço com transição suave; null silencia. Ex.: 'mundo/vila', 'batalha/comum', 'batalha/chefe' */
  musica(nome: string | null): void;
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
  /** segura só o herói local (sem andar, correr, interagir, golpear, zoom); inimigos, rede e contato seguem rodando */
  travarJogador?(sim: boolean): void;
  /** direção de cena do mestre (hora, clima) */
  aplicarCena?(c: DirecaoCena): void;
  /** câmera de espectador do mestre: segue a câmera enviada na vista de um jogador (null = volta à própria) */
  seguirCamera?(cam: VistaJogador['camera'] | null): void;
  /** câmera atual, para enviar na VistaJogador */
  cameraAtual?(): VistaJogador['camera'];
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
  /** predição: o jogador local confirmou o comando; começa já a antecipação (câmera, faixa/título, pose de carga) com o
   *  telegrafo calculado localmente pelo motor. O `encenar` seguinte, se tiver o mesmo comando, continua daqui sem repetir. */
  antecipar?(tel: Omit<Telegrafo, 'seq' | 'prazoMs'>): void;
  /** o servidor recusou o comando antecipado: recua para a formação sem travar */
  cancelarAntecipacao?(): void;
  /** mostra o resultado resolvido (dado, números, quedas, quebra) e aplica o novo estado */
  resultado(eventos: EventoBatalha[], estado: EstadoBatalha): Promise<void>;
  fechar(vitoria: boolean): Promise<void>;
}
