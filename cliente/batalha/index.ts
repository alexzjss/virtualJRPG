// Cena de batalha 3D: arena por tema, formação, diretor de câmera, coreografia por família, VFX por elemento,
// direção de cena Demon Slayer (respiração → título da forma → avanço → impacto → zanshin), cutscene de ápice, QTE estilo Storm
// (ui.qte / ui.martelar), Choque de feixes, Votos, falas e estágios de transformação.
// Convenções: .devin/skills/{arte-anime,animacao-kimetsu,coreografia-combate,qte-storm,cel-anime-3d,audio-jogo}.
// Peças: arena.ts · camera.ts · coreografia.ts · qte.ts · vfx/ · sobreposicao.ts · util.ts (relógio de cena).
import * as THREE from 'three';
import type { CenaBatalha, Contexto } from '../nucleo/contratos';
import type { Comando, Combatente, Condicao, Elemento, EstadoBatalha, EventoBatalha, FamiliaAnim, Lado, NoGrafo, Qualidade, RespostaTiming, Telegrafo, TipoDefesa } from '../../shared/tipos';
import { criarArena } from './arena';
import { criarDiretorCamera } from './camera';
import { FAMILIAS, FAMILIAS_GRUPO, executarBatida, tocar, voltarParaCasa, type Ator, type Palco } from './coreografia';
import { criarSobreposicao } from './sobreposicao';
import { comTeto, criarRelogio, paraTela } from './util';
import { JANELA, planejarAtaque, planejarDefesa, respostaAtaque, respostaDefesa } from './qte';
import { criarPecas, descartarMateriaisFx, estiloDe, type FeixeVivo } from './vfx';

export { TEMAS_ARENA } from './arena';
export { LISTA_FAMILIAS, FAMILIAS } from './coreografia';
export { ESTILOS as ESTILOS_ELEMENTO } from './vfx';

const TELEGRAFO_ANTES = 0.5;
const TETO_SEGURA_MS = 1500;
// tempo até o impacto de cada batida depois da primeira: irregular, não metrônomo
const RITMO = {
  livre: [0.36, 0.26, 0.5, 0.3, 0.42],
  ataque: [0.48, 0.38, 0.62, 0.42, 0.54],
  defesa: [0.66, 0.54, 0.8, 0.58, 0.7],
};
const PRIMEIRA = { livre: 0.55, ataque: 0.72, defesa: 0.82 };

