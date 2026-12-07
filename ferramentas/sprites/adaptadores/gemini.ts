// Google Gemini 2.5 Flash Image ("Nano Banana"): generateContent com até 3 imagens de referência em inline_data.
// Não devolve alfa: o prompt pede fundo verde chapado e o pós-processo recorta. Chave: GEMINI_API_KEY.
// Modelo: VJ_GEMINI_MODELO (padrão gemini-2.5-flash-image).
import { ErroProvedor, pedir, type ImagemGerada, type PedidoImagem, type Provedor } from './tipos';

const POR_IMAGEM = 0.039; // 1290 tokens de saída a $30/M
const ENTRADA = 0.3 / 1e6; // por token de entrada (texto/imagem)

function proporcao(l: number, a: number): string {
  const r = l / a;
  const op: [string, number][] = [['1:1', 1], ['2:3', 2 / 3], ['3:2', 1.5], ['3:4', 0.75], ['4:3', 4 / 3], ['9:16', 9 / 16], ['16:9', 16 / 9]];
  return op.reduce((m, o) => (Math.abs(o[1] - r) < Math.abs(m[1] - r) ? o : m))[0];
}

interface Resposta {
  candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string }; text?: string }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

export function criarGemini(env: NodeJS.ProcessEnv = process.env): Provedor {
  const chave = env.GEMINI_API_KEY;
  const modelo = env.VJ_GEMINI_MODELO || 'gemini-2.5-flash-image';
  return {
    nome: 'gemini',
    transparenteNativo: false,
    custoEstimado: () => POR_IMAGEM + 0.002,
    async gerar(p: PedidoImagem): Promise<ImagemGerada> {
      if (!chave) throw new ErroProvedor('gemini: defina GEMINI_API_KEY no ambiente do servidor/CLI');
      const partes: unknown[] = p.referencias.slice(0, 3).map((b) => ({ inline_data: { mime_type: 'image/png', data: b.toString('base64') } }));
      partes.push({ text: p.prompt });
      const r = await pedir(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': chave, 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: partes }],
          generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: proporcao(p.largura, p.altura) } },
        }),
      }, `gemini ${modelo}`);
      const j = (await r.json()) as Resposta;
      const parte = j.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data || x.inline_data?.data);
      const dado = parte?.inlineData ?? (parte?.inline_data ? { mimeType: parte.inline_data.mime_type, data: parte.inline_data.data } : undefined);
      if (!dado?.data) throw new ErroProvedor(`gemini: resposta sem imagem (${j.candidates?.[0]?.finishReason ?? 'sem motivo'})`, true);
      if (dado.mimeType && dado.mimeType !== 'image/png') throw new ErroProvedor(`gemini: formato ${dado.mimeType} não suportado (só PNG)`);
      const u = j.usageMetadata;
      const custo = u ? (u.promptTokenCount ?? 0) * ENTRADA + (u.candidatesTokenCount ?? 1290) * (30 / 1e6) : POR_IMAGEM;
      return { png: Buffer.from(dado.data, 'base64'), custoUsd: custo, comAlfa: false, modelo };
    },
  };
}
