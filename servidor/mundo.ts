// Mundo vivo: patrulha, visão em cone e perseguição dos inimigos do mapa. Lógica pura e determinística
// (sem relógio e sem acaso: recebe `dt` e a função `andavel`).
import type { InimigoMundo, PosJogador, ZonaDef } from '../shared/tipos';

export const VEL_PATRULHA = 1.4; // m/s
export const VEL_CACA = 2.8; // m/s
export const VISAO_DIST = 6; // m
export const VISAO_MEIO_ANGULO = (55 * Math.PI) / 180;
/** dentro deste raio o inimigo percebe mesmo de costas */
export const FARO_DIST = 1.5;
export const PERDE_DIST = 9;
/** distância máxima da origem durante a caça */
export const CORDA = 14;
export const CONTATO = 0.8;
/** segundos sem enxergar ninguém depois de desistir de uma caça */
export const DESCANSO = 2.5;

export type Andavel = (x: number, z: number) => boolean;

/** Estado vivo de um inimigo do mapa. `def` é o que vai para os clientes (x, z, derrotado). */
export interface InimigoVivo {
  def: InimigoMundo;
  /** rota cíclica: a posição de origem seguida dos pontos de `patrulha` */
  rota: { x: number; z: number }[];
  indice: number;
  /** direção do olhar em radianos: (sen, cos) = (x, z) */
  dir: number;
  /** id da ficha perseguida */
  presa?: string;
  descanso: number;
}

export function criarVivos(inimigos: InimigoMundo[], derrotados: readonly string[]): InimigoVivo[] {
  return inimigos.map((i) => {
    const def: InimigoMundo = { ...i, derrotado: i.derrotado || derrotados.includes(i.id) || undefined };
    if (!def.derrotado) delete def.derrotado;
    // a patrulha pode ou não repetir a origem como primeiro ponto: pontos seguidos iguais são fundidos
    const rota = [{ x: i.x, z: i.z }];
    for (const p of i.patrulha ?? []) {
      const ultimo = rota[rota.length - 1];
      if (Math.hypot(p.x - ultimo.x, p.z - ultimo.z) > 0.05) rota.push({ x: p.x, z: p.z });
    }
    const prox = rota[1] ?? rota[0];
    return { def, rota, indice: rota.length > 1 ? 1 : 0, dir: Math.atan2(prox.x - i.x, prox.z - i.z), descanso: 0 };
  });
}

/** Chão padrão quando `shared/zonas` não exporta `andavel`: '.', ',', '=' e '^' são pisáveis.
 *  Tolerante: aceita a célula por piso ou por arredondamento (a convenção de centro da célula é do cliente). */
export function andavelGrade(zona: ZonaDef, x: number, z: number): boolean {
  const celula = (cx: number, cz: number): boolean => {
    const linha = zona.grade[cz];
    const c = linha === undefined ? undefined : linha[cx];
    return c === '.' || c === ',' || c === '=' || c === '^';
  };
  return celula(Math.floor(x), Math.floor(z)) || celula(Math.round(x), Math.round(z));
}

function distancia(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

function difAngulo(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

function linhaLivre(ax: number, az: number, bx: number, bz: number, andavel: Andavel): boolean {
  const d = distancia(ax, az, bx, bz);
  const passos = Math.ceil(d / 0.5);
  for (let i = 1; i < passos; i++) {
    const t = i / passos;
    if (!andavel(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
  }
  return true;
}

function enxerga(v: InimigoVivo, p: PosJogador, andavel: Andavel): boolean {
  const d = distancia(v.def.x, v.def.z, p.x, p.z);
  if (d > VISAO_DIST) return false;
  if (d > FARO_DIST) {
    const ang = Math.atan2(p.x - v.def.x, p.z - v.def.z);
    if (difAngulo(ang, v.dir) > VISAO_MEIO_ANGULO) return false;
  }
  return linhaLivre(v.def.x, v.def.z, p.x, p.z, andavel);
}

/** Anda até `passo` metros na direção do alvo, deslizando nas paredes. Devolve se saiu do lugar. */
function andar(v: InimigoVivo, alvoX: number, alvoZ: number, passo: number, andavel: Andavel): boolean {
  const dx = alvoX - v.def.x;
  const dz = alvoZ - v.def.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return false;
  const k = Math.min(passo, d) / d;
  const nx = v.def.x + dx * k;
  const nz = v.def.z + dz * k;
  v.dir = Math.atan2(dx, dz);
  const candidatos: [number, number][] = [
    [nx, nz],
    [nx, v.def.z],
    [v.def.x, nz],
  ];
  for (const [cx, cz] of candidatos) {
    if ((cx !== v.def.x || cz !== v.def.z) && andavel(cx, cz)) {
      v.def.x = cx;
      v.def.z = cz;
      return true;
    }
  }
  return false;
}

export interface ResultadoPasso {
  /** algum inimigo mudou de posição */
  mudou: boolean;
  /** inimigos em caça que alcançaram a presa */
  contatos: { inimigo: string; ficha: string }[];
}

/** Um passo de simulação dos inimigos. `jogadores` são as posições das fichas que podem ser vistas. */
export function passoInimigos(vivos: InimigoVivo[], jogadores: readonly PosJogador[], andavel: Andavel, dt: number): ResultadoPasso {
  const res: ResultadoPasso = { mudou: false, contatos: [] };
  for (const v of vivos) {
    if (v.def.derrotado) continue;
    if (v.descanso > 0) v.descanso = Math.max(0, v.descanso - dt);

    // caça em curso: confere se a presa ainda vale
    if (v.presa !== undefined) {
      const presa = jogadores.find((p) => p.id === v.presa);
      const origem = v.rota[0];
      if (
        !presa ||
        distancia(v.def.x, v.def.z, presa.x, presa.z) > PERDE_DIST ||
        distancia(v.def.x, v.def.z, origem.x, origem.z) > CORDA
      ) {
        v.presa = undefined;
        v.descanso = DESCANSO;
      }
    }
    // procura presa nova: a mais próxima dentro do cone
    if (v.presa === undefined && v.descanso <= 0) {
      let melhor: PosJogador | undefined;
      let melhorD = Infinity;
      for (const p of jogadores) {
        const d = distancia(v.def.x, v.def.z, p.x, p.z);
        if (d < melhorD && enxerga(v, p, andavel)) {
          melhor = p;
          melhorD = d;
        }
      }
      if (melhor) v.presa = melhor.id;
    }

    if (v.presa !== undefined) {
      const presa = jogadores.find((p) => p.id === v.presa);
      if (!presa) continue;
      if (distancia(v.def.x, v.def.z, presa.x, presa.z) > CONTATO) {
        if (andar(v, presa.x, presa.z, VEL_CACA * dt, andavel)) res.mudou = true;
      }
      if (distancia(v.def.x, v.def.z, presa.x, presa.z) <= CONTATO) res.contatos.push({ inimigo: v.def.id, ficha: presa.id });
      continue;
    }

    // patrulha (ou volta para a origem, se não tem rota)
    const destino = v.rota[v.indice];
    if (distancia(v.def.x, v.def.z, destino.x, destino.z) < 0.1) {
      if (v.rota.length > 1) v.indice = (v.indice + 1) % v.rota.length;
      continue;
    }
    if (andar(v, destino.x, destino.z, VEL_PATRULHA * dt, andavel)) res.mudou = true;
    else if (v.rota.length > 1) v.indice = (v.indice + 1) % v.rota.length; // travou: tenta o próximo ponto
  }
  return res;
}
