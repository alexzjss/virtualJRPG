// Coreografia por família de animação: movimento do Rig (as de contato vão até o alvo e voltam; as de distância conjuram),
// efeitos da família × elemento e o instante de impacto T de cada batida.
import * as THREE from 'three';
import type { AnimNome, Rig } from '../nucleo/contratos';
import type { CameraAnim, Elemento, FamiliaAnim, Lado } from '../../shared/tipos';
import type { Corpo } from './camera';
import type { Relogio } from './util';
import { fxImpacto, fxPreparo, fxTrajeto, type AuraViva, type DadosGolpe, type Pecas } from './vfx';

/** combatente em cena */
export interface Ator {
  id: string;
  nome: string;
  lado: Lado;
  rig: Rig;
  /** posição de formação */
  casa: THREE.Vector3;
  escala: number;
  raio: number;
  corpo: Corpo;
  cor: string;
  retrato?: string;
  vivo: boolean;
  quebrado: boolean;
  /** tinta persistente (quebrado, aflição); null = nenhuma */
  tintaBase: { cor: string; forca: number } | null;
  auraForma?: AuraViva;
  noForma?: string;
  /** estágio da transformação ativa (0 = nenhuma): engrossa o rastro e carrega a tinta no corpo */
  estagio?: number;
  corForma?: string;
  auraLimite?: AuraViva;
  marcas: THREE.Group;
  conds: string[];
  /** fora de casa (foi até o alvo) */
  longe: boolean;
}

export interface DefFamilia {
  /** vai até o alvo */
  contato: boolean;
  preparo: AnimNome;
  golpe: AnimNome;
  /** trilho de câmera padrão quando a técnica não define `anim.camera` */
  camera: CameraAnim;
  /** segundos entre o disparo do movimento/projétil e o impacto */
  ataque: number;
  som: string;
  tremor: number;
  hitstop: number;
  /** ofensiva: o alvo reage ao impacto (as de suporte não piscam nem tremem) */
  ofensiva: boolean;
}

const f = (contato: boolean, preparo: AnimNome, golpe: AnimNome, camera: CameraAnim, ataque: number, som: string, tremor: number, hitstop: number, ofensiva = true): DefFamilia =>
  ({ contato, preparo, golpe, camera, ataque, som, tremor, hitstop, ofensiva });

/** as 18 famílias */
export const FAMILIAS: Record<FamiliaAnim, DefFamilia> = {
  corte: f(true, 'guarda', 'ataque', 'lateral', 0.18, 'fx/corte', 0.22, 80),
  soco: f(true, 'guarda', 'ataque', 'ombro', 0.16, 'fx/impacto', 0.28, 100),
  chute: f(true, 'guarda', 'ataque', 'lateral', 0.2, 'fx/impacto', 0.26, 90),
  agarrao: f(true, 'guarda', 'ataque', 'aproximacao', 0.26, 'fx/impacto', 0.42, 120),
  investida: f(true, 'investida', 'ataque', 'travelling', 0.2, 'fx/corte', 0.35, 110),
  projetil: f(false, 'conjurar', 'ataque', 'ombro', 0.3, 'fx/impacto', 0.2, 70),
  rajada: f(false, 'conjurar', 'ataque', 'travelling', 0.32, 'fx/impacto', 0.18, 60),
  raio: f(false, 'conjurar', 'conjurar', 'corte-seco', 0.08, 'fx/impacto-forte', 0.35, 110),
  onda: f(false, 'conjurar', 'ataque', 'lateral', 0.34, 'fx/impacto', 0.3, 90),
  area: f(false, 'conjurar', 'conjurar', 'aerea', 0.12, 'fx/impacto-forte', 0.45, 120),
  selo: f(false, 'conjurar', 'conjurar', 'aproximacao', 0.1, 'fx/buff', 0.12, 60),
  buff: f(false, 'conjurar', 'conjurar', 'orbita', 0.1, 'fx/buff', 0, 0, false),
  forma: f(false, 'conjurar', 'erguer', 'orbita', 0.1, 'fx/forma', 0.3, 80, false),
  cura: f(false, 'conjurar', 'conjurar', 'aproximacao', 0.1, 'fx/cura', 0, 0, false),
  ritual: f(false, 'conjurar', 'conjurar', 'orbita', 0.12, 'fx/dominio', 0.3, 100),
  dominio: f(false, 'conjurar', 'conjurar', 'aerea', 0.15, 'fx/dominio', 0.5, 120),
  invocacao: f(false, 'conjurar', 'conjurar', 'travelling', 0.34, 'fx/forma', 0.35, 100),
  tiro: f(false, 'guarda', 'ataque', 'ombro', 0.05, 'fx/impacto', 0.15, 60),
};
export const LISTA_FAMILIAS = Object.keys(FAMILIAS) as FamiliaAnim[];
/** famílias em que alvos diferentes são atingidos de uma vez */
export const FAMILIAS_GRUPO: ReadonlySet<FamiliaAnim> = new Set(['area', 'onda', 'dominio', 'ritual', 'buff', 'cura', 'forma', 'selo']);

