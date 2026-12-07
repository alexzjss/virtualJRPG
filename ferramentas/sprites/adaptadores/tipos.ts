// Interface comum dos provedores de imagem. Chaves só por variável de ambiente, lidas aqui no servidor/CLI; nunca em log.

export type NomeProvedor = 'openai' | 'gemini' | 'comfyui' | 'falso';

/** Metadados do quadro (o falso usa para desenhar a pose; os reais ignoram). */
export interface DicaQuadro {
  tipo: 'ficha' | 'quadro' | 'retrato' | 'camada';
  pose?: string; dir?: string; quadro?: number; parte?: string; cor?: string; altura?: number;
}

export interface PedidoImagem {
  prompt: string;
  negativo?: string;
  /** PNGs de referência (a primeira é a principal) */
  referencias: Buffer[];
  largura: number;
  altura: number;
  /** pedir fundo transparente (se o provedor não souber, o prompt já pede verde chapado) */
  transparente: boolean;
  /** qualidade: a ficha de modelo vai em 'alta' */
  qualidade: 'baixa' | 'media' | 'alta';
  semente: number;
  dica: DicaQuadro;
}

export interface ImagemGerada {
  png: Buffer;
  /** custo em dólares desta chamada (medido pelo uso informado ou estimado pela tabela de preço) */
  custoUsd: number;
  /** o provedor entregou alfa de verdade? (senão o pós-processo recorta o fundo) */
  comAlfa: boolean;
  modelo: string;
}

export interface Provedor {
  nome: NomeProvedor;
  /** sabe devolver fundo transparente nativo */
  transparenteNativo: boolean;
  /** estimativa de custo por imagem (para o orçamento antes de começar) */
  custoEstimado(q: PedidoImagem['qualidade']): number;
  gerar(p: PedidoImagem): Promise<ImagemGerada>;
}

export class ErroProvedor extends Error {
  constructor(msg: string, readonly repetivel = false) {
    super(msg);
  }
}

/** fetch com tempo-limite; erros 429/5xx viram ErroProvedor repetível. Nunca inclui cabeçalhos (chave) na mensagem. */
export async function pedir(url: string, init: RequestInit, rotulo: string, limiteMs = 240_000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), limiteMs);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal });
    if (!r.ok) {
      let corpo = '';
      try { corpo = (await r.text()).slice(0, 400); } catch { /* sem corpo */ }
      throw new ErroProvedor(`${rotulo}: HTTP ${r.status} ${corpo}`, r.status === 429 || r.status >= 500);
    }
    return r;
  } catch (e) {
    if (e instanceof ErroProvedor) throw e;
    throw new ErroProvedor(`${rotulo}: ${(e as Error).name === 'AbortError' ? 'tempo esgotado' : (e as Error).message}`, true);
  } finally {
    clearTimeout(t);
  }
}
