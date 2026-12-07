// Validação dos dados do grafo. `validarGrafo` devolve erros fatais ("id: problema"); `avisos` devolve o que merece
// atenção mas não impede o jogo (proporções e peças obrigatórias de conteúdo). Funções puras: não lançam, não alteram os nós.
// Regras por nó valem sempre; regras de conjunto (tamanho de setor e de ramo, nó solto, Estilo de 7 a 10 Formas) só com
// `completo: true`; a cobertura de `RamoInfo` só quando `ramos` é passado. `grafo/index.ts` exporta `errosDoGrafo()` com tudo ligado.
import { SETORES, VINCULOS, type Efeito, type NoGrafo, type RamoInfo, type Setor, type Vinculo } from '../shared/tipos';
import { trancasDe } from './montar';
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

/** Opções das regras de conjunto. */
export interface OpcoesValidacao {
  /** textos dos ramos: cobra um `RamoInfo` por ramo usado (e nenhum sobrando) */
  ramos?: RamoInfo[];
  /** grafo inteiro: cobra tamanho de setor e de ramo, nó solto e o Estilo numerado dos Vínculos */
  completo?: boolean;
}

/** Nós por setor (regra de conjunto). */
export const TAMANHO_SETOR: [number, number] = [60, 70];
/** Nós por ramo (regra de conjunto). */
export const TAMANHO_RAMO: [number, number] = [5, 14];
/** Formas numeradas por Vínculo (regra de conjunto). */
export const FORMAS_NUMERADAS: [number, number] = [7, 10];
/** Grau fixo das triplas. */
export const GRAU_TRIPLA = 5;

const ehVinculo = (s: string | undefined): s is Vinculo => s !== undefined && (VINCULOS as string[]).includes(s);
const espelhos = (no: NoGrafo): string[] => [no.dupla?.parceiro, no.dupla?.parceiro2].filter((x): x is string => x !== undefined);
const temGolpe = (efs: Efeito[] | undefined): boolean => (efs ?? []).some(e => e.t === 'golpe');
const chaveRamo = (setor: string, ramo: string): string => `${setor}/${ramo}`;

