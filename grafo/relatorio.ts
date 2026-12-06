// Relatório do grafo: `npx tsx grafo/relatorio.ts`. Por setor: contagem por tipo, rel e grau, ramos, cadeias mais longas;
// no fim, extensão da mandala, erros e avisos. Sai com código 1 se houver erro.
import { SETORES, type NoGrafo, type Setor } from '../shared/tipos';
import { NOS, grafo } from './index';
import { avisos, validarGrafo } from './validar';

const TIPOS: NoGrafo['tipo'][] = ['ataque', 'mental', 'cura', 'suporte', 'forma', 'passiva', 'dominio'];
const RELS: NoGrafo['rel'][] = ['raiz', 'evolucao', 'derivada', 'infusao', 'fusao', 'dupla', 'maestria'];

function contar<T extends string | number>(itens: T[], chaves: T[]): string {
  const extras = [...new Set(itens)].filter(c => !chaves.includes(c));
  return [...chaves, ...extras]
    .map(c => [c, itens.filter(i => i === c).length] as const)
    .filter(([, n]) => n > 0)
    .map(([c, n]) => `${c} ${n}`)
    .join(' · ') || '—';
}

/** Maior cadeia (em nós) que termina em cada nó, seguindo requer/requerUm. Tolera ciclos e arestas quebradas. */
function cadeias(): Map<string, string[]> {
  const memo = new Map<string, string[]>();
  const aberto = new Set<string>();
  const calc = (id: string): string[] => {
    const pronto = memo.get(id);
    if (pronto) return pronto;
    aberto.add(id);
    let melhor: string[] = [];
    const no = grafo.porId[id]!;
    for (const p of [...no.requer, ...(no.requerUm ?? [])]) {
      if (!Object.hasOwn(grafo.porId, p) || aberto.has(p)) continue;
      const c = calc(p);
      if (c.length > melhor.length) melhor = c;
    }
    aberto.delete(id);
    const cadeia = [...melhor, id];
    memo.set(id, cadeia);
    return cadeia;
  };
  for (const id of Object.keys(grafo.porId)) calc(id);
  return memo;
}

const linhas: string[] = [];
const diz = (s = ''): void => { linhas.push(s); };
const todas = cadeias();
const nomeGrau = (id: string): string => `${grafo.porId[id]!.nome} [${grafo.porId[id]!.grau}]`;

diz(`GRAFO DE HABILIDADES: ${NOS.length} nós em ${SETORES.filter(s => NOS.some(n => n.setor === s)).length} de ${SETORES.length} setores`);
diz();

const resumo: string[] = [];
for (const setor of SETORES as Setor[]) {
  const doSetor = NOS.filter(n => n.setor === setor);
  if (doSetor.length === 0) { diz(`== ${setor}: vazio`); diz(); resumo.push(`${setor} 0`); continue; }
  const ramos = [...new Set(doSetor.map(n => n.ramo))];
  const maior = doSetor.map(n => todas.get(n.id) ?? [n.id]).sort((a, b) => b.length - a.length);
  resumo.push(`${setor} ${doSetor.length}`);
  diz(`== ${setor}: ${doSetor.length} nós, ${ramos.length} ramos, ${doSetor.filter(n => n.atual).length} atuais, ` +
    `${doSetor.filter(n => n.limite).length} de Limite, cadeia máxima ${maior[0]!.length}`);
  diz(`   tipo:  ${contar(doSetor.map(n => n.tipo), TIPOS)}`);
  diz(`   rel:   ${contar(doSetor.map(n => n.rel), RELS)}`);
  diz(`   grau:  ${contar(doSetor.map(n => n.grau as number), [1, 2, 3, 4, 5, 6])}`);
  diz(`   ramos: ${ramos.map(r => `${r} ${doSetor.filter(n => n.ramo === r).length}`).join(' · ')}`);
  // as 3 cadeias mais longas, sem repetir cadeia que é prefixo de outra já mostrada
  const mostradas: string[][] = [];
  for (const c of maior) {
    if (mostradas.length >= 3) break;
    if (mostradas.some(m => c.every((id, i) => m[i] === id))) continue;
    mostradas.push(c);
    diz(`   cadeia (${c.length}): ${c.map(nomeGrau).join(' → ')}`);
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

const erros = validarGrafo(NOS);
const alertas = avisos(NOS);
diz(`ERROS (${erros.length})`);
for (const e of erros) diz(`  ${e}`);
diz();
diz(`AVISOS (${alertas.length})`);
for (const a of alertas) diz(`  ${a}`);
diz();
diz(`RESUMO: ${NOS.length} nós (${resumo.join(', ')}); ${erros.length} erros, ${alertas.length} avisos`);

console.log(linhas.join('\n'));
if (erros.length > 0) process.exitCode = 1;
