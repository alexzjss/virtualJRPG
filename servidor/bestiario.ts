// Bestiário da campanha no servidor: inimigos/chefes e técnicas próprias criados pelo mestre (editor no jogo ou CLI),
// gravados em <dados>/v2/bestiario.json (gravação atômica, como servidor/persistencia.ts), validados por shared/bestiario.ts
// e registrados no motor (`registrarInimigos`) ao carregar e a cada mudança.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { validarInimigoComTecnicas, type ContextoValidacao, type DadosBestiario } from '../shared/bestiario';
import type { DefInimigo, MotorRegras, NoGrafo } from '../shared/tipos';
import { ErroMesa } from './batalha';

export function arquivoBestiario(dirDados: string): string {
  return join(dirDados, 'v2', 'bestiario.json');
}

/** Lê o arquivo do bestiário (ou vazio). Arquivo ilegível é posto de lado, nunca apagado. */
export function lerBestiario(arquivo: string, log: (t: string) => void = () => {}): DadosBestiario {
  if (!existsSync(arquivo)) return { versao: 1, defs: [], tecnicas: [] };
  try {
    const d = JSON.parse(readFileSync(arquivo, 'utf8')) as DadosBestiario;
    if (d.versao === 1 && Array.isArray(d.defs) && Array.isArray(d.tecnicas)) return d;
    throw new Error('formato inesperado');
  } catch (e) {
    const lado = arquivo.replace(/\.json$/, `.corrompido-${Date.now()}.json`);
    renameSync(arquivo, lado);
    log(`bestiario.json ilegível (${(e as Error).message}); guardado em ${lado}`);
    return { versao: 1, defs: [], tecnicas: [] };
  }
}

export function gravarBestiario(arquivo: string, d: DadosBestiario): void {
  mkdirSync(dirname(arquivo), { recursive: true });
  const tmp = `${arquivo}.tmp`;
  writeFileSync(tmp, JSON.stringify(d, null, 1), 'utf8');
  renameSync(tmp, arquivo);
}

/** Contexto de validação a partir do motor: técnica "fixa" = existe no motor e não é da campanha. */
export function contextoDoMotor(motor: MotorRegras, proprias: () => Set<string>): ContextoValidacao {
  return { tecnicaFixa: (id) => !proprias().has(id) && motor.tecnica(id) !== undefined };
}

export class BestiarioCampanha {
  private dados: DadosBestiario;
  readonly arquivo: string;

  constructor(dirDados: string, private readonly motor: MotorRegras, private readonly log: (t: string) => void = () => {}) {
    this.arquivo = arquivoBestiario(dirDados);
    this.dados = lerBestiario(this.arquivo, log);
    // entradas inválidas no disco (editadas à mão, limites mudaram) ficam de fora do motor, mas não são apagadas
    const ctx = this.ctx();
    const validas = this.dados.defs.filter((d) => {
      const e = validarInimigoComTecnicas(d, [], this.dados.tecnicas, ctx).erros;
      if (e.length) this.log(`bestiário: '${d.id}' ignorado (${e.slice(0, 2).join('; ')})`);
      return !e.length;
    });
    this.registrar(validas);
    if (this.dados.defs.length) this.log(`bestiário da campanha: ${validas.length} inimigos, ${this.dados.tecnicas.length} técnicas próprias`);
  }

  private ctx(): ContextoValidacao {
    return contextoDoMotor(this.motor, () => new Set(this.dados.tecnicas.map((t) => t.id)));
  }
  private registrar(defs = this.dados.defs): void {
    if (!this.motor.registrarInimigos) {
      if (defs.length) this.log('bestiário: o motor não tem registrarInimigos; inimigos da campanha não entram em batalha');
      return;
    }
    this.motor.registrarInimigos(defs, this.dados.tecnicas);
  }

  defs(): DefInimigo[] { return this.dados.defs; }
  tecnicas(): NoGrafo[] { return this.dados.tecnicas; }

  /** Valida e grava (cria ou substitui por id). Técnicas próprias do pacote substituem as de mesmo id. */
  salvar(def: unknown, tecnicas: unknown): DefInimigo {
    const outras = this.dados.tecnicas.filter((t) => !(Array.isArray(tecnicas) && tecnicas.some((n) => (n as NoGrafo)?.id === t.id)));
    const ctx = contextoDoMotor(this.motor, () => new Set([...this.dados.tecnicas.map((t) => t.id)]));
    const r = validarInimigoComTecnicas(def, tecnicas, outras, ctx);
    if (r.erros.length) throw new ErroMesa(`bestiário: ${r.erros.slice(0, 6).join(' · ')}`);
    const d = structuredClone(def) as DefInimigo;
    const defs = this.dados.defs.filter((x) => x.id !== d.id);
    defs.push(d);
    const tecs = [...outras, ...r.tecnicas];
    // técnicas próprias que nenhum inimigo usa mais saem junto
    const usadas = new Set(defs.flatMap((x) => x.nos));
    this.dados = { versao: 1, defs, tecnicas: tecs.filter((t) => usadas.has(t.id)) };
    gravarBestiario(this.arquivo, this.dados);
    this.registrar();
    this.log(`bestiário: '${d.id}' salvo (${d.patente}, ${d.nos.length} técnicas)`);
    return d;
  }

  apagar(id: unknown): void {
    if (typeof id !== 'string' || !this.dados.defs.some((d) => d.id === id)) throw new ErroMesa(`bestiário: inimigo da campanha inexistente (${String(id).slice(0, 40)})`);
    const defs = this.dados.defs.filter((d) => d.id !== id);
    const usadas = new Set(defs.flatMap((x) => x.nos));
    this.dados = { versao: 1, defs, tecnicas: this.dados.tecnicas.filter((t) => usadas.has(t.id)) };
    gravarBestiario(this.arquivo, this.dados);
    this.registrar();
    this.log(`bestiário: '${id}' apagado`);
  }

  /** Sprites prontos: liga o manifesto ao inimigo de mesmo id (se existir e ainda não tiver outro). */
  ligarManifesto(id: string, url: string): boolean {
    const d = this.dados.defs.find((x) => x.id === id);
    if (!d || d.visual.manifesto === url) return false;
    d.visual = { ...d.visual, manifesto: url };
    gravarBestiario(this.arquivo, this.dados);
    this.registrar();
    return true;
  }
}
