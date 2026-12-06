// Validação dos dados do grafo. `validarGrafo` devolve erros fatais ("id: problema"); `avisos` devolve o que merece
// atenção mas não impede o jogo. Funções puras: não lançam, não alteram os nós.
import { SETORES, VINCULOS, type NoGrafo, type Setor } from '../shared/tipos';
import kitJson from '../docs/conceitos/kit-atual.json';

/** Técnica do kit atual dos personagens (só o que a validação usa). */
export interface TecnicaKit { name: string; el: string }
export type KitAtual = Record<string, { skills?: TecnicaKit[] }>;

export const KIT_ATUAL: KitAtual = kitJson as unknown as KitAtual;

/** Faixa de XP por grau (docs/DESIGN.md). A validação aceita 20% de folga para cada lado. */
export const XP_POR_GRAU: Record<number, [number, number]> = {
  1: [10, 15], 2: [20, 30], 3: [35, 50], 4: [60, 80], 5: [100, 130], 6: [160, 220],
};
export const TOLERANCIA_XP = 0.2;

/** Setores abertos a todos: podem ser pais de nós de qualquer setor. */
export const SETORES_ABERTOS: Setor[] = ['marcial', 'aura', 'oculto'];

/** Setor onde uma técnica do kit atual deve morar, pelo elemento. `undefined` = elemento sem destino conhecido. */
export function setorDestinoKit(el: string): Setor | undefined {
  if (el === 'indra' || el === 'fuhaku' || el === 'hiruko') return el;
  if (el === 'aura') return 'aura';
  if (el === 'oculto' || el === 'tsukuyomi') return 'oculto';
  if (el === 'fis') return 'marcial';
  return undefined;
}

/** Técnicas do kit sem repetição de nome (várias fichas têm a mesma técnica), na ordem do arquivo. */
export function tecnicasDoKit(kit: KitAtual = KIT_ATUAL): { nome: string; destino: Setor | undefined; el: string }[] {
  const vistos = new Set<string>();
  const saida: { nome: string; destino: Setor | undefined; el: string }[] = [];
  for (const ficha of Object.values(kit)) {
    for (const t of ficha.skills ?? []) {
      if (vistos.has(t.name)) continue;
      vistos.add(t.name);
      saida.push({ nome: t.name, destino: setorDestinoKit(t.el), el: t.el });
    }
  }
  return saida;
}

const pais = (no: NoGrafo): string[] => [...(no.requer ?? []), ...(no.requerUm ?? [])];

/** Primeiro nó de cada id (ids repetidos são erro à parte; o resto da validação usa o primeiro). */
function indexar(nos: NoGrafo[]): Map<string, NoGrafo> {
  const porId = new Map<string, NoGrafo>();
  for (const no of nos) if (!porId.has(no.id)) porId.set(no.id, no);
  return porId;
}

/** Ciclos nas arestas requer/requerUm. Cada ciclo aparece uma vez, como lista de ids na ordem do caminho. */
export function acharCiclos(nos: NoGrafo[]): string[][] {
  const porId = indexar(nos);
  const estado = new Map<string, 1 | 2>(); // 1 = na pilha, 2 = fechado
  const ciclos: string[][] = [];
  const pilha: string[] = [];
  const visitar = (id: string): void => {
    estado.set(id, 1);
    pilha.push(id);
    for (const p of pais(porId.get(id)!)) {
      if (!porId.has(p)) continue;
      const e = estado.get(p);
      if (e === 1) ciclos.push(pilha.slice(pilha.indexOf(p)));
      else if (e === undefined) visitar(p);
    }
    pilha.pop();
    estado.set(id, 2);
  };
  for (const id of porId.keys()) if (!estado.has(id)) visitar(id);
  return ciclos;
}