const ORDINAIS = ['Primeira', 'Segunda', 'Terceira', 'Quarta', 'Quinta', 'Sexta', 'Sétima', 'Oitava', 'Nona', 'Décima', 'Décima Primeira', 'Décima Segunda'];
const NOME_SETOR: Record<string, string> = {
  indra: 'Indra', fuhaku: 'Fuhaku', hiruko: 'Hiruko', kagutsuchi: 'Kagutsuchi', susanoo: 'Susanoo', atlas: 'Atlas', amaterasu: 'Amaterasu',
  tsukuyomi: 'Tsukuyomi', shukketsu: 'Shukketsu', marcial: 'Marcial', aura: 'Aura', oculto: 'Oculto',
};
const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
/** "Estilo de Indra · Terceira Forma" para nós com `numero` */
const estiloForma = (no?: NoGrafo): string | undefined =>
  no?.numero ? `Estilo de ${NOME_SETOR[no.setor] ?? no.setor} · ${ORDINAIS[no.numero - 1] ?? `${no.numero}ª`} Forma` : undefined;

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
  /** gancho de depuração/captura: a página pode ouvir os marcos da encenação em window.__btMarco */
  const marco = (nome: string) => {
    try {
      (window as unknown as { __btMarco?: (n: string) => void }).__btMarco?.(nome);
    } catch {
      /* gancho opcional */
    }
  };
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
  const tecnicaDe = (no?: string): NoGrafo | undefined => {
    if (!no) return undefined;
    try {
      return ctx.motor.tecnica(no) ?? ctx.grafo?.porId?.[no];
    } catch {
      return undefined;
    }
  };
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
    const est = no ? tecnicaDe(no)?.forma?.estagio ?? 1 : 0;
    a.estagio = est;
    a.corForma = no ? corDoNo(no, a.cor) : undefined;
    // cada estágio sobe a aura e carrega as marcas (tinta) no corpo
    if (no) a.auraForma = pecas.aura(() => a.rig.raiz.position, corDoNo(no, a.cor), { raio: a.raio * (1.6 + 0.35 * est), alt: a.rig.altura * (1.0 + 0.3 * est) });
  };
  const definirLimite = (a: Ator, pronto: boolean) => {
    if (pronto === !!a.auraLimite) return;
    a.auraLimite?.remover();
    a.auraLimite = pronto ? pecas.aura(() => a.rig.raiz.position, '#ffd23a', { raio: a.raio * 1.45, alt: a.rig.altura * 0.75, cor2: '#ff8a1a' }) : undefined;
  };
  const tintaDe = (a: Ator): Ator['tintaBase'] =>
    a.quebrado ? { cor: '#5a78c8', forca: 0.55 } : a.conds.includes('aflicao') ? { cor: '#9b2fd6', forca: 0.45 }
      : a.estagio && a.corForma ? { cor: a.corForma, forca: Math.min(0.5, 0.1 + 0.12 * a.estagio) } : null;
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
  // aquece os shaders no primeiro quadro da batalha: sem isso a primeira técnica paga a compilação inteira
  try {
    ctx.renderer.compile(cena, cam.camera);
  } catch {
    /* compile é otimização; segue sem */
  }

  // ---------- ação em curso: segura da pose e volta à formação ----------
  let acao: { ator: Ator } | null = null;
  /** predição: anúncio já encenado por `antecipar`, aguardando o telegrafo real com o mesmo comando */
  let antecipada: { chave: string } | null = null;
  const chaveComando = (c: Comando) => `${c.ator}|${c.tipo}|${c.no ?? ''}|${(c.alvos ?? []).join(',')}`;
  let tetoSegura: ReturnType<typeof setTimeout> | null = null;
  const finalizarAcao = async () => {
    if (tetoSegura) {
      clearTimeout(tetoSegura);
      temporizadores.delete(tetoSegura);
      tetoSegura = null;
    }
    relogio.escala = 1;
    defesaViva = null;
    fecharChoque();
    arena.escurecer(0);
    arena.chapar(null);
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
    relogio.escala = Math.min(relogio.escala, 0.35);
    tetoSegura = depois(TETO_SEGURA_MS, () => {
      tetoSegura = null;
      void finalizarAcao();
    });
  };

  // ---------- QTE (skill qte-storm): a UI mostra os botões e mede; a cena dá o retorno em 3D ----------
  const uiQte = (d: Parameters<Contexto['ui']['qte']>[0]): Promise<Qualidade[]> => {
    try {
      if (typeof ctx.ui.qte === 'function') return ctx.ui.qte(d);
    } catch (e) {
      console.error(e);
    }
    return Promise.resolve(d.passos.map(() => 'falha' as Qualidade));
  };
  const uiMartelar = (d: Parameters<Contexto['ui']['martelar']>[0]): Promise<number> => {
    try {
      if (typeof ctx.ui.martelar === 'function') return ctx.ui.martelar(d);
    } catch (e) {
      console.error(e);
    }
    return Promise.resolve(0);
  };
  const cancelarQte = () => {
    try {
      ctx.ui.cancelarQTE?.();
    } catch (e) {
      console.error(e);
    }
  };

  /** retorno imediato da defesa no corpo do defensor: faísca de aparo ou passo de esquiva */
  const feedbackDefesa = (a: Ator, tipo: 'aparar' | 'esquivar', q: Qualidade) => {
    const peito = a.rig.ancora('peito', new THREE.Vector3());
    tocar(a.rig, tipo, 1.3);
    const fr = frenteDe(a);
    const dir = new THREE.Vector3(fr.x - a.casa.x, 0, fr.z - a.casa.z).normalize();
    if (tipo === 'aparar') {
      const ponto = peito.clone().addScaledVector(dir, 0.55 * a.escala);
      pecas.explosao(ponto, '#ffffff', { tam: q === 'perfeito' ? 1.2 : 0.75, dentes: 6, prof: 0.75, cor2: '#c8a45a', dur: 0.2 });
      pecas.respingos(ponto, '#f0d48a', { n: q === 'perfeito' ? 7 : 4, vel: 5, tam: 0.1, dur: 0.3 });
      som(q === 'perfeito' ? 'fx/aparo-perfeito' : 'fx/aparo', q === 'perfeito' ? 1 : 0.7);
      if (q === 'perfeito') {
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
      som('fx/esquiva', 0.8);
    }
  };
  /** passos de defesa em aberto (instante real de cada um): J/K lidos no keydown só para o retorno em cena; quem pontua é a UI */
  let defesaViva: { tipo: 'aparar' | 'esquivar'; emReal: number; defensores: Ator[]; usado: boolean }[] | null = null;
  const aoTeclaDefesa = (ev: KeyboardEvent) => {
    if (ev.repeat || !defesaViva) return;
    const tipo = ev.code === 'KeyJ' ? 'aparar' : ev.code === 'KeyK' ? 'esquivar' : null;
    if (!tipo) return;
    const agora = performance.now();
    const p = defesaViva.find((x) => !x.usado && Math.abs(agora - x.emReal) <= JANELA[x.tipo].bom);
    if (!p || p.tipo !== tipo) return;
    p.usado = true;
    const q: Qualidade = Math.abs(agora - p.emReal) <= JANELA[tipo].perfeito ? 'perfeito' : 'bom';
    for (const a of p.defensores) if (a.vivo) feedbackDefesa(a, tipo, q);
  };
  window.addEventListener('keydown', aoTeclaDefesa, true);
  cancelarEntrada.push(() => window.removeEventListener('keydown', aoTeclaDefesa, true));

  // ---------- Choque: dois feixes pintados se empurrando ----------
  interface ChoqueVivo { fA: FeixeVivo; fB: FeixeVivo | null; k: number; ator: Ator; alvo: Ator; elA: Elemento; elB: Elemento }
  let choqueVivo: ChoqueVivo | null = null;
  const pontoChoque = (c: ChoqueVivo, alvo = new THREE.Vector3()) =>
    alvo.lerpVectors(c.ator.rig.ancora('mao', new THREE.Vector3()), c.alvo.rig.ancora('peito', new THREE.Vector3()), c.k);
  const abrirChoque = (ator: Ator, alvo: Ator, elA: Elemento, elB: Elemento, doisLados: boolean, larg = 1.1): ChoqueVivo => {
    const c: ChoqueVivo = { fA: { remover() {} }, fB: null, k: doisLados ? 0.5 : 0.05, ator, alvo, elA, elB };
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vM = new THREE.Vector3();
    c.fA = pecas.feixeVivo(() => ator.rig.ancora('mao', vA), () => pontoChoque(c, vM), elA, { larg });
    if (doisLados) c.fB = pecas.feixeVivo(() => alvo.rig.ancora('peito', vB), () => pontoChoque(c, vM), elB, { larg });
    return c;
  };
  const fecharChoque = () => {
    choqueVivo?.fA.remover();
    choqueVivo?.fB?.remover();
    choqueVivo = null;
  };
  /** anéis de choque em traço e respingos no ponto de contato */
  const faiscarChoque = (c: ChoqueVivo, forte = false) => {
    const p = pontoChoque(c);
    pecas.anel(p, '#ffffff', { raio: forte ? 2.6 : 1.5, vertical: true, dur: 0.3, espessura: 0.25 });
    pecas.respingos(p, estiloDe(c.elA).cor, { n: 4, vel: 4, tam: 0.14 });
    if (c.fB) pecas.respingos(p, estiloDe(c.elB).cor, { n: 4, vel: 4, tam: 0.14 });
    cam.tremer(forte ? 0.4 : 0.14);
  };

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
  const cutscene = async (tel: Telegrafo, ator: Ator, alvo: Ator, estiloTxt?: string) => {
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
      // plano 1: respiração — rosto em contra-plongée, o fundo escurece, traços do elemento sobem do chão
      cam.rosto(ator.corpo, alvo === ator ? frenteDe(ator) : alvo.casa, { baixo: true, dist: 1.7 });
      tocar(ator.rig, 'conjurar', 0.6);
      pecas.tracos(pes(), estilo.cor, { n: 9, raio: ator.raio * 2.2, alt: ator.rig.altura * 1.4, dur: 0.9 });
      sobre.cutin({ cor: ator.cor, retrato: ator.retrato, inimigo: ator.lado === 'inimigos' });
      som('fx/cutin', 0.9);
      await esperarOu(1.0, parar);
      // plano 2: órbita aberta, círculo no chão, aura crescendo
      if (!pulou) {
        cam.tecnica('orbita', ator.corpo, alvo === ator ? { p: frenteDe(ator), altura: 1.7, raio: 0.4 } : alvo.corpo, 1.5);
        pecas.circulo(pes(), estilo.cor, { raio: 2.6 * ator.escala, dur: 3.6, glifo: kanji.slice(0, 1) });
        pecas.respingos(new THREE.Vector3(pes().x, 0.1, pes().z), estilo.cor2, { n: 9, vel: 2.2, tam: 0.16, grav: 2, dur: 1.2 });
        auraGrande = pecas.aura(pes, estilo.cor, { raio: ator.raio * 3.2, alt: ator.rig.altura * 2.3, cor2: estilo.cor2 });
        som('fx/forma', 0.9);
        cam.tremer(0.12);
        await esperarOu(1.3, parar);
      }
      // plano 3: o alvo visto de trás, com o ator ao fundo; o cenário vira cor chapada com riscos
      if (!pulou && alvo !== ator) {
        const d = new THREE.Vector3(alvo.casa.x - ator.casa.x, 0, alvo.casa.z - ator.casa.z).normalize();
        const base = alvo.casa.clone().addScaledVector(d, 2.6 * Math.max(1, alvo.escala)).add(new THREE.Vector3(0, alvo.rig.altura * 0.9, 1.1));
        const olhar = ator.casa.clone().setY(ator.rig.altura * 0.6);
        cam.plano((t) => ({ pos: base.clone().addScaledVector(d, -t * 0.5), olhar, fov: 34, roll: -0.09 }), { corte: true });
        auraGrande?.remover();
        auraGrande = null;
        arena.chapar(estilo.cor);
        sobre.linhas(estilo.cor, 0.85);
        som('fx/passo', 0.7);
        await esperarOu(0.85, parar);
      }
      // plano 4: título da forma em papel, pilar e tremor
      if (!pulou) {
        arena.chapar(estilo.cor);
        cam.tecnica('aproximacao', ator.corpo, alvo === ator ? { p: frenteDe(ator), altura: 1.7, raio: 0.4 } : alvo.corpo, 1.2);
        sobre.tituloForma({ kanji, estilo: estiloTxt, nome: tel.nome, cor: estilo.cor, inimigo: ator.lado === 'inimigos', ms: 1350 });
        auraGrande?.remover();
        auraGrande = null;
        pecas.tracos(pes(), estilo.cor, { n: 12, raio: ator.raio * 3, alt: ator.rig.altura * 2.2, dur: 1.2 });
        som('fx/titulo-forma', 1);
        marco('apice');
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
      arena.chapar(null);
      arena.escurecer(0.45); // o fundo segue meio escuro até a ação terminar
      if (pulou) sobre.flash('#ffffff', 100);
    }
  };

  /** final secreto (5 estrelas): plano extra — rosto sobre fundo chapado, depois o golpe floresce de novo, maior */
  const finalSecreto = async (tel: Telegrafo, ator: Ator, alvos: Ator[]) => {
    const estilo = estiloDe(tel.elemento);
    relogio.escala = 1;
    arena.chapar(estilo.cor);
    cam.rosto(ator.corpo, alvos[0]?.casa ?? frenteDe(ator), { baixo: true, dist: 1.5 });
    sobre.titulo('FINAL SECRETO', tel.anim?.kanji ?? estilo.glifo, estilo.cor);
    som('fx/qte-estrela', 0.9);
    await relogio.esperar(0.55, true);
    if (descartada) return;
    if (alvos[0] && alvos[0] !== ator) cam.impacto(alvos[0].corpo, ator.corpo, 1);
    for (const a of alvos) {
      if (a === ator) continue;
      const peito = a.rig.ancora('peito', new THREE.Vector3());
      pecas.flor(peito, tel.elemento, { tam: 3.6 * a.escala, dur: 0.8 });
      pecas.explosao(peito, '#ffffff', { tam: 2.2 * a.escala, dentes: 12, cor2: estilo.cor, dur: 0.25 });
      piscar(a, '#ffffff', 90);
    }
    sobre.impacto(90, 18);
    relogio.hitstop(140);
    cam.tremer(0.6);
    som('fx/critico', 1);
    await relogio.esperar(0.6, true);
    arena.chapar(null);
  };

  /** técnica com `tel.choque`: disparo → (chamada ao alvo) → feixes se empurrando enquanto os participantes martelam L */
  const encenarChoque = async (tel: Telegrafo, ator: Ator, alvo: Ator, meus: string[], fam: FamiliaAnim): Promise<RespostaTiming[]> => {
    const ch = tel.choque;
    if (!ch) return [];
    const estilo = estiloDe(tel.elemento);
    const atacoEu = meus.includes(ator.id);
    const meuAlvo = !atacoEu && meus.includes(alvo.id) && alvo.lado !== ator.lado;
    const pe = new THREE.Vector3(ator.casa.x, 0.02, ator.casa.z);
    cam.tecnica('lateral', ator.corpo, alvo.corpo, 3, true);
    tocar(ator.rig, 'conjurar');
    pecas.tracos(pe, estilo.cor, { n: 8, raio: ator.raio * 2, alt: ator.rig.altura * 1.3, dur: 0.8 });
    pecas.anel(ator.rig.ancora('mao', new THREE.Vector3()), estilo.cor, { raio: 0.9 * ator.escala, vertical: true, dur: 0.7, espessura: 0.4 });
    // o ator crava o disparo (1 botão); o alvo humano decide se entra no Choque (L em 900 ms)
    const promAtq = atacoEu ? uiQte({ modo: 'ataque', passos: [{ tecla: 'j', emMs: 850 }], ancora: () => telaDe(alvo) }) : null;
    let noAlvo: string | undefined;
    if (meuAlvo && ch.opcoes.length) {
      sobre.chamada('CHOQUE — L', tecnicaDe(ch.opcoes[0])?.nome ?? 'responder com técnica', estilo.cor, 900);
      som('fx/qte-aviso', 0.8);
      let apertou = false;
      const soltar = ctx.entrada.aoPressionar('especial', () => (apertou = true));
      const tecla = (ev: KeyboardEvent) => {
        if (ev.code === 'KeyL') apertou = true;
      };
      window.addEventListener('keydown', tecla, true);
      await esperarOu(0.9, () => apertou);
      soltar();
      window.removeEventListener('keydown', tecla, true);
      if (apertou) noAlvo = ch.opcoes[0];
    } else await relogio.esperar(0.85, true);
    if (noAlvo === undefined && meuAlvo && ch.forcado) noAlvo = '';
    if (descartada) return [];
    const qAtaque: Qualidade = promAtq ? (await comTeto(promAtq, 700))?.[0] ?? 'falha' : 'falha';
    const doisLados = !!ch.certo || !!noAlvo || (!!ch.forcado && ch.opcoes.length > 0 && !meuAlvo);
    const elB: Elemento = tecnicaDe(noAlvo || ch.opcoes[0])?.elemento ?? 'aura';

    // disparo: os feixes saem e a câmera orbita devagar o ponto de encontro
    const c = abrirChoque(ator, alvo, tel.elemento, elB, doisLados, 1.1 * (1 + 0.15 * (ator.estagio ?? 0)));
    choqueVivo = c;
    tocar(ator.rig, FAMILIAS[fam].golpe);
    if (doisLados) tocar(alvo.rig, 'conjurar');
    som(`fx/el-${tel.elemento}`, 0.8);
    som('fx/choque', doisLados ? 1 : 0.5);
    marco('choque');
    sobre.flash(estilo.cor, 120);
    if (doisLados) sobre.chamada('CHOQUE', `${ator.nome} × ${alvo.nome}`, estilo.cor, 800);
    arena.escurecer(0.6);
    const meio = new THREE.Vector3().addVectors(ator.casa, alvo.casa).multiplyScalar(0.5);
    const dist = ator.casa.distanceTo(alvo.casa);
    const ang0 = Math.atan2(alvo.casa.x - ator.casa.x, alvo.casa.z - ator.casa.z) + Math.PI / 2;
    cam.plano((t) => {
      const ang = ang0 + 0.5 - t * 0.2;
      return { pos: new THREE.Vector3(meio.x + Math.sin(ang) * (dist * 0.55 + 3.4), 1.0 + t * 0.1, meio.z + Math.abs(Math.cos(ang)) * (dist * 0.55 + 3.4)), olhar: new THREE.Vector3(meio.x, 1.15, meio.z), fov: 38, roll: 0.06 };
    }, { corte: true });
    const durMs = 2600;
    const participa = atacoEu || (meuAlvo && doisLados) || (meuAlvo && ch.forcado);
    relogio.escala = 0.35; // câmera lenta durante o martelar
    // retratos nas pontas da disputa
    const ret = { eu: (atacoEu ? ator : alvo).retrato, rival: (atacoEu ? alvo : ator).retrato };
    const promForca = participa
      ? uiMartelar({ tecla: 'l', duracaoMs: durMs, rotulo: 'MARTELE!', lados: { eu: atacoEu ? ator.nome : alvo.nome, rival: atacoEu ? alvo.nome : ator.nome }, retratos: ret })
      : (void uiMartelar({ tecla: 'l', duracaoMs: durMs, lados: { eu: ator.nome, rival: alvo.nome }, retratos: { eu: ator.retrato, rival: alvo.retrato }, assistir: true }), null);
    let passo = -1;
    await relogio.animar(durMs / 1000, (k) => {
      const p = Math.floor((k * durMs * 12) / 1000);
      if (p === passo) return;
      passo = p;
      // dois lados: o ponto de contato oscila; um lado só: o feixe avança e pressiona o alvo
      c.k = doisLados ? 0.5 + 0.09 * Math.sin(p * 0.9) + 0.05 * Math.sin(p * 2.3) : Math.min(0.86, 0.05 + k * 2.2) + 0.02 * Math.sin(p * 2);
      if (p % 3 === 0) faiscarChoque(c);
    }, true);
    if (descartada) return [];
    const forca = promForca ? (await comTeto(promForca, 700)) ?? 0 : undefined;
    relogio.escala = 1;
    const respostas: RespostaTiming[] = [];
    if (atacoEu) respostas.push({ seq: tel.seq, combatente: ator.id, ataque: tel.golpes.map(() => qAtaque), forca });
    if (!doisLados) {
      // sem Choque: o feixe chega; o alvo humano ainda pode defender (botão indicado)
      const pedida = meuAlvo ? tel.golpes.find((g) => g.alvo === alvo.id)?.defesa : undefined;
      let promDef: Promise<Qualidade[]> | null = null;
      if (pedida) {
        const j = JANELA[pedida];
        promDef = uiQte({ modo: 'defesa', passos: [{ tecla: pedida === 'aparar' ? 'j' : 'k', emMs: 700 }], ancora: () => telaDe(alvo, 'cabeca'), perfeitoMs: j.perfeito, bomMs: j.bom });
        defesaViva = [{ tipo: pedida, emReal: performance.now() + 700, defensores: [alvo], usado: false }];
      }
      const k0 = c.k;
      await relogio.animar(pedida ? 0.7 : 0.2, (k) => (c.k = k0 + (1 - k0) * k * k), true);
      const peito = alvo.rig.ancora('peito', new THREE.Vector3());
      pecas.flor(peito, tel.elemento, { tam: 2.6 * alvo.escala, dur: 0.6 });
      pecas.explosao(peito, '#ffffff', { tam: 1.5 * alvo.escala, dentes: 10, cor2: estilo.cor, dur: 0.22 });
      sobre.impacto(80, -20);
      relogio.hitstop(120);
      cam.tremer(0.45);
      som('fx/impacto-forte', 0.9);
      piscar(alvo, '#ffffff', 80);
      fecharChoque();
      const qDef = promDef ? (await comTeto(promDef, 500))?.[0] ?? 'falha' : 'falha';
      defesaViva = null;
      if (meuAlvo) {
        respostas.push({
          seq: tel.seq, combatente: alvo.id, forca: ch.forcado ? forca : undefined, choque: noAlvo,
          defesa: tel.golpes.filter((g) => g.alvo === alvo.id).map(() => (pedida && qDef !== 'falha' ? { tipo: pedida, q: qDef } : { tipo: 'nenhuma' as TipoDefesa, q: 'falha' as Qualidade })),
        });
      }
    } else if (meuAlvo) {
      // os feixes ficam travados no meio até o resultado dizer quem venceu
      respostas.push({ seq: tel.seq, combatente: alvo.id, forca, choque: noAlvo ?? '', defesa: tel.golpes.filter((g) => g.alvo === alvo.id).map(() => ({ tipo: 'nenhuma' as TipoDefesa, q: 'falha' as Qualidade })) });
    }
    iniciarSegura();
    return respostas;
  };

  const encenarInterno = async (tel: Telegrafo, meus: string[]): Promise<RespostaTiming[]> => {
    const ator = atores.get(tel.comando.ator);
    if (!ator) return [];
    const fam: FamiliaAnim = tel.anim && FAMILIAS[tel.anim.familia] ? tel.anim.familia : 'soco';
    const def = FAMILIAS[fam];
    const estilo = estiloDe(tel.elemento);
    const batidas = montarBatidas(tel, fam);
    // técnica sem golpes no telégrafo (forma, suporte em si): uma batida no próprio ator
    if (!batidas.length && tel.comando.tipo === 'tecnica') batidas.push({ indices: [], alvos: [ator] });
    const atacoEu = meus.includes(ator.id);
    const defensores: Ator[] = [];
    if (!atacoEu) {
      for (const g of tel.golpes) {
        const a = atores.get(g.alvo);
        if (a && a.lado !== ator.lado && meus.includes(a.id) && !defensores.includes(a)) defensores.push(a);
      }
    }
    const alvoPrincipal = batidas.find((b) => b.alvos.length)?.alvos[0] ?? ator;
    const no = tecnicaDe(tel.comando.no);
    const grau = tel.grau ?? no?.grau ?? 1;
    const apice = !!(tel.apice || tel.anim?.cutscene);
    const inimigo = ator.lado === 'inimigos';
    const estiloTxt = estiloForma(no);
    // direção completa (respiração → título → avanço → impacto → zanshin) para Formas numeradas, cut-in e grau 3+
    const completa = !apice && batidas.length > 0 && (!!no?.numero || !!tel.anim?.cutin || grau >= 3);
    const forcaRastro = 1 + 0.15 * (ator.estagio ?? 0);
    const paraOnde = alvoPrincipal === ator ? frenteDe(ator) : alvoPrincipal.casa;
    // predição: se o anúncio deste mesmo comando já foi encenado por `antecipar`, recomeça do avanço
    const ant = antecipada;
    antecipada = null;
    acao = { ator };
    marcador.visible = false;

    if (ant && !apice) {
      marco('anuncio-pronto'); // continuação: o eco confirmou a antecipação
    } else if (apice) {
      // ápice: cutscene própria, pulável (respiração, órbita, fundo chapado, título)
      await cutscene(tel, ator, alvoPrincipal, estiloTxt);
    } else if (completa) {
      // 1. respiração: o ator firma a pose, a câmera fecha no rosto, traços do elemento sobem do chão
      const pe = new THREE.Vector3(ator.rig.raiz.position.x, 0.02, ator.rig.raiz.position.z);
      cam.rosto(ator.corpo, paraOnde, { dist: 1.6, baixo: true });
      tocar(ator.rig, def.preparo, 0.7);
      arena.escurecer(0.6);
      pecas.tracos(pe, estilo.cor, { n: 8, raio: ator.raio * 2, alt: ator.rig.altura * 1.25, dur: 0.6 });
      pecas.aura(() => ator.rig.raiz.position, estilo.cor, { raio: ator.raio * 1.5, alt: ator.rig.altura * 0.9, dur: 1.1, cor2: estilo.cor2 });
      som(`fx/el-${tel.elemento}`, 0.35);
      if (tel.anim?.cutin) {
        sobre.cutin({ cor: ator.cor, retrato: ator.retrato, inimigo });
        som('fx/cutin', 0.8);
      }
      await relogio.esperar(tel.anim?.cutin ? 0.5 : 0.4, true);
      if (descartada) return [];
      // 2. título (pulável): faixa vertical de papel com o kanji, o estilo e o nome
      let pulou = false;
      const soltar = ctx.entrada.aoPressionar('confirmar', () => (pulou = true));
      sobre.tituloForma({ kanji: tel.anim?.kanji ?? estilo.glifo, estilo: estiloTxt, nome: tel.nome, cor: estilo.cor, inimigo });
      sobre.linhas(estilo.cor, 0.6);
      som('fx/titulo-forma', 0.9);
      marco('titulo');
      await esperarOu(0.6, () => pulou);
      soltar();
      arena.escurecer(0.3);
    } else {
      // versão curta (graus 1–2): faixa da UI e um corte rápido para o ator
      try {
        ctx.ui.faixa(tel.nome, tel.elemento);
      } catch (e) {
        console.error(e);
      }
      cam.rosto(ator.corpo, paraOnde, { dist: 2.1 });
      tocar(ator.rig, def.preparo);
      som('fx/passo', 0.4);
      await relogio.esperar(0.22);
    }
    if (descartada) return [];

    if (!batidas.length) {
      // defender / passar / fugir: só uma pose
      const pe = new THREE.Vector3(ator.casa.x, 0.02, ator.casa.z);
      if (tel.comando.tipo === 'defender') {
        tocar(ator.rig, 'aparar');
        pecas.anel(pe, '#7fe3ff', { raio: 1.4 * ator.escala, dur: 0.5, sobe: 1.2, de: 0.8 });
        som('fx/buff', 0.6);
      } else if (tel.comando.tipo === 'fugir') {
        tocar(ator.rig, 'esquivar');
        som('fx/passo', 0.7);
      }
      await relogio.esperar(0.45);
      iniciarSegura();
      return [];
    }
    if (tel.choque && alvoPrincipal !== ator && atores.get(tel.choque.alvo)) {
      return encenarChoque(tel, ator, atores.get(tel.choque.alvo) ?? alvoPrincipal, meus, fam);
    }

    // 3. avanço: corte seco para o trilho da técnica (plano lateral baixo por padrão; atrás do ombro do defensor no turno inimigo)
    const modo = atacoEu ? 'ataque' : defensores.length ? 'defesa' : 'livre';
    const ritmo = batidas.map((_, i) => 1000 * Math.max(def.ataque + 0.14, i === 0 ? PRIMEIRA[modo] : RITMO[modo][(i - 1) % RITMO[modo].length]));
    const batidaDoGolpe: number[] = [];
    batidas.forEach((b, bi) => b.indices.forEach((i) => (batidaDoGolpe[i] = bi)));
    // espectador (não controla ator nem alvo): vê os mesmos ícones do ataque, sem ler teclas
    const plano = !defensores.length ? planejarAtaque(tel, fam, ritmo)
      : planejarDefesa(tel, batidas.map((b) => b.indices), new Set(defensores.map((d) => d.id)), ritmo);
    const total = plano.impactos[plano.impactos.length - 1] / 1000;
    const heroiAlvo = defensores[0] ?? (inimigo && alvoPrincipal.lado === 'herois' ? alvoPrincipal : undefined);
    if (heroiAlvo) cam.defesa(heroiAlvo.corpo, ator.corpo);
    else cam.tecnica(tel.anim?.camera ?? def.camera, ator.corpo, alvoPrincipal === ator ? { p: frenteDe(ator), altura: 1.7, raio: 0.4 } : alvoPrincipal.corpo, total + 0.4);
    if (completa && def.ofensiva) sobre.linhas('#e9e2d0', 0.35);
    await proximoQuadro();

    // QTE: uma chamada para a ação inteira; os impactos da cena caem nos instantes dos botões
    // (skill qte-storm: câmera lenta 0,35× durante a janela — os instantes do plano são em tempo real)
    const t0 = performance.now();
    let promQte: Promise<Qualidade[]> | null = null;
    if (plano.passos.length) {
      relogio.escala = 0.35;
      const quem = atacoEu ? alvoPrincipal : defensores[0];
      promQte = uiQte({
        modo: plano.modo, passos: plano.passos, perfeitoMs: plano.perfeitoMs, bomMs: plano.bomMs,
        ancora: plano.sequencia ? undefined : () => telaDe(quem, atacoEu ? 'peito' : 'cabeca'),
        assistir: modo === 'livre',
      });
      marco('qte');
      if (!atacoEu && !plano.sequencia) {
        defesaViva = [];
        batidas.forEach((b, bi) => {
          const p = plano.passoDaBatida[bi];
          if (p < 0) return;
          defesaViva?.push({ tipo: plano.passos[p].tecla === 'j' ? 'aparar' : 'esquivar', emReal: t0 + plano.passos[p].emMs, defensores: b.alvos.filter((a) => defensores.includes(a)), usado: false });
        });
        if (defensores.length && !plano.passos.length) sobre.dica('sem defesa');
      }
    }

    // 4. golpes: cada um muda o ângulo; o último é o maior (hitstop longo, quadro invertido, câmera lenta)
    const forte = completa || apice;
    for (let bi = 0; bi < batidas.length && !descartada; bi++) {
      const b = batidas[bi];
      const alvos = b.alvos.length ? b.alvos : [ator];
      const ultimo = bi === batidas.length - 1;
      const restaMs = t0 + plano.impactos[bi] - performance.now() - relogio.congelado();
      // relógio da cena anda em `escala`: o lead em segundos de cena cobre o tempo real que falta
      const lead = Math.max(def.ataque + 0.05, restaMs / 1000 / Math.max(0.05, relogio.escala));
      const T = relogio.t + lead;
      if (inimigo && alvos.some((a) => a.lado === 'herois')) {
        // telegrafo do inimigo: brilho ~0,5 s antes do impacto
        void relogio.esperarAte(T - TELEGRAFO_ANTES).then(() => {
          if (descartada || acao?.ator !== ator) return;
          const pt = telaDe(ator, 'cabeca');
          sobre.brilho(pt.x, pt.y);
          piscar(ator, '#e0314a', 110);
        });
      }
      if (fam === 'investida') void relogio.esperarAte(T - def.ataque).then(() => sobre.linhas('#e9e2d0', 0.3));
      await executarBatida(palco, fam, ator, alvos, {
        el: tel.elemento, T, i: bi, forca: forcaRastro * (ultimo && batidas.length > 1 ? 1.25 : 1),
        aoImpacto: () => {
          if (!def.ofensiva) {
            som(`fx/el-${tel.elemento}`, 0.5);
            return;
          }
          cam.tremer(def.tremor * (ultimo ? 1.3 : 1));
          som(`fx/el-${tel.elemento}`, 0.6);
          for (const a of alvos) if (a !== ator) piscar(a, '#ffffff', 70);
          // corte seco no impacto (não no turno inimigo: a câmera fica no ombro do defensor para a leitura do QTE)
          if (!heroiAlvo && alvos[0] !== ator) cam.impacto(alvos[0].corpo, ator.corpo, bi);
          marco(ultimo && forte ? 'impacto-final' : 'impacto');
          if (ultimo && forte) {
            relogio.hitstop(130);
            sobre.impacto(80, bi % 2 ? 22 : -24);
            som('fx/impacto-forte', 0.9);
            relogio.escala = 0.25; // câmera lenta: o rastro floresce devagar até o zanshin
          } else {
            relogio.hitstop(Math.min(def.hitstop, 80));
            if (def.tremor >= 0.3) sobre.flash(estilo.cor, 100);
          }
        },
      });
      await proximoQuadro();
    }

    // resultado do QTE (chega depois da janela do último botão)
    let qs: Qualidade[] = [];
    if (promQte) {
      const ultimoMs = plano.passos[plano.passos.length - 1].emMs;
      const r = await comTeto(promQte, Math.max(200, t0 + ultimoMs + plano.bomMs + 700 - performance.now()));
      if (r) qs = r;
      else cancelarQte();
      relogio.escala = 1; // volta seca: a janela de botões fechou
    }
    defesaViva = null;
    sobre.dica(null);
    if (descartada) return [];

    const respostas: RespostaTiming[] = [];
    if (atacoEu) {
      const r = respostaAtaque(tel, plano, batidaDoGolpe, qs);
      if (r.secreto) await finalSecreto(tel, ator, batidas.flatMap((b) => b.alvos));
      respostas.push({ seq: tel.seq, combatente: ator.id, ataque: r.ataque });
    }
    for (const d of defensores) respostas.push({ seq: tel.seq, combatente: d.id, defesa: respostaDefesa(tel, plano, batidaDoGolpe, d.id, qs) });
    // 5. zanshin: segura a pose final até o resultado (o dano só aparece lá)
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
          som(ev.critico ? 'fx/critico' : forca > 0.5 ? 'fx/impacto-forte' : 'fx/impacto', 0.5 + 0.4 * forca);
          const rotulos: [string, string][] = [];
          if (ev.critico) rotulos.push(['CRÍTICO', '#ffd23a']);
          if (ev.fraqueza) rotulos.push(['FRAQUEZA', '#ff5a4a']);
          if (ev.resistido) rotulos.push(['RESISTIU', '#8fa8c0']);
          if (ev.emEscudo) rotulos.push(['ESCUDO', '#7fe3ff']);
          if (ev.defesa && ev.defesa.q !== 'falha' && ev.defesa.tipo !== 'nenhuma') rotulos.push([ev.defesa.tipo === 'aparar' ? 'APARO' : 'ESQUIVA', '#ffffff']);
          rotulos.forEach(([t, c], i) => sobre.rotulo(p.x, p.y + 24 + i * 20, t, c));
          if (ev.critico || ev.fraqueza) {
            if (ev.critico) sobre.impacto(70, 30);
            else sobre.flash(estilo.cor, 150);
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
          som('fx/esquiva', 0.4);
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
        som('fx/cura', 0.6);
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
          som('fx/el-kagutsuchi', 0.8);
          if (ev.v) {
            const p = posNumero(a);
            numero(p.x, p.y, `${ev.v}`, 'dano');
            reagir(a, Math.min(1, ev.v / Math.max(1, hpMax(ev.alvo) * 0.3)), '#ff5a2a');
          }
        } else {
          pecas.selo(peito, '#ff5a2a', '封', { tam: 1.1 * a.escala, dur: 0.7 });
          som('fx/buff', 0.5);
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
        som('fx/quebra', 1);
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
        pecas.rastro(peito, '#ffffff', { tam: 1.7 * b.escala, rotY: Math.atan2(d.x, d.z), incl: -0.8, larg: 0.12, dur: 0.2 });
        pecas.arco(peito, 'fis', { tam: 1.5 * b.escala, rotY: Math.atan2(d.x, d.z), incl: 0.7, dur: 0.45 });
        pecas.flor(peito, 'fis', { tam: 1.6 * b.escala, dur: 0.45 });
        som('fx/critico', 0.9);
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
          const cor = corDoNo(ev.no, a.cor);
          const est = a.estagio ?? 1;
          const p = telaDe(a, 'cabeca');
          sobre.rotulo(p.x, p.y - 26, est > 1 || tecnicaDe(ev.no)?.forma?.estagio ? `ESTÁGIO ${ROMANOS[est] ?? est}` : 'FORMA', cor);
          // o chão racha em traço em volta dos pés: mais rachaduras a cada estágio
          const pe = new THREE.Vector3(a.rig.raiz.position.x, 0.04, a.rig.raiz.position.z);
          for (let i = 0; i < 2 + est * 2; i++) {
            const ang = (i / (2 + est * 2)) * Math.PI * 2 + Math.random() * 0.5;
            const r = (1.2 + 0.5 * est) * a.escala;
            pecas.raio(pe, new THREE.Vector3(pe.x + Math.cos(ang) * r, 0.04, pe.z + Math.sin(ang) * r), '#0b0d12', { larg: 0.09, dur: 1.1, amp: 0.22 });
          }
          pecas.tracos(pe, cor, { n: 6 + est * 2, raio: a.raio * 2, alt: a.rig.altura * (1 + 0.25 * est), dur: 0.7 });
          a.tintaBase = tintaDe(a);
          aplicarTinta(a);
          som('fx/forma', 0.8);
          cam.tremer(0.15 + 0.1 * est);
          await relogio.esperar(0.3);
        } else if (a.noForma === ev.no) {
          definirForma(a, undefined);
          a.tintaBase = tintaDe(a);
          aplicarTinta(a);
        }
        break;
      }
      case 'choque': {
        const a = atores.get(ev.ator);
        const b = atores.get(ev.alvo);
        if (!a || !b) break;
        // quem não viu os dois feixes (o alvo decidiu chocar em outro cliente) vê agora
        let c = choqueVivo;
        if (!c || !c.fB) {
          fecharChoque();
          c = choqueVivo = abrirChoque(a, b, tecnicaDe(ev.noAtor)?.elemento ?? 'aura', tecnicaDe(ev.noAlvo)?.elemento ?? 'aura', true);
          som('fx/choque', 0.9);
          await relogio.esperar(0.35, true);
        }
        const viva = c;
        const venceuAtor = ev.vencedor === ev.ator;
        const perdedor = venceuAtor ? b : a;
        const k0 = viva.k;
        const k1 = venceuAtor ? 1 : 0;
        relogio.escala = 1;
        faiscarChoque(viva, true);
        await relogio.animar(0.45, (k) => (viva.k = k0 + (k1 - k0) * k * k * k), true);
        const peito = perdedor.rig.ancora('peito', new THREE.Vector3());
        const elV = venceuAtor ? viva.elA : viva.elB;
        pecas.flor(peito, elV, { tam: 3.2 * perdedor.escala, dur: 0.7 });
        pecas.explosao(peito, '#ffffff', { tam: 2 * perdedor.escala, dentes: 12, cor2: estiloDe(elV).cor, dur: 0.25 });
        sobre.impacto(90, venceuAtor ? -20 : 20);
        relogio.hitstop(140);
        cam.tremer(0.6);
        som('fx/impacto-forte', 1);
        fecharChoque();
        const p = telaDe(venceuAtor ? a : b, 'cabeca');
        sobre.rotulo(p.x, p.y - 34, 'VENCEU O CHOQUE', '#f0d48a');
        await relogio.esperar(0.35, true);
        break;
      }
      case 'voto': {
        const a = atores.get(ev.id);
        if (!a) break;
        // pose + selo: o juramento fica carimbado no peito
        const pe = new THREE.Vector3(a.rig.raiz.position.x, 0.03, a.rig.raiz.position.z);
        const peito = a.rig.ancora('peito', new THREE.Vector3());
        cam.rosto(a.corpo, frenteDe(a), { dist: 3.0 });
        tocar(a.rig, 'conjurar', 0.7);
        arena.escurecer(0.6);
        pecas.tracos(pe, '#e0314a', { n: 9, raio: a.raio * 2, alt: a.rig.altura * 1.2, dur: 0.9 });
        pecas.circulo(pe, '#c8a45a', { raio: 1.5 * a.escala, dur: 1.2, glifo: '誓' });
        pecas.selo(peito, '#e0314a', '誓', { tam: 1.3 * a.escala, dur: 1.1 });
        sobre.chamada('VOTO', tecnicaDe(ev.no)?.nome ?? 'Juramento', '#a3122a', 1100);
        som('fx/buff', 0.8);
        await relogio.esperar(0.9, true);
        break;
      }
      case 'fala': {
        const a = atores.get(ev.id);
        try {
          ctx.ui.fala?.(a?.nome ?? ev.id, ev.texto);
        } catch (e) {
          console.error(e);
        }
        if (a?.vivo) cam.rosto(a.corpo, frenteDe(a), { dist: 2.3 });
        await relogio.esperar(1.1, true);
        break;
      }
      case 'entrou': {
        const c = estado.combatentes.find((x) => x.id === ev.id);
        if (!c) break;
        if (!atores.has(c.id)) {
          await criarAtor(c);
          if (descartada) break;
          formar();
        }
        const a = atores.get(c.id);
        if (!a) break;
        // entra em cena: pilar na cor dele e o corpo cresce em três passos
        const pe = new THREE.Vector3(a.casa.x, 0, a.casa.z);
        pecas.pilar(pe, a.cor, { raio: 0.9 * a.escala, alt: 5, dur: 0.7 });
        pecas.circulo(pe, a.cor, { raio: 1.3 * a.escala, dur: 0.9, glifo: '召' });
        som('fx/forma', 0.7);
        const rig = a.rig;
        await relogio.animar(0.3, (k) => rig.raiz.scale.setScalar(Math.max(0.05, Math.ceil(k * 3) / 3)));
        rig.raiz.scale.setScalar(1);
        break;
      }
      case 'saiu': {
        const a = atores.get(ev.id);
        if (!a) break;
        const peito = a.rig.ancora('peito', new THREE.Vector3());
        pecas.respingos(peito, a.cor, { n: 10, vel: 3.5, tam: 0.16, dur: 0.6 });
        pecas.anel(new THREE.Vector3(a.casa.x, 0.03, a.casa.z), a.cor, { raio: 1.6 * a.escala, dur: 0.4 });
        const rig = a.rig;
        await relogio.animar(0.25, (k) => rig.raiz.scale.setScalar(Math.max(0.02, 1 - Math.floor(k * 3) / 3)));
        removerAtor(a);
        if (marcadoId === ev.id) marcarVez(null);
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
          som('fx/dominio', 0.9);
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
        som('fx/buff', 0.6);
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
        som('fx/el-oculto', 0.8);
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
        som('fx/queda', 0.8);
        if (marcadoId === a.id) marcarVez(null);
        await relogio.esperar(0.35);
        break;
      }
      case 'reviveu': {
        const a = atores.get(ev.id);
        if (!a) break;
        a.vivo = true;
        pecas.pilar(new THREE.Vector3(a.casa.x, 0, a.casa.z), '#fff2b0', { raio: 0.8 * a.escala, alt: 6, dur: 0.8 });
        som('fx/cura', 0.8);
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
        break; // inicio, acao, recurso, quebraDano, fila, fim: nada a encenar aqui (o HUD mostra)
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
    som('fx/ui-foco', 0.4);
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
      som('fx/ui-ok', 0.6);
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
      som('fx/cutin', 0.9);
      // varre os inimigos, depois os heróis, e abre para o plano geral
      cam.plano((t) => ({
        pos: new THREE.Vector3(cI.x - 4.2, 0.9, cI.z + 3.2 - t * 1.9), olhar: new THREE.Vector3(cI.x, 1.1, cI.z + 1.2 - t * 0.9), fov: 38, roll: -0.07,
      }), { corte: true });
      await relogio.esperar(0.35, true);
      som('fx/forma', 0.5);
      await relogio.esperar(1.25, true);
      if (descartada) return;
      cam.plano((t) => ({
        pos: new THREE.Vector3(cH.x + 3.6, 0.8, cH.z - 3.0 + t * 1.9), olhar: new THREE.Vector3(cH.x, 1.15, cH.z - 1.0 + t * 0.9), fov: 36, roll: 0.07,
      }), { corte: true });
      for (const a of atores.values()) if (a.lado === 'herois' && a.vivo) tocar(a.rig, 'guarda');
      som('fx/corte', 0.6);
      await relogio.esperar(1.2, true);
      cam.geral(false);
      marcarVez(estado.daVez);
      await relogio.esperar(0.5, true);
      // falas de entrada (elites e chefes)
      for (const ev of eventos) {
        if (ev.t !== 'fala' || descartada) continue;
        await mostrarEvento(ev, { primeiraRolagem: false });
        cam.geral(false);
      }
    },

    focarAtor(id) {
      const a = atores.get(id);
      if (a) {
        marcarVez(id);
        cam.comando(a.corpo, frenteDe(a));
      }
      const ponto = new THREE.Vector3();
      return () => {
        const ator = atores.get(id);
        if (!ator) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        // o arco abre no lado EXTERNO do ator (longe do centro e dos alvos): herói à esquerda → arco mais à esquerda ainda
        const p = tela(ator.rig.ancora('peito', ponto));
        const largura = window.innerWidth;
        const dx = p.x < largura / 2 ? -170 : 170;
        return { x: p.x + dx, y: p.y - 26 };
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
      // a antecipação só vale se o telegrafo real traz o MESMO comando; senão recua e recomeça
      if (antecipada && antecipada.chave !== chaveComando(tel.comando)) antecipada = null;
      if (!antecipada) await finalizarAcao(); // uma ação anterior ainda em pose: encerra antes
      ocupada = true;
      try {
        return await encenarInterno(tel, meus);
      } catch (e) {
        console.error('encenar', e);
        cancelarQte();
        defesaViva = null;
        iniciarSegura();
        return [];
      }
    },

    antecipar(tel) {
      // predição: o jogador confirmou no leque; encena o anúncio AGORA, antes do telegrafo do servidor.
      // O encenar seguinte com o mesmo comando continua daqui (sem repetir); comando diferente ou
      // recusa do servidor recua sozinho pelo temporizador abaixo — nunca trava a cena.
      if (descartada || ocupada || escolha || antecipada) return;
      const ator = atores.get(tel.comando.ator);
      if (!ator) return;
      const fam: FamiliaAnim = tel.anim && FAMILIAS[tel.anim.familia] ? tel.anim.familia : 'soco';
      const def = FAMILIAS[fam];
      const estilo = estiloDe(tel.elemento);
      const telCheio = { ...tel, seq: 0, prazoMs: 0 } as Telegrafo;
      const batidas = montarBatidas(telCheio, fam);
      if (!batidas.length && tel.comando.tipo === 'tecnica') batidas.push({ indices: [], alvos: [ator] });
      const alvoPrincipal = batidas.find((b) => b.alvos.length)?.alvos[0] ?? ator;
      const no = tecnicaDe(tel.comando.no);
      const grau = tel.grau ?? no?.grau ?? 1;
      const apice = !!(tel.apice || tel.anim?.cutscene);
      const inimigo = ator.lado === 'inimigos';
      const estiloTxt = estiloForma(no);
      const completa = !apice && batidas.length > 0 && (!!no?.numero || !!tel.anim?.cutin || grau >= 3);
      const paraOnde = alvoPrincipal === ator ? frenteDe(ator) : alvoPrincipal.casa;
      const chave = chaveComando(tel.comando);
      antecipada = { chave };
      acao = { ator };
      marcador.visible = false;
      // carga genérica imediata: câmera no rosto, pose de preparo, traços do elemento
      cam.rosto(ator.corpo, paraOnde, completa || apice ? { dist: 1.6, baixo: true } : { dist: 2.1 });
      tocar(ator.rig, apice ? 'conjurar' : def.preparo, completa || apice ? 0.7 : 1);
      if (completa || apice) {
        const pe = new THREE.Vector3(ator.rig.raiz.position.x, 0.02, ator.rig.raiz.position.z);
        arena.escurecer(0.6);
        pecas.tracos(pe, estilo.cor, { n: 8, raio: ator.raio * 2, alt: ator.rig.altura * 1.25, dur: 0.6 });
        pecas.aura(() => ator.rig.raiz.position, estilo.cor, { raio: ator.raio * 1.5, alt: ator.rig.altura * 0.9, dur: 1.1, cor2: estilo.cor2 });
        som(`fx/el-${tel.elemento}`, 0.35);
        if (completa && tel.anim?.cutin) {
          sobre.cutin({ cor: ator.cor, retrato: ator.retrato, inimigo });
          som('fx/cutin', 0.8);
        }
      } else {
        try {
          ctx.ui.faixa(tel.nome, tel.elemento);
        } catch (e) {
          console.error(e);
        }
        som('fx/passo', 0.4);
      }
      if (completa) {
        // título da forma sai já na antecipação (é o maior custo de espera percebida)
        sobre.tituloForma({ kanji: tel.anim?.kanji ?? estilo.glifo, estilo: estiloTxt, nome: tel.nome, cor: estilo.cor, inimigo });
        sobre.linhas(estilo.cor, 0.6);
        som('fx/titulo-forma', 0.9);
        marco('titulo');
      }
      marco('antecipado');
      // recuo elegante: se o eco não chegar (comando recusado/perdido), a cena volta sozinha à formação
      depois(2500, () => {
        if (antecipada?.chave === chave) {
          antecipada = null;
          void finalizarAcao();
        }
      });
    },

    cancelarAntecipacao() {
      // recusa do servidor (erro com o mesmo eco): recua a cena à formação na hora;
      // o temporizador de `antecipar` fica só como rede de segurança para mensagem perdida
      if (!antecipada) return;
      antecipada = null;
      void finalizarAcao();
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
        som('fx/buff', 0.7);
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
        som('fx/queda', 0.8);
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
      cancelarQte();
      fecharChoque();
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
