// Utilitários puros das zonas (sem three/DOM): leitura da grade, colisão, altura do chão, validação.
// Convenção: 1 célula = 1 m; a célula (cx, cz) cobre x em [cx, cx+1) e z em [cz, cz+1). Objetos usam coordenadas em metros
// (o centro da célula 3,4 é x=3.5, z=4.5).
import type { ObjetoZona, ZonaDef } from '../tipos';

export const CELULAS_VALIDAS = '.,#~=^ ';
const ANDAVEIS = '.,=^';

/** Caractere da grade na posição (metros). Fora da grade devolve ' ' (vazio). */
export function celula(zona: ZonaDef, x: number, z: number): string {
  const linha = zona.grade[Math.floor(z)];
  if (linha === undefined) return ' ';
  const cx = Math.floor(x);
  if (cx < 0 || cx >= linha.length) return ' ';
  return linha[cx];
}

/** A célula em si permite andar (ignora objetos). */
export function celulaAndavel(zona: ZonaDef, x: number, z: number): boolean {
  return ANDAVEIS.includes(celula(zona, x, z));
}

export function tamanhoZona(zona: ZonaDef): { largura: number; profundidade: number } {
  let largura = 0;
  for (const l of zona.grade) if (l.length > largura) largura = l.length;
  return { largura, profundidade: zona.grade.length };
}

// ---------- pegada (área ocupada) dos objetos ----------
export type Pegada = { forma: 'circulo'; r: number } | { forma: 'caixa'; mx: number; mz: number };

const PEGADAS: Record<ObjetoZona['tipo'], Pegada> = {
  arvore: { forma: 'circulo', r: 0.42 },
  pedra: { forma: 'circulo', r: 0.55 },
  casa: { forma: 'caixa', mx: 2.0, mz: 1.5 },
  tocha: { forma: 'circulo', r: 0.16 },
  bau: { forma: 'caixa', mx: 0.45, mz: 0.32 },
  placa: { forma: 'circulo', r: 0.2 },
  npc: { forma: 'circulo', r: 0.35 },
  portal: { forma: 'circulo', r: 0.9 },
  pilar: { forma: 'circulo', r: 0.45 },
  cristal: { forma: 'circulo', r: 0.4 },
  cerca: { forma: 'caixa', mx: 0.5, mz: 0.1 },
  fogueira: { forma: 'circulo', r: 0.55 },
  estatua: { forma: 'caixa', mx: 0.7, mz: 0.7 },
};
const SOLIDO_PADRAO: Record<ObjetoZona['tipo'], boolean> = {
  arvore: true, pedra: true, casa: true, tocha: true, bau: true, placa: true, npc: true, portal: false,
  pilar: true, cristal: true, cerca: true, fogueira: true, estatua: true,
};

/** Pegada do objeto já com a escala aplicada (eixos locais; `rot` gira em torno de Y como no three). */
export function pegada(o: ObjetoZona): Pegada {
  const p = PEGADAS[o.tipo];
  const e = o.escala ?? 1;
  return p.forma === 'circulo' ? { forma: 'circulo', r: p.r * e } : { forma: 'caixa', mx: p.mx * e, mz: p.mz * e };
}

/** `solido` explícito vence; sem ele vale o padrão do tipo (só o portal é atravessável). */
export function ehSolido(o: ObjetoZona): boolean {
  return o.solido ?? SOLIDO_PADRAO[o.tipo];
}

/** Raio que envolve a pegada (para filtros rápidos e alcance de interação). */
export function raioObjeto(o: ObjetoZona): number {
  const p = pegada(o);
  return p.forma === 'circulo' ? p.r : Math.hypot(p.mx, p.mz);
}

/** Distância com sinal do ponto à pegada do objeto (negativa = dentro). */
export function distanciaObjeto(o: ObjetoZona, x: number, z: number): number {
  const p = pegada(o);
  const dx = x - o.x;
  const dz = z - o.z;
  if (p.forma === 'circulo') return Math.hypot(dx, dz) - p.r;
  const rot = o.rot ?? 0;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const lx = Math.abs(dx * c - dz * s) - p.mx;
  const lz = Math.abs(dx * s + dz * c) - p.mz;
  const fora = Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
  return fora > 0 ? fora : Math.max(lx, lz);
}

