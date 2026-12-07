// Simulação de balanceamento: `npx tsx regras/sim.ts [n] [--kit]`.
// Os 3 heróis de exemplo contra encontros do bestiário, com três perfis de timing. Alvos: .devin/skills/regras-combate.
import type { DefInimigo, EstadoBatalha, Ficha, Qualidade, RespostaTiming, Rng, TipoDefesa } from '../shared/tipos';
import { SETORES } from '../shared/tipos';
import { grafo } from '../grafo';
import { fichasExemplo } from '../shared/exemplos';
import { motor, registrarTecnicas } from './index';
import { KIT_TESTE } from './kitTeste';
import { rngSemeado } from './rng';

interface Perfil { nome: string; ataque: [number, number]; defesa: [number, number]; forca: () => number } // [P(perfeito), P(bom)]
export const PERFIS: Perfil[] = [
  { nome: 'nenhum', ataque: [0, 0], defesa: [0, 0], forca: () => 0.3 },
  { nome: 'bom', ataque: [0.15, 0.45], defesa: [0.08, 0.4], forca: () => 0.6 },
  { nome: 'perfeito', ataque: [1, 0], defesa: [1, 0], forca: () => 0.9 },
];
export const ENCONTROS: { nome: string; tipo: 'comum' | 'elite' | 'chefe'; ids: string[] }[] = [
  { nome: 'matilha (2 carniçais + acólito)', tipo: 'comum', ids: ['carnical', 'carnical', 'acolito'] },
  { nome: 'assombração (2 onryō, 2 larvas, carniçal)', tipo: 'comum', ids: ['onryo', 'onryo', 'larva-de-hiruko', 'larva-de-hiruko', 'carnical'] },
  { nome: 'cripta (golem + 2 acólitos)', tipo: 'comum', ids: ['golem-de-selo', 'acolito', 'acolito'] },
  { nome: 'elite: oni + 2 larvas', tipo: 'elite', ids: ['oni-de-clava', 'larva-de-hiruko', 'larva-de-hiruko'] },
  { nome: 'elite: kitsune + 2 onryō', tipo: 'elite', ids: ['kitsune-sombria', 'onryo', 'onryo'] },
  { nome: 'chefe: Satã Renascido', tipo: 'chefe', ids: ['satan-renascido'] },
  // yokai: um encontro por patente
  { nome: 'yokai lacaio (3 hitodama + kappa)', tipo: 'comum', ids: ['hitodama', 'hitodama', 'hitodama', 'kappa-do-brejo'] },
  { nome: 'yokai comum (oni-menor + nure-onna + tengu)', tipo: 'comum', ids: ['oni-menor', 'nure-onna', 'tengu-caido'] },
  { nome: 'yokai elite (tsuchigumo + 2 onryō)', tipo: 'elite', ids: ['tsuchigumo', 'onryo', 'onryo'] },
  { nome: 'chefe: Shuten-dōji', tipo: 'chefe', ids: ['shuten-doji'] },
];

function qualidade(rng: Rng, p: [number, number]): Qualidade {
  const r = rng();
  return r < p[0] ? 'perfeito' : r < p[0] + p[1] ? 'bom' : 'falha';
}

export function herois(usarKit: boolean): Ficha[] {
  const fichas = fichasExemplo(grafo);
  return fichas.map((f) => {
    const combate = f.nos.filter((id) => { const t = motor.tecnica(id); return t && t.tipo !== 'passiva'; });
    if (!usarKit && combate.length >= 3) return f;
    const kit = KIT_TESTE[f.id] ?? [];
    registrarTecnicas(kit);
    return { ...f, nos: kit.map((n) => n.id) };
  });
}

export interface Resultado { fim: EstadoBatalha['fim'] | 'empate'; turnosHerois: number; acoes: number; rodadas: number }

export function lutar(fichas: Ficha[], inimigos: DefInimigo[], perfil: Perfil, semente: number): Resultado {
  const rng = rngSemeado(semente);
  const rngTiming = rngSemeado(semente ^ 0x9e3779b9);
  const { estado: e } = motor.criarBatalha({ id: `sim-${semente}`, herois: fichas, inimigos, cenario: 'sim' }, rng);
  let turnosHerois = 0;
  let acoes = 0;
  while (!e.fim && acoes < 600) {
    const ator = e.combatentes.find((c) => c.id === e.daVez)!;
    const cmd = motor.decidirIA(e, ator.id, rng);
    const tel = motor.telegrafar(e, cmd);
    const respostas: RespostaTiming[] = [];
    for (const id of tel.esperaDe) {
      const r: RespostaTiming = { seq: 0, combatente: id };
      if (id === ator.id) r.ataque = tel.golpes.map(() => qualidade(rngTiming, perfil.ataque));
      else {
        r.defesa = tel.golpes.filter((g) => g.alvo === id).map((g) => {
          const tipo: TipoDefesa = g.defesa ?? (rngTiming() < 0.5 ? 'aparar' : 'esquivar');
          return { tipo, q: qualidade(rngTiming, perfil.defesa) };
        });
      }
      // Choque: o herói martela na força do perfil e resiste (sem técnica `choque` no kit de teste)
      if (tel.choque && (id === ator.id || id === tel.choque.alvo)) {
        r.forca = perfil.forca();
        if (id === tel.choque.alvo) r.choque = '';
      }
      respostas.push(r);
    }
    motor.resolver(e, cmd, respostas, rng);
    acoes++;
    if (ator.lado === 'herois') turnosHerois++;
  }
  return { fim: e.fim ?? 'empate', turnosHerois, acoes, rodadas: e.rodada };
}