export function validarGrafo(nos: NoGrafo[], kit: KitAtual = KIT_ATUAL): string[] {
  const erros: string[] = [];
  const erro = (id: string, problema: string): void => { erros.push(`${id}: ${problema}`); };
  const porId = indexar(nos);

  // ---- ids e nomes ----
  const idsVistos = new Set<string>();
  const nomeDe = new Map<string, string>(); // nome → id do primeiro nó
  for (const no of nos) {
    if (idsVistos.has(no.id)) erro(no.id, 'id repetido');
    idsVistos.add(no.id);
    if (!SETORES.includes(no.setor)) erro(no.id, `setor desconhecido '${String(no.setor)}'`);
    else if (!no.id.startsWith(`${no.setor}-`) || no.id.length <= no.setor.length + 1) {
      erro(no.id, `id deve começar com o setor do nó ('${no.setor}-')`);
    }
    const outro = nomeDe.get(no.nome);
    if (outro !== undefined && outro !== no.id) erro(no.id, `nome '${no.nome}' repetido (já usado por ${outro})`);
    else if (outro === undefined) nomeDe.set(no.nome, no.id);
  }

  // ---- por nó ----
  for (const no of porId.values()) {
    const requer = no.requer ?? [];
    const requerUm = no.requerUm ?? [];

    // referências
    const refs: [campo: string, id: string | undefined][] = [
      ...requer.map((p): [string, string] => ['requer', p]),
      ...requerUm.map((p): [string, string] => ['requerUm', p]),
      ['dupla.parceiro', no.dupla?.parceiro],
      ['naForma', no.naForma],
      ['passiva.amplia.no', no.passiva?.amplia?.no],
    ];
    for (const [campo, ref] of refs) {
      if (ref !== undefined && !porId.has(ref)) erro(no.id, `${campo} aponta para '${ref}', que não existe`);
    }
    for (const p of pais(no)) if (p === no.id) erro(no.id, 'o nó exige a si mesmo em requer/requerUm');
    if (no.naForma !== undefined && porId.has(no.naForma) && porId.get(no.naForma)!.tipo !== 'forma') {
      erro(no.id, `naForma aponta para '${no.naForma}', que não é do tipo 'forma'`);
    }

    // raiz se e somente se não tem pais
    const semPais = requer.length === 0 && requerUm.length === 0;
    if (no.rel === 'raiz' && !semPais) erro(no.id, "rel 'raiz' mas tem pais em requer/requerUm");
    if (no.rel !== 'raiz' && semPais) erro(no.id, `rel '${no.rel}' sem pais (requer e requerUm vazios): só 'raiz' pode`);

    // grau em relação aos pais; setor dos pais
    const paisNos = pais(no).map(p => porId.get(p)).filter((p): p is NoGrafo => p !== undefined && p.id !== no.id);
    for (const pai of paisNos) {
      if (no.grau < pai.grau) erro(no.id, `grau ${no.grau} menor que o do pai ${pai.id} (grau ${pai.grau})`);
      if (pai.setor !== no.setor && !SETORES_ABERTOS.includes(pai.setor)) {
        const dica = no.dupla?.parceiro === pai.id ? ' (parceiro de dupla vai só em dupla.parceiro, não em requer)' : '';
        erro(no.id, `pai ${pai.id} é do setor '${pai.setor}': Vínculo alheio é trancado${dica}`);
      }
    }
    if (paisNos.length > 0) {
      const maior = Math.max(...paisNos.map(p => p.grau));
      if (no.grau > maior + 1) erro(no.id, `grau ${no.grau} sobe mais de 1 acima do maior grau dos pais (${maior})`);
    }

    // xp na faixa do grau
    const faixa = XP_POR_GRAU[no.grau];
    if (!faixa) erro(no.id, `grau ${String(no.grau)} inválido (1 a 6)`);
    else {
      const min = faixa[0] * (1 - TOLERANCIA_XP);
      const max = faixa[1] * (1 + TOLERANCIA_XP);
      if (!(no.xp >= min && no.xp <= max)) {
        erro(no.id, `xp ${no.xp} fora da faixa do grau ${no.grau} (${faixa[0]}–${faixa[1]}, tolerância de 20%: ${min}–${max})`);
      }
    }

    // infusão e dupla
    if (no.rel === 'infusao' && no.infusao === undefined) erro(no.id, "rel 'infusao' sem o campo infusao");
    if (no.rel === 'dupla') {
      const parceiro = no.dupla?.parceiro;
      if (parceiro === undefined) erro(no.id, "rel 'dupla' sem dupla.parceiro");
      else {
        const outro = porId.get(parceiro);
        if (outro && outro.dupla?.parceiro !== no.id) {
          erro(no.id, `dupla não espelhada: ${parceiro} não aponta de volta (dupla.parceiro = ${outro.dupla?.parceiro ?? 'ausente'})`);
        }
      }
    }

    // campos por tipo
    if (no.tipo !== 'passiva') {
      if (no.alvo === undefined) erro(no.id, `tipo '${no.tipo}' sem alvo`);
      if (no.anim === undefined) erro(no.id, `tipo '${no.tipo}' sem anim`);
      if (no.grau >= 4 && no.anim !== undefined && !no.anim.cutin && !no.anim.cutscene) {
        erro(no.id, `técnica de combate de grau ${no.grau} sem anim.cutin nem anim.cutscene`);
      }
    }
    if (no.tipo === 'forma' && no.forma === undefined) erro(no.id, "tipo 'forma' sem o campo forma");
    if (no.tipo === 'passiva' && no.passiva === undefined) erro(no.id, "tipo 'passiva' sem o campo passiva");
    if (no.tipo === 'dominio') {
      if (no.dominio === undefined) erro(no.id, "tipo 'dominio' sem o campo dominio");
      if (no.grau !== 6) erro(no.id, `tipo 'dominio' exige grau 6 (está ${no.grau})`);
      if (!no.despertar) erro(no.id, "tipo 'dominio' exige despertar: true");
    }
    if (no.limite && !no.anim?.cutscene) erro(no.id, 'limite: true exige anim.cutscene');
  }

  // ---- ciclos ----
  for (const ciclo of acharCiclos(nos)) {
    erro(ciclo[0]!, `ciclo de pré-requisitos: ${[...ciclo, ciclo[0]!].join(' → ')}`);
  }

  // ---- kit atual ----
  const setoresComNos = new Set<Setor>(nos.map(n => n.setor));
  const porNome = new Map<string, NoGrafo>();
  for (const no of porId.values()) if (!porNome.has(no.nome)) porNome.set(no.nome, no);
  for (const t of tecnicasDoKit(kit)) {
    if (t.destino === undefined) {
      erro(`kit-atual '${t.nome}'`, `elemento '${t.el}' sem setor de destino conhecido`);
      continue;
    }
    if (!setoresComNos.has(t.destino)) continue; // setor ainda não escrito
    const no = porNome.get(t.nome);
    if (!no) {
      erro(`kit-atual '${t.nome}'`, `técnica atual não existe no grafo (esperada no setor '${t.destino}', com este nome exato)`);
      continue;
    }
    if (no.atual !== true) erro(no.id, `técnica do kit atual ('${t.nome}') sem atual: true`);
    if (no.grau > 3) erro(no.id, `técnica do kit atual ('${t.nome}') com grau ${no.grau}: o máximo é 3`);
  }

  return erros;
}

