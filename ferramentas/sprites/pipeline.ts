// Pipeline de geração dos sprites do billboard (CLI e servidor usam o mesmo):
//   1) ficha de modelo (frente/perfil/costas) condicionada às referências do usuário → recortada em ref/<dir>.png
//   2) cada quadro de cada pose condicionado à ficha, à vista da direção e ao quadro anterior da mesma animação
//   3) pós-processo: recorte de fundo, limpeza, escala uniforme por alturaPx, pés na mesma linha, contorno de tinta,
//      pe/mao/peito, atlas opcional, manifesto.json validado por validarManifesto, relatorio.json com custo.
// Retomável: o que a IA devolveu fica em bruto/ e nunca é pedido de novo (a não ser com `regerar`); o pós-processo roda
// sempre a partir de bruto/, então ajustar ajustes.json e rodar de novo não custa nada.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import type { DirecaoSprite, ManifestoSprite, PedidoSprite, PoseDirecao, PoseSprite, ProgressoSprite, QuadroSprite, CamadaSprite } from '../../shared/tipos';
import { QUADROS_POSE } from '../../shared/tipos';
import { DIRECOES, POSES, POSES_LACO, validarManifesto } from '../../shared/sprites';
import { ALTURA_RELATIVA, NEGATIVO, promptCamada, promptFicha, promptQuadro, promptRetrato } from './estilo';
import { caixaAlfa, colar, contornoTinta, criar, escalar, fundoOpaco, limparIlhas, recortar, recortarFundo } from './imagem';
import { codificarPng, decodificarPng, type Imagem } from './png';
import { criarComfyUI } from './adaptadores/comfyui';
import { criarFalso } from './adaptadores/falso';
import { criarGemini } from './adaptadores/gemini';
import { criarOpenAI } from './adaptadores/openai';
import { ErroProvedor, type DicaQuadro, type NomeProvedor, type PedidoImagem, type Provedor } from './adaptadores/tipos';

export type { Provedor, NomeProvedor } from './adaptadores/tipos';

/** Medidas do quadro final (px). Mudar aqui muda todos os personagens: documente na skill billboard-ia. */
export const QUADRO = {
  /** lado do quadro quadrado */
  lado: 768,
  /** altura de pé, do topo da cabeça à sola, em fração do lado */
  altura: 0.8,
  /** linha do chão (pés) em fração do lado, a partir do topo */
  chao: 0.965,
  /** margem mínima até a borda (px, em lado 768) */
  margem: 6,
  /** contorno de tinta extra por fora da silhueta (px, em lado 768) */
  contorno: 2,
};
/** quadros por segundo aparentes por pose (anime em "dois" = 12) */
export const FPS_POSE: Record<PoseSprite, number> = { parado: 3, andar: 8, ataque: 12, conjurar: 6, atingido: 0, aparar: 0, esquivar: 0, caido: 0, vitoria: 0 };
const IMPACTO: Partial<Record<PoseSprite, number>> = { ataque: 1, conjurar: 1 };
/** tamanho pedido à IA (retrato em pé) */
const BRUTO = { quadro: [1024, 1536], ficha: [1536, 1024], retrato: [1024, 1024] } as const;

export function escolherProvedor(nome?: NomeProvedor | string, env: NodeJS.ProcessEnv = process.env): Provedor {
  const n = (nome || env.VJ_SPRITES_PROVEDOR || (env.OPENAI_API_KEY ? 'openai' : env.GEMINI_API_KEY ? 'gemini' : env.COMFYUI_URL ? 'comfyui' : 'falso')) as NomeProvedor;
  switch (n) {
    case 'openai': return criarOpenAI(env);
    case 'gemini': return criarGemini(env);
    case 'comfyui': return criarComfyUI(env);
    case 'falso': return criarFalso();
    default: throw new Error(`provedor desconhecido: ${String(n)} (openai, gemini, comfyui, falso)`);
  }
}

/** Resolve referências: '/dados/...' → VJ_DADOS, '/...' → public/, senão caminho de arquivo. Nunca sai das bases. */
export function resolvedorPadrao(raiz: string, dirDados?: string): (ref: string) => string | null {
  const dentro = (base: string, rel: string): string | null => {
    const b = resolve(base);
    const alvo = resolve(join(b, rel));
    return alvo.startsWith(b + sep) && existsSync(alvo) ? alvo : null;
  };
  return (ref) => {
    if (ref.includes('\0')) return null;
    if (ref.startsWith('/dados/')) return dirDados ? dentro(dirDados, ref.slice('/dados/'.length)) : null;
    if (ref.startsWith('/')) return dentro(join(raiz, 'public'), ref.slice(1)) ?? (existsSync(ref) ? ref : null);
    const p = isAbsolute(ref) ? ref : resolve(raiz, ref);
    return existsSync(p) ? p : null;
  };
}

