// Lógica pura do menu do jogador (sem DOM): abas, agrupamento de técnicas, resumo da build na mandala,
// pontos do radar de atributos e a regra de quando o menu pode abrir. Testada em menu.test.ts.
import type { Atributo, Ficha, Grafo, MotorRegras, NoGrafo, Setor } from '../../shared/tipos';

export type IdAba = 'status' | 'tecnicas' | 'mandala' | 'grupo';
export interface Aba { id: IdAba; kanji: string; nome: string; enquadre: 'corpo' | 'busto' | 'silhueta' | 'grupo' }
/** kanji com sentido correto: 身 (corpo/pessoa), 技 (técnica), 曼荼羅 (mandala), 仲間 (companheiros) */
export const ABAS: Aba[] = [
  { id: 'status', kanji: '身', nome: 'Status', enquadre: 'corpo' },
  { id: 'tecnicas', kanji: '技', nome: 'Técnicas', enquadre: 'busto' },
  { id: 'mandala', kanji: '曼荼羅', nome: 'Mandala', enquadre: 'silhueta' },
  { id: 'grupo', kanji: '仲間', nome: 'Grupo', enquadre: 'grupo' },
];
export const ATRIBUTOS: Atributo[] = ['FOR', 'CON', 'DES', 'AGI', 'INT', 'SAB', 'CAR', 'SOR'];

/** índice circular (o arco gira sem fim) */
export const girar = (i: number, passo: number, n: number): number => (((i + passo) % n) + n) % n;
/** distância com sinal no círculo, de -n/2 a n/2 (posição de cada aba no arco em relação à ativa) */
export function deslocamento(i: number, ativa: number, n: number): number {
  let d = girar(i, -ativa, n);
  if (d > n / 2) d -= n;
  return d;
}

// ---------- quando abre ----------
export interface EstadoAbertura {
  emBatalha: boolean;
  mandalaAberta: boolean;
  /** diálogo, resultado, QTE ou outra tela que já segura o teclado */
  outraTela: boolean;
  temFicha: boolean;
  papel: 'jogador' | 'mestre' | 'offline';
}
export function podeAbrirMenu(e: EstadoAbertura): boolean {
  return !e.emBatalha && !e.mandalaAberta && !e.outraTela && e.temFicha && e.papel !== 'mestre';
}

// ---------- técnicas ----------
export type IdGrupo = 'ativas' | 'passivas' | 'formas' | 'votos';
export interface GrupoTecnicas { id: IdGrupo; nome: string; kanji: string; itens: NoGrafo[] }
const GRUPOS: { id: IdGrupo; nome: string; kanji: string }[] = [
  { id: 'ativas', nome: 'Ativas', kanji: '攻' },
  { id: 'formas', nome: 'Formas', kanji: '型' },
  { id: 'passivas', nome: 'Passivas', kanji: '常' },
  { id: 'votos', nome: 'Votos', kanji: '誓' },
];
const ORDEM_SETOR: Setor[] = ['marcial', 'aura', 'oculto', 'kagutsuchi', 'susanoo', 'atlas', 'indra', 'fuhaku', 'amaterasu', 'tsukuyomi', 'shukketsu', 'hiruko'];
export function grupoDoNo(n: NoGrafo): IdGrupo {
  if (n.tipo === 'passiva') return 'passivas';
  if (n.tipo === 'voto') return 'votos';
  if (n.tipo === 'forma') return 'formas';
  return 'ativas';
}
/** técnicas aprendidas, em grupos (vazios somem); dentro do grupo: Vínculos da ficha primeiro, depois setor, grau e nome */
export function agruparTecnicas(ficha: Ficha, grafo: Grafo): GrupoTecnicas[] {
  const nos = ficha.nos.map((id) => grafo.porId[id]).filter((n): n is NoGrafo => !!n);
  const peso = (s: Setor) => (ficha.vinculos.includes(s as never) ? 0 : 100) + ORDEM_SETOR.indexOf(s);
  return GRUPOS.map((g) => ({
    ...g,
    itens: nos
      .filter((n) => grupoDoNo(n) === g.id)
      .sort((a, b) => peso(a.setor) - peso(b.setor) || a.grau - b.grau || a.nome.localeCompare(b.nome, 'pt-BR')),
  })).filter((g) => g.itens.length > 0);
}

