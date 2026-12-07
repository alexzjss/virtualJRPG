// Montagem do grafo: índices (porId, filhos), textos dos ramos e o layout definitivo da mandala. Puro e determinístico:
// os mesmos nós na mesma ordem dão sempre as mesmas posições. Tolerante a setores vazios, ids repetidos e
// arestas quebradas (quem reclama dos dados é o validar.ts).
//
// Mandala (dimensionada para ~800 nós): Marcial no miolo (anel interno de 360°); em volta, 11 fatias iguais na ordem de ANEL.
// Ângulo em radianos, x = cos(ang)·raio, y = sin(ang)·raio; a primeira fatia fica centrada em -90° (topo da tela,
// com y para baixo) e as demais seguem no sentido horário.
// - Cada ramo de um setor ocupa uma sub-fatia contígua, de largura proporcional às suas colunas (folhas da árvore).
// - Um anel por nível, quantos níveis a cadeia pedir (medido com 780 nós sintéticos: raio máximo ~1500).
// - Linhas paralelas de infusão trancada (`requerLiberacao` e descendentes) saem da árvore do molde e viram colunas
//   próprias na borda final da sub-fatia do ramo de origem (o ramo do molde).
// - Todo nó do anel fica mais para fora que todos os seus pais; nó do Marcial, mais para fora que os pais do Marcial.
// - Colisão se resolve empurrando para fora: DIST_MIN entre dois nós quaisquer é garantido.
import type { Grafo, NoGrafo, PosNo, RamoInfo, Setor, Vinculo } from '../shared/tipos';

/** Ordem das fatias em volta do Marcial: os 9 Vínculos, com Aura entre indra e fuhaku e Oculto entre shukketsu e tsukuyomi. */
export const ANEL: Setor[] = [
  'kagutsuchi', 'amaterasu', 'atlas', 'susanoo', 'indra', 'aura', 'fuhaku', 'hiruko', 'shukketsu', 'oculto', 'tsukuyomi',
];
/** Distância mínima garantida entre dois nós quaisquer. */
export const DIST_MIN = 60;

const FATIA = (Math.PI * 2) / ANEL.length;
const ANG0 = -Math.PI / 2;
const MIOLO_R0 = 100;      // raio do nível 0 no Marcial
const MIOLO_PASSO = 80;    // raio por nível no Marcial
const ANEL_R0_MIN = 620;   // raio mínimo do nível 0 das fatias
const ANEL_FOLGA = 130;    // espaço entre o último nó do Marcial e o nível 0 das fatias
const ANEL_PASSO = 130;    // raio por nível nas fatias
const FOLGA_PAI = 70;      // o filho fica pelo menos isto além do pai
const EMPURRAO = 20;       // passo radial ao resolver colisão
const BORDA = 0.05;        // rad: recuo da pista de duplas em relação à divisa da fatia (2·BORDA·620 ≥ 60)
const RECUO_PISTA = 0.15;  // rad: recuo dos ramos quando a fatia tem pista de duplas naquele lado
const FOLGA_NUM = 0.01;    // folga numérica sobre DIST_MIN (posições são arredondadas a 2 casas)

const arred = (v: number): number => Math.round(v * 100) / 100;
const paisDe = (no: NoGrafo): string[] => [...(no.requer ?? []), ...(no.requerUm ?? [])];

/** Intervalo angular [ini, fim] da fatia de um setor do anel. */
export function fatiaDoSetor(setor: Setor): { ini: number; fim: number } | undefined {
  const i = ANEL.indexOf(setor);
  if (i < 0) return undefined;
  const centro = ANG0 + i * FATIA;
  return { ini: centro - FATIA / 2, fim: centro + FATIA / 2 };
}

/** Nível radial de cada nó: max(grau − 1, piso, 1 + maior nível dos pais). Cresce com a profundidade e com o grau;
 *  filho fica sempre além dos pais. Arestas quebradas e ciclos são ignorados. */
