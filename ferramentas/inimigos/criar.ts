// CLI do criador de inimigos/chefes: valida um ArquivoInimigo (shared/bestiario.ts, o MESMO validador do editor no jogo),
// gera os sprites (se o arquivo tiver "sprites" e houver provedor) e importa no bestiário da campanha (<VJ_DADOS>/v2/bestiario.json).
//   npx tsx ferramentas/inimigos/criar.ts <arquivo.json> [--validar] [--sem-sprites] [--provedor falso|openai|gemini|comfyui]
//                                         [--dados <pasta>] [--atlas] [--regerar <chave,...>] [--so <chave,...>]
// Pasta de dados: --dados, senão VJ_DADOS, senão data/ (a campanha real). A mesa lê o bestiário ao abrir: reinicie-a,
// ou salve pelo editor (aba Bestiário), para o inimigo aparecer numa mesa já aberta.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { motor } from '../../regras';
import { validarArquivoInimigo, type ArquivoInimigo } from '../../shared/bestiario';
import type { DefInimigo, PedidoSprite } from '../../shared/tipos';
import { BestiarioCampanha, contextoDoMotor, lerBestiario, arquivoBestiario } from '../../servidor/bestiario';
import { lerArgs, provedorReal } from '../sprites/gerar';
import { escolherProvedor, gerarSprites, resolvedorPadrao } from '../sprites/pipeline';

const RAIZ = resolve(import.meta.dirname, '..', '..');

export interface ResultadoCriar { def: DefInimigo; erros: string[]; manifesto?: string; custoUsd: number; arquivoBestiario?: string }

export async function criarInimigo(arquivo: string, op: { validar?: boolean; semSprites?: boolean; provedor?: string; dados: string; atlas?: boolean; regerar?: string[]; so?: string[]; log?: (t: string) => void }): Promise<ResultadoCriar> {
  const log = op.log ?? console.log;
  const a = JSON.parse(readFileSync(arquivo, 'utf8')) as ArquivoInimigo;
  const salvas = lerBestiario(arquivoBestiario(op.dados)).tecnicas;
  const proprias = new Set([...salvas.map((t) => t.id)]);
  const r = validarArquivoInimigo(a, contextoDoMotor(motor, () => proprias), salvas.filter((t) => !(a.tecnicas ?? []).some((n) => n.id === t.id)));
  if (r.erros.length || op.validar) return { def: a.def, erros: r.erros, custoUsd: 0 };
  const def = structuredClone(a.def);
  let custo = 0;
  let manifesto: string | undefined;
  if (a.sprites && !op.semSprites) {
    const nome = op.provedor ?? provedorReal();
    if (!nome) log('sprites: nenhuma chave de API no ambiente; pulando (use --provedor falso para placeholders)');
    else {
      const provedor = escolherProvedor(nome);
      const pedido: PedidoSprite = { ...a.sprites, id: def.id, nome: def.nome, cor: def.visual.cor, altura: 1.7 * (def.visual.escala ?? 1), provedor: provedor.nome };
      const g = await gerarSprites(pedido, {
        saida: join(op.dados, 'sprites', def.id), urlBase: `/dados/sprites/${def.id}`, provedor, atlas: op.atlas,
        resolverRef: resolvedorPadrao(RAIZ, op.dados), regerar: op.regerar, so: op.so, log,
        aoProgresso: (p) => log(`  [${String(p.feito).padStart(2)}/${p.total}] ${p.etapa}`),
      });
      for (const e of g.relatorio.erros) log(`  aviso: ${e}`);
      manifesto = g.urlManifesto;
      custo = g.relatorio.custoUsd;
      def.visual = { ...def.visual, manifesto };
    }
  }
  const b = new BestiarioCampanha(op.dados, motor, log);
  b.salvar(def, a.tecnicas ?? []);
  return { def, erros: [], manifesto, custoUsd: custo, arquivoBestiario: b.arquivo };
}

async function main(): Promise<void> {
  const { pos, op } = lerArgs(process.argv.slice(2));
  if (!pos[0] || op.ajuda) {
    console.log(readFileSync(import.meta.filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
    return;
  }
  if (!existsSync(pos[0])) throw new Error(`arquivo não encontrado: ${pos[0]}`);
  const dados = resolve(typeof op.dados === 'string' ? op.dados : process.env.VJ_DADOS ?? join(RAIZ, 'data'));
  const lista = (v: unknown) => (typeof v === 'string' ? v.split(',') : undefined);
  const r = await criarInimigo(pos[0], {
    validar: !!op.validar, semSprites: !!op['sem-sprites'], provedor: typeof op.provedor === 'string' ? op.provedor : undefined,
    dados, atlas: !!op.atlas, regerar: lista(op.regerar), so: lista(op.so),
  });
  if (r.erros.length) {
    console.error(`${pos[0]}: ${r.erros.length} problema(s)`);
    for (const e of r.erros) console.error(`  - ${e}`);
    process.exit(2);
  }
  if (op.validar) return void console.log(`${r.def.id}: válido (${r.def.patente}, ${r.def.nos.length} técnicas)`);
  console.log(`${r.def.id}: importado em ${r.arquivoBestiario}${r.manifesto ? ` · sprites ${r.manifesto} · US$ ${r.custoUsd.toFixed(3)}` : ''}`);
  console.log(`Testar: aba Bestiário → "Testar em batalha", ou { t: 'mestre.batalha', inimigos: ['${r.def.id}'] }`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch((e) => {
    console.error(`erro: ${(e as Error).message}`);
    process.exit(1);
  });
}