// ---------- avisos (não fatais) ----------

export const TAMANHO_SETOR: [number, number] = [30, 50];
/** Faixas aceitáveis (fração do setor) por grupo de tipo, em volta do alvo do DESIGN.md (40/15/12/20/13). */
export const PROPORCAO_TIPO: { grupo: string; tipos: NoGrafo['tipo'][]; alvo: number; min: number; max: number }[] = [
  { grupo: 'ataques', tipos: ['ataque'], alvo: 0.4, min: 0.25, max: 0.55 },
  { grupo: 'suporte/cura', tipos: ['suporte', 'cura'], alvo: 0.15, min: 0.05, max: 0.3 },
  { grupo: 'formas', tipos: ['forma'], alvo: 0.12, min: 0.04, max: 0.25 },
  { grupo: 'passivas', tipos: ['passiva'], alvo: 0.2, min: 0.08, max: 0.35 },
  { grupo: 'mental/domínio', tipos: ['mental', 'dominio'], alvo: 0.13, min: 0.02, max: 0.3 },
];

export function avisos(nos: NoGrafo[], kit: KitAtual = KIT_ATUAL): string[] {
  const saida: string[] = [];
  const porId = indexar(nos);
  const lista = [...porId.values()];
  const pct = (f: number): string => `${Math.round(f * 100)}%`;

  for (const setor of SETORES) {
    const doSetor = lista.filter(n => n.setor === setor);
    if (doSetor.length === 0) { saida.push(`${setor}: setor vazio`); continue; }
    if (doSetor.length < TAMANHO_SETOR[0] || doSetor.length > TAMANHO_SETOR[1]) {
      saida.push(`${setor}: ${doSetor.length} nós (alvo: ${TAMANHO_SETOR[0]} a ${TAMANHO_SETOR[1]})`);
    }
    // proporções e peças obrigatórias só valem para Vínculos (o alvo do DESIGN.md é "por setor de Vínculo")
    if (!(VINCULOS as Setor[]).includes(setor)) continue;
    if (doSetor.length >= 10) {
      for (const p of PROPORCAO_TIPO) {
        const f = doSetor.filter(n => p.tipos.includes(n.tipo)).length / doSetor.length;
        if (f < p.min || f > p.max) saida.push(`${setor}: ${p.grupo} são ${pct(f)} do setor (alvo ~${pct(p.alvo)})`);
      }
    }
    const dominios = doSetor.filter(n => n.tipo === 'dominio').length;
    if (dominios !== 1) saida.push(`${setor}: ${dominios} Domínios (o alvo é 1 por Vínculo)`);
    const limites = doSetor.filter(n => n.limite).length;
    if (limites < 1) saida.push(`${setor}: nenhum ápice de Limite`);
  }

  // técnica atual sem filho (toda atual deve puxar uma cadeia)
  const temFilho = new Set<string>();
  for (const no of lista) for (const p of pais(no)) temFilho.add(p);
  for (const no of lista) {
    if (no.atual && !temFilho.has(no.id)) saida.push(`${no.id}: técnica atual sem filho (nenhuma cadeia nasce dela)`);
  }

  // nó marcado como atual que não está no kit (provável erro de digitação no nome)
  const nomesKit = new Set(tecnicasDoKit(kit).map(t => t.nome));
  for (const no of lista) {
    if (no.atual && !nomesKit.has(no.nome)) saida.push(`${no.id}: atual: true mas '${no.nome}' não está no kit-atual.json`);
  }

  return saida;
}
