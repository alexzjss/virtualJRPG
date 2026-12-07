// Geração de sprites pedida pelo mestre ('mestre.sprite.gerar'): roda o pipeline de ferramentas/sprites em segundo plano,
// salva em <dados>/sprites/<id>/ (servido em /dados/sprites/<id>/) e manda 'sprite.progresso' só aos mestres.
// Chaves das APIs só no ambiente do servidor; o cliente escolhe no máximo o provedor.
import { fork } from 'node:child_process';
import { join } from 'node:path';
import { validarPedidoSprite } from '../shared/bestiario';
import { CAMINHO_DADOS } from '../shared/protocolo';
import type { PedidoSprite, ProgressoSprite } from '../shared/tipos';
import { escolherProvedor, gerarSprites, resolvedorPadrao, type Provedor, type ResultadoGeracao } from '../ferramentas/sprites/pipeline';
import type { MsgProcesso, TarefaSprites } from '../ferramentas/sprites/processo';
import { ErroMesa } from './batalha';

export interface PortasSprites {
  dirDados: string;
  raiz: string;
  progresso(p: ProgressoSprite): void;
  /** conjunto pronto: URL do manifesto (para ligar ao inimigo de mesmo id) */
  pronto?(id: string, urlManifesto: string): void;
  log(t: string): void;
  /** troca o provedor (testes) */
  provedor?: (nome?: string) => Provedor;
  env?: NodeJS.ProcessEnv;
}

const MAX_SIMULTANEOS = 2;

export class GeradorSprites {
  private readonly rodando = new Map<string, Promise<void>>();
  constructor(private readonly p: PortasSprites) {}

  /** Provedores disponíveis agora (para o editor mostrar). Nunca expõe chave. */
  disponiveis(): string[] {
    const env = this.p.env ?? process.env;
    return ['falso', ...(env.OPENAI_API_KEY ? ['openai'] : []), ...(env.GEMINI_API_KEY ? ['gemini'] : []), ...(env.COMFYUI_URL && env.COMFYUI_WORKFLOW ? ['comfyui'] : [])];
  }

  emCurso(): string[] { return [...this.rodando.keys()]; }

  /** Começa (ou recusa) a geração; responde na hora e segue em segundo plano. */
  gerar(bruto: unknown): Promise<void> {
    const erros = validarPedidoSprite(bruto);
    if (erros.length) throw new ErroMesa(`mestre.sprite.gerar: ${erros.slice(0, 4).join('; ')}`);
    const pedido = bruto as PedidoSprite;
    if (this.rodando.has(pedido.id)) throw new ErroMesa(`sprites de '${pedido.id}' já estão sendo gerados`);
    if (this.rodando.size >= MAX_SIMULTANEOS) throw new ErroMesa('já há gerações demais em curso; espere uma terminar');
    const env = this.p.env ?? process.env;
    const nome = pedido.provedor ?? env.VJ_SPRITES_PROVEDOR;
    let provedor: Provedor;
    try {
      provedor = (this.p.provedor ?? ((n?: string) => escolherProvedor(n, env)))(nome);
    } catch (e) {
      throw new ErroMesa(`mestre.sprite.gerar: ${(e as Error).message}`);
    }
    if (provedor.nome !== 'falso' && !this.disponiveis().includes(provedor.nome)) {
      throw new ErroMesa(`mestre.sprite.gerar: ${provedor.nome} sem chave no servidor (defina a variável de ambiente e reinicie a mesa)`);
    }
    const urlBase = `${CAMINHO_DADOS}/sprites/${pedido.id}`;
    this.p.log(`sprites: ${pedido.id} com ${provedor.nome}`);
    const saida = join(this.p.dirDados, 'sprites', pedido.id);
    const p2: PedidoSprite = { ...pedido, provedor: provedor.nome };
    // provedor injetado (testes): no mesmo processo; senão, processo filho para não travar a mesa
    const execucao: Promise<{ urlManifesto: string }> = this.p.provedor
      ? gerarSprites(p2, {
          saida, urlBase, provedor, resolverRef: resolvedorPadrao(this.p.raiz, this.p.dirDados),
          aoProgresso: (g) => this.p.progresso(g), log: (t) => this.p.log(`sprites: ${t}`),
        }).then((r: ResultadoGeracao) => r)
      : this.emProcesso({ pedido: p2, saida, urlBase, raiz: this.p.raiz, dirDados: this.p.dirDados }, env);
    const tarefa = execucao
      .then((r) => this.p.pronto?.(pedido.id, r.urlManifesto))
      .catch((e: Error) => {
        this.p.log(`sprites: ${pedido.id} falhou: ${e.message}`);
        this.p.progresso({ id: pedido.id, feito: 0, total: 0, etapa: 'falhou', erro: e.message.slice(0, 300) });
      })
      .finally(() => this.rodando.delete(pedido.id));
    this.rodando.set(pedido.id, tarefa);
    return tarefa;
  }

  private emProcesso(tarefa: TarefaSprites, env: NodeJS.ProcessEnv): Promise<{ urlManifesto: string }> {
    return new Promise((ok, falha) => {
      const filho = fork(join(import.meta.dirname, '..', 'ferramentas', 'sprites', 'processo.ts'), [], {
        execArgv: ['--import', 'tsx'], env, stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
      });
      let fim = false;
      let stderr = '';
      filho.stderr?.on('data', (b: Buffer) => { stderr = (stderr + b.toString()).slice(-600); });
      filho.on('message', (m: MsgProcesso) => {
        if (m.t === 'progresso') this.p.progresso(m.p);
        else if (m.t === 'log') this.p.log(`sprites: ${m.texto}`);
        else if (m.t === 'fim') { fim = true; ok({ urlManifesto: m.url }); }
        else { fim = true; falha(new Error(m.msg)); }
      });
      filho.on('error', (e) => { if (!fim) { fim = true; falha(e); } });
      filho.on('exit', (cod) => { if (!fim) { fim = true; falha(new Error(`processo de sprites saiu (${cod}) ${stderr.trim().split('\n').pop() ?? ''}`)); } });
      filho.send(tarefa);
    });
  }

  /** Espera tudo terminar (fechar a mesa, testes). */
  async esperar(): Promise<void> {
    await Promise.all([...this.rodando.values()]);
  }
}
