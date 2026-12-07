// Relatório do grafo: `npx tsx grafo/relatorio.ts` (`--curto` omite as cadeias). Por setor: contagens (tipo, rel, grau,
// trancados, numerados, votos), o Estilo numerado e cada linha (ramo) com tema, progressão e as cadeias completas da raiz à
// folha. No fim: mandala, erros e avisos por setor. Sai com código 1 se houver erro.
import { SETORES, type NoGrafo, type Setor } from '../shared/tipos';
import { NOS, RAMOS, avisosDoGrafo, errosDoGrafo, grafo } from './index';
import { trancasDe } from './montar';

const TIPOS: NoGrafo['tipo'][] = ['ataque', 'mental', 'cura', 'suporte', 'forma', 'passiva', 'dominio', 'voto'];
const RELS: NoGrafo['rel'][] = ['raiz', 'evolucao', 'derivada', 'infusao', 'fusao', 'dupla', 'tripla', 'maestria'];
const curto = process.argv.includes('--curto');

function contar<T extends string | number>(itens: T[], chaves: T[]): string {
  const extras = [...new Set(itens)].filter(c => !chaves.includes(c));
  return [...chaves, ...extras]
    .map(c => [c, itens.filter(i => i === c).length] as const)
    .filter(([, n]) => n > 0)
    .map(([c, n]) => `${c} ${n}`)
    .join(' · ') || '—';
}

const linhas: string[] = [];
const diz = (s = ''): void => { linhas.push(s); };
const tranca = trancasDe(grafo.porId);
const paisDe = (no: NoGrafo): string[] => [...(no.requer ?? []), ...(no.requerUm ?? [])];

/** "Nome [grau]" com as marcas: #N forma numerada, E estágio, tranca, voto, choque. */
function rotulo(id: string): string {
  const no = grafo.porId[id]!;
  const marcas: string[] = [];
  if (no.numero !== undefined) marcas.push(`#${no.numero}`);
  if (no.forma?.estagio !== undefined) marcas.push(`estágio ${no.forma.estagio}`);
  if (no.requerLiberacao !== undefined) marcas.push(`tranca ${no.requerLiberacao}`);
  if (no.tipo === 'voto') marcas.push('voto');
  if (no.choque) marcas.push('choque');
  if (no.rel === 'dupla' || no.rel === 'tripla') marcas.push(no.rel);
  return `${no.nome} [${no.grau}${marcas.length > 0 ? `; ${marcas.join(', ')}` : ''}]`;
}

/** Cadeias completas de um ramo: da raiz a cada folha, pela árvore em que o pai é o pai mais fundo do mesmo ramo.
 *  Nó cujo pai está em outro ramo (ou setor) abre cadeia com "(de <pai>)". Tolera ciclo e aresta quebrada. */
function cadeiasDoRamo(nos: NoGrafo[]): string[] {
  const ids = new Set(nos.map(n => n.id));
  const fundo = new Map<string, number>();
  const aberto = new Set<string>();
  const prof = (id: string): number => {
    const pronto = fundo.get(id);
    if (pronto !== undefined) return pronto;
    if (aberto.has(id)) return 0;
    aberto.add(id);
    let p = 0;
    for (const pai of paisDe(grafo.porId[id]!)) if (ids.has(pai) && pai !== id) p = Math.max(p, prof(pai) + 1);
    aberto.delete(id);
    fundo.set(id, p);
    return p;
  };
  const filhos = new Map<string, string[]>();
  const raizes: string[] = [];
  for (const no of nos) {
    let pai: string | undefined;
    for (const p of paisDe(no)) {
      if (!ids.has(p) || p === no.id || prof(p) >= prof(no.id)) continue;
      if (pai === undefined || prof(p) > prof(pai)) pai = p;
    }
    if (pai === undefined) raizes.push(no.id);
    else filhos.set(pai, [...(filhos.get(pai) ?? []), no.id]);
  }
  const saida: string[] = [];
  const descer = (id: string, caminho: string[]): void => {
    const aqui = [...caminho, rotulo(id)];
    const f = filhos.get(id) ?? [];
    if (f.length === 0) saida.push(aqui.join(' → '));
    for (const x of f) descer(x, aqui);
  };
  for (const r of raizes) {
    const fora = paisDe(grafo.porId[r]!).filter(p => Object.hasOwn(grafo.porId, p)).map(p => grafo.porId[p]!.nome);
    descer(r, fora.length > 0 ? [`(de ${fora.join(' + ')})`] : []);
  }
  return saida;
}

diz(`GRAFO DE HABILIDADES: ${NOS.length} nós em ${SETORES.filter(s => NOS.some(n => n.setor === s)).length} de ${SETORES.length} setores`);
diz();

