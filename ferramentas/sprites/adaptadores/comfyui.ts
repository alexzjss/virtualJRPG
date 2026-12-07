// ComfyUI local (opcional, custo zero): COMFYUI_URL (ex.: http://127.0.0.1:8188) e COMFYUI_WORKFLOW = caminho de um
// workflow exportado em "API format". No JSON, os textos "{{PROMPT}}", "{{NEGATIVO}}", "{{REFERENCIA}}" (nome da imagem
// enviada por /upload/image), "{{SEMENTE}}", "{{LARGURA}}" e "{{ALTURA}}" são trocados antes de enviar.
// Sugestão: SDXL anime (Animagine/Illustrious) + IP-Adapter ou ControlNet de referência, e um nó de remoção de fundo.
import { readFileSync } from 'node:fs';
import { ErroProvedor, pedir, type ImagemGerada, type PedidoImagem, type Provedor } from './tipos';

function trocar(v: unknown, mapa: Record<string, string | number>): unknown {
  if (typeof v === 'string') {
    const so = /^\{\{(\w+)\}\}$/.exec(v);
    if (so && so[1] in mapa) return mapa[so[1]];
    return v.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in mapa ? String(mapa[k]) : m));
  }
  if (Array.isArray(v)) return v.map((x) => trocar(x, mapa));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x, mapa)]));
  return v;
}

interface Historico {
  [id: string]: { outputs?: Record<string, { images?: { filename: string; subfolder: string; type: string }[] }> };
}

export function criarComfyUI(env: NodeJS.ProcessEnv = process.env): Provedor {
  const url = (env.COMFYUI_URL || '').replace(/\/$/, '');
  const arquivo = env.COMFYUI_WORKFLOW;
  return {
    nome: 'comfyui',
    transparenteNativo: false,
    custoEstimado: () => 0,
    async gerar(p: PedidoImagem): Promise<ImagemGerada> {
      if (!url || !arquivo) throw new ErroProvedor('comfyui: defina COMFYUI_URL e COMFYUI_WORKFLOW');
      let nomeRef = '';
      if (p.referencias[0]) {
        const fd = new FormData();
        fd.append('image', new Blob([new Uint8Array(p.referencias[0])], { type: 'image/png' }), `vj-ref-${p.semente}.png`);
        fd.append('overwrite', 'true');
        const up = await pedir(`${url}/upload/image`, { method: 'POST', body: fd }, 'comfyui upload');
        nomeRef = ((await up.json()) as { name?: string }).name ?? '';
      }
      const grafo = trocar(JSON.parse(readFileSync(arquivo, 'utf8')), {
        PROMPT: p.prompt, NEGATIVO: p.negativo ?? '', REFERENCIA: nomeRef, SEMENTE: p.semente, LARGURA: p.largura, ALTURA: p.altura,
      });
      const r = await pedir(`${url}/prompt`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: grafo }),
      }, 'comfyui prompt');
      const envio = (await r.json()) as { prompt_id?: string };
      if (!envio.prompt_id) throw new ErroProvedor('comfyui: sem prompt_id');
      for (let i = 0; i < 600; i++) {
        await new Promise((ok) => setTimeout(ok, 1000));
        const h = (await (await pedir(`${url}/history/${envio.prompt_id}`, {}, 'comfyui history')).json()) as Historico;
        const saidas = h[envio.prompt_id]?.outputs;
        const img = saidas ? Object.values(saidas).flatMap((o) => o.images ?? [])[0] : undefined;
        if (img) {
          const q = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder, type: img.type });
          const v = await pedir(`${url}/view?${q}`, {}, 'comfyui view');
          return { png: Buffer.from(await v.arrayBuffer()), custoUsd: 0, comAlfa: false, modelo: 'comfyui' };
        }
      }
      throw new ErroProvedor('comfyui: tempo esgotado', true);
    },
  };
}
