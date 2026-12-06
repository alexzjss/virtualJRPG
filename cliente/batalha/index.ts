// Cena de batalha 3D: arena por tema, formação, diretor de câmera, coreografia por família, VFX por elemento,
// cut-in anime, cutscene de ápice e comandos de timing (ataque, aparo, esquiva).
// Convenções: .devin/skills/coreografia-combate e .devin/skills/cel-anime-3d.
// Peças: arena.ts · camera.ts · coreografia.ts · vfx/ · sobreposicao.ts · util.ts (relógio de cena).
import * as THREE from 'three';
import type { CenaBatalha, Contexto } from '../nucleo/contratos';
import type { Combatente, Condicao, EstadoBatalha, EventoBatalha, FamiliaAnim, Lado, Qualidade, RespostaTiming, Telegrafo, TipoDefesa } from '../../shared/tipos';
import { criarArena } from './arena';
import { criarDiretorCamera } from './camera';
import { FAMILIAS, FAMILIAS_GRUPO, executarBatida, tocar, voltarParaCasa, type Ator, type Palco } from './coreografia';
import { criarSobreposicao } from './sobreposicao';
import { comTeto, criarRelogio, paraTela } from './util';
import { criarPecas, descartarMateriaisFx, estiloDe } from './vfx';

export { TEMAS_ARENA } from './arena';
export { LISTA_FAMILIAS, FAMILIAS } from './coreografia';
export { ESTILOS as ESTILOS_ELEMENTO } from './vfx';

// janelas de timing (skill coreografia-combate), em segundos
const JANELA = {
  ataque: { perfeito: 0.07, bom: 0.16 },
  aparar: { perfeito: 0.08, bom: 0.17 },
  esquivar: { perfeito: 0.13, bom: 0.26 },
};
const TELEGRAFO_ANTES = 0.5;
const TETO_SEGURA_MS = 1500;
// tempo até o impacto de cada batida depois da primeira: irregular, não metrônomo
const RITMO = {
  livre: [0.36, 0.26, 0.5, 0.3, 0.42],
  ataque: [0.48, 0.38, 0.62, 0.42, 0.54],
  defesa: [0.66, 0.54, 0.8, 0.58, 0.7],
};
const PRIMEIRA = { livre: 0.55, ataque: 0.66, defesa: 0.82 };

const COR_COND: Partial<Record<Condicao, string>> = {
  queimadura: '#ff5a2a', sangramento: '#d1123f', veneno: '#8fd400',
  paralisia: '#f5c518', atordoado: '#f5c518', enraizado: '#c9a04a', congelado: '#bfe9ff', derrubado: '#e8e2d0', medo: '#7a5cff',
  silencio: '#9b2fd6', cego: '#55607a', sono: '#8fa8ff',
  atkUp: '#ff9a4a', defUp: '#7fe3ff', agiUp: '#3ddc97', foco: '#fff2b0', evasao: '#3ddc97', furtivo: '#7a5cff', regen: '#b8ffd0',
  provocar: '#ff5a4a', refletir: '#7fe3ff', doenca: '#8fd400', aflicao: '#9b2fd6',
};
const NOME_COND: Partial<Record<Condicao, string>> = {
  atkUp: 'ATAQUE +', defUp: 'DEFESA +', agiUp: 'AGILIDADE +', aflicao: 'AFLIÇÃO', doenca: 'DOENÇA', silencio: 'SILÊNCIO', maldicao: 'MALDIÇÃO',
};
const corCond = (c: Condicao): string => COR_COND[c] ?? '#b48cff';
const nomeCond = (c: Condicao): string => NOME_COND[c] ?? c.toUpperCase();

interface Janela {
  tipo: 'ataque' | 'defesa';
  T: number;
  abre: number;
  /** índices em tel.golpes */
  golpes: number[];
  usada: boolean;
  q: Qualidade;
  def: TipoDefesa;
  defensores: Ator[];
  alvo: Ator;
  /** falsos quando a defesa não vale para nenhum golpe da janela (bandeiras do telégrafo) */
  aparavel?: boolean;
  esquivavel?: boolean;
}
interface Batida {
  indices: number[];
  alvos: Ator[];
}