const cacheSolidos = new WeakMap<ZonaDef, ObjetoZona[]>();
/** Objetos sólidos da zona (lista em cache; chame `esquecerZona` se editar `zona.objetos` depois). */
export function solidos(zona: ZonaDef): ObjetoZona[] {
  let lista = cacheSolidos.get(zona);
  if (!lista) {
    lista = zona.objetos.filter(ehSolido);
    cacheSolidos.set(zona, lista);
  }
  return lista;
}
export function esquecerZona(zona: ZonaDef): void {
  cacheSolidos.delete(zona);
}

/** Dá para ficar neste ponto? Grade andável e fora da pegada de todo objeto sólido. */
export function andavel(zona: ZonaDef, x: number, z: number): boolean {
  if (!celulaAndavel(zona, x, z)) return false;
  for (const o of solidos(zona)) {
    if (Math.abs(o.x - x) > 3.2 || Math.abs(o.z - z) > 3.2) continue;
    if (distanciaObjeto(o, x, z) < 0) return false;
  }
  return true;
}

/**
 * Altura do chão (m). '^' é degrau alto: a borda de um bloco de '^' (vizinha de chão comum) fica a +0,5 m e o miolo a +1 m,
 * de modo que sempre se sobe em dois degraus de meio metro.
 */
export function alturaChao(zona: ZonaDef, x: number, z: number): number {
  if (celula(zona, x, z) !== '^') return 0;
  const cx = Math.floor(x) + 0.5;
  const cz = Math.floor(z) + 0.5;
  for (const [dx, dz] of VIZINHOS8) {
    const v = celula(zona, cx + dx, cz + dz);
    if (v !== '^' && ANDAVEIS.includes(v)) return 0.5;
  }
  return 1;
}
const VIZINHOS8: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * Colisão de um círculo (raio em m) contra a grade e os objetos sólidos: devolve a posição corrigida (desliza nas paredes).
 * Use a cada passo de movimento: mova e depois resolva.
 */
export function resolverColisao(zona: ZonaDef, x: number, z: number, raio: number): { x: number; z: number } {
  const lista = solidos(zona);
  for (let passo = 0; passo < 3; passo++) {
    let mexeu = false;
    // grade: empurra para fora de cada célula bloqueada em volta
    const x0 = Math.floor(x - raio);
    const x1 = Math.floor(x + raio);
    const z0 = Math.floor(z - raio);
    const z1 = Math.floor(z + raio);
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (celulaAndavel(zona, cx + 0.5, cz + 0.5)) continue;
        const px = Math.max(cx, Math.min(x, cx + 1));
        const pz = Math.max(cz, Math.min(z, cz + 1));
        let dx = x - px;
        let dz = z - pz;
        let d = Math.hypot(dx, dz);
        if (d >= raio) continue;
        if (d < 1e-6) {
          // centro dentro da célula: sai pela face mais próxima
          const esq = x - cx;
          const dir = cx + 1 - x;
          const cima = z - cz;
          const baixo = cz + 1 - z;
          const m = Math.min(esq, dir, cima, baixo);
          if (m === esq) x = cx - raio;
          else if (m === dir) x = cx + 1 + raio;
          else if (m === cima) z = cz - raio;
          else z = cz + 1 + raio;
        } else {
          dx /= d;
          dz /= d;
          x = px + dx * raio;
          z = pz + dz * raio;
          d = raio;
        }
        mexeu = true;
      }
    }
    // objetos sólidos
    for (const o of lista) {
      if (Math.abs(o.x - x) > 3.5 || Math.abs(o.z - z) > 3.5) continue;
      const d = distanciaObjeto(o, x, z);
      if (d >= raio) continue;
      // gradiente numérico da distância: direção de saída
      const e = 0.01;
      let gx = distanciaObjeto(o, x + e, z) - distanciaObjeto(o, x - e, z);
      let gz = distanciaObjeto(o, x, z + e) - distanciaObjeto(o, x, z - e);
      let g = Math.hypot(gx, gz);
      if (g < 1e-6) {
        gx = x - o.x;
        gz = z - o.z;
        g = Math.hypot(gx, gz);
        if (g < 1e-6) {
          gx = 1;
          gz = 0;
          g = 1;
        }
      }
      x += (gx / g) * (raio - d);
      z += (gz / g) * (raio - d);
      mexeu = true;
    }
    if (!mexeu) break;
  }
  return { x, z };
}