/** Problemas nos dados do grafo que o motor não consegue honrar (não derruba nada: a técnica fica bloqueada ou o mod não vale). */
export function avisosDeDados(): string[] {
  const avisos: string[] = [];
  const escopos = /^(forma(:.+)?|arma:(corte|impacto|perfuracao|distancia|desarmado)|ramo:.+|tipo:.+|no:.+)$/;
  const elementosESetores = new Set<string>(['fis', 'frio', ...SETORES]);
  const ramos = new Set(grafo.nos.map((n) => n.ramo));
  for (const no of grafo.nos) {
    const fx = [...(no.efeitos ?? []), ...(no.forma?.fim ?? []), ...(no.dominio?.pulso ?? []), ...(no.passiva?.gatilho?.efeitos ?? []), ...(no.passiva?.amplia?.efeitos ?? [])];
    for (const f of fx) if (f.t === 'invocar' && !motor.inimigo(f.id)) avisos.push("nó '" + no.id + "' campo efeitos.invocar.id: '" + f.id + "' não existe no bestiário");
    const esc = no.passiva?.escopo;
    if (esc && !escopos.test(esc) && !elementosESetores.has(esc) && !ramos.has(esc)) avisos.push("nó '" + no.id + "' campo passiva.escopo: '" + esc + "' não é reconhecido");
    if (no.tipo !== 'passiva' && (no.alvo === 'inimigo' || no.alvo === 'inimigos') && (no.poder ?? 0) > 0 && !no.attr) avisos.push("nó '" + no.id + "' campo attr: ausente em técnica de dano (o motor usa FOR)");
  }
  return avisos;
}

function main(): void {
  const args = process.argv.slice(2);
  const n = Number(args.find((a) => /^\d+$/.test(a)) ?? 300);
  const fichas = herois(args.includes('--kit'));
  console.log(`Simulação: ${n} batalhas por linha. Heróis:`);
  for (const f of fichas) console.log(`  ${f.nome}: ${f.nos.filter((id) => motor.tecnica(id)?.tipo !== 'passiva').length} técnicas, ${f.nos.filter((id) => motor.tecnica(id)?.tipo === 'passiva').length} passivas`);
  const avisos = avisosDeDados();
  console.log('Avisos de dados do grafo: ' + avisos.length);
  for (const a of avisos) console.log('  ' + a);
  console.log('\n| encontro | timing | vitória | turnos dos heróis | rodadas | ações (todos) |');
  console.log('|---|---|---|---|---|---|');
  const resumo = new Map<string, { v: number; t: number; r: number; n: number }>();
  ENCONTROS.forEach((enc, ie) => {
    const defs = enc.ids.map((id) => {
      const d = motor.inimigo(id);
      if (!d) throw new Error(`sim: inimigo '${id}' não existe`);
      return d;
    });
    for (const perfil of PERFIS) {
      let v = 0, t = 0, r = 0, a = 0;
      for (let i = 0; i < n; i++) {
        const res = lutar(fichas, defs, perfil, 1000 * (ie + 1) + i);
        if (res.fim === 'vitoria') v++;
        t += res.turnosHerois; r += res.rodadas; a += res.acoes;
      }
      console.log(`| ${enc.nome} | ${perfil.nome} | ${((100 * v) / n).toFixed(0)}% | ${(t / n).toFixed(1)} | ${(r / n).toFixed(1)} | ${(a / n).toFixed(1)} |`);
      const k = `${enc.tipo} / ${perfil.nome}`;
      const s = resumo.get(k) ?? { v: 0, t: 0, r: 0, n: 0 };
      s.v += v; s.t += t; s.r += r; s.n += n;
      resumo.set(k, s);
    }
  });
  console.log('\n| tipo / timing | vitória | turnos dos heróis | rodadas |');
  console.log('|---|---|---|---|');
  for (const [k, s] of resumo) console.log(`| ${k} | ${((100 * s.v) / s.n).toFixed(0)}% | ${(s.t / s.n).toFixed(1)} | ${(s.r / s.n).toFixed(1)} |`);
}

if (process.argv[1] && /sim\.ts$/.test(process.argv[1])) main();
