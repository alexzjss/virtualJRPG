// OpenAI GPT Image: /v1/images/edits com as referências (data URL) e fundo transparente nativo; sem referência, /generations.
// Chave: OPENAI_API_KEY. Modelo: VJ_OPENAI_MODELO (padrão gpt-image-2.5-sunburst; gpt-image-1.5 também serve).
import { ErroProvedor, pedir, type ImagemGerada, type PedidoImagem, type Provedor } from './tipos';

/** dólares por 1M de tokens (texto de entrada, imagem de entrada, imagem de saída) */
const PRECOS: Record<string, [number, number, number]> = {
  'gpt-image-2.5-sunburst': [5, 8, 30],
  'gpt-image-2': [5, 8, 30],
  'gpt-image-1.5': [5, 8, 32],
  'gpt-image-1': [5, 10, 40],
  'gpt-image-1-mini': [2, 2.5, 8],
};
/** estimativa por imagem 1024×1536 (tabela pública do gpt-image-1; os mais novos custam igual ou menos) */
const ESTIMADO = { baixa: 0.016, media: 0.063, alta: 0.25 };
const QUALIDADE = { baixa: 'low', media: 'medium', alta: 'high' } as const;

interface Resposta {
  data?: { b64_json?: string }[];
  usage?: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { text_tokens?: number; image_tokens?: number } };
}

export function criarOpenAI(env: NodeJS.ProcessEnv = process.env): Provedor {
  const chave = env.OPENAI_API_KEY;
  const modelo = env.VJ_OPENAI_MODELO || 'gpt-image-2.5-sunburst';
  const base = (env.VJ_OPENAI_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  return {
    nome: 'openai',
    transparenteNativo: true,
    custoEstimado: (q) => ESTIMADO[q] + 0.01,
    async gerar(p: PedidoImagem): Promise<ImagemGerada> {
      if (!chave) throw new ErroProvedor('openai: defina OPENAI_API_KEY no ambiente do servidor/CLI');
      const tamanho = `${p.largura}x${p.altura}`;
      const corpo: Record<string, unknown> = {
        model: modelo, prompt: p.prompt, n: 1, size: tamanho, quality: QUALIDADE[p.qualidade], output_format: 'png',
        background: p.transparente ? 'transparent' : 'opaque',
      };
      if (/^gpt-image-1\.5/.test(modelo) && p.referencias.length) corpo.input_fidelity = 'high';
      let rota = '/images/generations';
      if (p.referencias.length) {
        rota = '/images/edits';
        corpo.images = p.referencias.slice(0, 16).map((b) => ({ image_url: `data:image/png;base64,${b.toString('base64')}` }));
      }
      const r = await pedir(`${base}${rota}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
        body: JSON.stringify(corpo),
      }, `openai ${modelo}`);
      const j = (await r.json()) as Resposta;
      const b64 = j.data?.[0]?.b64_json;
      if (!b64) throw new ErroProvedor('openai: resposta sem imagem');
      const [pt, pi, po] = PRECOS[modelo.replace(/-\d{4}-\d{2}-\d{2}$/, '')] ?? PRECOS['gpt-image-1'];
      const u = j.usage;
      const custo = u
        ? ((u.input_tokens_details?.text_tokens ?? 0) * pt + (u.input_tokens_details?.image_tokens ?? 0) * pi + (u.output_tokens ?? 0) * po) / 1e6
        : ESTIMADO[p.qualidade];
      return { png: Buffer.from(b64, 'base64'), custoUsd: custo, comAlfa: p.transparente, modelo };
    },
  };
}
