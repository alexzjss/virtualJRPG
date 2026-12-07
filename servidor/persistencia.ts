// Persistência da sessão em <dados>/v2/sessao.json: gravação atômica (tmp + rename) com debounce.
// Só toca em arquivos dentro de <dados>/v2/.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DirecaoCena, Ficha, PosJogador } from '../shared/tipos';

export interface DadosSessao {
  versao: 1;
  /** id pedido a `zonaPorId` ('vila', 'gerar:masmorra:7'...) */
  zona: string;
  fichas: Ficha[];
  /** ids dos inimigos derrotados, por zona */
  derrotados: Record<string, string[]>;
  posicoes: PosJogador[];
  /** última direção de cena do mestre (clima, hora, música, narração) */
  cena?: DirecaoCena;
}

function valido(d: unknown): d is DadosSessao {
  if (typeof d !== 'object' || d === null) return false;
  const o = d as Record<string, unknown>;
  return (
    o.versao === 1 &&
    typeof o.zona === 'string' &&
    Array.isArray(o.fichas) &&
    o.fichas.every((f) => typeof f === 'object' && f !== null && typeof (f as { id?: unknown }).id === 'string') &&
    typeof o.derrotados === 'object' &&
    o.derrotados !== null &&
    Array.isArray(o.posicoes)
  );
}

export class Cofre {
  private relogio?: ReturnType<typeof setTimeout>;
  private obter?: () => DadosSessao;

  constructor(
    readonly arquivo: string,
    private readonly debounceMs: number,
    private readonly log: (texto: string) => void,
  ) {}

  /** Lê a sessão gravada. Arquivo ilegível é posto de lado (não apagado) e a mesa nasce nova. */
  carregar(): DadosSessao | null {
    if (!existsSync(this.arquivo)) return null;
    let motivo: string;
    try {
      const dados: unknown = JSON.parse(readFileSync(this.arquivo, 'utf8'));
      if (valido(dados)) return dados;
      motivo = 'formato inesperado';
    } catch (e) {
      motivo = e instanceof Error ? e.message : String(e);
    }
    const lado = this.arquivo.replace(/\.json$/, `.corrompida-${Date.now()}.json`);
    renameSync(this.arquivo, lado);
    this.log(`sessao.json ilegível (${motivo}); guardada em ${lado} e mesa nova criada`);
    return null;
  }

  /** Pede uma gravação; várias chamadas dentro do debounce viram uma só. */
  agendar(obter: () => DadosSessao): void {
    this.obter = obter;
    if (this.relogio) return;
    this.relogio = setTimeout(() => this.gravarAgora(), this.debounceMs);
  }

  /** Grava o que estiver pendente, já. */
  gravarAgora(): void {
    if (this.relogio) clearTimeout(this.relogio);
    this.relogio = undefined;
    const obter = this.obter;
    this.obter = undefined;
    if (!obter) return;
    try {
      mkdirSync(dirname(this.arquivo), { recursive: true });
      const tmp = `${this.arquivo}.tmp`;
      writeFileSync(tmp, JSON.stringify(obter(), null, 1), 'utf8');
      renameSync(tmp, this.arquivo);
    } catch (e) {
      this.log(`falha ao gravar a sessão: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
