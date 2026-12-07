// Protocolo WebSocket (JSON). Só o líder do projeto altera este arquivo.
import type { Comando, EstadoBatalha, EventoBatalha, Ficha, InimigoMundo, PosJogador, RespostaTiming, Telegrafo, ZonaDef } from './tipos';

export type Papel = 'jogador' | 'mestre';

export interface Sessao {
  zona: ZonaDef;
  fichas: Ficha[];
  jogadores: { login: string; papel: Papel; ficha?: string; online: boolean }[];
  posicoes: PosJogador[];          // id = id da ficha
  inimigos: InimigoMundo[];        // estado vivo dos inimigos da zona
  batalha: EstadoBatalha | null;
  fila: string[];                  // previsão da fila da batalha
}

// cliente → servidor
export type MsgCliente =
  | { t: 'entrar'; login: string; chaveMestre?: string; ficha?: string }
  | { t: 'mover'; x: number; z: number; dir: number; andando: boolean }
  | { t: 'interagir'; objeto: string }
  | { t: 'encontro'; inimigo: string; vantagem?: boolean }     // encostou (ou golpeou primeiro) num inimigo do mapa
  | { t: 'comando'; comando: Comando }
  | { t: 'timing'; resposta: RespostaTiming }
  | { t: 'aprender'; ficha: string; no: string }
  // só mestre
  | { t: 'mestre.batalha'; inimigos: string[] }                // força um encontro com estes ids do bestiário
  | { t: 'mestre.encerrar' }
  | { t: 'mestre.assumir'; combatente: string; assumir: boolean } // toma/solta o controle de um inimigo
  | { t: 'mestre.zona'; zona: string }                          // id fixo ou 'gerar:masmorra:<semente>'
  | { t: 'mestre.xp'; ficha: string; v: number }
  | { t: 'mestre.despertar'; ficha: string; vinculo: string }
  | { t: 'mestre.liberar'; ficha: string; elemento: string; liberar: boolean } // libera/tranca as linhas de infusão de um Vínculo alheio
  | { t: 'mestre.descansar' };                                    // descanso completo do grupo (HP/Aura/Sanidade no máximo)

// servidor → cliente
export type MsgServidor =
  | { t: 'bemVindo'; login: string; papel: Papel; ficha?: string; sessao: Sessao }
  | { t: 'sessao'; sessao: Sessao }                             // snapshot completo (mudança de zona, fichas, entrada/saída)
  | { t: 'pos'; posicoes: PosJogador[]; inimigos: { id: string; x: number; z: number }[] } // ~10 Hz
  | { t: 'batalha'; estado: EstadoBatalha | null; fila: string[]; eventos?: EventoBatalha[] }
  | { t: 'telegrafo'; tel: Telegrafo }
  | { t: 'eventos'; seq: number; eventos: EventoBatalha[]; estado: EstadoBatalha; fila: string[] }
  | { t: 'fichas'; fichas: Ficha[] }
  | { t: 'dialogo'; objeto: string; texto: string }
  | { t: 'erro'; msg: string };

export const PORTA_PADRAO = 3000;
export const CAMINHO_WS = '/ws';
