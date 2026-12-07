// CLI de sprites do billboard.
//   npx tsx ferramentas/sprites/gerar.ts --todos                 Thomas, Mikhail, Shinkai e Satã Renascido (personagens.json)
//   npx tsx ferramentas/sprites/gerar.ts thomas --so parado-frente-0   um quadro de teste
//   npx tsx ferramentas/sprites/gerar.ts pedido.json             um PedidoSprite em arquivo
// Opções: --provedor openai|gemini|comfyui|falso · --saida <pasta> · --url </base> · --atlas · --camadas
//         --so <chave,...> · --regerar <chave,...> · --orcamento <US$> · --paralelo <n> · --lado <px> · --estimar
// Chaves (OPENAI_API_KEY, GEMINI_API_KEY, COMFYUI_URL) só no ambiente. Sem chave e sem --provedor falso, não chama nada.
// Saída: public/personagens/<id>/ia/ (personagens do repositório); com --provedor falso, data-dev/sprites-falso/<id>/.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { PedidoSprite } from '../../shared/tipos';
import { validarPedidoSprite } from '../../shared/bestiario';
import { escolherProvedor, gerarSprites, resolvedorPadrao, type ResultadoGeracao } from './pipeline';
import { QUADROS_POSE } from '../../shared/tipos';
import { DIRECOES, POSES } from '../../shared/sprites';

const RAIZ = resolve(import.meta.dirname, '..', '..');

export function lerArgs(argv: string[]): { pos: string[]; op: Record<string, string | true> } {
  const pos: string[] = [];
  const op: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) op[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--') && !['todos', 'atlas', 'camadas', 'estimar'].includes(k)) op[k] = argv[++i];
      else op[k] = true;
    } else pos.push(a);
  }
  return { pos, op };
}

export function catalogo(): PedidoSprite[] {
  const j = JSON.parse(readFileSync(join(RAIZ, 'ferramentas', 'sprites', 'personagens.json'), 'utf8')) as { personagens: PedidoSprite[] };
  return j.personagens;
}

/** Há chave/URL de algum provedor real no ambiente? */
export function provedorReal(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.OPENAI_API_KEY ? 'openai' : env.GEMINI_API_KEY ? 'gemini' : env.COMFYUI_URL && env.COMFYUI_WORKFLOW ? 'comfyui' : null;
}

function lista(v: string | true | undefined): string[] | undefined {
  return typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
}

async function main(): Promise<void> {
  const { pos, op } = lerArgs(process.argv.slice(2));
  if (op.ajuda || op.help || (!op.todos && !pos.length)) {
    console.log(readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    return;
  }
  const pedidos: PedidoSprite[] = [];
  const cat = catalogo();
  if (op.todos) pedidos.push(...cat);
  for (const p of pos) {
    const doCat = cat.find((c) => c.id === p);
    if (doCat) pedidos.push(doCat);
    else if (existsSync(p)) pedidos.push(JSON.parse(readFileSync(p, 'utf8')) as PedidoSprite);
    else throw new Error(`nem id do catálogo nem arquivo: ${p}`);
  }
  const nomeProvedor = typeof op.provedor === 'string' ? op.provedor : provedorReal();
  if (!nomeProvedor) {
    const n = pedidos.length * (2 + POSES.reduce((s, p) => s + QUADROS_POSE[p], 0) * DIRECOES.length);
    console.log(`Nenhuma chave de API no ambiente (OPENAI_API_KEY, GEMINI_API_KEY ou COMFYUI_URL+COMFYUI_WORKFLOW): nada foi pedido.`);
    console.log(`Seriam ${n} imagens. Estimativa: OpenAI ≈ US$ ${(n * 0.073).toFixed(2)} (qualidade média) · Gemini ≈ US$ ${(n * 0.041).toFixed(2)}.`);
    console.log('Para testar o pipeline sem custo: --provedor falso');
    return;
  }
  const provedor = escolherProvedor(nomeProvedor);
  const dirDados = process.env.VJ_DADOS ? resolve(process.env.VJ_DADOS) : undefined;
  const resultados: ResultadoGeracao[] = [];
  for (const pedido of pedidos) {
    const p: PedidoSprite = { ...pedido, provedor: provedor.nome, camadas: op.camadas ? true : pedido.camadas };
    const erros = validarPedidoSprite(p);
    if (erros.length) throw new Error(`${p.id}: ${erros.join('; ')}`);
    const falso = provedor.nome === 'falso';
    const saida = typeof op.saida === 'string' ? resolve(op.saida, pedidos.length > 1 ? p.id : '') : falso ? join(RAIZ, 'data-dev', 'sprites-falso', p.id) : join(RAIZ, 'public', 'personagens', p.id, 'ia');
    const urlBase = typeof op.url === 'string' ? `${op.url.replace(/\/$/, '')}${pedidos.length > 1 ? `/${p.id}` : ''}` : falso ? `/sprites-falso/${p.id}` : `/personagens/${p.id}/ia`;
    if (op.estimar) {
      const total = 2 + (p.poses ?? POSES).reduce((s, x) => s + QUADROS_POSE[x], 0) * (p.direcoes ?? DIRECOES).length;
      console.log(`${p.id}: até ${total} imagens · ≈ US$ ${(provedor.custoEstimado('media') * total + provedor.custoEstimado('alta')).toFixed(2)} com ${provedor.nome}`);
      continue;
    }
    console.log(`\n== ${p.nome} → ${saida}`);
    let ultimo = '';
    const r = await gerarSprites(p, {
      saida, urlBase, provedor, resolverRef: resolvedorPadrao(RAIZ, dirDados),
      atlas: !!op.atlas, so: lista(op.so), regerar: lista(op.regerar),
      orcamentoUsd: typeof op.orcamento === 'string' ? Number(op.orcamento) : undefined,
      paralelo: typeof op.paralelo === 'string' ? Number(op.paralelo) : undefined,
      lado: typeof op.lado === 'string' ? Number(op.lado) : undefined,
      log: (t) => console.log(t),
      aoProgresso: (g) => {
        const linha = `  [${String(g.feito).padStart(2)}/${g.total}] ${g.etapa}`;
        if (linha !== ultimo) console.log((ultimo = linha));
      },
    });
    for (const e of r.relatorio.erros) console.log(`  aviso: ${e}`);
    if (r.relatorio.desatualizadas.length) console.log(`  prompt mudou para ${r.relatorio.desatualizadas.length} quadros já gerados (use --regerar para refazê-los)`);
    console.log(`  manifesto: ${r.urlManifesto}  (VisualPersonagem.manifesto)`);
    resultados.push(r);
  }
  if (resultados.length) {
    const custo = resultados.reduce((s, r) => s + r.relatorio.custoUsd, 0);
    const geradas = resultados.reduce((s, r) => s + r.relatorio.geradas, 0);
    console.log(`\nTotal: ${geradas} imagens novas · US$ ${custo.toFixed(3)} · relatório em <saida>/relatorio.json`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch((e) => {
    console.error(`erro: ${(e as Error).message}`);
    process.exit(1);
  });
}