export function niveis(porId: Record<string, NoGrafo>, piso: Record<string, number> = {}): Record<string, number> {
  const nivel: Record<string, number> = {};
  const aberto = new Set<string>();
  const calc = (id: string): number => {
    const pronto = nivel[id];
    if (pronto !== undefined) return pronto;
    const no = porId[id]!;
    aberto.add(id);
    let n = Math.max(0, (no.grau ?? 1) - 1, piso[id] ?? 0);
    for (const p of paisDe(no)) {
      if (!Object.hasOwn(porId, p) || aberto.has(p)) continue; // aresta quebrada ou ciclo
      n = Math.max(n, calc(p) + 1);
    }
    aberto.delete(id);
    nivel[id] = n;
    return n;
  };
  for (const id of Object.keys(porId)) calc(id);
  return nivel;
}

/** Trancas de cada nó: o próprio `requerLiberacao` mais as herdadas dos pais em `requer` (todos obrigatórios).
 *  Lista vazia = nó livre. Tolera aresta quebrada e ciclo. */
export function trancasDe(porId: Record<string, NoGrafo>): Record<string, Vinculo[]> {
  const saida: Record<string, Vinculo[]> = {};
  const aberto = new Set<string>();
  const calc = (id: string): Vinculo[] => {
    const pronto = saida[id];
    if (pronto) return pronto;
    const no = porId[id]!;
    aberto.add(id);
    const t = new Set<Vinculo>();
    if (no.requerLiberacao !== undefined) t.add(no.requerLiberacao);
    for (const p of no.requer ?? []) {
      if (!Object.hasOwn(porId, p) || aberto.has(p)) continue;
      for (const v of calc(p)) t.add(v);
    }
    aberto.delete(id);
    const lista = [...t];
    saida[id] = lista;
    return lista;
  };
  for (const id of Object.keys(porId)) calc(id);
  return saida;
}

interface Plano { no: NoGrafo; ang: number; nivel: number; r0: number; passo: number }