export interface Palco {
  relogio: Relogio;
  pecas: Pecas;
  som(nome: string, volume?: number): void;
}

/** toca uma animação do rig sem deixar rejeição solta */
export function tocar(rig: Rig, anim: AnimNome, velocidade?: number, variante?: number): void {
  try {
    void rig.tocar(anim, { velocidade, variante }).catch(() => {});
  } catch {
    /* rig descartado no meio da ação */
  }
}

const _v = new THREE.Vector3();
function dadosGolpe(ator: Ator, alvos: Ator[], el: Elemento, i: number, forca = 1): DadosGolpe {
  const alvo0 = alvos[0] ?? ator;
  return {
    el,
    mao: ator.rig.ancora('mao', new THREE.Vector3()),
    chaoAtor: new THREE.Vector3(ator.rig.raiz.position.x, 0.02, ator.rig.raiz.position.z),
    origem: ator.casa.clone(),
    escalaAtor: ator.escala,
    alvos: alvos.map((a) => ({
      peito: a.rig.ancora('peito', new THREE.Vector3()),
      chao: new THREE.Vector3(a.rig.raiz.position.x, 0.02, a.rig.raiz.position.z),
      escala: a.escala,
    })),
    i,
    forca,
    rotY: Math.atan2(alvo0.rig.raiz.position.x - ator.rig.raiz.position.x, alvo0.rig.raiz.position.z - ator.rig.raiz.position.z),
  };
}

/** ponto de contato diante dos alvos (centro do grupo), vindo da direção do ator */
function pontoContato(ator: Ator, alvos: Ator[], alem = false): THREE.Vector3 {
  const c = new THREE.Vector3();
  let raio = 0.4;
  for (const a of alvos) {
    c.add(a.rig.raiz.position);
    raio = Math.max(raio, a.raio);
  }
  c.multiplyScalar(1 / Math.max(1, alvos.length));
  const d = _v.set(c.x - ator.casa.x, 0, c.z - ator.casa.z);
  if (d.lengthSq() < 1e-4) d.set(ator.lado === 'herois' ? 1 : -1, 0, 0);
  d.normalize();
  const folga = raio + ator.raio + 0.65;
  return c.addScaledVector(d, alem ? folga + 0.5 : -folga).setY(0);
}

/**
 * Uma batida (um ou mais golpes simultâneos): antecipa, dispara e chama `aoImpacto` no instante T (tempo de cena).
 * Resolve logo depois do impacto. O ator de contato fica junto do alvo; `voltarParaCasa` o devolve.
 */
