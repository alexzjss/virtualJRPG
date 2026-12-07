// Protocolo WebSocket (JSON). Só o líder do projeto altera este arquivo.
import type { Combatente, Comando, DefInimigo, DirecaoCena, EstadoBatalha, EventoBatalha, Ficha, InimigoMundo, NoGrafo, PedidoSprite, PosJogador, ProgressoSprite, RespostaTiming, Telegrafo, VistaJogador, ZonaDef } from './tipos';

export type Papel = 'jogador' | 'mestre';

export interface Sessao {
  zona: ZonaDef;
  fichas: Ficha[];
  jogadores: { login: string; papel: Papel; ficha?: string; online: boolean }[];
  posicoes: PosJogador[];          // id = id da ficha
  inimigos: InimigoMundo[];        // estado vivo dos inimigos da zona
  batalha: EstadoBatalha | null;
  fila: string[];                  // previsão da fila da batalha
  /** última direção de cena do mestre (clima, hora, música, narração) */
  cena?: DirecaoCena;
  /** fichas de jogador sob controle do mestre agora (o dono vê "o mestre conduz") */
  controladas?: string[];
  /** só na sessão enviada ao mestre: bestiário completo (fixo + campanha) e técnicas próprias da campanha */
  bestiario?: DefInimigo[];
  tecnicasCampanha?: NoGrafo[];
}

/** Campos que o mestre pode editar ao vivo. */
export type EdicaoFicha = Partial<Pick<Ficha, 'nome' | 'hp' | 'aura' | 'san' | 'xp' | 'attrs' | 'nos' | 'arma' | 'visual' | 'vinculos'>>;
export type EdicaoCombatente = Partial<Pick<Combatente, 'hp' | 'aura' | 'san' | 'limite' | 'quebra' | 'escudo' | 'conds' | 'espera' | 'vivo'>>;

// cliente → servidor
export type MsgCliente =
  | { t: 'entrar'; login: string; chaveMestre?: string; ficha?: string }
  | { t: 'mover'; x: number; z: number; dir: number; andando: boolean }
  | { t: 'interagir'; objeto: string }
  | { t: 'encontro'; inimigo: string; vantagem?: boolean }     // encostou (ou golpeou primeiro) num inimigo do mapa
  /** eco: id gerado pelo cliente que já começou a encenar a ação (predição); volta no telegrafo correspondente */
  | { t: 'comando'; comando: Comando; eco?: string }
  | { t: 'timing'; resposta: RespostaTiming }
  | { t: 'aprender'; ficha: string; no: string }
  | { t: 'vista'; vista: VistaJogador }                         // o que o jogador vê; repassado só ao mestre
  | { t: 'ping'; c: number }                                    // medição de latência (c = performance.now() do cliente)
  // só mestre
  | { t: 'mestre.batalha'; inimigos: string[] }                // força um encontro com estes ids do bestiário
  | { t: 'mestre.encerrar' }
  | { t: 'mestre.assumir'; combatente: string; assumir: boolean } // toma/solta o controle de um inimigo
  | { t: 'mestre.zona'; zona: string }                          // id fixo ou 'gerar:masmorra:<semente>'
  | { t: 'mestre.xp'; ficha: string; v: number }
  | { t: 'mestre.despertar'; ficha: string; vinculo: string }
  | { t: 'mestre.liberar'; ficha: string; elemento: string; liberar: boolean } // libera/tranca as linhas de infusão de um Vínculo alheio
  | { t: 'mestre.descansar' }                                     // descanso completo do grupo (HP/Aura/Sanidade no máximo)
  // mestre: controlar personagens de jogador
  | { t: 'mestre.controlar'; ficha: string; controlar: boolean }   // toma/devolve a ficha (mundo e batalha); o dono fica só assistindo
  | { t: 'mestre.mover'; ficha: string; x: number; z: number; dir: number; andando: boolean } // move uma ficha controlada (ou teleporta)
  // mestre: estado ao vivo
  | { t: 'mestre.ficha'; ficha: string; campos: EdicaoFicha }
  | { t: 'mestre.combatente'; combatente: string; campos: EdicaoCombatente }
  | { t: 'mestre.dado'; d100: number | null }                     // força o próximo d100 (null cancela)
  | { t: 'mestre.fila'; ordem: string[] }                         // reordena a fila CTB
  // mestre: direção de cena
  | { t: 'mestre.cena'; cena: DirecaoCena }
  | { t: 'mestre.invocar'; inimigos: string[] }                   // põe inimigos do bestiário na batalha em curso
  | { t: 'mestre.inimigoMundo'; inimigo: InimigoMundo | { id: string; remover: true } } // põe/move/remove inimigo no mapa
  // mestre: criador de inimigos/chefes (bestiário da campanha)
  | { t: 'mestre.inimigo.salvar'; def: DefInimigo; tecnicas?: NoGrafo[] }
  | { t: 'mestre.inimigo.apagar'; id: string }
  | { t: 'mestre.sprite.gerar'; pedido: PedidoSprite };

// servidor → cliente
export type MsgServidor =
  | { t: 'bemVindo'; login: string; papel: Papel; ficha?: string; sessao: Sessao }
  | { t: 'sessao'; sessao: Sessao }                             // snapshot completo (mudança de zona, fichas, entrada/saída)
  | { t: 'pos'; posicoes: PosJogador[]; inimigos: { id: string; x: number; z: number }[] } // ~10 Hz
  | { t: 'batalha'; estado: EstadoBatalha | null; fila: string[]; eventos?: EventoBatalha[] }
  | { t: 'telegrafo'; tel: Telegrafo; eco?: string }            // eco do comando que o gerou (predição do cliente)
  | { t: 'eventos'; seq: number; eventos: EventoBatalha[]; estado: EstadoBatalha; fila: string[] }
  | { t: 'fichas'; fichas: Ficha[] }
  | { t: 'dialogo'; objeto: string; texto: string }
  | { t: 'cena'; cena: DirecaoCena }
  | { t: 'vista'; login: string; vista: VistaJogador }            // só para o mestre
  | { t: 'bestiario'; defs: DefInimigo[]; tecnicas: NoGrafo[] }   // só para o mestre, após salvar/apagar
  | { t: 'sprite.progresso'; progresso: ProgressoSprite }         // só para o mestre
  | { t: 'pong'; c: number; s: number }                           // s = Date.now() do servidor
  | { t: 'erro'; msg: string; eco?: string };                   // eco: o comando antecipado que foi recusado

/** HTTP do mestre (cabeçalho `x-chave-mestre`): POST /mestre/upload?nome=<arquivo> (corpo = PNG cru) → { url }.
 *  Arquivos da campanha (uploads e sprites gerados) são servidos em /dados/... a partir de VJ_DADOS. */
export const CAMINHO_UPLOAD = '/mestre/upload';
export const CAMINHO_DADOS = '/dados';

export const PORTA_PADRAO = 3000;
export const CAMINHO_WS = '/ws';
