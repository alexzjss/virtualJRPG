// Processo filho da geração de sprites (servidor/sprites.ts): o pós-processo é CPU pesado e síncrono; rodando aqui,
// o laço de eventos da mesa (batalha, timing, ws) não trava. Recebe um pedido por IPC e devolve progresso, log e fim.
import { escolherProvedor, gerarSprites, resolvedorPadrao } from './pipeline';
import type { PedidoSprite, ProgressoSprite } from '../../shared/tipos';

export interface TarefaSprites { pedido: PedidoSprite; saida: string; urlBase: string; raiz: string; dirDados: string }
export type MsgProcesso =
  | { t: 'progresso'; p: ProgressoSprite }
  | { t: 'log'; texto: string }
  | { t: 'fim'; url: string }
  | { t: 'erro'; msg: string };

const enviar = (m: MsgProcesso) => process.send?.(m);
process.once('message', (tarefa: TarefaSprites) => {
  void gerarSprites(tarefa.pedido, {
    saida: tarefa.saida, urlBase: tarefa.urlBase, provedor: escolherProvedor(tarefa.pedido.provedor),
    resolverRef: resolvedorPadrao(tarefa.raiz, tarefa.dirDados),
    aoProgresso: (p) => enviar({ t: 'progresso', p }), log: (texto) => enviar({ t: 'log', texto }),
  })
    .then((r) => enviar({ t: 'fim', url: r.urlManifesto }))
    .catch((e: Error) => enviar({ t: 'erro', msg: e.message }))
    .finally(() => setTimeout(() => process.exit(0), 50));
});