export async function criarCenaBatalha(ctx: Contexto, estadoInicial: EstadoBatalha): Promise<CenaBatalha> {
  let estado = estadoInicial;
  const canvas = ctx.renderer.domElement;
  const cena = new THREE.Scene();
  const arena = criarArena(cena, estado.cenario);
  const cam = criarDiretorCamera();
  const relogio = criarRelogio();
  const pecas = criarPecas();
  cena.add(pecas.grupo);
  const sobre = criarSobreposicao(canvas);
  const atores = new Map<string, Ator>();
  let descartada = false;
  let ocupada = false; // encenando ou mostrando resultado
  let trocaPendente = false;
  const cancelarEntrada: (() => void)[] = [];
  const temporizadores = new Set<ReturnType<typeof setTimeout>>();

  const som = (nome: string, volume = 0.8) => {
    try {
      ctx.som(nome, { volume });
    } catch {
      /* som é opcional */
    }
  };
  const palco: Palco = { relogio, pecas, som };
  const tela = (p: THREE.Vector3) => paraTela(p, cam.camera, canvas);
  const telaDe = (a: Ator, ancora: 'cabeca' | 'peito' = 'peito') => tela(a.rig.ancora(ancora, new THREE.Vector3()));
  const depois = (ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      temporizadores.delete(id);
      if (!descartada) fn();
    }, ms);
    temporizadores.add(id);
    return id;
  };
  /** resolve no próximo quadro da cena (ou em 120 ms reais, se o laço estiver parado) */
  let noProximoQuadro: (() => void)[] = [];
  const proximoQuadro = () =>
    new Promise<void>((resolver) => {
      let feito = false;
      const ok = () => {
        if (!feito) {
          feito = true;
          resolver();
        }
      };
      noProximoQuadro.push(ok);
      setTimeout(ok, 120);
    });
  /** espera em tempo real que pode ser interrompida (cutscene pulável) */
  const esperarOu = async (seg: number, parar: () => boolean) => {
    let resta = seg;
    while (resta > 0 && !parar() && !descartada) {
      const passo = Math.min(0.05, resta);
      await relogio.esperar(passo, true);
      resta -= passo;
    }
  };
  const numero = (x: number, y: number, texto: string, tipo: Parameters<Contexto['ui']['numero']>[0]['tipo']) => {
    try {
      ctx.ui.numero({ x, y, texto, tipo });
    } catch (e) {
      console.error(e);
    }
  };
  const anel = (d: Parameters<Contexto['ui']['anelTiming']>[0]) => {
    try {
      ctx.ui.anelTiming(d);
    } catch (e) {
      console.error(e);
    }
  };

  // ---------- atores e formação ----------
  const centroLado = (lado: Lado, alvo = new THREE.Vector3()): THREE.Vector3 => {
    alvo.set(0, 0, 0);
    let n = 0;
    for (const a of atores.values()) {
      if (a.lado !== lado) continue;
      alvo.add(a.casa);
      n++;
    }
    if (n) alvo.multiplyScalar(1 / n);
    else alvo.set(lado === 'herois' ? -3.4 : 3.4, 0, 0);
    return alvo;
  };
  const oposto = (lado: Lado): Lado => (lado === 'herois' ? 'inimigos' : 'herois');
  const frenteDe = (a: Ator) => centroLado(oposto(a.lado));

  /** formação automática por quantidade e escala: heróis em linha à esquerda (-X), inimigos em arco à direita (+X) */
  const formar = () => {
    let meia = 2.5;
    for (const lado of ['herois', 'inimigos'] as const) {
      const lista = estado.combatentes.filter((c) => c.lado === lado && atores.has(c.id));
      const sinal = lado === 'herois' ? -1 : 1;
      // mais de 5: duas fileiras
      const fileiras = lista.length > 5 ? [lista.filter((_, i) => i % 2 === 0), lista.filter((_, i) => i % 2 === 1)] : [lista];
      fileiras.forEach((fila, f) => {
        const larguras = fila.map((c) => (lado === 'herois' ? 1.9 : 1.7) + 1.1 * Math.max(0, (c.visual.escala ?? 1) - 1));
        let total = larguras.reduce((s, l) => s + l, 0);
        const aperto = total > 10 ? 10 / total : 1;
        total *= aperto;
        let z = -total / 2;
        fila.forEach((c, i) => {
          const a = atores.get(c.id);
          if (!a) return;
          const l = larguras[i] * aperto;
          const zc = z + l / 2 + (f ? 0.6 : 0);
          z += l;
          const esc = c.visual.escala ?? 1;
          // arco: as pontas avançam um pouco na direção do outro lado
          const curva = Math.min(1.4, 0.045 * zc * zc * (lado === 'inimigos' ? 1.6 : 0.8));
          a.casa.set(sinal * (3.5 + f * 2.3 + Math.max(0, esc - 1) * 0.9 - curva), 0, zc);
          meia = Math.max(meia, Math.abs(zc) + l / 2);
        });
      });
    }
    for (const a of atores.values()) {
      if (a.longe) continue;
      a.rig.raiz.position.copy(a.casa);
      const fr = frenteDe(a);
      a.rig.olharPara(fr.x, fr.z);
    }
    cam.amplitude(meia);
  };

  const aplicarTinta = (a: Ator) => {
    try {
      a.rig.tingir(a.tintaBase?.cor ?? null, a.tintaBase?.forca ?? 0);
    } catch {
      /* rig descartado */
    }
  };
  const piscar = (a: Ator, cor = '#ffffff', ms = 90) => {
    try {
      a.rig.tingir(cor, 1);
    } catch {
      return;
    }
    depois(ms, () => aplicarTinta(a));
  };

  const criarAtor = async (c: Combatente): Promise<void> => {
    let rig;
    try {
      rig = await ctx.criarRig(c.visual, ctx.estilo());
    } catch (e) {
      console.error('criarRig falhou', e);
      return;
    }
    if (descartada) {
      rig.descartar();
      return;
    }
    const escala = c.visual.escala ?? 1;
    const raio = 0.38 * Math.max(0.7, escala) * (c.visual.forma === 'colosso' || c.visual.forma === 'besta' ? 1.4 : 1);
    const marcas = new THREE.Group();
    cena.add(rig.raiz, marcas);
    const a: Ator = {
      id: c.id, nome: c.nome, lado: c.lado, rig, casa: new THREE.Vector3(), escala, raio,
      corpo: { p: rig.raiz.position, altura: rig.altura, raio },
      cor: c.visual.cor, retrato: c.visual.sprites?.retrato,
      vivo: c.vivo, quebrado: false, tintaBase: null, marcas, conds: [], longe: false,
    };
    atores.set(c.id, a);
    tocar(rig, c.vivo ? 'guarda' : 'caido');
  };
  const removerAtor = (a: Ator) => {
    a.auraForma?.remover();
    a.auraLimite?.remover();
    a.marcas.removeFromParent();
    try {
      a.rig.descartar();
    } catch (e) {
      console.error(e);
    }
    a.rig.raiz.removeFromParent();
    atores.delete(a.id);
  };

  /** troca de estilo (tecla V): recria os rigs no lugar, mantendo posição, pose e tinta */
  const recriarRigs = async () => {
    trocaPendente = false;
    for (const a of [...atores.values()]) {
      const c = estado.combatentes.find((x) => x.id === a.id);
      if (!c) continue;
      let novo;
      try {
        novo = await ctx.criarRig(c.visual, ctx.estilo());
      } catch (e) {
        console.error(e);
        continue;
      }
      if (descartada || !atores.has(a.id)) {
        novo.descartar();
        continue;
      }
      novo.raiz.position.copy(a.rig.raiz.position);
      novo.raiz.rotation.y = a.rig.raiz.rotation.y;
      try {
        a.rig.descartar();
      } catch (e) {
        console.error(e);
      }
      a.rig.raiz.removeFromParent();
      a.rig = novo;
      a.corpo.p = novo.raiz.position;
      a.corpo.altura = novo.altura;
      cena.add(novo.raiz);
      if (!a.longe) {
        const fr = frenteDe(a);
        novo.olharPara(fr.x, fr.z);
      }
      tocar(novo, a.vivo ? 'guarda' : 'caido');
      aplicarTinta(a);
    }
  };

  // ---------- marcadores no chão ----------
  const geoAnel = new THREE.RingGeometry(0.66, 0.8, 40).rotateX(-Math.PI / 2);
  const geoSeta = new THREE.CircleGeometry(0.16, 3).rotateX(-Math.PI / 2);
  const geoMira = new THREE.RingGeometry(0.74, 0.96, 6).rotateX(-Math.PI / 2);
  const geoPonteiro = new THREE.ConeGeometry(0.17, 0.42, 4).rotateX(Math.PI);
  const geoMarca = new THREE.OctahedronGeometry(0.085);
  const matsLocais = new Map<string, THREE.MeshBasicMaterial>();
  const matLocal = (cor: string) => {
    let m = matsLocais.get(cor);
    if (!m) matsLocais.set(cor, (m = new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide, fog: false })));
    return m;
  };
  const marcador = new THREE.Group();
  marcador.add(new THREE.Mesh(geoAnel, matLocal('#ffd23a')));
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(geoSeta, matLocal('#ffffff'));
    s.position.set(Math.cos((i * Math.PI * 2) / 3) * 1.02, 0, Math.sin((i * Math.PI * 2) / 3) * 1.02);
    s.rotation.y = -(i * Math.PI * 2) / 3 + Math.PI / 2;
    marcador.add(s);
  }
  marcador.visible = false;
  cena.add(marcador);
  let marcadoId: string | null = null;
  const marcarVez = (id: string | null) => {
    const a = id ? atores.get(id) : undefined;
    marcadoId = a && a.vivo ? a.id : null;
    marcador.visible = marcadoId !== null;
    if (a) {
      (marcador.children[0] as THREE.Mesh).material = matLocal(a.lado === 'herois' ? '#ffd23a' : '#ff5a4a');
      marcador.scale.setScalar(Math.max(1, a.raio / 0.38));
    }
  };

  const redesenharMarcas = (a: Ator) => {
    a.marcas.clear();
    const lista = a.conds.slice(0, 6);
    lista.forEach((c, i) => {
      const m = new THREE.Mesh(geoMarca, matLocal(corCond(c as Condicao)));
      const ang = (i / Math.max(1, lista.length)) * Math.PI * 2;
      m.position.set(Math.cos(ang) * 0.3, 0, Math.sin(ang) * 0.3);
      a.marcas.add(m);
    });
  };

  // ---------- estados persistentes: forma, limite, quebrado, domínio ----------
  const corDoNo = (no: string, reserva: string): string => {
    try {
      const el = ctx.motor.tecnica(no)?.elemento ?? ctx.grafo?.porId?.[no]?.elemento;
      if (el) return estiloDe(el).cor;
    } catch {
      /* motor em construção */
    }
    return reserva;
  };
  const definirForma = (a: Ator, no: string | undefined) => {
    if (a.noForma === no) return;
    a.auraForma?.remover();
    a.auraForma = undefined;
    a.noForma = no;
    if (no) a.auraForma = pecas.aura(() => a.rig.raiz.position, corDoNo(no, a.cor), { raio: a.raio * 1.9, alt: a.rig.altura * 1.3 });
  };
  const definirLimite = (a: Ator, pronto: boolean) => {
    if (pronto === !!a.auraLimite) return;
    a.auraLimite?.remover();
    a.auraLimite = pronto ? pecas.aura(() => a.rig.raiz.position, '#ffd23a', { raio: a.raio * 1.45, alt: a.rig.altura * 0.75, cor2: '#ff8a1a' }) : undefined;
  };
  const tintaDe = (a: Ator): Ator['tintaBase'] =>
    a.quebrado ? { cor: '#5a78c8', forca: 0.55 } : a.conds.includes('aflicao') ? { cor: '#9b2fd6', forca: 0.45 } : null;
  const definirQuebrado = (a: Ator, q: boolean) => {
    if (a.quebrado === q) return;
    a.quebrado = q;
    if (!q) a.rig.raiz.rotation.z = 0;
    a.tintaBase = tintaDe(a);
    aplicarTinta(a);
  };
  let dominioAtual: string | null = null;
  const definirDominio = (cor: string | null) => {
    if (cor === dominioAtual) return;
    dominioAtual = cor;
    arena.dominio(cor);
  };

  /** ajusta a cena ao estado: quem existe, vivos, formas, limite, quebra, condições, domínio e ator da vez */
  const sincronizar = async () => {
    const ids = new Set(estado.combatentes.map((c) => c.id));
    let mudou = false;
    for (const a of [...atores.values()]) {
      if (!ids.has(a.id)) {
        removerAtor(a);
        mudou = true;
      }
    }
    for (const c of estado.combatentes) {
      if (!atores.has(c.id)) {
        await criarAtor(c);
        mudou = true;
      }
    }
    if (descartada) return;
    if (mudou) formar();
    for (const c of estado.combatentes) {
      const a = atores.get(c.id);
      if (!a) continue;
      a.nome = c.nome;
      if (a.vivo !== c.vivo) {
        a.vivo = c.vivo;
        tocar(a.rig, c.vivo ? 'guarda' : 'caido');
      }
      a.conds = c.vivo ? c.conds.map((x) => x.cond) : [];
      redesenharMarcas(a);
      definirForma(a, c.vivo ? c.forma?.no : undefined);
      definirLimite(a, c.vivo && c.lado === 'herois' && c.limite >= 100);
      definirQuebrado(a, c.vivo && c.quebrado > 0);
      a.tintaBase = tintaDe(a);
      aplicarTinta(a);
    }
    const dom = estado.dominio;
    definirDominio(dom ? corDoNo(dom.no, atores.get(dom.dono)?.cor ?? '#7a5cff') : null);
    marcarVez(estado.fim ? null : estado.daVez);
  };

  for (const c of estado.combatentes) await criarAtor(c);
  formar();
  cam.obstaculos(() => [...atores.values()].map((a) => a.corpo));
  await sincronizar();

  // ---------- ação em curso: segura da pose e volta à formação ----------
  let acao: { ator: Ator } | null = null;
  let tetoSegura: ReturnType<typeof setTimeout> | null = null;
  const finalizarAcao = async () => {
    if (tetoSegura) {
      clearTimeout(tetoSegura);
      temporizadores.delete(tetoSegura);
      tetoSegura = null;
    }
    relogio.escala = 1;
    janelas = [];
    anel(null);
    arena.escurecer(0);
    sobre.barras(false);
    sobre.dica(null);
    const era = acao;
    acao = null;
    const longe = [...atores.values()].filter((a) => a.longe || a.rig.raiz.position.distanceToSquared(a.casa) > 0.01);
    if (era || longe.length) cam.geral(false);
    await Promise.all(longe.map((a) => voltarParaCasa(palco, a, frenteDe(a))));
    for (const a of atores.values()) a.rig.raiz.position.y = 0;
    ocupada = false;
    if (trocaPendente && !descartada) await recriarRigs();
  };
  /** depois dos golpes: câmera lenta leve até `resultado()` chegar, com teto de 1,5 s */
  const iniciarSegura = () => {
    relogio.escala = 0.35;
    tetoSegura = depois(TETO_SEGURA_MS, () => {
      tetoSegura = null;
      void finalizarAcao();
    });
  };

  // ---------- timing ----------
  let janelas: Janela[] = [];
  const aoApertar = (tecla: 'confirmar' | 'aparar' | 'esquivar', tempoMs: number) => {
    if (!janelas.length) return;
    const tp = relogio.cenaEm(tempoMs);
    const tipo = tecla === 'confirmar' ? 'ataque' : 'defesa';
    const lim = JANELA[tecla === 'confirmar' ? 'ataque' : tecla];
    const j = janelas.find((x) => x.tipo === tipo && !x.usada && tp >= x.abre && tp <= x.T + lim.bom);
    if (!j) return;
    // defesa vetada pelo telégrafo: o golpe não aceita esse tipo (mental → sem aparo; certeiro/enraizado → sem esquiva)
    if (tecla === 'aparar' && j.aparavel === false) {
      const p = telaDe(j.defensores[0] ?? j.alvo, 'cabeca');
      sobre.rotulo(p.x, p.y - 20, 'SEM APARO', '#aab4c0');
      return;
    }
    if (tecla === 'esquivar' && j.esquivavel === false) {
      const p = telaDe(j.defensores[0] ?? j.alvo, 'cabeca');
      sobre.rotulo(p.x, p.y - 20, 'SEM ESQUIVA', '#aab4c0');
      return;
    }
    j.usada = true;
    const d = Math.abs(tp - j.T);
    j.q = d <= lim.perfeito ? 'perfeito' : d <= lim.bom ? 'bom' : 'falha';
    const cedo = tp < j.T;
    if (tipo === 'ataque') {
      const p = telaDe(j.alvo);
      if (j.q === 'falha') sobre.rotulo(p.x, p.y - 30, cedo ? 'CEDO' : 'TARDE', '#aab4c0');
      else {
        numero(p.x, p.y - 40, j.q === 'perfeito' ? 'PERFEITO' : 'BOM', 'timing');
        som(j.q === 'perfeito' ? 'fx/chime' : 'fx/tick', 0.7);
        if (j.q === 'perfeito') pecas.anel(j.alvo.rig.ancora('peito', new THREE.Vector3()), '#ffd23a', { raio: 1.3, vertical: true, dur: 0.25 });
      }
      return;
    }
    j.def = tecla === 'aparar' ? 'aparar' : 'esquivar';
    for (const a of j.defensores) {
      const p = telaDe(a, 'cabeca');
      const peito = a.rig.ancora('peito', new THREE.Vector3());
      tocar(a.rig, j.def === 'aparar' ? 'aparar' : 'esquivar', 1.3);
      if (j.q === 'falha') {
        sobre.rotulo(p.x, p.y - 20, cedo ? 'CEDO' : 'TARDE', '#aab4c0');
        continue;
      }
      numero(p.x, p.y - 30, j.q === 'perfeito' ? 'PERFEITO' : 'BOM', 'timing');
      const fr = frenteDe(a);
      const dir = new THREE.Vector3(fr.x - a.casa.x, 0, fr.z - a.casa.z).normalize();
      if (j.def === 'aparar') {
        // faísca de aparo à frente do defensor
        const ponto = peito.clone().addScaledVector(dir, 0.55 * a.escala);
        pecas.explosao(ponto, '#ffffff', { tam: j.q === 'perfeito' ? 1.1 : 0.7, dentes: 6, prof: 0.75, cor2: '#ffd23a', dur: 0.2 });
        pecas.particulas(ponto, '#ffd23a', { n: j.q === 'perfeito' ? 7 : 4, forma: 'raioReto', vel: 6, velY: 2, tam: 0.5, dur: 0.25, apontar: true });
        som('fx/aparar', j.q === 'perfeito' ? 1 : 0.6);
        if (j.q === 'perfeito') {
          cam.tremer(0.18);
          sobre.flash('#ffffff', 90);
        }
      } else {
        // rastro de esquiva: passo lateral com fitas rentes ao chão
        const lado = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(a.casa.z >= 0 ? 1 : -1);
        const ini = a.rig.raiz.position.clone();
        const fora = a.casa.clone().addScaledVector(lado, 1.0).addScaledVector(dir, -0.35);
        const rig = a.rig;
        void relogio.animar(0.42, (k) => {
          const vai = k < 0.3 ? 1 - Math.pow(1 - k / 0.3, 3) : k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
          rig.raiz.position.lerpVectors(k < 0.3 ? ini : a.casa, fora, vai);
        });
        const yaw = Math.atan2(lado.x, lado.z);
        pecas.rastro(new THREE.Vector3(a.casa.x, 0.25, a.casa.z), '#ffffff', { tam: 1.2 * a.escala, rotY: yaw, larg: 0.3, dur: 0.3 });
        pecas.rastro(new THREE.Vector3(a.casa.x, 0.9 * a.escala, a.casa.z), a.cor, { tam: 1.0 * a.escala, rotY: yaw, larg: 0.5, dur: 0.34 });
        som('fx/movimento-2', 0.8);
      }
    }
  };
  cancelarEntrada.push(
    ctx.entrada.aoPressionar('confirmar', (t) => aoApertar('confirmar', t)),
    ctx.entrada.aoPressionar('aparar', (t) => aoApertar('aparar', t)),
    ctx.entrada.aoPressionar('esquivar', (t) => aoApertar('esquivar', t)),
  );

  /** agrupa os golpes do telegrafo em batidas (golpes simultâneos) */
  const montarBatidas = (tel: Telegrafo, fam: FamiliaAnim): Batida[] => {
    // com as bandeiras do motor: `simultaneo` marca o golpe que cai junto do anterior (área)
    if (tel.golpes.some((g) => g.simultaneo !== undefined)) {
      const grupos: number[][] = [];
      tel.golpes.forEach((g, i) => {
        if (g.simultaneo && grupos.length) grupos[grupos.length - 1].push(i);
        else grupos.push([i]);
      });
      return grupos.map((indices) => {
        const alvos: Ator[] = [];
        for (const i of indices) {
          const a = atores.get(tel.golpes[i].alvo);
          if (a && !alvos.includes(a)) alvos.push(a);
        }
        return { indices, alvos };
      });
    }
    // sem bandeiras (modo treino): heurística por `i` e família
    const grupos: number[][] = [];
    const porI = new Map<number, number[]>();
    tel.golpes.forEach((g, idx) => {
      let l = porI.get(g.i);
      if (!l) {
        porI.set(g.i, (l = []));
        grupos.push(l);
      }
      l.push(idx);
    });
    const repete = grupos.some((l) => l.length > 1);
    const distintos = new Set(tel.golpes.map((g) => g.alvo)).size === tel.golpes.length;
    let lista: number[][];
    if (repete) lista = grupos;
    else if (FAMILIAS_GRUPO.has(fam) && distintos && tel.golpes.length > 1) lista = [tel.golpes.map((_, i) => i)];
    else lista = tel.golpes.map((_, i) => [i]);
    return lista.map((indices) => {
      const alvos: Ator[] = [];
      for (const i of indices) {
        const a = atores.get(tel.golpes[i].alvo);
        if (a && !alvos.includes(a)) alvos.push(a);
      }
      return { indices, alvos };
    });
  };

  // ---------- cutscene de ápice ----------
  const cutscene = async (tel: Telegrafo, ator: Ator, alvo: Ator) => {
    const estilo = estiloDe(tel.elemento);
    const kanji = tel.anim.kanji ?? estilo.glifo;
    let pulou = false;
    const abriu = performance.now();
    const cancelar = ctx.entrada.aoPressionar('confirmar', () => {
      if (performance.now() - abriu > 250) pulou = true;
    });
    const parar = () => pulou;
    const pes = () => ator.rig.raiz.position;
    sobre.barras(true);
    sobre.dica('Espaço / clique: pular');
    arena.escurecer(1);
    const aura = pecas.aura(pes, estilo.cor, { raio: ator.raio * 1.8, alt: ator.rig.altura * 1.2, cor2: estilo.cor2 });
    let auraGrande: ReturnType<typeof pecas.aura> | null = null;
    try {
      // plano 1: rosto em contra-plongée, o fundo escurece, a aura acende
      cam.rosto(ator.corpo, alvo === ator ? frenteDe(ator) : alvo.casa, { baixo: true, dist: 1.7 });
      tocar(ator.rig, 'conjurar', 0.6);
      som('fx/tensao', 0.8);
      await esperarOu(1.0, parar);
      // plano 2: órbita aberta, círculo no chão, lascas subindo, aura crescendo
      if (!pulou) {
        cam.tecnica('orbita', ator.corpo, alvo === ator ? { p: frenteDe(ator), altura: 1.7, raio: 0.4 } : alvo.corpo, 1.5);
        pecas.circulo(pes(), estilo.cor, { raio: 2.6 * ator.escala, dur: 3.6, glifo: kanji.slice(0, 1) });
        pecas.particulas(new THREE.Vector3(pes().x, 0.1, pes().z), estilo.cor2, { n: 9, forma: 'lasca', raio: 1.8, velY: 1.6, grav: -1.2, tam: 0.3, giro: 3, dur: 1.6 });
        auraGrande = pecas.aura(pes, estilo.cor, { raio: ator.raio * 3.2, alt: ator.rig.altura * 2.3, cor2: estilo.cor2 });
        som('fx/carga', 0.9);
        cam.tremer(0.12);
        await esperarOu(1.3, parar);
      }
      // plano 3: o alvo visto de trás, com o ator ao fundo e linhas de velocidade
      if (!pulou && alvo !== ator) {
        const d = new THREE.Vector3(alvo.casa.x - ator.casa.x, 0, alvo.casa.z - ator.casa.z).normalize();
        const base = alvo.casa.clone().addScaledVector(d, 2.6 * Math.max(1, alvo.escala)).add(new THREE.Vector3(0, alvo.rig.altura * 0.9, 1.1));
        const olhar = ator.casa.clone().setY(ator.rig.altura * 0.6);
        cam.plano((t) => ({ pos: base.clone().addScaledVector(d, -t * 0.5), olhar, fov: 34, roll: -0.09 }), { corte: true });
        sobre.linhas(estilo.cor, 0.85);
        som('fx/whoosh', 0.7);
        await esperarOu(0.85, parar);
      }
      // plano 4: título da técnica, flash chapado e pilar
      if (!pulou) {
        cam.tecnica('aproximacao', ator.corpo, alvo === ator ? { p: frenteDe(ator), altura: 1.7, raio: 0.4 } : alvo.corpo, 1.2);
        sobre.titulo(tel.nome, kanji, estilo.cor);
        sobre.flash(estilo.cor, 200);
        pecas.pilar(new THREE.Vector3(pes().x, 0, pes().z), estilo.cor, { raio: 1.3 * ator.escala, alt: 9, dur: 1.2 });
        som('fx/gong', 1);
        cam.tremer(0.35);
        tocar(ator.rig, 'erguer', 1);
        await esperarOu(1.35, parar);
      }
    } finally {
      cancelar();
      aura.remover();
      auraGrande?.remover();
      sobre.barras(false);
      sobre.dica(null);
      arena.escurecer(0.45); // o fundo segue meio escuro até a ação terminar
      if (pulou) sobre.flash('#ffffff', 100);
    }
  };

  const encenarInterno = async (tel: Telegrafo, meus: string[]): Promise<RespostaTiming[]> => {
    const ator = atores.get(tel.comando.ator);
    if (!ator) return [];
    const fam: FamiliaAnim = tel.anim && FAMILIAS[tel.anim.familia] ? tel.anim.familia : 'soco';
    const def = FAMILIAS[fam];
    const estilo = estiloDe(tel.elemento);
    const batidas = montarBatidas(tel, fam);
    const atacoEu = meus.includes(ator.id);
    const defensores: Ator[] = [];
    if (!atacoEu) {
      for (const g of tel.golpes) {
        const a = atores.get(g.alvo);
        if (a && a.lado !== ator.lado && meus.includes(a.id) && !defensores.includes(a)) defensores.push(a);
      }
    }
    const alvoPrincipal = batidas.find((b) => b.alvos.length)?.alvos[0] ?? ator;
    acao = { ator };
    marcador.visible = false;
    janelas = [];

    // 1. anúncio: faixa + corte para o ator
    try {
      ctx.ui.faixa(tel.nome, tel.elemento);
    } catch (e) {
      console.error(e);
    }
    cam.rosto(ator.corpo, alvoPrincipal === ator ? frenteDe(ator) : alvoPrincipal.casa, { dist: 2.1 });
    tocar(ator.rig, def.preparo);
    som(ator.lado === 'inimigos' ? 'fx/turno-inimigo' : 'fx/carga-curta', 0.5);
    await relogio.esperar(0.3);
    if (tel.anim?.cutin && !tel.anim.cutscene) {
      sobre.cutin({ nome: tel.nome, cor: ator.cor, retrato: ator.retrato, kanji: tel.anim.kanji ?? estilo.glifo, inimigo: ator.lado === 'inimigos' });
      sobre.linhas('#ffffff', 0.6);
      som('fx/cut', 0.9);
      await relogio.esperar(0.66, true);
    }
    if (tel.anim?.cutscene) await cutscene(tel, ator, alvoPrincipal);
    if (descartada) return [];

    if (!batidas.length) {
      // defender / passar / fugir: só uma pose
      const pe = new THREE.Vector3(ator.casa.x, 0.02, ator.casa.z);
      if (tel.comando.tipo === 'defender') {
        tocar(ator.rig, 'aparar');
        pecas.anel(pe, '#7fe3ff', { raio: 1.4 * ator.escala, dur: 0.5, sobe: 1.2, de: 0.8 });
        som('fx/barreira', 0.7);
      } else if (tel.comando.tipo === 'fugir') {
        tocar(ator.rig, 'esquivar');
        som('fx/retirada', 0.7);
      }
      await relogio.esperar(0.45);
      iniciarSegura();
      return [];
    }

    // 2. preparo: a câmera entra no trilho da técnica (ou atrás do ombro do defensor, no turno inimigo)
    const modo = atacoEu ? 'ataque' : defensores.length ? 'defesa' : 'livre';
    const leads = batidas.map((_, i) => Math.max(def.ataque + 0.12, i === 0 ? PRIMEIRA[modo] : RITMO[modo][(i - 1) % RITMO[modo].length]));
    const total = leads.reduce((s, l) => s + l, 0);
    const heroiAlvo = defensores[0] ?? (ator.lado === 'inimigos' && alvoPrincipal.lado === 'herois' ? alvoPrincipal : undefined);
    if (heroiAlvo) cam.defesa(heroiAlvo.corpo, ator.corpo);
    else cam.tecnica(tel.anim?.camera ?? def.camera, ator.corpo, alvoPrincipal === ator ? { p: frenteDe(ator), altura: 1.7, raio: 0.4 } : alvoPrincipal.corpo, total + 0.4);
    await proximoQuadro();

    // 3. golpes
    for (let bi = 0; bi < batidas.length && !descartada; bi++) {
      const b = batidas[bi];
      const alvos = b.alvos.length ? b.alvos : [ator];
      const T = relogio.t + leads[bi];
      const duracaoMs = leads[bi] * 1000 + relogio.congelado();
      const locais = alvos.filter((a) => defensores.includes(a));
      if (atacoEu) {
        janelas.push({ tipo: 'ataque', T, abre: relogio.t, golpes: b.indices, usada: false, q: 'falha', def: 'nenhuma', defensores: [], alvo: alvos[0] });
        const p = telaDe(alvos[0]);
        anel({ x: p.x, y: p.y, ancora: () => telaDe(alvos[0]), duracaoMs, tipo: 'ataque' });
      } else if (locais.length) {
        const deles = (a: Ator) => b.indices.filter((i) => tel.golpes[i].alvo === a.id);
        const aparavel = locais.some((a) => deles(a).some((i) => tel.golpes[i].aparavel !== false));
        const esquivavel = locais.some((a) => deles(a).some((i) => tel.golpes[i].esquivavel !== false));
        janelas.push({ tipo: 'defesa', T, abre: T - Math.min(leads[bi], 0.6), golpes: b.indices, usada: false, q: 'falha', def: 'nenhuma', defensores: locais, alvo: locais[0], aparavel, esquivavel });
        const p = telaDe(locais[0]);
        anel({ x: p.x, y: p.y, ancora: () => telaDe(locais[0]), duracaoMs, tipo: 'defesa' });
        // tecla certa: o telégrafo pode vetar aparo (mental) ou esquiva (certeiro/enraizado)
        sobre.dica(!aparavel && !esquivavel ? 'sem defesa!' : !aparavel ? 'Espaço: esquivar!' : !esquivavel ? 'F: aparar!' : null);
        // telegrafo do inimigo: brilho e som ~0,5 s antes do impacto
        void relogio.esperarAte(T - TELEGRAFO_ANTES).then(() => {
          if (descartada || acao?.ator !== ator) return;
          const pt = telaDe(ator, 'cabeca');
          sobre.brilho(pt.x, pt.y);
          piscar(ator, '#ff4a3a', 110);
          som('fx/faisca-curta', 0.8);
        });
      }
      if (fam === 'investida') void relogio.esperarAte(T - def.ataque).then(() => sobre.linhas('#ffffff', 0.3));
      await executarBatida(palco, fam, ator, alvos, {
        el: tel.elemento, T, i: bi,
        aoImpacto: () => {
          if (!def.ofensiva) {
            som(estilo.som, 0.5);
            return;
          }
          relogio.hitstop(def.hitstop);
          cam.tremer(def.tremor);
          som(estilo.som, 0.7);
          for (const a of alvos) if (a !== ator) piscar(a, '#ffffff', 70);
          if (def.tremor >= 0.3) sobre.flash(estilo.cor, 120);
          // corte seco no impacto (não no turno inimigo: a câmera fica no ombro do defensor para a leitura do timing)
          if (!heroiAlvo && alvos[0] !== ator) cam.impacto(alvos[0].corpo, ator.corpo, bi);
        },
      });
      await proximoQuadro();
    }

    // janela tardia do último golpe, só para quem participa
    const aberta = janelas.find((j) => !j.usada);
    if (aberta) await relogio.esperar(aberta.tipo === 'ataque' ? JANELA.ataque.bom : JANELA.esquivar.bom);
    anel(null);
    sobre.dica(null);

    const respostas: RespostaTiming[] = [];
    const janelaDe = (idx: number) => janelas.find((j) => j.golpes.includes(idx));
    if (atacoEu) respostas.push({ seq: tel.seq, combatente: ator.id, ataque: tel.golpes.map((_, i) => janelaDe(i)?.q ?? 'falha') });
    for (const d of defensores) {
      const defesa: { tipo: TipoDefesa; q: Qualidade }[] = [];
      tel.golpes.forEach((g, i) => {
        if (g.alvo !== d.id) return;
        const j = janelaDe(i);
        defesa.push(j && j.usada ? { tipo: j.def, q: j.q } : { tipo: 'nenhuma', q: 'falha' });
      });
      respostas.push({ seq: tel.seq, combatente: d.id, defesa });
    }
    janelas = [];
    // 4. segura a pose final até o resultado
    iniciarSegura();
    return respostas;
  };

  // ---------- resultado ----------
  const pilhaNumeros = new Map<string, number>();
  const posNumero = (a: Ator) => {
    const n = pilhaNumeros.get(a.id) ?? 0;
    pilhaNumeros.set(a.id, n + 1);
    const p = telaDe(a, 'cabeca');
    return { x: p.x + ((n % 2) * 2 - 1) * 14 * Math.min(n, 3), y: p.y - 18 - n * 26 };
  };
  const reagir = (a: Ator, forca: number, cor: string) => {
    if (!a.vivo) return;
    tocar(a.rig, 'atingido');
    piscar(a, '#ffffff', 80);
    depois(90, () => piscar(a, cor, 70));
    relogio.hitstop(40 + 80 * forca);
    cam.tremer(0.1 + 0.4 * forca);
    // recuo curto
    if (!a.longe) {
      const fr = frenteDe(a);
      const dir = new THREE.Vector3(a.casa.x - fr.x, 0, a.casa.z - fr.z).normalize();
      const rig = a.rig;
      void relogio.animar(0.22, (k) => rig.raiz.position.copy(a.casa).addScaledVector(dir, Math.sin(Math.PI * Math.sqrt(k)) * (0.12 + 0.3 * forca)));
    }
  };

  const mostrarEvento = async (ev: EventoBatalha, ctl: { primeiraRolagem: boolean }): Promise<void> => {
    const hpMax = (id: string) => estado.combatentes.find((c) => c.id === id)?.hpMax ?? 100;
    switch (ev.t) {
      case 'rolagem': {
        if (ctl.primeiraRolagem || ev.res === 'critico' || ev.res === 'desastre') {
          ctl.primeiraRolagem = false;
          const quem = atores.get(ev.ator)?.nome ?? ev.ator;
          try {
            await comTeto(ctx.ui.dado({ d100: ev.d100, chance: ev.chance, res: ev.res, quem }), 2600);
          } catch (e) {
            console.error(e);
          }
        }
        break;
      }
      case 'dano': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        const estilo = estiloDe(ev.elemento);
        const p = posNumero(a);
        const anulado = ev.v <= 0 && ev.defesa && ev.defesa.q !== 'falha' && ev.defesa.tipo !== 'nenhuma';
        if (anulado) {
          numero(p.x, p.y, ev.defesa?.tipo === 'aparar' ? 'APARADO' : 'ESQUIVOU', ev.defesa?.tipo === 'aparar' ? 'aparado' : 'esquivou');
        } else {
          numero(p.x, p.y, `${ev.v}${ev.critico ? '!' : ''}`, ev.critico ? 'critico' : ev.fraqueza ? 'fraqueza' : 'dano');
          const forca = Math.min(1, ev.v / Math.max(1, hpMax(ev.alvo) * 0.3));
          reagir(a, forca, estilo.cor);
          som(ev.critico ? 'fx/lamina-critico' : forca > 0.5 ? 'fx/hit-3' : 'fx/hit', 0.5 + 0.4 * forca);
          const rotulos: [string, string][] = [];
          if (ev.critico) rotulos.push(['CRÍTICO', '#ffd23a']);
          if (ev.fraqueza) rotulos.push(['FRAQUEZA', '#ff5a4a']);
          if (ev.resistido) rotulos.push(['RESISTIU', '#8fa8c0']);
          if (ev.emEscudo) rotulos.push(['ESCUDO', '#7fe3ff']);
          if (ev.defesa && ev.defesa.q !== 'falha' && ev.defesa.tipo !== 'nenhuma') rotulos.push([ev.defesa.tipo === 'aparar' ? 'APARO' : 'ESQUIVA', '#ffffff']);
          rotulos.forEach(([t, c], i) => sobre.rotulo(p.x, p.y + 24 + i * 20, t, c));
          if (ev.critico || ev.fraqueza) {
            sobre.flash(ev.critico ? '#ffffff' : estilo.cor, 150);
            pecas.explosao(a.rig.ancora('peito', new THREE.Vector3()), ev.critico ? '#ffffff' : estilo.cor, { tam: 1.5 * a.escala, dentes: 11, prof: 0.6, cor2: estilo.cor, dur: 0.26 });
          }
        }
        await relogio.esperar(0.17);
        break;
      }
      case 'errou': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        const p = posNumero(a);
        const tipo = ev.defesa && ev.defesa.q !== 'falha' ? ev.defesa.tipo : 'nenhuma';
        if (tipo === 'esquivar') numero(p.x, p.y, 'ESQUIVOU', 'esquivou');
        else if (tipo === 'aparar') numero(p.x, p.y, 'APARADO', 'aparado');
        else {
          numero(p.x, p.y, 'ERROU', 'errou');
          if (a.vivo) tocar(a.rig, 'esquivar', 1.4);
          som('fx/whoosh', 0.4);
        }
        await relogio.esperar(0.15);
        break;
      }
      case 'cura': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        const p = posNumero(a);
        numero(p.x, p.y, `+${ev.v}${ev.rec === 'hp' ? '' : ` ${ev.rec === 'aura' ? 'AURA' : 'SAN'}`}`, 'cura');
        pecas.anel(new THREE.Vector3(a.casa.x, 0.03, a.casa.z), ev.rec === 'hp' ? '#b8ffd0' : '#7fe3ff', { raio: 1.1 * a.escala, dur: 0.6, sobe: 1.6 * a.escala, de: 0.8 });
        piscar(a, '#b8ffd0', 120);
        som('fx/chime', 0.5);
        await relogio.esperar(0.15);
        break;
      }
      case 'tique': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        const p = posNumero(a);
        const cura = ev.v < 0 || ev.cond === 'regen';
        numero(p.x, p.y, cura ? `+${Math.abs(ev.v)}` : `${ev.v}`, cura ? 'cura' : 'dano');
        sobre.rotulo(p.x, p.y + 22, nomeCond(ev.cond), corCond(ev.cond));
        piscar(a, corCond(ev.cond), 140);
        if (!cura && a.vivo) tocar(a.rig, 'atingido', 1.4);
        await relogio.esperar(0.2);
        break;
      }
      case 'cond': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        const p = telaDe(a, 'cabeca');
        if (!ev.aplicada) {
          sobre.rotulo(p.x, p.y - 8, 'RESISTIU', '#8fa8c0');
          break;
        }
        sobre.rotulo(p.x, p.y - 8, nomeCond(ev.cond), corCond(ev.cond));
        piscar(a, corCond(ev.cond), 200);
        pecas.anel(a.rig.ancora('peito', new THREE.Vector3()), corCond(ev.cond), { raio: 0.9 * a.escala, vertical: true, dur: 0.3 });
        if (!a.conds.includes(ev.cond)) a.conds.push(ev.cond);
        redesenharMarcas(a);
        await relogio.esperar(0.12);
        break;
      }
      case 'condFim': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        a.conds = a.conds.filter((c) => c !== ev.cond);
        redesenharMarcas(a);
        break;
      }
      case 'selo': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        const peito = a.rig.ancora('peito', new THREE.Vector3());
        if (ev.detonou) {
          pecas.explosao(peito, '#ff5a2a', { tam: 1.8 * a.escala, dentes: 10 });
          pecas.selo(peito, '#ffffff', '爆', { tam: 1.2 * a.escala, dur: 0.4 });
          som('fx/golpe-fogo', 0.8);
          if (ev.v) {
            const p = posNumero(a);
            numero(p.x, p.y, `${ev.v}`, 'dano');
            reagir(a, Math.min(1, ev.v / Math.max(1, hpMax(ev.alvo) * 0.3)), '#ff5a2a');
          }
        } else {
          pecas.selo(peito, '#ff5a2a', '封', { tam: 1.1 * a.escala, dur: 0.7 });
          som('fx/sino', 0.5);
        }
        await relogio.esperar(0.2);
        break;
      }
      case 'quebrou': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        const peito = a.rig.ancora('peito', new THREE.Vector3());
        const p = posNumero(a);
        numero(p.x, p.y, 'QUEBRA', 'quebra');
        // estilhaço + cambaleio + postura quebrada
        pecas.particulas(peito, '#bfe9ff', { n: 12, forma: 'lasca', vel: 6, velY: 4, grav: 12, tam: 0.38 * a.escala, giro: 12, dur: 0.9 });
        pecas.particulas(peito, '#ffffff', { n: 6, forma: 'lasca', vel: 4, velY: 5, grav: 12, tam: 0.24 * a.escala, giro: 14, dur: 0.8 });
        pecas.explosao(peito, '#ffffff', { tam: 2 * a.escala, dentes: 12, prof: 0.7, cor2: '#5a78c8' });
        sobre.flash('#bfe9ff', 180);
        som('fx/brk', 1);
        relogio.hitstop(140);
        cam.tremer(0.5);
        tocar(a.rig, 'atingido', 0.6);
        definirQuebrado(a, true);
        await relogio.esperar(0.45);
        break;
      }
      case 'recuperou': {
        const a = atores.get(ev.alvo);
        if (!a) break;
        definirQuebrado(a, false);
        if (a.vivo) tocar(a.rig, 'guarda');
        break;
      }
      case 'contraAtaque': {
        const a = atores.get(ev.ator);
        const b = atores.get(ev.alvo);
        if (!a || !b) break;
        // golpe rápido de volta: vai, corta e fica (a volta é no fim da ação)
        const p0 = telaDe(a, 'cabeca');
        sobre.rotulo(p0.x, p0.y - 30, 'CONTRA-ATAQUE', '#ffd23a');
        const ini = a.rig.raiz.position.clone();
        const d = new THREE.Vector3(b.rig.raiz.position.x - ini.x, 0, b.rig.raiz.position.z - ini.z);
        const dist = d.length();
        d.normalize();
        const fim = ini.clone().addScaledVector(d, Math.max(0, dist - (a.raio + b.raio + 0.4)));
        a.longe = true;
        a.rig.olharPara(b.rig.raiz.position.x, b.rig.raiz.position.z);
        tocar(a.rig, 'investida', 1.6);
        sobre.linhas('#ffffff', 0.2);
        const rig = a.rig;
        await relogio.animar(0.13, (k) => rig.raiz.position.lerpVectors(ini, fim, k * k));
        tocar(a.rig, 'ataque', 1.5);
        const peito = b.rig.ancora('peito', new THREE.Vector3());
        pecas.rastro(peito, '#ffffff', { tam: 1.7 * b.escala, rotY: Math.atan2(d.x, d.z), incl: -0.8, dur: 0.24 });
        pecas.rastro(peito, a.cor, { tam: 1.4 * b.escala, rotY: Math.atan2(d.x, d.z), incl: 0.7, dur: 0.28 });
        som('fx/lamina-critico', 0.9);
        const p = posNumero(b);
        numero(p.x, p.y, `${ev.v}`, 'critico');
        reagir(b, Math.min(1, ev.v / Math.max(1, hpMax(ev.alvo) * 0.3)), a.cor);
        await relogio.esperar(0.3);
        break;
      }
      case 'forma': {
        const a = atores.get(ev.id);
        if (!a) break;
        if (ev.ativa) {
          definirForma(a, ev.no);
          const p = telaDe(a, 'cabeca');
          sobre.rotulo(p.x, p.y - 26, 'FORMA', corDoNo(ev.no, a.cor));
        } else if (a.noForma === ev.no) definirForma(a, undefined);
        break;
      }
      case 'dominio': {
        const dono = atores.get(ev.dono);
        if (ev.ativo) {
          const cor = corDoNo(ev.no, dono?.cor ?? '#7a5cff');
          // o cenário muda: uma esfera fecha o campo e céu e chão trocam de paleta
          pecas.casca(new THREE.Vector3(0, 0, 0), cor, { de: 30, ate: 13.5, dur: 0.9 });
          definirDominio(cor);
          sobre.flash(cor, 220);
          som('fx/gong', 0.9);
          cam.tremer(0.3);
          await relogio.esperar(0.5);
        } else if (!estado.dominio) definirDominio(null);
        break;
      }
      case 'limitePronto': {
        const a = atores.get(ev.id);
        if (!a) break;
        definirLimite(a, true);
        const p = telaDe(a, 'cabeca');
        sobre.rotulo(p.x, p.y - 34, 'LIMITE!', '#ffd23a');
        pecas.anel(new THREE.Vector3(a.casa.x, 0.03, a.casa.z), '#ffd23a', { raio: 1.6 * a.escala, dur: 0.4 });
        som('fx/campainha', 0.6);
        break;
      }
      case 'aflicao': {
        const a = atores.get(ev.id);
        if (!a) break;
        if (!a.conds.includes('aflicao')) a.conds.push('aflicao');
        a.tintaBase = tintaDe(a);
        aplicarTinta(a);
        redesenharMarcas(a);
        const p = telaDe(a, 'cabeca');
        sobre.rotulo(p.x, p.y - 20, 'AFLIÇÃO', '#9b2fd6');
        pecas.pilar(new THREE.Vector3(a.casa.x, 0, a.casa.z), '#2a1050', { raio: 0.8, alt: 3, dur: 0.6, cor2: '#9b2fd6', dentes: 4 });
        som('fx/sombra', 0.8);
        await relogio.esperar(0.3);
        break;
      }
      case 'queda': {
        const a = atores.get(ev.id);
        if (!a || !a.vivo) break;
        a.vivo = false;
        relogio.hitstop(90);
        tocar(a.rig, 'caido');
        definirForma(a, undefined);
        definirLimite(a, false);
        definirQuebrado(a, false);
        a.conds = [];
        redesenharMarcas(a);
        a.tintaBase = null;
        aplicarTinta(a);
        pecas.anel(new THREE.Vector3(a.rig.raiz.position.x, 0.03, a.rig.raiz.position.z), a.lado === 'inimigos' ? '#ffffff' : '#ff5a4a', { raio: 2 * a.escala, dur: 0.45 });
        som(a.lado === 'inimigos' ? 'fx/impacto' : 'fx/grito', 0.7);
        if (marcadoId === a.id) marcarVez(null);
        await relogio.esperar(0.35);
        break;
      }
      case 'reviveu': {
        const a = atores.get(ev.id);
        if (!a) break;
        a.vivo = true;
        pecas.pilar(new THREE.Vector3(a.casa.x, 0, a.casa.z), '#fff2b0', { raio: 0.8 * a.escala, alt: 6, dur: 0.8 });
        som('fx/luz', 0.8);
        tocar(a.rig, 'erguer');
        const rig = a.rig;
        void relogio.esperar(0.6).then(() => {
          if (a.vivo && a.rig === rig) tocar(rig, 'guarda');
        });
        const p = posNumero(a);
        numero(p.x, p.y, `+${ev.hp}`, 'cura');
        await relogio.esperar(0.4);
        break;
      }
      case 'turno':
        marcarVez(ev.id);
        break;
      default:
        break; // inicio, acao, recurso, quebraDano, fila, fim: nada a encenar aqui
    }
  };

  // ---------- escolha de alvo ----------
  const mira = new THREE.Group();
  cena.add(mira);
  let escolha: {
    validos: Ator[]; todos: boolean; atual: number; resolver: (ids: string[] | null) => void; aberta: number;
    mouse: { x: number; y: number }; itens: { anel: THREE.Mesh; ponteiro: THREE.Mesh }[];
  } | null = null;
  const fecharEscolha = (ids: string[] | null) => {
    const e = escolha;
    if (!e) return;
    escolha = null;
    mira.clear();
    e.resolver(ids);
  };
  const maisPertoDoMouse = (limite: number): number => {
    if (!escolha) return -1;
    let melhor = -1;
    let dMin = limite;
    escolha.validos.forEach((a, i) => {
      const p = telaDe(a);
      const d = Math.hypot(p.x - ctx.entrada.mouse.x, p.y - ctx.entrada.mouse.y);
      if (d < dMin) {
        dMin = d;
        melhor = i;
      }
    });
    return melhor;
  };
  const moverEscolha = (passo: number) => {
    const e = escolha;
    if (!e || e.todos || e.validos.length < 2) return;
    // ordena pela posição na tela para A/D andar na direção certa
    const ordem = e.validos.map((a, i) => ({ i, x: telaDe(a).x })).sort((p, q) => p.x - q.x).map((o) => o.i);
    const pos = ordem.indexOf(e.atual);
    e.atual = ordem[(pos + passo + ordem.length) % ordem.length];
    som('fx/clique', 0.4);
  };
  cancelarEntrada.push(
    ctx.entrada.aoPressionar('esquerda', () => moverEscolha(-1)),
    ctx.entrada.aoPressionar('direita', () => moverEscolha(1)),
    ctx.entrada.aoPressionar('cima', () => moverEscolha(-1)),
    ctx.entrada.aoPressionar('baixo', () => moverEscolha(1)),
    ctx.entrada.aoPressionar('cancelar', () => {
      if (escolha) fecharEscolha(null);
    }),
    ctx.entrada.aoPressionar('confirmar', () => {
      const e = escolha;
      if (!e || performance.now() - e.aberta < 180) return;
      if (ctx.entrada.mouse.botao && !e.todos) {
        // clique: escolhe quem está sob o ponteiro; clique no vazio não confirma
        const i = maisPertoDoMouse(130);
        if (i < 0) return;
        e.atual = i;
      }
      som('fx/clique', 0.6);
      fecharEscolha(e.todos ? e.validos.map((a) => a.id) : [e.validos[e.atual].id]);
    }),
  );

  // ---------- interface da cena ----------
  const api: CenaBatalha = {
    cena,
    camera: cam.camera,

    atualizar(dtReal) {
      if (descartada) return;
      const dt = relogio.avancar(dtReal);
      const t = relogio.t;
      for (const a of atores.values()) {
        if (a.quebrado) a.rig.raiz.rotation.z = 0.24 + Math.sin(t * 2.6) * 0.05; // postura quebrada: torto e cambaleando
        a.rig.atualizar(dt, cam.camera);
        if (a.marcas.children.length) {
          a.rig.ancora('cabeca', a.marcas.position);
          a.marcas.position.y += 0.42 * a.escala;
          a.marcas.rotation.y += dtReal * 1.8;
        }
      }
      arena.atualizar(dtReal);
      cam.atualizar(dtReal);
      cam.camera.updateMatrixWorld();
      pecas.atualizar(dt, cam.camera);
      sobre.atualizar(dtReal);
      if (marcador.visible && marcadoId) {
        const a = atores.get(marcadoId);
        if (a) marcador.position.set(a.casa.x, 0.03, a.casa.z);
        marcador.rotation.y += dtReal * 1.4;
      }
      const e = escolha;
      if (e) {
        const m = ctx.entrada.mouse;
        if (!e.todos && (Math.abs(m.x - e.mouse.x) > 3 || Math.abs(m.y - e.mouse.y) > 3)) {
          e.mouse = { x: m.x, y: m.y };
          const i = maisPertoDoMouse(120);
          if (i >= 0) e.atual = i;
        }
        const pulso = 1 + Math.sin(performance.now() / 110) * 0.08;
        e.itens.forEach((it, i) => {
          const a = e.validos[i];
          const sel = e.todos || i === e.atual;
          const base = Math.max(1, a.raio / 0.38);
          it.anel.position.set(a.rig.raiz.position.x, 0.04, a.rig.raiz.position.z);
          it.anel.scale.setScalar(base * (sel ? pulso : 0.7));
          it.anel.rotation.y += dtReal * (sel ? 2.4 : 0.6);
          it.ponteiro.visible = sel;
          a.rig.ancora('cabeca', it.ponteiro.position);
          it.ponteiro.position.y += 0.5 * a.escala + Math.sin(performance.now() / 160) * 0.06;
          it.ponteiro.rotation.y += dtReal * 3;
        });
      }
      const fila = noProximoQuadro;
      noProximoQuadro = [];
      for (const f of fila) f();
    },

    redimensionar(l, a) {
      cam.redimensionar(l, a);
    },

    trocarEstilo() {
      if (ocupada) trocaPendente = true;
      else void recriarRigs();
    },

    async abrir(eventos) {
      if (descartada) return;
      for (const ev of eventos) if (ev.t === 'turno') marcarVez(ev.id);
      const cH = centroLado('herois');
      const cI = centroLado('inimigos');
      const nomes = estado.combatentes.filter((c) => c.lado === 'inimigos' && c.vivo).map((c) => c.nome);
      marcador.visible = false;
      sobre.entrada(nomes);
      som('fx/cut', 0.9);
      // varre os inimigos, depois os heróis, e abre para o plano geral
      cam.plano((t) => ({
        pos: new THREE.Vector3(cI.x - 4.2, 0.9, cI.z + 3.2 - t * 1.9), olhar: new THREE.Vector3(cI.x, 1.1, cI.z + 1.2 - t * 0.9), fov: 38, roll: -0.07,
      }), { corte: true });
      await relogio.esperar(0.35, true);
      som('fx/tensao', 0.6);
      await relogio.esperar(1.25, true);
      if (descartada) return;
      cam.plano((t) => ({
        pos: new THREE.Vector3(cH.x + 3.6, 0.8, cH.z - 3.0 + t * 1.9), olhar: new THREE.Vector3(cH.x, 1.15, cH.z - 1.0 + t * 0.9), fov: 36, roll: 0.07,
      }), { corte: true });
      for (const a of atores.values()) if (a.lado === 'herois' && a.vivo) tocar(a.rig, 'guarda');
      som('fx/lamina-movimento', 0.6);
      await relogio.esperar(1.2, true);
      cam.geral(false);
      marcarVez(estado.daVez);
      await relogio.esperar(0.5, true);
    },

    focarAtor(id) {
      const a = atores.get(id);
      if (a) {
        marcarVez(id);
        cam.comando(a.corpo, frenteDe(a));
      }
      const ponto = new THREE.Vector3();
      const dir = new THREE.Vector3();
      return () => {
        const ator = atores.get(id);
        if (!ator) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        // um ponto ao lado do ator (à direita na tela), na altura do peito
        ator.rig.ancora('peito', ponto).addScaledVector(cam.direita(dir), 0.95 * Math.max(1, ator.escala));
        const p = tela(ponto);
        return { x: p.x, y: p.y };
      };
    },

    escolherAlvos(validos, todos) {
      fecharEscolha(null);
      const lista = validos.map((id) => atores.get(id)).filter((a): a is Ator => !!a);
      if (!lista.length || descartada) return Promise.resolve(null);
      const de = acao?.ator.casa ?? (marcadoId ? atores.get(marcadoId)?.casa : undefined) ?? centroLado(oposto(lista[0].lado));
      cam.alvos(lista.map((a) => a.corpo), de);
      const cor = lista[0].lado === 'inimigos' ? '#ff4a3a' : '#5affa0';
      const itens = lista.map(() => {
        const an = new THREE.Mesh(geoMira, matLocal(cor));
        const po = new THREE.Mesh(geoPonteiro, matLocal('#ffffff'));
        mira.add(an, po);
        return { anel: an, ponteiro: po };
      });
      return new Promise<string[] | null>((resolver) => {
        escolha = { validos: lista, todos, atual: 0, resolver, aberta: performance.now(), mouse: { x: ctx.entrada.mouse.x, y: ctx.entrada.mouse.y }, itens };
      });
    },

    async encenar(tel, meus) {
      if (descartada) return [];
      fecharEscolha(null);
      await finalizarAcao(); // uma ação anterior ainda em pose: encerra antes
      ocupada = true;
      try {
        return await encenarInterno(tel, meus);
      } catch (e) {
        console.error('encenar', e);
        anel(null);
        iniciarSegura();
        return [];
      }
    },

    async resultado(eventos, novo) {
      estado = novo;
      if (descartada) return;
      ocupada = true;
      if (tetoSegura) {
        clearTimeout(tetoSegura);
        temporizadores.delete(tetoSegura);
        tetoSegura = null;
      }
      relogio.escala = 1;
      pilhaNumeros.clear();
      const ctl = { primeiraRolagem: true };
      for (const ev of eventos) {
        if (descartada) return;
        try {
          await mostrarEvento(ev, ctl);
        } catch (e) {
          console.error('resultado', ev.t, e);
        }
      }
      if (eventos.length) await relogio.esperar(0.25);
      await finalizarAcao();
      if (descartada) return;
      await sincronizar();
    },

    async fechar(vitoria) {
      if (descartada) return;
      await finalizarAcao();
      marcarVez(null);
      const lado: Lado = vitoria ? 'herois' : 'inimigos';
      const c = centroLado(lado);
      if (vitoria) {
        som('fx/fanfarra', 0.8);
        for (const a of atores.values()) if (a.lado === 'herois' && a.vivo) tocar(a.rig, 'vitoria');
        // pose de vitória com a câmera orbitando os heróis
        cam.plano((t) => {
          const ang = 0.9 + t * 0.42;
          return { pos: new THREE.Vector3(c.x + Math.cos(ang) * 4.6, 1.0 + t * 0.12, c.z + Math.sin(ang) * 4.6), olhar: new THREE.Vector3(c.x, 1.1, c.z), fov: 36, roll: 0.04 };
        }, { corte: true });
        const pe = c.clone().setY(0.03);
        pecas.anel(pe, '#ffd23a', { raio: 5, dur: 0.8 });
        sobre.linhas('#ffffff', 0.4);
        await relogio.esperar(2.8, true);
      } else {
        // queda em câmera lenta
        som('fx/derrota', 0.8);
        relogio.escala = 0.3;
        const cH = centroLado('herois');
        for (const a of atores.values()) if (a.lado === 'herois') tocar(a.rig, 'caido', 0.5);
        cam.plano((t) => ({ pos: new THREE.Vector3(cH.x - 1.2, 0.5 + t * 0.5, cH.z + 3.6 + t * 0.3), olhar: new THREE.Vector3(cH.x, 0.5, cH.z), fov: 34, roll: 0.12 }), { corte: true });
        sobre.cortina(true);
        await relogio.esperar(2.8, true);
        relogio.escala = 1;
      }
    },

    descartar() {
      if (descartada) return;
      descartada = true;
      fecharEscolha(null);
      for (const f of cancelarEntrada) f();
      for (const id of temporizadores) clearTimeout(id);
      temporizadores.clear();
      relogio.encerrar();
      anel(null);
      for (const f of noProximoQuadro) f();
      noProximoQuadro = [];
      for (const a of [...atores.values()]) removerAtor(a);
      pecas.descartar();
      descartarMateriaisFx();
      arena.descartar();
      sobre.descartar();
      for (const g of [geoAnel, geoSeta, geoMira, geoPonteiro, geoMarca]) g.dispose();
      for (const m of matsLocais.values()) m.dispose();
      matsLocais.clear();
      marcador.removeFromParent();
      mira.removeFromParent();
    },
  };
  return api;
}