export async function executarBatida(
  palco: Palco, fam: FamiliaAnim, ator: Ator, alvos: Ator[],
  o: { el: Elemento; T: number; i: number; forca?: number; aoImpacto: (dados: DadosGolpe) => void },
): Promise<void> {
  const def = FAMILIAS[fam];
  const { relogio, pecas } = palco;
  const raiz = ator.rig.raiz;
  const alvo0 = alvos[0] ?? ator;
  const olharAlvo = () => {
    if (alvo0 !== ator) ator.rig.olharPara(alvo0.rig.raiz.position.x, alvo0.rig.raiz.position.z);
  };
  olharAlvo();
  const lead = Math.max(0.05, o.T - relogio.t);
  fxPreparo(pecas, fam, dadosGolpe(ator, alvos, o.el, o.i, o.forca), lead);
  tocar(ator.rig, def.preparo);

  // antecipação: recua um pouco antes de partir (só no primeiro avanço)
  const antecipa = lead - def.ataque;
  if (def.contato && !ator.longe && antecipa > 0.12) {
    const ini = raiz.position.clone();
    const tras = ini.clone().addScaledVector(_v.set(alvo0.rig.raiz.position.x - ini.x, 0, alvo0.rig.raiz.position.z - ini.z).normalize(), -0.3);
    void relogio.animar(Math.min(0.2, antecipa), (k) => raiz.position.lerpVectors(ini, tras, 1 - (1 - k) * (1 - k)));
  }
  await relogio.esperarAte(o.T - def.ataque);

  // disparo
  fxTrajeto(pecas, fam, dadosGolpe(ator, alvos, o.el, o.i, o.forca), def.ataque);
  if (def.contato && alvo0 !== ator) {
    const ini = raiz.position.clone();
    const fim = pontoContato(ator, alvos);
    ator.longe = true;
    tocar(ator.rig, 'investida');
    if (o.i === 0) palco.som('fx/passo', 0.6);
    // trajetória em arco, nunca linha reta: o lado alterna a cada golpe
    const perp = new THREE.Vector3(-(fim.z - ini.z), 0, fim.x - ini.x).normalize().multiplyScalar((o.i % 2 ? -1 : 1) * Math.min(0.7, ini.distanceTo(fim) * 0.12));
    const salto = fam === 'chute' ? 0.55 : fam === 'agarrao' ? 0.2 : 0;
    void relogio.animar(def.ataque, (k) => {
      raiz.position.lerpVectors(ini, fim, k * k).addScaledVector(perp, Math.sin(Math.PI * k)); // parte devagar, chega estalando
      raiz.position.y = Math.sin(Math.PI * k) * salto;
    });
    if (fam === 'agarrao') {
      // ergue o alvo e o crava no chão em T
      for (const a of alvos) void relogio.animar(def.ataque, (k) => (a.rig.raiz.position.y = Math.sin(Math.PI * Math.min(1, k * 1.02)) * 0.7));
    }
  } else {
    tocar(ator.rig, def.golpe, 1, o.i);
  }
  await relogio.esperarAte(o.T);

  // impacto
  if (def.contato) {
    olharAlvo();
    tocar(ator.rig, def.golpe, 1.2, o.i);
    for (const a of alvos) a.rig.raiz.position.y = 0;
  }
  const dados = dadosGolpe(ator, alvos, o.el, o.i, o.forca);
  fxImpacto(pecas, fam, dados);
  palco.som(def.som);
  o.aoImpacto(dados);
  if (fam === 'investida' && alvo0 !== ator) {
    // atravessa o alvo e para do outro lado
    const ini = raiz.position.clone();
    const fim = pontoContato(ator, alvos, true);
    void relogio.animar(0.14, (k) => raiz.position.lerpVectors(ini, fim, 1 - (1 - k) * (1 - k))).then(olharAlvo);
  }
}

/** devolve o ator à formação com um salto curto para trás */
export async function voltarParaCasa(palco: Palco, ator: Ator, frente: THREE.Vector3): Promise<void> {
  const raiz = ator.rig.raiz;
  if (!ator.longe && raiz.position.distanceToSquared(ator.casa) < 0.01) return;
  ator.longe = false;
  const ini = raiz.position.clone();
  const rig = ator.rig;
  await palco.relogio.animar(0.26, (k) => {
    rig.raiz.position.lerpVectors(ini, ator.casa, 1 - Math.pow(1 - k, 3));
    rig.raiz.position.y = Math.sin(Math.PI * k) * 0.45;
  });
  ator.rig.raiz.position.copy(ator.casa);
  ator.rig.olharPara(frente.x, frente.z);
  if (ator.vivo) tocar(ator.rig, 'guarda');
}