export interface OpcoesGeracao {
  /** pasta de saída (absoluta) */
  saida: string;
  /** URL pública da pasta, sem barra no fim ('/personagens/thomas/ia', '/dados/sprites/onryo') */
  urlBase: string;
  provedor?: Provedor;
  resolverRef?: (ref: string) => string | null;
  /** lado do quadro em px (padrão QUADRO.lado) */
  lado?: number;
  atlas?: boolean;
  /** chaves a pedir de novo à IA: 'ficha', 'retrato', '<pose>', '<pose>-<dir>', '<pose>-<dir>-<i>' */
  regerar?: string[];
  /** gera só estas chaves (mesmo formato); a ficha é sempre feita antes */
  so?: string[];
  /** aborta antes de começar se a estimativa passar disto (dólares) */
  orcamentoUsd?: number;
  /** cadeias (pose × direção) em paralelo */
  paralelo?: number;
  aoProgresso?: (p: ProgressoSprite) => void;
  log?: (t: string) => void;
  /** pula o retrato do cut-in */
  semRetrato?: boolean;
}

export interface RelatorioGeracao {
  id: string; provedor: string; modelos: string[]; inicio: string; fim: string; segundos: number;
  custoUsd: number; custoEstimadoUsd: number; geradas: number; reaproveitadas: number; desatualizadas: string[];
  chamadas: { chave: string; custoUsd: number; modelo: string; segundos: number }[];
  quadros: { chave: string; escala: number; modo: 'ref' | 'proprio' | 'ajuste'; alturaPx: number; encolhido: boolean }[];
  erros: string[];
}
export interface ResultadoGeracao { manifesto: ManifestoSprite; urlManifesto: string; relatorio: RelatorioGeracao }

interface Meta { [chave: string]: { hash: string; custoUsd: number; modelo: string; provedor: string; em: string } }
interface Ajuste { escala?: number; dx?: number; dy?: number }

const chaveQ = (pose: PoseSprite, dir: DirecaoSprite, i: number) => `${pose}-${dir}-${i}`;
const hash = (...partes: (string | Buffer)[]) => {
  const h = createHash('sha256');
  for (const p of partes) h.update(p);
  return h.digest('hex').slice(0, 16);
};
/** Gravação atômica (tmp + rename). No Windows o rename falha (EPERM/EBUSY) enquanto alguém lê o destino
 *  (servidor servindo o PNG, antivírus): tenta de novo e, por fim, escreve direto. */