/** Há linha de visão entre os dois pontos? Só paredes ('#') e o vazio bloqueiam. */
export function linhaDeVisao(zona: ZonaDef, x0: number, z0: number, x1: number, z1: number): boolean {
  const d = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(d / 0.4));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const c = celula(zona, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
    if (c === '#' || c === ' ') return false;
  }
  return true;
}

/** Células alcançáveis a pé a partir do ponto (4 vizinhos, pelo centro das células). Chave: `cx,cz`. */
export function alcancaveis(zona: ZonaDef, x: number, z: number): Set<string> {
  const visto = new Set<string>();
  const cx0 = Math.floor(x);
  const cz0 = Math.floor(z);
  // a origem conta mesmo que o ponto exato não seja o centro da célula
  if (!andavel(zona, x, z)) return visto;
  const fila: [number, number][] = [[cx0, cz0]];
  visto.add(`${cx0},${cz0}`);
  while (fila.length) {
    const [cx, cz] = fila.pop()!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const nz = cz + dz;
      const k = `${nx},${nz}`;
      if (visto.has(k) || !andavel(zona, nx + 0.5, nz + 0.5)) continue;
      // degrau de mais de meio metro não se sobe
      if (Math.abs(alturaChao(zona, nx + 0.5, nz + 0.5) - alturaChao(zona, cx + 0.5, cz + 0.5)) > 0.6) continue;
      visto.add(k);
      fila.push([nx, nz]);
    }
  }
  return visto;
}

/** Dá para ir a pé de A até perto de B (B ou uma das 8 células vizinhas)? */
export function conectado(zona: ZonaDef, ax: number, az: number, bx: number, bz: number): boolean {
  const alc = alcancaveis(zona, ax, az);
  const cx = Math.floor(bx);
  const cz = Math.floor(bz);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (alc.has(`${cx + dx},${cz + dz}`)) return true;
  return false;
}

/**
 * Confere a zona e devolve a lista de problemas (vazia = válida).
 * `existeZona` (opcional) confere o destino dos portais; `existeInimigo` (opcional) confere os ids do bestiário.
 */
export function validarZona(
  zona: ZonaDef,
  opts?: { existeZona?: (id: string) => boolean; existeInimigo?: (id: string) => boolean },
): string[] {
  const erros: string[] = [];
  if (!zona.id) erros.push('zona sem id');
  if (!zona.nome) erros.push('zona sem nome');
  if (zona.grade.length === 0) erros.push('grade vazia');
  zona.grade.forEach((linha, z) => {
    for (let x = 0; x < linha.length; x++) {
      if (!CELULAS_VALIDAS.includes(linha[x])) erros.push(`célula inválida '${linha[x]}' em ${x},${z}`);
    }
  });
  if (!andavel(zona, zona.entrada.x, zona.entrada.z)) erros.push(`entrada ${zona.entrada.x},${zona.entrada.z} não é andável`);

  const ids = new Set<string>();
  for (const o of zona.objetos) {
    if (ids.has(o.id)) erros.push(`objeto repetido: ${o.id}`);
    ids.add(o.id);
    const c = celula(zona, o.x, o.z);
    if (c === ' ' || c === '#' || c === '~') erros.push(`objeto ${o.id} fora do chão ('${c}')`);
    if ((o.tipo === 'placa' || o.tipo === 'npc') && !o.texto) erros.push(`${o.tipo} ${o.id} sem texto`);
    if (o.tipo === 'portal') {
      if (!o.destino) erros.push(`portal ${o.id} sem destino`);
      else if (opts?.existeZona && !opts.existeZona(o.destino.zona)) erros.push(`portal ${o.id} aponta para zona inexistente: ${o.destino.zona}`);
    }
    if (o.tipo === 'npc' || o.tipo === 'placa' || o.tipo === 'bau' || o.tipo === 'portal') {
      // precisa dar para chegar perto
      if (!conectado(zona, zona.entrada.x, zona.entrada.z, o.x, o.z)) erros.push(`${o.tipo} ${o.id} inalcançável a partir da entrada`);
    }
  }
  const idsInimigos = new Set<string>();
  for (const i of zona.inimigos) {
    if (idsInimigos.has(i.id) || ids.has(i.id)) erros.push(`inimigo com id repetido: ${i.id}`);
    idsInimigos.add(i.id);
    if (!andavel(zona, i.x, i.z)) erros.push(`inimigo ${i.id} em ponto não andável`);
    else if (!conectado(zona, zona.entrada.x, zona.entrada.z, i.x, i.z)) erros.push(`inimigo ${i.id} inalcançável`);
    for (const p of i.patrulha ?? []) if (!andavel(zona, p.x, p.z)) erros.push(`patrulha de ${i.id} passa por ponto não andável ${p.x},${p.z}`);
    if (opts?.existeInimigo) {
      for (const def of [i.def, ...(i.grupo ?? [])]) if (!opts.existeInimigo(def)) erros.push(`inimigo ${i.id}: def desconhecida ${def}`);
    }
    if (i.grupo && !i.grupo.includes(i.def)) erros.push(`inimigo ${i.id}: grupo não inclui a própria def`);
  }
  return erros;
}