// ---------- mandala: resumo da build ----------
export interface RamoBuild { setor: Setor; ramo: string; tema: string; feitos: number; total: number }
export interface Aprendivel { no: NoGrafo; custo: number }
export interface ResumoBuild {
  ramos: RamoBuild[];
  aprendiveis: Aprendivel[];
  /** setores onde a ficha pode aprender (abertos + Vínculos + liberações) */
  setores: Setor[];
}
const ABERTOS: Setor[] = ['marcial', 'aura', 'oculto'];
export function setoresAcessiveis(f: Ficha): Setor[] {
  const s = new Set<Setor>([...ABERTOS, ...f.vinculos, ...(f.liberados ?? [])]);
  return ORDEM_SETOR.filter((x) => s.has(x));
}
/** ramos em progresso (mais avançados primeiro) e o que dá para aprender já, com o XP livre (mais barato primeiro) */
export function resumirBuild(ficha: Ficha, grafo: Grafo, motor: Pick<MotorRegras, 'podeAprender'>, grupo: Ficha[]): ResumoBuild {
  const tem = new Set(ficha.nos);
  const porRamo = new Map<string, { setor: Setor; ramo: string; feitos: number; total: number }>();
  for (const n of grafo.nos) {
    const k = `${n.setor}|${n.ramo}`;
    let r = porRamo.get(k);
    if (!r) porRamo.set(k, (r = { setor: n.setor, ramo: n.ramo, feitos: 0, total: 0 }));
    r.total++;
    if (tem.has(n.id)) r.feitos++;
  }
  const tema = new Map(grafo.ramos.map((r) => [`${r.setor}|${r.ramo}`, r.tema]));
  const ramos = [...porRamo.entries()]
    .filter(([, r]) => r.feitos > 0)
    .map(([k, r]) => ({ ...r, tema: tema.get(k) ?? '' }))
    .sort((a, b) => b.feitos / b.total - a.feitos / a.total || b.feitos - a.feitos || a.ramo.localeCompare(b.ramo, 'pt-BR'));

  const aprendiveis: Aprendivel[] = [];
  for (const n of grafo.nos) {
    if (tem.has(n.id)) continue;
    // corte barato antes do motor: todos os pais exigidos já aprendidos
    if (!n.requer.every((p) => tem.has(p))) continue;
    if (n.requerUm?.length && !n.requerUm.some((p) => tem.has(p))) continue;
    let r: { ok: boolean; custo: number };
    try {
      r = motor.podeAprender(ficha, n.id, grupo);
    } catch {
      continue;
    }
    if (r.ok) aprendiveis.push({ no: n, custo: r.custo });
  }
  aprendiveis.sort((a, b) => a.custo - b.custo || a.no.grau - b.no.grau || a.no.nome.localeCompare(b.no.nome, 'pt-BR'));
  return { ramos, aprendiveis, setores: setoresAcessiveis(ficha) };
}

// ---------- radar ----------
/** teto do radar: fixo em 20, sobe em degraus de 5 se algum atributo passar (mesma régua para comparar heróis) */
export function escalaRadar(attrs: Record<Atributo, number>): number {
  const m = Math.max(...ATRIBUTOS.map((a) => attrs[a] ?? 0));
  return Math.max(20, Math.ceil(m / 5) * 5);
}
/** vértices do octógono: começa no topo, sentido horário. `k` (0..1) escala os valores (animação de entrada). */
export function pontosRadar(attrs: Record<Atributo, number>, raio: number, escala = escalaRadar(attrs), k = 1): { x: number; y: number }[] {
  return ATRIBUTOS.map((a, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / ATRIBUTOS.length;
    const r = (Math.max(0, Math.min(escala, attrs[a] ?? 0)) / escala) * raio * k;
    return { x: Math.cos(ang) * r, y: Math.sin(ang) * r };
  });
}

/** imagem do herói para o menu: frente, depois retrato; sem imagem = silhueta na cor-tema */
export function imagemHeroi(f: Ficha): string | undefined {
  return f.visual.sprites?.frente || f.visual.sprites?.retrato || undefined;
}