const resumo: string[] = [];
for (const setor of SETORES as Setor[]) {
  const doSetor = NOS.filter(n => n.setor === setor);
  if (doSetor.length === 0) { diz(`== ${setor}: vazio`); diz(); resumo.push(`${setor} 0`); continue; }
  const ramos = [...new Set(doSetor.map(n => n.ramo))];
  const trancados = doSetor.filter(n => (tranca[n.id] ?? []).length > 0);
  const cabecas = doSetor.filter(n => n.requerLiberacao !== undefined && n.rel === 'infusao');
  const numerados = doSetor.filter(n => n.numero !== undefined).sort((a, b) => a.numero! - b.numero!);
  const votos = doSetor.filter(n => n.tipo === 'voto');
  const estagios = doSetor.filter(n => n.forma?.estagio !== undefined).sort((a, b) => a.forma!.estagio! - b.forma!.estagio!);
  resumo.push(`${setor} ${doSetor.length}`);
  diz(`== ${setor}: ${doSetor.length} nós, ${ramos.length} ramos, ${doSetor.filter(n => n.atual).length} atuais, ` +
    `${doSetor.filter(n => n.limite).length} de Limite`);
  diz(`   tipo:  ${contar(doSetor.map(n => n.tipo), TIPOS)}`);
  diz(`   rel:   ${contar(doSetor.map(n => n.rel), RELS)}`);
  diz(`   grau:  ${contar(doSetor.map(n => n.grau as number), [1, 2, 3, 4, 5, 6])}`);
  diz(`   trancados: ${trancados.length} nós em ${cabecas.length} linhas (${contar(cabecas.map(n => n.requerLiberacao!), [])})` +
    ` · numerados: ${numerados.length} · votos: ${votos.length} · estágios: ${estagios.length}` +
    ` · choque: ${doSetor.filter(n => n.choque).length} · triplas: ${doSetor.filter(n => n.rel === 'tripla').length}`);
  if (numerados.length > 0) diz(`   Estilo: ${numerados.map(n => `${n.numero}ª ${n.nome} [${n.grau}]`).join(' · ')}`);
  if (estagios.length > 0) diz(`   Transformação: ${estagios.map(n => `${n.forma!.estagio}. ${n.nome} [${n.grau}]`).join(' → ')}`);
  if (votos.length > 0) diz(`   Votos: ${votos.map(n => `${n.nome} (${n.voto?.restricao.t ?? 'sem restrição'})`).join(' · ')}`);
  for (const ramo of ramos) {
    const doRamo = doSetor.filter(n => n.ramo === ramo);
    const info = RAMOS.find(r => r.setor === setor && r.ramo === ramo);
    diz(`   -- ${ramo} (${doRamo.length} nós): ${info ? info.tema : 'SEM RamoInfo'}`);
    if (curto) continue;
    if (info) diz(`      progressão: ${info.progressao}`);
    for (const c of cadeiasDoRamo(doRamo)) diz(`      ${c}`);
  }
  diz();
}

const ps = Object.values(grafo.pos);
if (ps.length > 0) {
  let menor = Infinity;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    menor = Math.min(menor, Math.hypot(ps[i]!.x - ps[j]!.x, ps[i]!.y - ps[j]!.y));
  }
  const raioMarcial = Math.max(0, ...NOS.filter(n => n.setor === 'marcial').map(n => grafo.pos[n.id]?.raio ?? 0));
  diz(`MANDALA: raio máximo ${Math.round(Math.max(...ps.map(p => p.raio)))}, miolo (Marcial) até ${Math.round(raioMarcial)}, ` +
    `menor distância entre nós ${ps.length > 1 ? menor.toFixed(1) : '—'}`);
  diz();
}

/** Setor de uma mensagem "indra-x: ...", "setor indra: ...", "ramo indra/Ramo: ..." ou "indra: ...". */
function setorDaMensagem(m: string): string {
  const alvo = m.replace(/^(setor|ramo) /, '').replace(/^kit-atual .*/, 'kit');
  return SETORES.find(s => alvo.startsWith(`${s}-`) || alvo.startsWith(`${s}:`) || alvo.startsWith(`${s}/`)) ?? 'geral';
}
function listar(titulo: string, itens: string[]): void {
  diz(`${titulo} (${itens.length})`);
  const grupos = new Map<string, string[]>();
  for (const m of itens) grupos.set(setorDaMensagem(m), [...(grupos.get(setorDaMensagem(m)) ?? []), m]);
  for (const [s, ms] of grupos) {
    diz(`  [${s}] ${ms.length}`);
    for (const m of ms) diz(`    ${m}`);
  }
  diz();
}
const erros = errosDoGrafo();
const alertas = avisosDoGrafo();
listar('ERROS', erros);
listar('AVISOS', alertas);
const porSetor = (itens: string[]): string =>
  SETORES.map(s => [s, itens.filter(m => setorDaMensagem(m) === s).length] as const).filter(([, n]) => n > 0)
    .map(([s, n]) => `${s} ${n}`).join(', ') || 'nenhum';
diz(`RESUMO: ${NOS.length} nós (${resumo.join(', ')}); ${erros.length} erros (${porSetor(erros)}); ` +
  `${alertas.length} avisos (${porSetor(alertas)})`);

console.log(linhas.join('\n'));
if (erros.length > 0) process.exitCode = 1;