function gravar(arquivo: string, dados: Buffer | string): void {
  mkdirSync(dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.tmp`;
  writeFileSync(tmp, dados);
  for (let i = 0; ; i++) {
    try {
      renameSync(tmp, arquivo);
      return;
    } catch (e) {
      const cod = (e as NodeJS.ErrnoException).code;
      if ((cod !== 'EPERM' && cod !== 'EBUSY' && cod !== 'EACCES') || i >= 6) {
        if (cod === 'EPERM' || cod === 'EBUSY' || cod === 'EACCES') {
          writeFileSync(arquivo, dados);
          rmSync(tmp, { force: true });
          return;
        }
        throw e;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40 * (i + 1));
    }
  }
}
function lerJson<T>(arquivo: string, padrao: T): T {
  try { return existsSync(arquivo) ? (JSON.parse(readFileSync(arquivo, 'utf8')) as T) : padrao; } catch { return padrao; }
}

/** Fundo verde chapado por baixo (referência para provedor sem alfa: o prompt pede o mesmo fundo). */
function sobreVerde(img: Imagem): Imagem {
  const out = criar(img.l, img.a);
  for (let o = 0; o < out.px.length; o += 4) { out.px[o + 1] = 255; out.px[o + 3] = 255; }
  colar(out, img, 0, 0);
  return out;
}
/** Reduz a no máximo `max` px no lado maior (custo e tempo de envio). */
function limitar(img: Imagem, max = 1024): Imagem {
  const m = Math.max(img.l, img.a);
  return m > max ? escalar(img, max / m) : img;
}

/** Imagem bruta → só a figura, com alfa limpo. */
export function limparBruto(img: Imagem, comAlfa: boolean): Imagem {
  const semFundo = !comAlfa || fundoOpaco(img) ? recortarFundo(img) : img;
  return limparIlhas(semFundo);
}

/** Centro x dos pés (média dos pixels opacos nas últimas linhas da caixa). */
function centroPes(img: Imagem, cx: [number, number, number, number]): number {
  const [x0, y0, l, a] = cx;
  const faixa = Math.max(2, Math.round(a * 0.04));
  let soma = 0, n = 0;
  for (let y = y0 + a - faixa; y < y0 + a; y++) for (let x = x0; x < x0 + l; x++) {
    if (img.px[(y * img.l + x) * 4 + 3] > 64) { soma += x; n++; }
  }
  return n ? soma / n : x0 + l / 2;
}

/** Centro x dos pixels opacos numa linha (para o peito). */
function centroLinha(img: Imagem, y: number): number | null {
  let soma = 0, n = 0;
  const yy = Math.max(0, Math.min(img.a - 1, Math.round(y)));
  for (let x = 0; x < img.l; x++) if (img.px[(yy * img.l + x) * 4 + 3] > 64) { soma += x; n++; }
  return n ? soma / n : null;
}

/** Ponto mais afastado do eixo do corpo, no lado para onde olha, na faixa dos braços: a mão da arma. */
function acharMao(img: Imagem, pe: [number, number], alturaPx: number, dir: DirecaoSprite): [number, number] {
  let melhor: [number, number] = [pe[0], pe[1] - alturaPx * 0.5];
  let dist = -1;
  const y0 = Math.max(0, Math.round(pe[1] - alturaPx * 0.95)), y1 = Math.min(img.a - 1, Math.round(pe[1] - alturaPx * 0.3));
  for (let y = y0; y <= y1; y += 2) for (let x = 0; x < img.l; x += 2) {
    if (img.px[(y * img.l + x) * 4 + 3] < 128) continue;
    const d = dir === 'perfil' ? x - pe[0] : Math.abs(x - pe[0]);
    if (d > dist) { dist = d; melhor = [x, y]; }
  }
  return melhor;
}

/** Recorta a ficha de modelo em 3 vistas pelas colunas vazias (cai em terços se não achar 3 figuras). */
export function cortarFicha(img: Imagem): Record<DirecaoSprite, Imagem> {
  const col = new Array<number>(img.l).fill(0);
  for (let y = 0; y < img.a; y++) for (let x = 0; x < img.l; x++) if (img.px[(y * img.l + x) * 4 + 3] > 32) col[x]++;
  const segs: [number, number][] = [];
  let ini = -1;
  for (let x = 0; x <= img.l; x++) {
    const cheio = x < img.l && col[x] > 0;
    if (cheio && ini < 0) ini = x;
    if (!cheio && ini >= 0) { segs.push([ini, x]); ini = -1; }
  }
  // junta pedaços pequenos (arma solta, mecha) ao vizinho mais perto até sobrar 3
  const grandes = segs.filter(([a, b]) => b - a > img.l * 0.04);
  while (grandes.length > 3) {
    let k = 0, menor = Infinity;
    for (let i = 0; i < grandes.length - 1; i++) { const v = grandes[i + 1][0] - grandes[i][1]; if (v < menor) { menor = v; k = i; } }
    grandes.splice(k, 2, [grandes[k][0], grandes[k + 1][1]]);
  }
  const faixas = grandes.length === 3 ? grandes : [0, 1, 2].map((i) => [Math.round((img.l * i) / 3), Math.round((img.l * (i + 1)) / 3)] as [number, number]);
  const out = {} as Record<DirecaoSprite, Imagem>;
  DIRECOES.forEach((d, i) => {
    const [a, b] = faixas[i];
    const parte = recortar(img, [a, 0, b - a, img.a]);
    const cx = caixaAlfa(parte) ?? [0, 0, parte.l, parte.a];
    const pad = 12;
    out[d] = recortar(parte, [cx[0] - pad, cx[1] - pad, cx[2] + pad * 2, cx[3] + pad * 2]);
  });
  return out;
}

interface Transformacao { escala: number; pe: [number, number]; destino: [number, number] }
/** Aplica escala e translação (pé bruto → pé no quadro) num quadro de lado `lado`. */
function posicionar(img: Imagem, t: Transformacao, lado: number): Imagem {
  const esc = escalar(img, t.escala);
  const out = criar(lado, lado);
  colar(out, esc, Math.round(t.destino[0] - t.pe[0] * t.escala), Math.round(t.destino[1] - t.pe[1] * t.escala));
  return out;
}

/** Empacota retângulos em páginas (prateleiras, mais altos primeiro). */
function empacotar(tam: { l: number; a: number }[], max = 2048): { pagina: number; x: number; y: number }[] {
  const ordem = tam.map((t, i) => ({ ...t, i })).sort((p, q) => q.a - p.a);
  const pos: { pagina: number; x: number; y: number }[] = new Array(tam.length);
  let pagina = 0, x = 0, y = 0, alturaLinha = 0;
  for (const t of ordem) {
    if (x + t.l > max) { x = 0; y += alturaLinha; alturaLinha = 0; }
    if (y + t.a > max) { pagina++; x = 0; y = 0; alturaLinha = 0; }
    pos[t.i] = { pagina, x, y };
    x += t.l;
    alturaLinha = Math.max(alturaLinha, t.a);
  }
  return pos;
}

function casa(chave: string, lista: string[] | undefined): boolean {
  if (!lista?.length) return false;
  return lista.some((k) => chave === k || chave.startsWith(`${k}-`));
}

/** Gera (ou retoma) o conjunto de sprites de um personagem e escreve o manifesto. */
export async function gerarSprites(pedido: PedidoSprite, op: OpcoesGeracao): Promise<ResultadoGeracao> {
  const inicio = Date.now();
  const log = op.log ?? (() => {});
  const provedor = op.provedor ?? escolherProvedor(pedido.provedor);
  const lado = op.lado ?? QUADRO.lado;
  const k = lado / QUADRO.lado;
  const ALTURA_PX = Math.round(lado * QUADRO.altura);
  const PE: [number, number] = [lado / 2, Math.round(lado * QUADRO.chao)];
  const poses = (pedido.poses?.length ? pedido.poses : POSES).filter((p) => POSES.includes(p));
  if (!poses.includes('parado')) poses.unshift('parado');
  const dirs = (pedido.direcoes?.length ? pedido.direcoes : DIRECOES).filter((d) => DIRECOES.includes(d));
  if (!dirs.includes('frente')) dirs.unshift('frente');
  const transparente = provedor.transparenteNativo;
  const pastaBruto = join(op.saida, 'bruto');
  const arqMeta = join(pastaBruto, 'meta.json');
  const meta = lerJson<Meta>(arqMeta, {});
  const ajustes = lerJson<Record<string, Ajuste>>(join(op.saida, 'ajustes.json'), {});
  const rel: RelatorioGeracao = {
    id: pedido.id, provedor: provedor.nome, modelos: [], inicio: new Date(inicio).toISOString(), fim: '', segundos: 0,
    custoUsd: 0, custoEstimadoUsd: 0, geradas: 0, reaproveitadas: 0, desatualizadas: [], chamadas: [], quadros: [], erros: [],
  };

  // ----- o que fazer -----
  const lista: { chave: string; pose: PoseSprite; dir: DirecaoSprite; i: number }[] = [];
  for (const pose of poses) for (const dir of dirs) for (let i = 0; i < QUADROS_POSE[pose]; i++) {
    const chave = chaveQ(pose, dir, i);
    if (op.so?.length && !casa(chave, op.so) && !casa(`${pose}-${dir}`, op.so) && !op.so.includes(pose)) continue;
    lista.push({ chave, pose, dir, i });
  }
  const comRetrato = !op.semRetrato && (!op.so?.length || op.so.includes('retrato'));
  const camadas = pedido.camadas ? dirs.map((dir) => ({ dir, partes: ['capa', 'cabelo'] as const })) : [];
  const total = 1 + lista.length + (comRetrato ? 1 : 0) + camadas.length * 2;
  let feito = 0;
  const progresso = (etapa: string, extra: Partial<ProgressoSprite> = {}) => op.aoProgresso?.({ id: pedido.id, feito, total, etapa, ...extra });

  for (const r of op.regerar ?? []) {
    for (const chave of [...Object.keys(meta), 'ficha', 'retrato']) {
      if (chave === r || chave.startsWith(`${r}-`)) { rmSync(join(pastaBruto, `${chave}.png`), { force: true }); delete meta[chave]; }
    }
  }
  const brutoExiste = (chave: string) => existsSync(join(pastaBruto, `${chave}.png`));
  const faltam = [...(brutoExiste('ficha') ? [] : ['ficha']), ...lista.filter((q) => !brutoExiste(q.chave)).map((q) => q.chave), ...(comRetrato && !brutoExiste('retrato') ? ['retrato'] : [])];
  rel.custoEstimadoUsd = faltam.reduce((s, c) => s + provedor.custoEstimado(c === 'ficha' ? 'alta' : 'media'), 0) + camadas.length * 2 * provedor.custoEstimado('media');
  log(`${pedido.id}: ${faltam.length} imagens a pedir a ${provedor.nome} (≈ US$ ${rel.custoEstimadoUsd.toFixed(2)}), ${total - faltam.length} já prontas`);
  if (op.orcamentoUsd !== undefined && rel.custoEstimadoUsd > op.orcamentoUsd) {
    throw new Error(`orçamento: estimativa US$ ${rel.custoEstimadoUsd.toFixed(2)} passa de US$ ${op.orcamentoUsd.toFixed(2)}`);
  }

  // ----- referências do usuário -----
  const resolver = op.resolverRef ?? resolvedorPadrao(process.cwd(), process.env.VJ_DADOS);
  const refsUsuario: Imagem[] = [];
  for (const r of pedido.referencias) {
    const arq = resolver(r);
    if (!arq) { rel.erros.push(`referência não encontrada: ${r}`); continue; }
    try { refsUsuario.push(limitar(decodificarPng(readFileSync(arq)))); } catch (e) { rel.erros.push(`referência ilegível (${r}): ${(e as Error).message}`); }
  }
  const paraEnvio = (img: Imagem) => codificarPng(transparente ? img : sobreVerde(img));
  const envUsuario = refsUsuario.map(paraEnvio);

  async function pedirImagem(chave: string, prompt: string, refs: Buffer[], tamanho: readonly [number, number], qualidade: PedidoImagem['qualidade'], dica: DicaQuadro): Promise<{ img: Imagem; comAlfa: boolean }> {
    const arq = join(pastaBruto, `${chave}.png`);
    const h = hash(provedor.nome, prompt, ...refs.map((b) => hash(b)), tamanho.join('x'));
    if (existsSync(arq)) {
      if (meta[chave] && meta[chave].hash !== h) rel.desatualizadas.push(chave);
      rel.reaproveitadas++;
      return { img: decodificarPng(readFileSync(arq)), comAlfa: meta[chave]?.provedor === 'openai' || (meta[chave]?.provedor === undefined && transparente) };
    }
    const t0 = Date.now();
    let ultimo: unknown;
    for (let tent = 0; tent < 3; tent++) {
      try {
        const r = await provedor.gerar({
          prompt, negativo: NEGATIVO, referencias: refs, largura: tamanho[0], altura: tamanho[1], transparente, qualidade,
          semente: parseInt(h.slice(0, 8), 16), dica: { ...dica, cor: pedido.cor, altura: pedido.altura },
        });
        const img = decodificarPng(r.png);
        gravar(arq, r.png);
        meta[chave] = { hash: h, custoUsd: r.custoUsd, modelo: r.modelo, provedor: provedor.nome, em: new Date().toISOString() };
        gravar(arqMeta, JSON.stringify(meta, null, 1));
        rel.custoUsd += r.custoUsd;
        rel.geradas++;
        if (!rel.modelos.includes(r.modelo)) rel.modelos.push(r.modelo);
        rel.chamadas.push({ chave, custoUsd: r.custoUsd, modelo: r.modelo, segundos: (Date.now() - t0) / 1000 });
        return { img, comAlfa: r.comAlfa };
      } catch (e) {
        ultimo = e;
        if (!(e instanceof ErroProvedor) || !e.repetivel) break;
        await new Promise((ok) => setTimeout(ok, 2000 * (tent + 1) ** 2));
      }
    }
    throw ultimo;
  }

  // ----- 1) ficha de modelo -----
  progresso('ficha de modelo');
  const ficha = await pedirImagem('ficha', promptFicha(pedido, transparente, envUsuario.length > 0), envUsuario, BRUTO.ficha, 'alta', { tipo: 'ficha' });
  const fichaLimpa = limparBruto(ficha.img, ficha.comAlfa);
  const vistas = cortarFicha(fichaLimpa);
  for (const d of DIRECOES) gravar(join(op.saida, 'ref', `${d}.png`), codificarPng(vistas[d]));
  const envFicha = paraEnvio(limitar(fichaLimpa));
  const envVista = Object.fromEntries(DIRECOES.map((d) => [d, paraEnvio(vistas[d])])) as Record<DirecaoSprite, Buffer>;
  feito++;

  // ----- 2) quadros, em cadeias por (pose, direção) -----
  const brutos = new Map<string, { img: Imagem; limpo: Imagem; cx: [number, number, number, number] }>();
  const cadeias = new Map<string, typeof lista>();
  for (const q of lista) {
    const c = `${q.pose}-${q.dir}`;
    if (!cadeias.has(c)) cadeias.set(c, []);
    cadeias.get(c)!.push(q);
  }
  const fila = [...cadeias.values()];
  async function rodarCadeia(c: typeof lista): Promise<void> {
    let anterior: Buffer | undefined;
    for (const q of c) {
      progresso(`${q.pose} · ${q.dir} · ${q.i + 1}/${QUADROS_POSE[q.pose]}`);
      try {
        const refs = [envVista[q.dir], ...(anterior ? [anterior] : []), envFicha, ...envUsuario];
        const r = await pedirImagem(q.chave, promptQuadro(pedido, q.pose, q.dir, q.i, transparente, !!anterior), refs, BRUTO.quadro, 'media', { tipo: 'quadro', pose: q.pose, dir: q.dir, quadro: q.i });
        const limpo = limparBruto(r.img, r.comAlfa);
        const cx = caixaAlfa(limpo, 64);
        if (!cx) throw new Error('imagem vazia depois do recorte');
        brutos.set(q.chave, { img: r.img, limpo, cx });
        anterior = paraEnvio(limitar(limpo));
      } catch (e) {
        rel.erros.push(`${q.chave}: ${(e as Error).message}`);
        anterior = undefined;
      }
      feito++;
      progresso(`${q.pose} · ${q.dir} · ${q.i + 1}/${QUADROS_POSE[q.pose]} pronto`);
    }
  }
  const paralelo = Math.max(1, op.paralelo ?? Number(process.env.VJ_SPRITES_PARALELO ?? 3));
  await Promise.all(Array.from({ length: Math.min(paralelo, fila.length) }, async () => {
    for (let c = fila.shift(); c; c = fila.shift()) await rodarCadeia(c);
  }));

  // ----- 3) retrato -----
  let retratoUrl: string | undefined;
  if (comRetrato) {
    progresso('retrato');
    try {
      const r = await pedirImagem('retrato', promptRetrato(pedido, transparente), [envFicha, ...envUsuario], BRUTO.retrato, 'media', { tipo: 'retrato' });
      const limpo = limparBruto(r.img, r.comAlfa);
      const png = codificarPng(contornoTinta(limitar(limpo, 768), QUADRO.contorno));
      gravar(join(op.saida, 'retrato.png'), png);
      retratoUrl = `${op.urlBase}/retrato.png?v=${hash(png).slice(0, 8)}`;
    } catch (e) {
      rel.erros.push(`retrato: ${(e as Error).message}`);
    }
    feito++;
  } else if (existsSync(join(op.saida, 'retrato.png'))) retratoUrl = `${op.urlBase}/retrato.png`;

  // ----- 4) escala e pés -----
  const escalaRef: Partial<Record<DirecaoSprite, number>> = {};
  for (const d of dirs) {
    const b = brutos.get(chaveQ('parado', d, 0)) ?? brutos.get(chaveQ('parado', d, 1));
    if (b) escalaRef[d] = ALTURA_PX / b.cx[3];
  }
  const finais: { chave: string; pose: PoseSprite; dir: DirecaoSprite; i: number; img: Imagem; q: QuadroSprite; t: Transformacao }[] = [];
  for (const q of lista) {
    const b = brutos.get(q.chave);
    if (!b) continue;
    const proprio = (ALTURA_PX * ALTURA_RELATIVA[q.pose]) / b.cx[3];
    const ref = escalaRef[q.dir] ?? escalaRef.frente ?? proprio;
    let escala = q.pose === 'caido' || Math.abs(proprio / ref - 1) < 0.12 ? ref : proprio;
    let modo: 'ref' | 'proprio' | 'ajuste' = escala === ref ? 'ref' : 'proprio';
    const aj = ajustes[q.chave] ?? ajustes[`${q.pose}-${q.dir}`] ?? {};
    if (aj.escala) { escala *= aj.escala; modo = 'ajuste'; }
    const peBruto: [number, number] = [q.pose === 'caido' ? b.cx[0] + b.cx[2] / 2 : centroPes(b.limpo, b.cx), b.cx[1] + b.cx[3]];
    const destino: [number, number] = [PE[0] + (aj.dx ?? 0) * k, PE[1] + (aj.dy ?? 0) * k];
    // encolhe para caber (nada cortado: arma, capa, cabelo)
    const m = QUADRO.margem * k + QUADRO.contorno * k;
    const caber = Math.min(
      1,
      (destino[0] - m) / Math.max(1, (peBruto[0] - b.cx[0]) * escala),
      (lado - m - destino[0]) / Math.max(1, (b.cx[0] + b.cx[2] - peBruto[0]) * escala),
      (destino[1] - m) / Math.max(1, (peBruto[1] - b.cx[1]) * escala),
    );
    escala *= caber;
    const t: Transformacao = { escala, pe: peBruto, destino };
    let img = posicionar(b.limpo, t, lado);
    img = contornoTinta(img, QUADRO.contorno * k);
    const alturaPx = Math.round(ALTURA_PX * caber);
    const pe: [number, number] = [Math.round(destino[0]), Math.round(destino[1])];
    const yPeito = pe[1] - alturaPx * 0.7;
    const peito: [number, number] = [Math.round(centroLinha(img, yPeito) ?? pe[0]), Math.round(yPeito)];
    const mao = acharMao(img, pe, alturaPx, q.dir);
    rel.quadros.push({ chave: q.chave, escala: Number(escala.toFixed(4)), modo, alturaPx, encolhido: caber < 1 });
    finais.push({ ...q, img, t, q: { arquivo: '', pe, alturaPx, mao, peito } });
  }

  // ----- 5) camadas (cabelo/capa) do parado, no mesmo enquadramento do quadro -----
  const camadasDe = new Map<string, { parte: 'cabelo' | 'capa'; img: Imagem; ancora: [number, number]; balanco: number; atras: boolean }[]>();
  for (const c of camadas) {
    const chave = chaveQ('parado', c.dir, 0);
    const f = finais.find((x) => x.chave === chave);
    const b = brutos.get(chave);
    for (const parte of c.partes) {
      progresso(`camada ${parte} · ${c.dir}`);
      if (f && b) {
        try {
          const r = await pedirImagem(`camada-${parte}-${c.dir}`, promptCamada(pedido, parte, c.dir, transparente), [paraEnvio(b.img), envFicha], BRUTO.quadro, 'media', { tipo: 'camada', parte, dir: c.dir, pose: 'parado', quadro: 0 });
          const img = contornoTinta(posicionar(limparBruto(r.img, r.comAlfa), f.t, lado), QUADRO.contorno * k * 0.5);
          const ancora: [number, number] = parte === 'cabelo' ? [f.q.pe[0], Math.round(f.q.pe[1] - f.q.alturaPx * 0.9)] : [f.q.pe[0], Math.round(f.q.pe[1] - f.q.alturaPx * 0.8)];
          if (!camadasDe.has(chave)) camadasDe.set(chave, []);
          camadasDe.get(chave)!.push({ parte, img, ancora, balanco: parte === 'capa' ? 0.6 : 0.35, atras: parte === 'capa' && c.dir !== 'costas' });
        } catch (e) {
          rel.erros.push(`camada ${parte} ${c.dir}: ${(e as Error).message}`);
        }
      }
      feito++;
    }
  }

  // ----- 6) arquivos: quadros soltos ou atlas -----
  if (op.atlas) {
    const pecas: { img: Imagem; dono: QuadroSprite | CamadaSprite; base?: QuadroSprite }[] = [];
    for (const f of finais) {
      const cx = caixaAlfa(f.img, 0) ?? [0, 0, 1, 1];
      const pad = 2;
      const r: [number, number, number, number] = [Math.max(0, cx[0] - pad), Math.max(0, cx[1] - pad), 0, 0];
      r[2] = Math.min(lado - r[0], cx[2] + pad * 2); r[3] = Math.min(lado - r[1], cx[3] + pad * 2);
      const desl = (p?: [number, number]): [number, number] | undefined => (p ? [p[0] - r[0], p[1] - r[1]] : undefined);
      f.q = { ...f.q, pe: desl(f.q.pe)!, mao: desl(f.q.mao), peito: desl(f.q.peito), rect: r };
      pecas.push({ img: recortar(f.img, r), dono: f.q });
      for (const c of camadasDe.get(f.chave) ?? []) {
        const camada: CamadaSprite = { parte: c.parte, arquivo: '', rect: [...r], ancora: desl(c.ancora)!, balanco: c.balanco, atras: c.atras || undefined };
        (f.q.camadas ??= []).push(camada);
        pecas.push({ img: recortar(c.img, r), dono: camada });
      }
    }
    const pos = empacotar(pecas.map((p) => ({ l: p.img.l, a: p.img.a })));
    const paginas: Imagem[] = [];
    const versoes: string[] = [];
    pos.forEach((p, i) => {
      const pg = (paginas[p.pagina] ??= criar(2048, 2048));
      colar(pg, pecas[i].img, p.x, p.y);
      const d = pecas[i].dono;
      d.arquivo = `${op.urlBase}/atlas-${p.pagina}.png`;
      d.rect = [p.x, p.y, pecas[i].img.l, pecas[i].img.a];
    });
    paginas.forEach((pg, i) => {
      // corta a página até a última linha usada
      const cx = caixaAlfa(pg, 0);
      const util = cx ? recortar(pg, [0, 0, 2048, Math.min(2048, cx[1] + cx[3] + 2)]) : pg;
      const png = codificarPng(util);
      gravar(join(op.saida, `atlas-${i}.png`), png);
      versoes[i] = hash(png).slice(0, 8);
    });
    for (const p of pecas) p.dono.arquivo += `?v=${versoes[Number(/atlas-(\d+)\.png$/.exec(p.dono.arquivo)![1])]}`;
  } else {
    for (const f of finais) {
      const png = codificarPng(f.img);
      gravar(join(op.saida, `${f.chave}.png`), png);
      f.q.arquivo = `${op.urlBase}/${f.chave}.png?v=${hash(png).slice(0, 8)}`;
      for (const c of camadasDe.get(f.chave) ?? []) {
        const arq = `camada-${c.parte}-${f.dir}.png`;
        const png = codificarPng(c.img);
        gravar(join(op.saida, arq), png);
        (f.q.camadas ??= []).push({ parte: c.parte, arquivo: `${op.urlBase}/${arq}?v=${hash(png).slice(0, 8)}`, ancora: c.ancora, balanco: c.balanco, atras: c.atras || undefined });
      }
    }
  }

  // ----- 7) manifesto -----
  const manifesto: ManifestoSprite = { versao: 1, id: pedido.id, nome: pedido.nome, altura: pedido.altura, cor: pedido.cor, retrato: retratoUrl, poses: {} };
  const arqManifesto = join(op.saida, 'manifesto.json');
  // geração parcial (`so`): mantém as poses que já estavam no manifesto anterior
  const anterior = lerJson<ManifestoSprite | null>(arqManifesto, null);
  if (op.so?.length && anterior?.poses) manifesto.poses = anterior.poses;
  for (const pose of poses) for (const dir of dirs) {
    const qs = finais.filter((f) => f.pose === pose && f.dir === dir).sort((a, b) => a.i - b.i);
    if (!qs.length) continue;
    if (qs.length < QUADROS_POSE[pose] && !op.so?.length) rel.erros.push(`${pose}-${dir}: ${qs.length} de ${QUADROS_POSE[pose]} quadros`);
    const pd: PoseDirecao = { quadros: qs.map((f) => f.q), fps: qs.length > 1 ? FPS_POSE[pose] || 8 : 0, laco: POSES_LACO.includes(pose) };
    const imp = IMPACTO[pose];
    if (imp !== undefined && imp < qs.length) pd.impacto = imp;
    (manifesto.poses[pose] ??= {})[dir] = pd;
  }
  const problemas = validarManifesto(manifesto);
  rel.fim = new Date().toISOString();
  rel.segundos = Math.round((Date.now() - inicio) / 100) / 10;
  rel.custoUsd = Math.round(rel.custoUsd * 10000) / 10000;
  if (problemas.length) {
    rel.erros.push(...problemas.map((p) => `manifesto: ${p}`));
    gravar(join(op.saida, 'relatorio.json'), JSON.stringify(rel, null, 1));
    const erro = `manifesto inválido: ${problemas.slice(0, 3).join('; ')}`;
    progresso('falhou', { erro });
    throw new Error(erro);
  }
  gravar(arqManifesto, JSON.stringify(manifesto, null, 1));
  gravar(join(op.saida, 'relatorio.json'), JSON.stringify(rel, null, 1));
  const urlManifesto = `${op.urlBase}/manifesto.json`;
  feito = total;
  progresso('pronto', { manifesto: urlManifesto, erro: rel.erros.length ? rel.erros.slice(0, 3).join('; ') : undefined });
  log(`${pedido.id}: pronto em ${rel.segundos}s · ${rel.geradas} geradas, ${rel.reaproveitadas} reaproveitadas · US$ ${rel.custoUsd.toFixed(3)}${rel.erros.length ? ` · ${rel.erros.length} avisos` : ''}`);
  return { manifesto, urlManifesto, relatorio: rel };
}