export function validarGrafo(nos: NoGrafo[], kit: KitAtual = KIT_ATUAL, op: OpcoesValidacao = {}): string[] {
  const erros: string[] = [];
  const erro = (id: string, problema: string): void => { erros.push(`${id}: ${problema}`); };
  const porId = indexar(nos);
  const trancas = trancasDe(Object.fromEntries(porId));
  const custoNorm = (n: NoGrafo): [number, number, number] => [n.custo?.aura ?? 0, n.custo?.san ?? 0, n.custo?.hpPct ?? 0];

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
    // espelhos de dupla/tripla podem dividir o nome (a tripla tem nome fixo nos três setores)
    const espelhado = outro !== undefined && (espelhos(no).includes(outro) || espelhos(porId.get(outro)!).includes(no.id));
    if (outro !== undefined && outro !== no.id && !espelhado) erro(no.id, `nome '${no.nome}' repetido (já usado por ${outro})`);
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
      ['dupla.parceiro2', no.dupla?.parceiro2],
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
      // a tripla (grau 5 fixo) pode nascer de um nó de grau 3: é a única que salta 2
      const salto = no.rel === 'tripla' ? 2 : 1;
      if (no.grau > maior + salto) erro(no.id, `grau ${no.grau} sobe mais de ${salto} acima do maior grau dos pais (${maior})`);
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

    // tripla: três espelhos mútuos em três setores, grau 5, mesmo poder e custo
    if (no.rel === 'tripla') {
      const p1 = no.dupla?.parceiro;
      const p2 = no.dupla?.parceiro2;
      if (p1 === undefined || p2 === undefined) erro(no.id, "rel 'tripla' sem dupla.parceiro e dupla.parceiro2");
      else if (p1 === p2 || p1 === no.id || p2 === no.id) erro(no.id, 'tripla: dupla.parceiro e dupla.parceiro2 têm de ser dois outros nós, diferentes entre si');
      else {
        const trio = [no.id, p1, p2];
        for (const [campo, pid] of [['dupla.parceiro', p1], ['dupla.parceiro2', p2]] as const) {
          const outro = porId.get(pid);
          if (!outro) continue; // referência quebrada já foi acusada
          if (outro.rel !== 'tripla') erro(no.id, `tripla não espelhada: ${campo} '${pid}' tem rel '${outro.rel}', não 'tripla'`);
          const dele = espelhos(outro);
          if (dele.length !== 2 || !trio.every(x => x === pid || dele.includes(x))) {
            erro(no.id, `tripla não espelhada: ${pid} não aponta para os outros dois (dupla = ${dele.join(', ') || 'ausente'})`);
          }
          if (outro.setor === no.setor) erro(no.id, `tripla: ${campo} '${pid}' é do mesmo setor ('${no.setor}'); os três espelhos ficam em setores diferentes`);
          if (outro.poder !== no.poder) erro(no.id, `tripla: poder ${String(no.poder)} difere do espelho ${pid} (${String(outro.poder)})`);
          if (JSON.stringify(custoNorm(outro)) !== JSON.stringify(custoNorm(no))) {
            erro(no.id, `tripla: custo difere do espelho ${pid} (${JSON.stringify(custoNorm(no))} × ${JSON.stringify(custoNorm(outro))})`);
          }
        }
        const a = porId.get(p1);
        const b = porId.get(p2);
        if (a && b && a.setor === b.setor) erro(no.id, `tripla: os dois parceiros são do mesmo setor ('${a.setor}')`);
      }
      if (no.grau !== GRAU_TRIPLA) erro(no.id, `rel 'tripla' exige grau ${GRAU_TRIPLA} (está ${no.grau})`);
      if (!paisNos.some(p => p.setor === no.setor && (p.grau === 3 || p.grau === 4))) {
        erro(no.id, 'tripla: requer deve ter um nó de grau 3 ou 4 do próprio setor');
      }
    } else if (no.dupla?.parceiro2 !== undefined) erro(no.id, `dupla.parceiro2 só vale em rel 'tripla' (está '${no.rel}')`);

    // liberação: a tranca é de OUTRO Vínculo e nasce numa infusão; os descendentes herdam pelo requer
    const lib = no.requerLiberacao;
    if (lib !== undefined) {
      if (!ehVinculo(lib)) erro(no.id, `requerLiberacao '${String(lib)}' não é um Vínculo`);
      if (lib === no.setor) erro(no.id, `requerLiberacao '${lib}' é o próprio setor do nó: a tranca é sempre de outro Vínculo`);
      const herdada = requer.some(p => porId.has(p) && p !== no.id && (trancas[p] ?? []).includes(lib));
      if (!herdada) {
        if (no.rel !== 'infusao') erro(no.id, `requerLiberacao '${lib}' no primeiro nó da linha exige rel 'infusao' (está '${no.rel}')`);
        else if (no.infusao !== lib) erro(no.id, `requerLiberacao '${lib}' difere de infusao '${String(no.infusao)}' no primeiro nó da linha`);
      }
    }
    if (no.rel === 'infusao' && ehVinculo(no.infusao) && no.infusao !== no.setor && !(trancas[no.id] ?? []).includes(no.infusao)) {
      erro(no.id, `infusão com o Vínculo '${no.infusao}' sem requerLiberacao: '${no.infusao}' (linha trancada)`);
    }

    // forma numerada
    if (no.numero !== undefined) {
      if (!Number.isInteger(no.numero) || no.numero < 1) erro(no.id, `numero ${String(no.numero)} inválido (inteiro a partir de 1)`);
      if (no.tipo === 'passiva' || no.tipo === 'voto') erro(no.id, `numero em nó do tipo '${no.tipo}': Forma numerada é técnica de combate`);
      if (!no.anim?.kanji) erro(no.id, `Forma numerada (numero ${no.numero}) sem anim.kanji`);
    }

    // transformação em estágios: cadeia 1..N por evolucao
    const estagio = no.forma?.estagio;
    if (estagio !== undefined) {
      if (no.tipo !== 'forma') erro(no.id, `forma.estagio em nó do tipo '${no.tipo}'`);
      if (!Number.isInteger(estagio) || estagio < 1) erro(no.id, `forma.estagio ${String(estagio)} inválido (inteiro a partir de 1)`);
      else if (estagio > 1) {
        if (no.rel !== 'evolucao') erro(no.id, `forma.estagio ${estagio} exige rel 'evolucao' do estágio ${estagio - 1} (está '${no.rel}')`);
        if (!paisNos.some(p => p.forma?.estagio === estagio - 1)) {
          erro(no.id, `forma.estagio ${estagio} sem pai em requer com forma.estagio ${estagio - 1} (a cadeia é 1..N sem salto)`);
        }
      }
    }

    // choque: só ataque de alvo único, grau 3 ou mais
    if (no.choque) {
      if (no.tipo !== 'ataque') erro(no.id, `choque em nó do tipo '${no.tipo}': só ataque`);
      if (no.alvo !== 'inimigo') erro(no.id, `choque exige alvo 'inimigo' (está '${String(no.alvo)}')`);
      if (no.grau < 3) erro(no.id, `choque exige grau 3 ou mais (está ${no.grau})`);
    }

    // efeito golpe: só dentro de gatilho de passiva
    const foraDeGatilho: [campo: string, efs: Efeito[] | undefined][] = [
      ['efeitos', no.efeitos], ['forma.fim', no.forma?.fim], ['dominio.pulso', no.dominio?.pulso],
      ['passiva.amplia.efeitos', no.passiva?.amplia?.efeitos],
    ];
    for (const [campo, efs] of foraDeGatilho) {
      if (temGolpe(efs)) erro(no.id, `efeito 'golpe' em ${campo}: só vale em passiva.gatilho.efeitos`);
    }

    // voto
    if (no.tipo === 'voto') {
      if (no.voto === undefined) erro(no.id, "tipo 'voto' sem o campo voto");
      if (no.poder !== undefined && no.poder !== 0) erro(no.id, `tipo 'voto' com poder ${no.poder}: Voto não causa dano`);
      if (no.alvo !== undefined && no.alvo !== 'self') erro(no.id, `tipo 'voto' com alvo '${no.alvo}': Voto não tem alvo (omita ou use 'self')`);
      if (no.anim === undefined) erro(no.id, "tipo 'voto' sem anim");
    } else if (no.voto !== undefined) erro(no.id, `campo voto em nó do tipo '${no.tipo}': só vale em tipo 'voto'`);

    // campos por tipo
    if (no.tipo !== 'passiva' && no.tipo !== 'voto') {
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

  // ---- formas numeradas por setor: 1..N sem buraco nem repetição; o grau não diminui com o número ----
  const lista = [...porId.values()];
  for (const setor of SETORES) {
    const numerados = lista.filter(n => n.setor === setor && Number.isInteger(n.numero) && n.numero! >= 1)
      .sort((a, b) => a.numero! - b.numero!);
    for (let i = 1; i < numerados.length; i++) {
      const ant = numerados[i - 1]!;
      const at = numerados[i]!;
      if (at.numero === ant.numero) erro(at.id, `numero ${at.numero} repetido no setor '${setor}' (já é de ${ant.id})`);
      else if (at.grau < ant.grau) erro(at.id, `numero ${at.numero} com grau ${at.grau}, menor que o da Forma ${ant.numero} (${ant.id}, grau ${ant.grau})`);
    }
    const usados = new Set(numerados.map(n => n.numero!));
    const n = numerados.length > 0 ? numerados[numerados.length - 1]!.numero! : 0;
    const buracos = Array.from({ length: n }, (_, i) => i + 1).filter(i => !usados.has(i));
    if (buracos.length > 0) erro(`setor ${setor}`, `Formas numeradas com buraco: falta(m) ${buracos.join(', ')} (vai até ${n})`);
    if (op.completo && ehVinculo(setor) && lista.some(x => x.setor === setor) && (n < FORMAS_NUMERADAS[0] || n > FORMAS_NUMERADAS[1])) {
      erro(`setor ${setor}`, `${n} Formas numeradas (um Vínculo tem de ${FORMAS_NUMERADAS[0]} a ${FORMAS_NUMERADAS[1]})`);
    }
  }

  // ---- textos dos ramos ----
  const porRamo = new Map<string, NoGrafo[]>();
  for (const no of lista) {
    const k = chaveRamo(no.setor, no.ramo);
    const l = porRamo.get(k);
    if (l) l.push(no); else porRamo.set(k, [no]);
  }
  if (op.ramos) {
    const vistos = new Set<string>();
    for (const r of op.ramos) {
      const k = chaveRamo(r.setor, r.ramo);
      const id = `ramo ${k}`;
      if (vistos.has(k)) erro(id, 'RamoInfo repetido');
      vistos.add(k);
      if (!porRamo.has(k)) erro(id, 'RamoInfo de um ramo que nenhum nó usa (confira o nome do ramo)');
      if (!r.tema?.trim()) erro(id, 'RamoInfo sem tema');
      if (!r.progressao?.trim()) erro(id, 'RamoInfo sem progressao');
    }
    for (const k of porRamo.keys()) {
      if (!vistos.has(k)) erro(`ramo ${k}`, `ramo usado por ${porRamo.get(k)!.length} nó(s) sem RamoInfo (exporte em RAMOS_${k.split('/')[0]!.toUpperCase()})`);
    }
  }

  // ---- regras de conjunto ----
  if (op.completo) {
    for (const setor of SETORES) {
      const q = lista.filter(n => n.setor === setor).length;
      if (q < TAMANHO_SETOR[0] || q > TAMANHO_SETOR[1]) {
        erro(`setor ${setor}`, `${q} nós (o setor tem de ${TAMANHO_SETOR[0]} a ${TAMANHO_SETOR[1]})`);
      }
    }
    for (const [k, l] of porRamo) {
      if (l.length < TAMANHO_RAMO[0] || l.length > TAMANHO_RAMO[1]) {
        erro(`ramo ${k}`, `${l.length} nós (um ramo tem de ${TAMANHO_RAMO[0]} a ${TAMANHO_RAMO[1]})`);
      }
    }
    const temFilho = new Set<string>();
    for (const no of lista) for (const p of pais(no)) if (p !== no.id) temFilho.add(p);
    for (const no of lista) {
      if (pais(no).length === 0 && !temFilho.has(no.id)) erro(no.id, 'nó órfão: sem pais e sem filhos (nenhuma linha passa por ele)');
    }
  }

  return erros;
}

// ---------- avisos (não fatais) ----------

/** Faixas aceitáveis (fração do setor) por grupo de tipo, em volta do alvo do DESIGN.md (40/15/12/20/13). */
export const PROPORCAO_TIPO: { grupo: string; tipos: NoGrafo['tipo'][]; alvo: number; min: number; max: number }[] = [
  { grupo: 'ataques', tipos: ['ataque'], alvo: 0.4, min: 0.25, max: 0.55 },
  { grupo: 'suporte/cura', tipos: ['suporte', 'cura'], alvo: 0.15, min: 0.05, max: 0.3 },
  { grupo: 'formas', tipos: ['forma'], alvo: 0.12, min: 0.04, max: 0.25 },
  { grupo: 'passivas', tipos: ['passiva'], alvo: 0.2, min: 0.08, max: 0.35 },
  { grupo: 'mental/domínio/voto', tipos: ['mental', 'dominio', 'voto'], alvo: 0.13, min: 0.02, max: 0.3 },
];
/** Votos mínimos por setor (os não listados: 1). */
export const VOTOS_MIN: Partial<Record<Setor, number>> = { marcial: 2, oculto: 5 };

const resumoIds = (nos: NoGrafo[]): string => {
  const ids = nos.map(n => n.id);
  return ids.length <= 4 ? ids.join(', ') : `${ids.slice(0, 4).join(', ')} e mais ${ids.length - 4}`;
};

export function avisos(nos: NoGrafo[], kit: KitAtual = KIT_ATUAL): string[] {
  const saida: string[] = [];
  const porId = indexar(nos);
  const lista = [...porId.values()];
  const pct = (f: number): string => `${Math.round(f * 100)}%`;
  const temFilho = new Set<string>();
  for (const no of lista) for (const p of pais(no)) temFilho.add(p);

  for (const setor of SETORES) {
    const doSetor = lista.filter(n => n.setor === setor);
    if (doSetor.length === 0) { saida.push(`${setor}: setor vazio`); continue; }
    const diz = (texto: string): void => { saida.push(`${setor}: ${texto}`); };
    const vinculo = ehVinculo(setor);

    // animação: grau 4+ com cut-in e kanji; grau 6 com cutscene
    const combate = doSetor.filter(n => n.tipo !== 'passiva');
    const semKanji = combate.filter(n => n.grau >= 4 && !n.anim?.kanji);
    if (semKanji.length > 0) diz(`${semKanji.length} técnica(s) de grau 4+ sem anim.kanji (${resumoIds(semKanji)})`);
    const semCutscene = combate.filter(n => n.grau === 6 && !n.anim?.cutscene);
    if (semCutscene.length > 0) diz(`${semCutscene.length} técnica(s) de grau 6 sem anim.cutscene (${resumoIds(semCutscene)})`);

    // linhas trancadas: toda cabeça de linha continua em pelo menos 1 evolução
    const cabecas = doSetor.filter(n => n.requerLiberacao !== undefined && n.rel === 'infusao');
    const semContinuacao = cabecas.filter(n => !temFilho.has(n.id));
    if (semContinuacao.length > 0) diz(`${semContinuacao.length} linha(s) trancada(s) sem evolução que a continue (${resumoIds(semContinuacao)})`);

    // peças obrigatórias (seção 3 da rodada 2); só cobra de setor que já tem corpo
    if (doSetor.length < 10) continue;
    const votos = doSetor.filter(n => n.tipo === 'voto').length;
    const votosMin = VOTOS_MIN[setor] ?? 1;
    if (votos < votosMin) diz(`${votos} Voto(s) (o mínimo é ${votosMin})`);
    const triplas = doSetor.filter(n => n.rel === 'tripla').length;
    if (triplas !== 1) diz(`${triplas} triplas (o alvo é 1 por setor)`);
    const estagios = new Set(doSetor.map(n => n.forma?.estagio).filter((e): e is number => e !== undefined));
    const formasEstagio = doSetor.filter(n => n.forma?.estagio !== undefined);

    if (setor === 'aura') {
      if (!doSetor.some(n => n.choque)) diz('nenhuma técnica com choque');
      if (!doSetor.some(n => (n.efeitos ?? []).some(e => e.t === 'uniao'))) diz("nenhuma técnica com efeito 'uniao' (carga de grupo)");
      const faltam = VINCULOS.filter(v => !cabecas.some(n => n.requerLiberacao === v));
      if (faltam.length > 0) diz(`matriz de infusões incompleta: sem linha trancada de ${faltam.join(', ')}`);
      if (![1, 2, 3].every(e => estagios.has(e))) diz('transformação sem os estágios 1, 2 e 3');
    }
    if (setor === 'marcial' && ![1, 2, 3, 4, 5].every(e => estagios.has(e))) diz('Portões sem os estágios 1 a 5');
    if (setor === 'oculto') {
      const tipos = new Set(doSetor.map(n => n.voto?.restricao.t).filter(t => t !== undefined));
      if (tipos.size < votos) diz(`Votos repetem tipo de restrição (${votos} Votos, ${tipos.size} tipos)`);
    }
    if (!vinculo) continue;

    for (const p of PROPORCAO_TIPO) {
      const f = doSetor.filter(n => p.tipos.includes(n.tipo)).length / doSetor.length;
      if (f < p.min || f > p.max) diz(`${p.grupo} são ${pct(f)} do setor (alvo ~${pct(p.alvo)})`);
    }
    const dominios = doSetor.filter(n => n.tipo === 'dominio').length;
    if (dominios !== 1) saida.push(`${setor}: ${dominios} Domínios (o alvo é 1 por Vínculo)`);
    const limites = doSetor.filter(n => n.limite).length;
    if (limites < 1) saida.push(`${setor}: nenhum ápice de Limite`);

    const numerados = doSetor.filter(n => n.numero !== undefined).sort((a, b) => a.numero! - b.numero!);
    const ultima = numerados[numerados.length - 1];
    if (ultima && ultima.grau < 5) diz(`a última Forma numerada (${ultima.id}, grau ${ultima.grau}) não é ápice (grau 5 ou 6)`);
    if (![1, 2, 3].every(e => estagios.has(e))) diz('transformação sem os estágios 1, 2 e 3');
    const semSan = formasEstagio.filter(n => n.forma?.dreno?.rec !== 'san');
    if (semSan.length > 0) diz(`forma(s) em estágio sem dreno de Sanidade (${resumoIds(semSan)})`);
    const semFim = formasEstagio.filter(n => (n.forma?.fim ?? []).length === 0);
    if (semFim.length > 0) diz(`forma(s) em estágio sem sequela em forma.fim (${resumoIds(semFim)})`);
    const idsEstagio = new Set(formasEstagio.map(n => n.id));
    if (formasEstagio.length > 0 && !doSetor.some(n => n.naForma !== undefined && idsEstagio.has(n.naForma))) {
      diz('nenhuma técnica naForma ligada à transformação em estágios');
    }
    const reacoes = doSetor.filter(n => {
      const g = n.passiva?.gatilho;
      return g !== undefined && (g.em === 'aparoPerfeito' || g.em === 'esquivaPerfeita') && temGolpe(g.efeitos);
    }).length;
    if (reacoes < 1) diz("nenhuma Reação (passiva com gatilho aparoPerfeito/esquivaPerfeita e efeito 'golpe')");
    if (!doSetor.some(n => n.choque)) diz('nenhuma técnica com choque');
    if (cabecas.length < 3) diz(`${cabecas.length} linhas de infusão trancadas (o mínimo é 3, a partir de 2 moldes)`);
  }

  // técnica atual sem filho (toda atual deve puxar uma cadeia)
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
