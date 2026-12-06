// Montagem do grafo: índices (porId, filhos) e o layout definitivo da mandala. Puro e determinístico:
// os mesmos nós na mesma ordem dão sempre as mesmas posições. Tolerante a setores vazios, ids repetidos e
// arestas quebradas (quem reclama dos dados é o validar.ts).
//
// Mandala: Marcial no miolo (anel interno de 360°); em volta, 11 fatias iguais na ordem de ANEL.
// Ângulo em radianos, x = cos(ang)·raio, y = sin(ang)·raio; a primeira fatia fica centrada em -90° (topo da tela,
// com y para baixo) e as demais seguem no sentido horário.
import type { Grafo, NoGrafo, PosNo, Setor } from '../shared/tipos';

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
const FOLGA_PAI = 70;      // o filho fica pelo menos isto além do pai (mesmo setor)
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

/** Nível radial de cada nó: max(grau − 1, 1 + maior nível dos pais). Cresce com a profundidade e com o grau;
 *  filho fica sempre além dos pais. Arestas quebradas e ciclos são ignorados. */
export function niveis(porId: Record<string, NoGrafo>): Record<string, number> {
  const nivel: Record<string, number> = {};
  const aberto = new Set<string>();
  const calc = (id: string): number => {
    const pronto = nivel[id];
    if (pronto !== undefined) return pronto;
    const no = porId[id]!;
    aberto.add(id);
    let n = Math.max(0, (no.grau ?? 1) - 1);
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

interface Plano { no: NoGrafo; ang: number; nivel: number; r0: number; passo: number }

export function montarGrafo(nos: NoGrafo[]): Grafo {
  // ---- índices ----
  const porId: Record<string, NoGrafo> = {};
  const unicos: NoGrafo[] = [];
  for (const no of nos) {
    if (Object.hasOwn(porId, no.id)) continue; // id repetido: vale o primeiro
    porId[no.id] = no;
    unicos.push(no);
  }
  const filhos: Record<string, string[]> = {};
  for (const no of unicos) filhos[no.id] = [];
  for (const no of unicos) {
    for (const pai of paisDe(no)) {
      const lista = filhos[pai];
      if (pai !== no.id && lista && Object.hasOwn(porId, pai) && !lista.includes(no.id)) lista.push(no.id);
    }
  }
  const nivel = niveis(porId);

  // ---- duplas de fatias vizinhas: vão para a pista da borda voltada ao parceiro ----
  /** -1 = borda inicial (setor anterior no anel), +1 = borda final (setor seguinte) */
  const pista = new Map<string, -1 | 1>();
  for (const no of unicos) {
    const parceiro = no.dupla?.parceiro;
    if (parceiro === undefined || parceiro === no.id || !Object.hasOwn(porId, parceiro)) continue;
    const a = ANEL.indexOf(no.setor);
    const b = ANEL.indexOf(porId[parceiro]!.setor);
    if (a < 0 || b < 0 || a === b) continue;
    if ((a + 1) % ANEL.length === b) pista.set(no.id, 1);
    else if ((b + 1) % ANEL.length === a) pista.set(no.id, -1);
  }

  // ---- ângulos: cada ramo ganha uma sub-fatia; dentro dela, árvore radial (folhas em casas, pai no meio dos filhos) ----
  const angulo = new Map<string, number>();
  const planejarSetor = (setor: Setor, ini: number, fim: number): void => {
    const doSetor = unicos.filter(n => n.setor === setor && !pista.has(n.id));
    const ramos = new Map<string, NoGrafo[]>();
    for (const no of doSetor) {
      const lista = ramos.get(no.ramo);
      if (lista) lista.push(no); else ramos.set(no.ramo, [no]);
    }
    // floresta de cada ramo: o pai na árvore é o pai mais fundo do mesmo ramo
    const filhosArv = new Map<string, string[]>();
    const raizes: string[] = [];
    for (const lista of ramos.values()) {
      const ids = new Set(lista.map(n => n.id));
      for (const no of lista) {
        let pai: string | undefined;
        for (const p of paisDe(no)) {
          if (!ids.has(p) || nivel[p]! >= nivel[no.id]!) continue;
          if (pai === undefined || nivel[p]! > nivel[pai]!) pai = p;
        }
        if (pai === undefined) raizes.push(no.id);
        else {
          const irmaos = filhosArv.get(pai);
          if (irmaos) irmaos.push(no.id); else filhosArv.set(pai, [no.id]);
        }
      }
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
    planejarSetor(setor, ini + (temIni ? RECUO_PISTA : BORDA), fim - (temFim ? RECUO_PISTA : BORDA));
    for (const no of doSetor) {
      const lado = pista.get(no.id);
      if (lado !== undefined) angulo.set(no.id, lado === 1 ? fim - BORDA : ini + BORDA);
    }
  }

  // ---- raios: nível → raio, filho além do pai, colisão resolvida empurrando para fora ----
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
  /** raio desejado: o do nível, ou logo além do pai mais distante já posto no mesmo setor */
  const raioDesejado = (pl: Plano): number => {
    let r = pl.r0 + pl.nivel * pl.passo;
    for (const p of paisDe(pl.no)) {
      const pp = pos[p];
      if (pp && porId[p]!.setor === pl.no.setor) r = Math.max(r, pp.raio + FOLGA_PAI);
    }
    return r;
  };
  const porNivel = (a: Plano, b: Plano): number =>
    a.nivel - b.nivel || a.ang - b.ang || (a.no.id < b.no.id ? -1 : a.no.id > b.no.id ? 1 : 0);
  const planos = (setor: Setor, r0: number, passo: number, naPista: boolean): Plano[] =>
    unicos
      .filter(n => n.setor === setor && pista.has(n.id) === naPista && angulo.has(n.id))
      .map(no => ({ no, ang: angulo.get(no.id)!, nivel: nivel[no.id]!, r0, passo }));
  const colocar = (lista: Plano[]): void => {
    for (const pl of lista.sort(porNivel)) {
      let r = raioDesejado(pl);
      let p = emXY(pl.no.id, pl.ang, r);
      while (!livre(p, postos)) { r += EMPURRAO; p = emXY(pl.no.id, pl.ang, r); }
      fixar(p);
    }
  };

  // passo 1: Marcial no miolo; as fatias começam depois do último nó dele
  colocar(planos('marcial', MIOLO_R0, MIOLO_PASSO, false));
  const bordaMiolo = postos.reduce((m, p) => Math.max(m, p.raio), 0);
  const anelR0 = Math.max(ANEL_R0_MIN, Math.ceil((bordaMiolo + ANEL_FOLGA) / 10) * 10);
  for (const setor of ANEL) colocar(planos(setor, anelR0, ANEL_PASSO, false));

  // passo 2: pistas de dupla. Os dois espelhos ficam no mesmo raio, frente a frente na divisa.
  const grupos: Plano[][] = [];
  const agrupado = new Set<string>();
  for (const setor of ANEL) {
    for (const pl of planos(setor, anelR0, ANEL_PASSO, true)) {
      if (agrupado.has(pl.no.id)) continue;
      const grupo = [pl];
      agrupado.add(pl.no.id);
      const par = porId[pl.no.dupla!.parceiro]!;
      if (par.dupla?.parceiro === pl.no.id && pista.has(par.id) && !agrupado.has(par.id)) {
        grupo.push({ no: par, ang: angulo.get(par.id)!, nivel: nivel[par.id]!, r0: anelR0, passo: ANEL_PASSO });
        agrupado.add(par.id);
      }
      grupos.push(grupo);
    }
  }
  const nivelGrupo = (g: Plano[]): number => Math.max(...g.map(pl => pl.nivel));
  grupos.sort((a, b) => nivelGrupo(a) - nivelGrupo(b) || porNivel(a[0]!, b[0]!));
  for (const grupo of grupos) {
    let r = Math.max(...grupo.map(raioDesejado));
    for (;;) {
      const ps = grupo.map(pl => emXY(pl.no.id, pl.ang, r));
      if (ps.every((p, i) => livre(p, postos) && livre(p, ps.slice(0, i)))) { ps.forEach(fixar); break; }
      r += EMPURRAO;
    }
  }

  return { nos, porId, pos, filhos };
}