// ---------- acaso determinístico ----------
/** Gerador pseudoaleatório determinístico (mulberry32) em [0,1). */
export function criarRng(semente: number): () => number {
  let a = (semente | 0) ^ 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruído de valor estável por célula, em [0,1). */
export function acaso2(x: number, z: number, semente = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(semente | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- tela para desenhar grades por código ----------
/** Grade editável: desenhe com retângulos, discos e pinceladas e converta com `grade()`. */
export class Tela {
  readonly cel: string[][];
  constructor(readonly largura: number, readonly profundidade: number, fundo = '#') {
    this.cel = Array.from({ length: profundidade }, () => Array.from({ length: largura }, () => fundo));
  }
  dentro(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.largura && z < this.profundidade;
  }
  ler(x: number, z: number): string {
    return this.dentro(x, z) ? this.cel[z][x] : ' ';
  }
  /** pinta a célula; `so` limita a troca às células que hoje têm um desses caracteres */
  por(x: number, z: number, c: string, so?: string): void {
    if (!this.dentro(x, z)) return;
    if (so !== undefined && !so.includes(this.cel[z][x])) return;
    this.cel[z][x] = c;
  }
  ret(x: number, z: number, l: number, p: number, c: string, so?: string): void {
    for (let j = z; j < z + p; j++) for (let i = x; i < x + l; i++) this.por(i, j, c, so);
  }
  /** disco com centro em metros (pode ser fracionário) */
  disco(cx: number, cz: number, r: number, c: string, so?: string): void {
    for (let j = Math.floor(cz - r); j <= Math.ceil(cz + r); j++) {
      for (let i = Math.floor(cx - r); i <= Math.ceil(cx + r); i++) {
        if (Math.hypot(i + 0.5 - cx, j + 0.5 - cz) <= r) this.por(i, j, c, so);
      }
    }
  }
  /** pincelada: discos ao longo da linha quebrada */
  traco(pontos: [number, number][], r: number, c: string, so?: string): void {
    for (let k = 0; k + 1 < pontos.length; k++) {
      const [ax, az] = pontos[k];
      const [bx, bz] = pontos[k + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) * 2));
      for (let i = 0; i <= n; i++) this.disco(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, r, c, so);
    }
  }
  /** garante uma moldura de 1 célula com o caractere dado */
  moldura(c: string): void {
    for (let i = 0; i < this.largura; i++) {
      this.cel[0][i] = c;
      this.cel[this.profundidade - 1][i] = c;
    }
    for (let j = 0; j < this.profundidade; j++) {
      this.cel[j][0] = c;
      this.cel[j][this.largura - 1] = c;
    }
  }
  grade(): string[] {
    return this.cel.map((l) => l.join(''));
  }
}

/** Distância de um ponto a uma linha quebrada. */
export function distanciaTraco(pontos: [number, number][], x: number, z: number): number {
  let melhor = Infinity;
  for (let k = 0; k + 1 < pontos.length; k++) {
    const [ax, az] = pontos[k];
    const [bx, bz] = pontos[k + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const c = vx * vx + vz * vz;
    const t = c > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / c)) : 0;
    melhor = Math.min(melhor, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return melhor;
}