export function montarGrafo(nos: NoGrafo[], ramos: RamoInfo[] = []): Grafo {
  // ---- índices ----
  const porId: Record<string, NoGrafo> = {};
  const unicos: NoGrafo[] = [];
  for (const no of nos) {
    if (Object.hasOwn(porId, no.id)) continue; // id repetido: vale o primeiro
    porId[no.id] = no;
    unicos.push(no);
  }
  const ordem = new Map<string, number>(unicos.map((n, i) => [n.id, i]));
  const filhos: Record<string, string[]> = {};
  for (const no of unicos) filhos[no.id] = [];
  for (const no of unicos) {
    for (const pai of paisDe(no)) {
      const lista = filhos[pai];
      if (pai !== no.id && lista && Object.hasOwn(porId, pai) && !lista.includes(no.id)) lista.push(no.id);
    }
  }
  const tranca = trancasDe(porId);
  const trancado = (id: string): boolean => tranca[id]!.length > 0;

  // ---- duplas de fatias vizinhas: vão para a pista da borda voltada ao parceiro (triplas ficam no próprio ramo) ----
  /** -1 = borda inicial (setor anterior no anel), +1 = borda final (setor seguinte) */
  const pista = new Map<string, -1 | 1>();
  for (const no of unicos) {
    const parceiro = no.dupla?.parceiro;
    if (no.rel === 'tripla' || no.dupla?.parceiro2 !== undefined) continue;
    if (parceiro === undefined || parceiro === no.id || !Object.hasOwn(porId, parceiro)) continue;
    const a = ANEL.indexOf(no.setor);
    const b = ANEL.indexOf(porId[parceiro]!.setor);
    if (a < 0 || b < 0 || a === b) continue;
    if ((a + 1) % ANEL.length === b) pista.set(no.id, 1);
    else if ((b + 1) % ANEL.length === a) pista.set(no.id, -1);
  }
  /** par espelhado na pista (os dois ficam no mesmo raio) */
  const parDe = (no: NoGrafo): NoGrafo | undefined => {
    if (!pista.has(no.id)) return undefined;
    const par = porId[no.dupla!.parceiro]!;
    return par.dupla?.parceiro === no.id && pista.has(par.id) ? par : undefined;
  };

  // ---- níveis: os dois espelhos de uma pista dividem o nível do mais fundo (e os descendentes acompanham) ----
  const piso: Record<string, number> = {};
  let nivel = niveis(porId, piso);
  for (let volta = 0; volta < 32; volta++) {
    let mudou = false;
    for (const no of unicos) {
      const par = parDe(no);
      if (par && nivel[par.id]! > nivel[no.id]!) { piso[no.id] = nivel[par.id]!; mudou = true; }
    }
    if (!mudou) break;
    nivel = niveis(porId, piso);
  }

  // ---- ângulos: cada ramo ganha uma sub-fatia; dentro dela, árvore radial (folhas em casas, pai no meio dos filhos) ----
  const angulo = new Map<string, number>();
  const planejarSetor = (setor: Setor, ini: number, fim: number): void => {
    const doSetor = unicos.filter(n => n.setor === setor && !pista.has(n.id));
    const ids = new Set(doSetor.map(n => n.id));
    // pai na árvore: nó livre → o pai livre mais fundo do mesmo ramo; nó trancado → o pai trancado mais fundo (segue a
    // linha) ou, na cabeça da linha, o molde (pai mais fundo do setor, de qualquer ramo)
    const paiArv = new Map<string, string>();
    for (const no of doSetor) {
      const cand = paisDe(no).filter(p => ids.has(p) && nivel[p]! < nivel[no.id]!);
      let pref: string[];
      if (trancado(no.id)) pref = cand.some(trancado) ? cand.filter(trancado) : cand;
      else pref = cand.filter(p => porId[p]!.ramo === no.ramo && !trancado(p));
      let pai: string | undefined;
      for (const p of pref) if (pai === undefined || nivel[p]! > nivel[pai]!) pai = p;
      if (pai !== undefined) paiArv.set(no.id, pai);
    }
    /** ramo onde o nó é desenhado: o próprio, ou (linha trancada) o ramo do molde de origem */
    const ramoDesenho = (id: string): string => {
      let a = id;
      while (trancado(a) && paiArv.has(a)) a = paiArv.get(a)!;
      return porId[a]!.ramo;
    };
    // por ramo (na ordem em que aparecem): raízes livres e depois as cabeças de linha trancada, agrupadas por molde
    const filhosArv = new Map<string, string[]>();
    const raizesDe = new Map<string, { livres: string[]; linhas: string[] }>();
    const grupoDe = (ramo: string): { livres: string[]; linhas: string[] } => {
      let g = raizesDe.get(ramo);
      if (!g) { g = { livres: [], linhas: [] }; raizesDe.set(ramo, g); }
      return g;
    };
    for (const no of doSetor) {
      const pai = paiArv.get(no.id);
      const g = grupoDe(ramoDesenho(no.id));
      if (trancado(no.id) && (pai === undefined || !trancado(pai))) g.linhas.push(no.id);
      else if (pai === undefined) g.livres.push(no.id);
      else {
        const irmaos = filhosArv.get(pai);
        if (irmaos) irmaos.push(no.id); else filhosArv.set(pai, [no.id]);
      }
    }
    const idxMolde = (id: string): number => ordem.get(paiArv.get(id) ?? id)!;
    const raizes: string[] = [];
    for (const g of raizesDe.values()) {
      g.linhas.sort((a, b) => idxMolde(a) - idxMolde(b) || ordem.get(a)! - ordem.get(b)!);
      raizes.push(...g.livres, ...g.linhas);
    }
    // folhas em ordem de percurso; como as raízes estão agrupadas por ramo, cada ramo ocupa casas contíguas
    const casa = new Map<string, number>();
    let folhas = 0;
    const percorrer = (id: string): number => {
      const f = filhosArv.get(id);
      if (!f || f.length === 0) { casa.set(id, folhas); return folhas++; }
      const cs = f.map(percorrer);
      const meio = (Math.min(...cs) + Math.max(...cs)) / 2;
      casa.set(id, meio);
      return meio;
    };
    for (const r of raizes) percorrer(r);
    if (folhas === 0) return;
    const largura = (fim - ini) / folhas;
    for (const [id, c] of casa) angulo.set(id, ini + (c + 0.5) * largura);
  };

  planejarSetor('marcial', ANG0, ANG0 + Math.PI * 2);
  for (const setor of ANEL) {
    const { ini, fim } = fatiaDoSetor(setor)!;
    const doSetor = unicos.filter(n => n.setor === setor);
    const temIni = doSetor.some(n => pista.get(n.id) === -1);
    const temFim = doSetor.some(n => pista.get(n.id) === 1);
    const a = ini + (temIni ? RECUO_PISTA : BORDA);
    const b = fim - (temFim ? RECUO_PISTA : BORDA);
    planejarSetor(setor, a, b);
    for (const no of doSetor) {
      const lado = pista.get(no.id);
      if (lado !== undefined) angulo.set(no.id, lado === 1 ? fim - BORDA : ini + BORDA);
    }
  }

  // ---- raios: nível → raio, filho além de todos os pais já postos, colisão resolvida empurrando para fora ----
  const pos: Record<string, PosNo> = {};
  const postos: PosNo[] = [];
  const emXY = (id: string, ang: number, raio: number): PosNo =>
    ({ id, x: arred(Math.cos(ang) * raio), y: arred(Math.sin(ang) * raio), ang, raio });
  const livre = (p: PosNo, outros: PosNo[]): boolean => {
    const min = DIST_MIN + FOLGA_NUM;
    for (const q of outros) {
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      if (dx * dx + dy * dy < min * min) return false;
    }
    return true;
  };
  const fixar = (p: PosNo): void => { pos[p.id] = p; postos.push(p); };
  /** raio desejado: o do nível, ou logo além do pai mais distante já posto (no Marcial só contam pais do Marcial) */
  const raioDesejado = (pl: Plano): number => {
    let r = pl.r0 + pl.nivel * pl.passo;
    for (const p of paisDe(pl.no)) {
      const pp = pos[p];
      if (pp && (pl.no.setor !== 'marcial' || porId[p]!.setor === 'marcial')) r = Math.max(r, pp.raio + FOLGA_PAI);
    }
    return r;
  };
  const idxAnel = (pl: Plano): number => ANEL.indexOf(pl.no.setor);
  const porNivel = (a: Plano, b: Plano): number =>
    a.nivel - b.nivel || idxAnel(a) - idxAnel(b) || a.ang - b.ang || (a.no.id < b.no.id ? -1 : a.no.id > b.no.id ? 1 : 0);
  const plano = (no: NoGrafo, r0: number, passo: number): Plano =>
    ({ no, ang: angulo.get(no.id)!, nivel: nivel[no.id]!, r0, passo });
  /** põe um grupo (1 nó, ou os 2 espelhos de uma pista) no mesmo raio, o primeiro livre a partir do desejado */
  const colocar = (grupo: Plano[]): void => {
    let r = Math.max(...grupo.map(raioDesejado));
    for (;;) {
      const ps = grupo.map(pl => emXY(pl.no.id, pl.ang, r));
      if (ps.every((p, i) => livre(p, postos) && livre(p, ps.slice(0, i)))) { ps.forEach(fixar); return; }
      r += EMPURRAO;
    }
  };

  // passo 1: Marcial no miolo; as fatias começam depois do último nó dele
  const miolo = unicos.filter(n => n.setor === 'marcial' && angulo.has(n.id)).map(n => plano(n, MIOLO_R0, MIOLO_PASSO));
  for (const pl of miolo.sort(porNivel)) colocar([pl]);
  const bordaMiolo = postos.reduce((m, p) => Math.max(m, p.raio), 0);
  const anelR0 = Math.max(ANEL_R0_MIN, Math.ceil((bordaMiolo + ANEL_FOLGA) / 10) * 10);

  // passo 2: o anel inteiro, nível a nível (todo pai tem nível menor: já está posto quando o filho chega)
  const grupos: Plano[][] = [];
  const agrupado = new Set<string>();
  for (const no of unicos) {
    if (no.setor === 'marcial' || !angulo.has(no.id) || agrupado.has(no.id)) continue;
    const grupo = [plano(no, anelR0, ANEL_PASSO)];
    agrupado.add(no.id);
    const par = parDe(no);
    if (par && angulo.has(par.id) && !agrupado.has(par.id)) {
      grupo.push(plano(par, anelR0, ANEL_PASSO));
      agrupado.add(par.id);
    }
    grupos.push(grupo.sort(porNivel));
  }
  const nivelGrupo = (g: Plano[]): number => Math.max(...g.map(pl => pl.nivel));
  grupos.sort((a, b) => nivelGrupo(a) - nivelGrupo(b) || porNivel(a[0]!, b[0]!));
  for (const grupo of grupos) colocar(grupo);

  return { ramos, nos, porId, pos, filhos };
}
