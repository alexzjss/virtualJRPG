// Cliente do jogo (index.html): tela inicial (login + chave do mestre + ficha) → mundo pela rede,
// ou modo local com ?offline=1 (mesma tela de batalha, motor real dirigido no cliente).
// Um renderer, um laço requestAnimationFrame, uma cena corrente; as mensagens de batalha passam
// por UMA fila de promessas para as animações nunca se atropelarem.
import * as THREE from 'three';
import { criarEntrada } from './nucleo/entrada';
import { preCarregar, SONS_BATALHA, tocarMusica, tocarSom } from './nucleo/som';
import { criarUI } from './ui';
import { criarRig } from './personagens';
import { manifestoDo, resolverManifesto } from './personagens/billboard/carregar';
import { motor } from '../regras';
import { grafo } from '../grafo';
import { criarRede, type RedeJogo } from './nucleo/rede';
import { criarCenaMundo, type CenaMundoDiorama } from './mundo';
import { criarCenaBatalha } from './batalha';
import { zonaPorId } from '../shared/zonas';
import { fichasExemplo } from '../shared/exemplos';
import type { Sessao } from '../shared/protocolo';
import type { Cena, Contexto, CenaBatalha } from './nucleo/contratos';
import type {
  Comando, DefInimigo, DirecaoCena, EstadoBatalha, EstiloRig, EventoBatalha, Ficha, OpcaoComando, Telegrafo, VistaJogador, VisualPersonagem, ZonaDef,
} from '../shared/tipos';
import { definirModoMestre, modoMestre } from './ui/mestre';
import { podeAbrirMenu } from './ui/menu-logica';

// ---------- base: renderer, entrada, ui ----------
const canvas = document.getElementById('tela') as HTMLCanvasElement;
const raizUi = document.getElementById('ui')!;
// preserveDrawingBuffer: a miniatura da mesa do mestre lê o framebuffer entre frames
// preserveDrawingBuffer: a miniatura da mesa do mestre lê o framebuffer entre frames.
// Medido em Edge headless 1600×900 (3×3 s de rAF): com 72,3 fps, sem 59,3 fps — diferença dentro
// do ruído da máquina; o custo não é mensurável, então fica ligado para todos.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
// vista do jogador para o mestre: o que está selecionado agora (foco do leque, alvos na mira, QTE)
let vistaFoco: string | undefined;
let vistaAlvos: string[] | undefined;
let vistaQte: VistaJogador['qte'] | undefined;
const ui = criarUI(raizUi, {
  som: tocarSom,
  ouvintes: {
    aoFocar: (c) => { vistaFoco = c || undefined; },
    aoProgressoQTE: (modo, passo, total, resultados) => { vistaQte = { modo, passo, total, resultados }; },
  },
});
const entrada = criarEntrada(canvas);

// só existe o rig billboard (a tecla V ficou sem efeito)
const estilo: EstiloRig = 'billboard';

type CenaRender = Cena & { renderizar?(r: THREE.WebGLRenderer): void };

const PARAMS = new URLSearchParams(location.search);
const OFFLINE = PARAMS.has('offline');
const PERF = PARAMS.has('perf');
const SEM_PREDICAO = PARAMS.has('semPredicao'); // ?semPredicao=1: mede o caminho "antes" da antecipação local
const rede: RedeJogo | null = OFFLINE ? null : criarRede();
const ctx: Contexto = { renderer, ui, entrada, rede, motor, grafo, criarRig, estilo: () => estilo, som: tocarSom, musica: tocarMusica };

// ---------- laço único ----------
let atual: CenaRender | null = null;
let ultimo = performance.now();
const quadro = (agora: number) => {
  const dt = Math.min((agora - ultimo) / 1000, 0.05);
  ultimo = agora;
  if (atual) {
    try {
      atual.atualizar(dt);
      if (atual.renderizar) atual.renderizar(renderer);
      else renderer.render(atual.cena, atual.camera);
    } catch (e) {
      console.error(e);
    }
  }
  requestAnimationFrame(quadro);
};
requestAnimationFrame(quadro);
const redimensionar = () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  atual?.redimensionar(window.innerWidth, window.innerHeight);
};
window.addEventListener('resize', redimensionar);
redimensionar();

// ---------- trilha ----------
/** faixa do mundo pelo tema da zona (só há três; os demais temas fechados usam a da masmorra) */
function musicaDoMundo(z: ZonaDef | undefined): void {
  if (!z) return;
  ctx.musica(z.tema === 'vila' ? 'mundo/vila' : z.tema === 'floresta' ? 'mundo/floresta' : 'mundo/masmorra');
}
/** faixa da batalha pela maior patente em campo */
function faixaDaBatalha(e: EstadoBatalha): string {
  const ini = e.combatentes.filter((c) => c.lado === 'inimigos');
  return ini.some((c) => c.patente === 'chefe') ? 'batalha/chefe' : ini.some((c) => c.patente === 'elite') ? 'batalha/elite' : 'batalha/comum';
}
function musicaDaBatalha(e: EstadoBatalha): void {
  ctx.musica(faixaDaBatalha(e));
}

// ---------- estado do jogo ----------
let mundo: CenaMundoDiorama | null = null;
let mundoZonaId = '';
let batalha: { cena: CenaBatalha; estado: EstadoBatalha } | null = null;
let ultimoTelSeq = 0;
let fimBatalha: { resultado: string; xp: number } | null = null;
let pedindoComando: string | null = null;
let mandalaAberta = false;
/** >0 enquanto uma batalha monta ou se encerra (rigs, animação final, resultado): telas cheias não abrem */
let transicoesBatalha = 0;
let mestreAberto = false;
// fila serial: todas as encenações de batalha passam por aqui, uma de cada vez
let filaAnim: Promise<void> = Promise.resolve();
const naFila = (f: () => Promise<void>) => {
  filaAnim = filaAnim.then(f).catch((e) => console.error('fila de batalha', e));
};

// ---------- predição: comando com eco + antecipação local ----------
/** comando predito aguardando o `telegrafo` com o mesmo eco */
let ecoPendente: { eco: string; cmd: Comando } | null = null;
let contadorEco = 0;
// ---------- medidor de latência + instrumentação ?perf=1 ----------
const perfT: Record<string, number> = {};
const perfDiv = document.createElement('div');
perfDiv.style.cssText =
  'position:fixed;left:8px;bottom:8px;z-index:60;padding:3px 8px;display:none;pointer-events:none;' +
  'font:600 10px/1.5 monospace;color:#a9a595;background:#0b0d12cc;border:1px solid #c8a45a33;border-radius:3px;white-space:pre';
document.body.appendChild(perfDiv);
const perfMarco = (nome: string) => {
  if (!PERF) return;
  perfT[nome] = performance.now();
};
(window as unknown as { __btMarco?: (n: string) => void }).__btMarco = perfMarco;
const ms = (a?: number, b?: number) => (a !== undefined && b !== undefined ? `${Math.round(b - a)}ms` : '—');
function perfDesenhar(): void {
  const lat = rede?.latenciaMs();
  const mostra = !!rede?.online() && (PERF || rede.papel === 'mestre');
  perfDiv.style.display = mostra ? 'block' : 'none';
  if (!mostra) return;
  perfDiv.textContent = PERF
    ? `~${lat != null ? Math.round(lat) : '?'}ms · cmd→ant ${ms(perfT.cmd, perfT.antecipado)} · cmd→tel ${ms(perfT.cmd, perfT.tel)} · tel→qte ${ms(perfT.tel, perfT.qte)} · timing→ev ${ms(perfT.timing, perfT.ev)}`
    : `~${lat != null ? Math.round(lat) : '?'}ms`;
}
setInterval(perfDesenhar, 1000);

/** fichas de jogador sob controle do mestre agora (vem na sessão) */
const controladas = (): string[] => rede?.sessao()?.controladas ?? [];
const souConduzido = (): boolean => !!rede?.fichaId && controladas().includes(rede.fichaId);

/** combatentes que ESTE cliente controla na batalha (mestre: os de controle 'mestre' + fichas tomadas; jogador: a própria ficha, se não conduzida) */
const meusIds = (): string[] => {
  if (!batalha) return [];
  if (rede?.papel === 'mestre') {
    return batalha.estado.combatentes.filter((c) => c.controle === 'mestre' || controladas().includes(c.id)).map((c) => c.id);
  }
  const dono = rede?.login ?? 'local';
  return batalha.estado.combatentes
    .filter((c) =>
      OFFLINE
        ? c.lado === 'herois' && c.controle === 'jogador'
        : c.controle === 'jogador' && (c.id === rede?.fichaId || c.dono === dono) && !controladas().includes(c.id))
    .map((c) => c.id);
};

const hudBatalha = (fila: string[]) => {
  if (!batalha) return;
  ui.batalha({ estado: batalha.estado, fila, meuId: meusIds().includes(batalha.estado.daVez ?? '') ? batalha.estado.daVez ?? undefined : undefined });
};

// ---------- comando do turno (leque → alvos → envia) ----------
async function comandoDoJogador(atorId: string): Promise<Comando | null> {
  const b = batalha;
  if (!b) return null;
  while (batalha === b && b.estado.daVez === atorId) {
    vistaQte = undefined; // QTE anterior já resolveu
    vistaAlvos = undefined;
    const ancoraTela = b.cena.focarAtor(atorId);
    const opcoes = motor.opcoes(b.estado, atorId);
    const op: OpcaoComando | null = await ui.leque({ ator: atorId, opcoes, estado: b.estado, ancoraTela });
    if (batalha !== b) return null;
    if (!op) continue; // Esc fechou: reabre
    if (!op.usavel) {
      ui.aviso(op.motivo ?? 'Indisponível');
      continue;
    }
    vistaAlvos = op.alvosValidos; // mira aberta: o mestre vê os alvos destacados
    let alvos: string[] | null = op.alvosValidos;
    if (op.alvo === 'inimigo' || op.alvo === 'aliado') alvos = await b.cena.escolherAlvos(op.alvosValidos, false);
    else if (op.alvo === 'inimigos' || op.alvo === 'aliados') alvos = await b.cena.escolherAlvos(op.alvosValidos, true);
    if (batalha !== b) return null;
    if (!alvos) { vistaAlvos = undefined; continue; } // Esc na mira: volta ao leque
    vistaAlvos = alvos; // alvos confirmados
    return { ator: atorId, tipo: op.tipo, no: op.no, alvos };
  }
  return null;
}

/** depois de cada mudança de estado: se a vez é minha, abre o fluxo de comando */
function talvezComandar(): void {
  const b = batalha;
  const ator = b?.estado.daVez;
  if (!b || !ator || pedindoComando === ator || !meusIds().includes(ator)) return;
  if (OFFLINE) return; // offline dirige a batalha no laço local
  pedindoComando = ator;
  void comandoDoJogador(ator)
    .then((cmd) => {
      if (!cmd || !rede) return;
      const eco = `e${Date.now().toString(36)}-${++contadorEco}`;
      // predição: encena o anúncio já (antecipação, título, pose de carga) com o telegrafo
      // calculado pelo motor local; o telegrafo real chega com o mesmo eco e a cena continua
      try {
        if (!SEM_PREDICAO && batalha) {
          const telLocal = motor.telegrafar(batalha.estado, cmd);
          batalha.cena.antecipar?.(telLocal);
          ecoPendente = { eco, cmd };
        }
      } catch {
        // se o motor local recusar, o servidor também recusa: manda mesmo assim, sem antecipar
      }
      perfMarco('cmd');
      perfDesenhar();
      rede.enviar({ t: 'comando', comando: cmd, eco });
    })
    .catch((e) => console.error('comando', e))
    .finally(() => {
      if (pedindoComando === ator) pedindoComando = null;
    });
}

// ---------- batalha (online) ----------
async function abrirBatalha(estado: EstadoBatalha, fila: string[], eventos: EventoBatalha[]): Promise<void> {
  fecharTelasCheias();
  mundo?.pausar(true);
  // até `batalha` existir (rigs carregando) nem menu nem mandala podem abrir
  transicoesBatalha++;
  let cena: CenaBatalha;
  try {
    cena = await criarCenaBatalha(ctx, estado);
  } finally {
    transicoesBatalha--;
  }
  batalha = { cena, estado };
  fimBatalha = null;
  atual = cena;
  // efeitos e trilha já baixados: o primeiro golpe não paga fetch+decode no meio da encenação
  void preCarregar([...SONS_BATALHA, faixaDaBatalha(estado)]);
  musicaDaBatalha(estado);
  await cena.abrir(eventos);
  hudBatalha(fila);
  talvezComandar();
}

async function fecharBatalha(): Promise<void> {
  const b = batalha;
  if (!b) return;
  transicoesBatalha++;
  try {
    await fecharBatalhaCorpo(b);
  } finally {
    transicoesBatalha--;
  }
}
/** encerramento (animação de vitória/derrota + resultado): `batalha` já é null, mas nenhuma tela cheia abre aqui */
async function fecharBatalhaCorpo(b: { cena: CenaBatalha; estado: EstadoBatalha }): Promise<void> {
  batalha = null;
  pedindoComando = null;
  ui.fecharLeque();
  ui.cancelarQTE();
  const fim = fimBatalha;
  if (fim && fim.resultado !== 'fuga') {
    ctx.musica(fim.resultado === 'vitoria' ? 'vitoria' : 'derrota');
    await b.cena.fechar(fim.resultado === 'vitoria');
  }
  ui.batalha(null);
  atual = mundo;
  mundo?.pausar(false);
  b.cena.descartar();
  if (fim) await ui.resultado({ vitoria: fim.resultado === 'vitoria', xp: fim.xp });
  musicaDoMundo(rede?.sessao()?.zona ?? sessaoLocal?.zona);
}

// ---------- mundo ----------
function ligarMundo(cena: CenaMundoDiorama): void {
  cena.aoMover = (p) => {
    if (souConduzido()) return; // o mestre conduz: o dono não manda posição
    rede?.enviar({ t: 'mover', x: p.x, z: p.z, dir: p.dir, andando: p.andando });
  };
  cena.aoInteragir = (o) => {
    if (rede) rede.enviar({ t: 'interagir', objeto: o });
    else aoInteragirLocal(o);
  };
  cena.aoEncontro = (id, vantagem) => {
    if (rede) rede.enviar({ t: 'encontro', inimigo: id, vantagem });
    else void batalhaLocal(id, vantagem);
  };
}

/** baixa manifestos e texturas de sprite de quem pode virar combatente nesta zona
 *  (o cache do billboard é por URL com contagem de uso: as referências ficam vivas na sessão) */
function preCarregarSprites(s: Sessao): void {
  const visuais = new Map<string, VisualPersonagem>();
  for (const f of s.fichas) visuais.set(`f:${f.id}`, f.visual);
  for (const i of s.zona.inimigos) {
    for (const def of [i.def, ...(i.grupo ?? [])]) {
      const d = motor.inimigo(def);
      if (d) visuais.set(`i:${def}`, d.visual);
    }
  }
  for (const v of visuais.values()) {
    void manifestoDo(v)
      .then((m) => (m ? resolverManifesto(m) : undefined))
      .catch(() => undefined); // arte ausente: o rig cai na reserva na hora do uso
  }
}

async function criarMundo(s: Sessao): Promise<void> {
  const antiga = mundo;
  mundo = null; // evita a cena velha responder mensagens durante a troca
  preCarregarSprites(s); // enquanto o jogador anda, os PNGs dos combatentes prováveis já chegam
  const cena = await criarCenaMundo(ctx, {
    zona: s.zona, fichas: s.fichas, meuId: rede ? rede.fichaId : 'shinkai', posicoes: s.posicoes, inimigos: s.inimigos,
  });
  mundo = cena;
  mundoZonaId = s.zona.id;
  ligarMundo(cena);
  if (telaCheiaAberta()) cena.travarJogador?.(true);
  if (!batalha) musicaDoMundo(s.zona);
  if (!batalha) atual = cena;
  antiga?.descartar();
}

function aoSessao(s: Sessao): void {
  for (const i of s.inimigos) if (i.derrotado) mundo?.derrotar(i.id);
  if (s.zona.id !== mundoZonaId) void criarMundo(s).catch((e) => console.error('mundo', e));
  if (s.cena) aplicarCena(s.cena);
  if (mandalaAberta) atualizarMandala();
  if (ui.menuAberto()) abrirMenu();
  if (mestreAberto) atualizarMestre();
  if (souConduzido()) ui.aviso('O mestre conduz o seu personagem.');
  // reconexão no meio de uma batalha: a sessão traz o estado vivo
  if (s.batalha && !batalha) aoBatalhaMsg(s.batalha, s.fila, []);
  if (!s.batalha && batalha) naFila(fecharBatalha);
}

function aoBatalhaMsg(estado: EstadoBatalha | null, fila: string[], eventos: EventoBatalha[]): void {
  // uma batalha nova não espera o plato de resultado: fecha na hora
  if (estado) void ui.resultado(null);
  if (estado) {
    if (batalha) {
      batalha.estado = estado;
      hudBatalha(fila);
      talvezComandar();
    } else {
      naFila(() => abrirBatalha(estado, fila, eventos));
    }
  } else if (batalha) {
    naFila(fecharBatalha);
  }
}

// ---------- modo offline: a mesma batalha, dirigida pelo motor no cliente ----------
const fichasLocal: Ficha[] = OFFLINE ? fichasExemplo(grafo) : [];
let sessaoLocal: Sessao | null = null;
const derrotadosLocal = new Map<string, Set<string>>(); // zonaId → ids derrotados
let seqLocal = 0;

function sessaoDe(zona: ZonaDef): Sessao {
  const mortos = derrotadosLocal.get(zona.id);
  return {
    zona: { ...zona, inimigos: zona.inimigos.map((i) => (mortos?.has(i.id) ? { ...i, derrotado: true } : i)) },
    fichas: fichasLocal,
    jogadores: [{ login: 'local', papel: 'jogador', ficha: 'shinkai', online: true }],
    posicoes: [],
    inimigos: zona.inimigos.map((i) => ({ ...i, derrotado: i.derrotado || mortos?.has(i.id) || undefined })),
    batalha: null,
    fila: [],
  };
}

function aoInteragirLocal(objetoId: string): void {
  const o = sessaoLocal?.zona.objetos.find((x) => x.id === objetoId);
  if (o?.tipo === 'portal' && o.destino) {
    const z = zonaPorId(o.destino.zona);
    if (!z) return;
    sessaoLocal = sessaoDe(z);
    void criarMundo(sessaoLocal).catch((e) => console.error('mundo', e));
  } else if (o?.tipo === 'fogueira') {
    for (const f of fichasLocal) {
      const d = motor.derivar(f);
      f.hp = d.hpMax;
      f.aura = d.auraMax;
      f.san = d.sanMax;
    }
    void ui.dialogo('As chamas baixas aquecem os ossos. O grupo descansa — os cortes fecham, a respiração volta.');
  }
}

async function batalhaLocal(inimigoId: string, vantagem: boolean): Promise<void> {
  // a batalha local inteira (montagem, luta, encerramento, resultado) bloqueia menu e mandala
  transicoesBatalha++;
  try {
    await batalhaLocalCorpo(inimigoId, vantagem);
  } finally {
    transicoesBatalha--;
  }
}
async function batalhaLocalCorpo(inimigoId: string, vantagem: boolean): Promise<void> {
  const zona = sessaoLocal?.zona;
  const ini = zona?.inimigos.find((i) => i.id === inimigoId);
  if (!zona || !ini || batalha) return;
  const defs = (ini.grupo ?? [ini.def]).map((g) => motor.inimigo(g)).filter((d): d is DefInimigo => !!d);
  if (!defs.length) {
    ui.aviso(`${ini.def}: inimigo fora do bestiário`);
    return;
  }
  fecharTelasCheias();
  mundo?.pausar(true);
  let estado: EstadoBatalha;
  let eventos: EventoBatalha[];
  try {
    ({ estado, eventos } = motor.criarBatalha(
      { id: `local-${++seqLocal}`, herois: fichasLocal, inimigos: defs, cenario: zona.tema, vantagem: vantagem ? 'herois' : undefined },
      Math.random,
    ));
  } catch (e) {
    mundo?.pausar(false);
    ui.aviso((e as Error).message);
    return;
  }
  const cena = await criarCenaBatalha(ctx, estado);
  batalha = { cena, estado };
  atual = cena;
  musicaDaBatalha(estado);
  let seq = 0;
  const hud = () => {
    let fila: string[] = [];
    try {
      fila = motor.previsaoFila(estado, 8);
    } catch {
      /* fila é opcional */
    }
    hudBatalha(fila);
  };
  try {
    hud();
    await cena.abrir(eventos);
    while (batalha && estado.daVez && !estado.fim) {
      hud();
      const ator = estado.combatentes.find((c) => c.id === estado.daVez);
      if (!ator) break;
      let cmd: Comando | null;
      if (meusIds().includes(ator.id)) {
        ctx.som('fx/ui-foco', { volume: 0.6 });
        cmd = await comandoDoJogador(ator.id);
      } else {
        cmd = motor.decidirIA(estado, ator.id, Math.random);
      }
      if (!cmd || !batalha) return;
      let tel: Telegrafo;
      try {
        tel = { ...motor.telegrafar(estado, cmd), seq: ++seq, prazoMs: 8000 };
      } catch (e) {
        ui.aviso((e as Error).message);
        cmd = { ator: ator.id, tipo: 'passar' };
        tel = { ...motor.telegrafar(estado, cmd), seq: ++seq, prazoMs: 8000 };
      }
      const respostas = await cena.encenar(tel, meusIds());
      if (!batalha) return;
      const evs = motor.resolver(estado, tel.comando, respostas, Math.random);
      await cena.resultado(evs, estado);
      if (!batalha) return;
    }
    const fim = estado.fim ?? 'fuga';
    const xp = fim === 'vitoria' ? [...estado.combatentes].filter((c) => c.lado === 'inimigos' && !c.vivo).reduce((s, c) => s + ((c.x?.xp as number) ?? 0), 0) : 0;
    fimBatalha = { resultado: fim, xp };
    // escreve de volta nas fichas (como o servidor faz) e marca o inimigo no mapa
    if (fim === 'vitoria') {
      mundo?.derrotar(inimigoId);
      let conj = derrotadosLocal.get(zona.id);
      if (!conj) derrotadosLocal.set(zona.id, (conj = new Set()));
      conj.add(inimigoId);
    }
    for (const f of fichasLocal) {
      const k = estado.combatentes.find((c) => c.id === f.id);
      if (!k) continue;
      const d = motor.derivar(f);
      if (fim === 'derrota') {
        f.hp = Math.max(1, Math.ceil(d.hpMax / 2));
        f.aura = Math.ceil(d.auraMax / 2);
        f.san = k.san;
      } else {
        f.hp = fim === 'vitoria' && !k.vivo ? Math.max(1, Math.ceil(d.hpMax / 4)) : Math.max(1, k.hp);
        f.aura = k.aura;
        f.san = k.san;
      }
      if (fim === 'vitoria') f.xp += xp;
    }
    // derrota: o grupo acorda na entrada da zona
    if (fim === 'derrota') sessaoLocal = sessaoDe(zona);
    batalha = null;
    if (fim !== 'fuga') {
      ctx.musica(fim === 'vitoria' ? 'vitoria' : 'derrota');
      await cena.fechar(fim === 'vitoria');
    }
    ui.batalha(null);
    atual = mundo;
    mundo?.pausar(false);
    cena.descartar();
    if (fim === 'derrota') await criarMundo(sessaoLocal!); // reconstrói na entrada da zona
    await ui.resultado({ vitoria: fim === 'vitoria', xp });
    musicaDoMundo(sessaoLocal?.zona);
  } catch (e) {
    console.error('batalha local', e);
    ui.aviso(`Erro na batalha: ${(e as Error).message}`);
    batalha = null;
    ui.fecharLeque();
    ui.cancelarQTE();
    ui.batalha(null);
    atual = mundo;
    mundo?.pausar(false);
    cena.descartar();
    musicaDoMundo(sessaoLocal?.zona);
  }
}

// ---------- mandala (G) e painel do mestre (M) ----------
function atualizarMandala(): void {
  const ficha = fichaPropria();
  if (!ficha) {
    mandalaAberta = false;
    ui.grafo(null);
    liberarTela();
    return;
  }
  ui.grafo({
    grafo, ficha, grupo: rede?.sessao()?.fichas ?? fichasLocal,
    aoAprender: (no) => {
      if (rede) {
        rede.enviar({ t: 'aprender', ficha: ficha.id, no });
      } else {
        // mesma conta do servidor (servidor/mesa.ts): `xp` é o saldo livre, `xpGasto` só acumula
        const r = motor.podeAprender(ficha, no, fichasLocal);
        if (r.ok) {
          ficha.nos.push(no);
          ficha.xp -= r.custo;
          ficha.xpGasto += r.custo;
          atualizarMandala();
        } else ui.aviso(r.motivo ?? 'Não dá para aprender');
      }
    },
    aoFechar: () => {
      mandalaAberta = false;
      ui.grafo(null);
      liberarTela();
    },
  });
}
function abrirMandala(): void {
  mandalaAberta = true;
  prenderTela('grafo');
  atualizarMandala();
}
entrada.aoPressionar('grafo', () => {
  if (!OFFLINE && !rede?.fichaId) return;
  if (!mandalaAberta && !mundoLivre()) return;
  if (mandalaAberta) {
    mandalaAberta = false;
    ui.grafo(null);
    liberarTela();
  } else abrirMandala();
});

// ---------- menu do jogador (Esc) ----------
/** a ficha deste cliente: a da rede, ou no offline a do herói que anda no mundo */
function fichaPropria(): Ficha | undefined {
  return OFFLINE
    ? (fichasLocal.find((f) => f.id === 'shinkai') ?? fichasLocal[0])
    : rede?.sessao()?.fichas.find((f) => f.id === rede.fichaId);
}
const telaCheiaAberta = (): boolean => mandalaAberta || ui.menuAberto();
/** menu e mandala só abrem no mundo livre: sem batalha (nem montando/encerrando), sem diálogo, com a cena do mundo na frente */
const mundoLivre = (): boolean => !batalha && transicoesBatalha === 0 && !!mundo && atual === mundo && !ui.dialogoAberto();
/** menu/mandala tomam a entrada e seguram só o herói; o mundo, a rede e os inimigos seguem */
function prenderTela(dono: 'menu' | 'grafo'): void {
  entrada.capturar(dono);
  mundo?.travarJogador?.(true);
}
function liberarTela(): void {
  if (telaCheiaAberta()) return;
  entrada.capturar(null);
  mundo?.travarJogador?.(false);
}
/** uma tela cheia por vez: a batalha fecha menu e mandala antes da transição */
function fecharTelasCheias(): void {
  const tinhaMenu = ui.menuAberto();
  ui.menu(null);
  if (mandalaAberta) {
    mandalaAberta = false;
    ui.grafo(null);
  }
  liberarTela();
  if (tinhaMenu) musicaDoMundo(rede?.sessao()?.zona ?? sessaoLocal?.zona);
}
function abrirMenu(): void {
  const ficha = fichaPropria();
  if (!ficha) return;
  const jaAberto = ui.menuAberto();
  ui.menu({
    ficha, grupo: rede?.sessao()?.fichas ?? fichasLocal, grafo, motor,
    aoMandala: () => {
      // o menu já fechou: a mandala herda a captura e o herói continua parado
      musicaDoMundo(rede?.sessao()?.zona ?? sessaoLocal?.zona);
      abrirMandala();
    },
    aoFechar: () => {
      liberarTela();
      musicaDoMundo(rede?.sessao()?.zona ?? sessaoLocal?.zona);
    },
  });
  if (!jaAberto) {
    prenderTela('menu');
    ctx.musica('menu');
  }
}
entrada.aoPressionar('menu', () => {
  const pode = podeAbrirMenu({
    emBatalha: !!batalha || transicoesBatalha > 0,
    mandalaAberta,
    outraTela: ui.menuAberto() || !mundoLivre(),
    temFicha: !!fichaPropria(),
    papel: OFFLINE ? 'offline' : (rede?.papel ?? 'jogador'),
  });
  if (pode) abrirMenu();
});

// ---------- mestre: vistas, assistir, controlar ----------
const vistas: Record<string, VistaJogador> = {};
let assistindo: string | null = null;
let controlando: string | null = null;

function assistir(login: string | null): void {
  assistindo = login;
  if (!login) {
    mundo?.seguirCamera?.(null);
    return;
  }
  const v = vistas[login];
  if (v?.camera) mundo?.seguirCamera?.(v.camera);
}

function atualizarMestre(): void {
  const sessao = rede?.sessao();
  if (!rede || !sessao || rede.papel !== 'mestre') {
    mestreAberto = false;
    ui.mestre(null);
    return;
  }
  ui.mestre({
    sessao,
    inimigos: motor.inimigos().map((i) => ({ id: i.id, nome: i.nome })),
    enviar: (m) => {
      if (m.t === 'mestre.controlar') controlando = m.controlar ? m.ficha : controlando === m.ficha ? null : controlando;
      rede.enviar(m);
    },
    vistas,
    assistir,
  });
}

// ---------- direção de cena (clima, hora, música, narração, fala) ----------
let cenaMusica: string | null | undefined;
function aplicarCena(c: DirecaoCena): void {
  mundo?.aplicarCena?.(c);
  if (c.musica !== undefined) {
    cenaMusica = c.musica;
    ctx.musica(c.musica);
  }
  if (c.narracao !== undefined) ui.narrar?.(c.narracao);
  if (c.fala) ui.fala(c.fala.quem, c.fala.texto);
}

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
  if (rede?.papel !== 'mestre') return;
  if (e.code === 'KeyM') {
    mestreAberto = !mestreAberto;
    if (mestreAberto) atualizarMestre();
    else ui.mestre(null);
  } else if (e.code === 'F2') {
    // alterna mesa dedicada ↔ gaveta sobre o jogo
    mestreAberto = true;
    definirModoMestre(modoMestre() === 'mesa' ? 'gaveta' : 'mesa');
    atualizarMestre();
  }
});

// ---------- rede: ligação das mensagens ----------
if (rede) {
  rede.em('pos', (m) => mundo?.sincronizar(m.posicoes, m.inimigos));
  rede.em('sessao', (m) => aoSessao(m.sessao));
  rede.em('fichas', () => {
    if (mandalaAberta) atualizarMandala();
    if (ui.menuAberto()) abrirMenu();
  });
  rede.em('dialogo', (m) => {
    const o = rede.sessao()?.zona.objetos.find((x) => x.id === m.objeto);
    const quem = o?.tipo === 'npc' ? (o.nome ?? /^([^:]{1,28}):\s*(.+)$/s.exec(o.texto ?? '')?.[1]) : undefined;
    void ui.dialogo(m.texto, quem);
  });
  rede.em('erro', (m) => {
    // comando recusado com eco: cancela a antecipação na hora; o temporizador de 2,5 s da cena
    // fica só como rede de segurança para mensagem perdida
    if (m.eco && ecoPendente?.eco === m.eco) batalha?.cena.cancelarAntecipacao?.();
    if (!m.eco || ecoPendente?.eco === m.eco) ecoPendente = null;
    ui.aviso(m.msg);
  });
  rede.em('cena', (m) => aplicarCena(m.cena));
  rede.em('vista', (m) => {
    vistas[m.login] = m.vista;
    // seguindo a câmera deste jogador: atualiza com a vista nova
    if (assistindo === m.login && m.vista.camera && !batalha) mundo?.seguirCamera?.(m.vista.camera);
    if (assistindo === m.login && batalha && m.vista.ficha) {
      const ator = batalha.estado.combatentes.find((c) => c.id === m.vista.ficha);
      if (ator) batalha.cena.focarAtor(ator.id);
    }
    if (mestreAberto) atualizarMestre();
  });
  rede.em('batalha', (m) => aoBatalhaMsg(m.estado, m.fila, m.eventos ?? []));
  rede.em('telegrafo', (m) => {
    ultimoTelSeq = m.tel.seq;
    // eco da predição: a antecipação deste cliente casa com este telegrafo; reconciliação na cena
    if (m.eco && ecoPendente?.eco === m.eco) ecoPendente = null;
    perfMarco('tel');
    perfDesenhar();
    naFila(async () => {
      if (!batalha) return;
      const respostas = await batalha.cena.encenar(m.tel, meusIds());
      for (const r of respostas) {
        perfMarco('timing');
        rede.enviar({ t: 'timing', resposta: r });
      }
    });
  });
  rede.em('eventos', (m) => {
    perfMarco('ev');
    perfDesenhar();
    naFila(async () => {
      if (!batalha) return;
      batalha.estado = m.estado;
      const fim = m.eventos.find((e): e is Extract<EventoBatalha, { t: 'fim' }> => e.t === 'fim');
      if (fim) fimBatalha = { resultado: fim.resultado, xp: fim.xp };
      await batalha.cena.resultado(m.eventos, m.estado);
      hudBatalha(m.fila);
      talvezComandar();
    });
  });
  rede.aoMudar((online) => {
    ui.aviso(online ? 'A mesa voltou.' : 'A mesa se calou. Tentando de novo…');
    if (online) {
      const s = rede.sessao();
      if (s) aoSessao(s);
    }
  });
}

// ---------- tela inicial ----------
const CHAVE_LOGIN = 'vj_login';
const raizInicio = document.getElementById('inicio')!;
raizInicio.innerHTML = `
  <style>
    #inicio { --tinta: #0b0d12; --papel: #e9e2d0; --ouro: #c8a45a; --ouro2: #f0d48a; --carmesim: #e0314a; --dim: #a9a595;
      --serif: 'Cormorant Garamond', 'Cinzel', 'Palatino Linotype', 'Book Antiqua', Palatino, 'Times New Roman', serif;
      --sans: 'Inter', 'Segoe UI', system-ui, sans-serif; --kanji: 'Yu Mincho', 'Hiragino Mincho ProN', 'MS Mincho', serif;
      overflow: hidden; color: var(--papel); font-family: var(--sans);
      background: radial-gradient(ellipse at 70% 30%, #27345e 0%, #14171f 46%, #0b0d12 80%); }
    #inicio * { box-sizing: border-box; }
    .ini-lua { position: absolute; right: 16%; top: 12%; width: 300px; height: 300px; border-radius: 50%;
      background: radial-gradient(circle at 42% 40%, #f4eedd, #d9d2bd 62%, #b9b3a2); box-shadow: 0 0 0 26px #e9e2d00d, 0 0 0 70px #e9e2d008; }
    .ini-serra { position: absolute; left: 0; right: 0; bottom: 0; height: 46%; background: #0b0d12;
      clip-path: polygon(0 62%, 9% 44%, 17% 56%, 27% 30%, 36% 52%, 47% 38%, 57% 60%, 68% 26%, 78% 54%, 88% 40%, 100% 58%, 100% 100%, 0 100%); }
    .ini-serra.longe { height: 54%; background: #1a2036; clip-path: polygon(0 50%, 12% 30%, 24% 48%, 38% 18%, 52% 44%, 64% 30%, 76% 50%, 90% 22%, 100% 40%, 100% 100%, 0 100%); }
    .ini-nevoa { position: absolute; left: 0; right: 0; bottom: 0; height: 40%; background: linear-gradient(0deg, #0b0d12 8%, #27345e55 60%, transparent); }
    .ini-vertical { position: absolute; right: 7%; top: 13%; writing-mode: vertical-rl; font: 30px/1 var(--kanji); letter-spacing: .5em; color: #e9e2d059; }
    .ini-vertical::before { content: ''; display: block; width: 1px; height: 70px; margin: 0 auto 18px; background: linear-gradient(transparent, var(--ouro)); }
    .ini-caixa { position: absolute; left: 11%; top: 50%; width: 400px; transform: translateY(-50%); }
    .ini-sobre { display: flex; align-items: center; gap: 12px; font: 600 10px/1 var(--sans); letter-spacing: .4em; text-transform: uppercase; color: var(--ouro); }
    .ini-sobre::before { content: ''; width: 7px; height: 7px; background: var(--ouro); transform: rotate(45deg); }
    .ini-caixa h1 { margin: 14px 0 0; font: 600 68px/.95 var(--serif); letter-spacing: .08em; text-transform: uppercase; }
    .ini-caixa h1 b { display: block; font-weight: 700; color: var(--ouro2); letter-spacing: .2em; }
    .ini-divisor { display: flex; align-items: center; gap: 8px; margin: 22px 0 18px; }
    .ini-divisor::before, .ini-divisor::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, #c8a45a, #c8a45a22); }
    .ini-divisor::after { background: linear-gradient(90deg, #c8a45a22, transparent); }
    .ini-divisor i { width: 6px; height: 6px; background: var(--ouro); transform: rotate(45deg); }
    .ini-sub { margin: 0 0 18px; font: italic 20px/1.3 var(--serif); color: var(--dim); }
    .ini-rotulo { display: block; margin: 14px 0 2px; font: 600 9px/1 var(--sans); letter-spacing: .3em; text-transform: uppercase; color: var(--dim); }
    .ini-caixa input { width: 100%; height: 40px; padding: 0 2px; font: 500 22px/1 var(--serif); letter-spacing: .06em; color: var(--papel);
      background: none; border: 0; border-bottom: 1px solid #c8a45a88; border-radius: 0; }
    .ini-caixa input::placeholder { color: #6b6f7a; font-style: italic; }
    .ini-caixa input:focus { outline: none; border-bottom-color: var(--ouro2); }
    .ini-entrar { display: flex; align-items: center; gap: 14px; width: 100%; margin-top: 26px; padding: 0; cursor: pointer; color: var(--papel);
      background: none; border: 0; font: 600 17px/1 var(--serif); letter-spacing: .3em; text-transform: uppercase; text-align: left; }
    .ini-entrar span { position: relative; display: grid; place-items: center; width: 46px; height: 46px; font: 600 16px/1 var(--serif); letter-spacing: 0; }
    .ini-entrar span::before { content: ''; position: absolute; inset: 7px; border: 1px solid var(--ouro); transform: rotate(45deg); transition: background .14s; }
    .ini-entrar span b { position: relative; }
    .ini-entrar::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, var(--ouro), transparent); transform-origin: 0 50%; transform: scaleX(.4); transition: transform .18s cubic-bezier(.2,.8,.2,1); }
    .ini-entrar:hover, .ini-entrar:focus-visible { color: var(--ouro2); outline: none; }
    .ini-entrar:hover span::before, .ini-entrar:focus-visible span::before { background: var(--ouro); }
    .ini-entrar:hover span b, .ini-entrar:focus-visible span b { color: var(--tinta); }
    .ini-entrar:hover::after, .ini-entrar:focus-visible::after { transform: scaleX(1); }
    .ini-entrar:disabled { opacity: .45; cursor: default; }
    .ini-gm { display: inline-flex; align-items: center; gap: 8px; margin: 16px 0 0; padding: 0; cursor: pointer; user-select: none; color: var(--dim);
      background: none; border: 0; font: 600 10px/1 var(--sans); letter-spacing: .26em; text-transform: uppercase; }
    .ini-gm::before { content: ''; width: 6px; height: 6px; border: 1px solid currentColor; transform: rotate(45deg); }
    .ini-gm.aberto::before { background: currentColor; }
    .ini-gm:hover, .ini-gm:focus-visible { color: var(--ouro2); outline: none; }
    .ini-erro { min-height: 22px; margin-top: 14px; font: italic 16px/1.3 var(--serif); color: #ff8f9d; }
    .ini-links { margin-top: 26px; font: 600 10px/1 var(--sans); letter-spacing: .26em; text-transform: uppercase; }
    .ini-links a { color: var(--dim); text-decoration: none; border-bottom: 1px solid #a9a59555; padding-bottom: 2px; }
    .ini-links a:hover { color: var(--ouro2); border-color: var(--ouro2); }
    .ini-fichas { display: flex; flex-direction: column; }
    .ini-fichas button { display: flex; align-items: baseline; gap: 12px; width: 100%; padding: 11px 2px; cursor: pointer; color: var(--papel); text-align: left;
      background: none; border: 0; border-bottom: 1px solid #e9e2d01f; font: 600 20px/1 var(--serif); letter-spacing: .2em; text-transform: uppercase; }
    .ini-fichas button::before { content: ''; align-self: center; width: 7px; height: 7px; border: 1px solid var(--cor, var(--ouro)); transform: rotate(45deg); transition: background .14s; }
    .ini-fichas button:hover, .ini-fichas button:focus-visible { color: var(--ouro2); outline: none; background: linear-gradient(90deg, #c8a45a22, transparent); }
    .ini-fichas button:hover::before, .ini-fichas button:focus-visible::before { background: var(--cor, var(--ouro)); }
    .ini-fichas small { margin-left: auto; font: italic 400 15px/1 var(--serif); letter-spacing: .02em; text-transform: none; color: var(--dim); }
    .ini-verso { position: absolute; left: 0; right: 0; bottom: 30px; margin: 0; text-align: center; font: italic 17px/1.3 var(--serif); letter-spacing: .04em; color: #a9a595aa; }
    @media (max-width: 900px) { .ini-caixa { left: 6%; width: min(400px, 88%); } .ini-lua { width: 180px; height: 180px; right: 8%; } .ini-caixa h1 { font-size: 50px; } }
  </style>
  <div class="ini-lua"></div><div class="ini-serra longe"></div><div class="ini-serra"></div><div class="ini-nevoa"></div>
  <div class="ini-vertical">夜明け前</div>
  <div class="ini-caixa">
    <div class="ini-sobre">Mesa de RPG · mestre e jogadores</div>
    <h1>virtual<b>JRPG</b></h1>
    <div class="ini-divisor"><i></i></div>
    <div class="ini-corpo"></div>
    <div class="ini-erro" role="status"></div>
    <div class="ini-links"><a href="/demos/">Demos sem servidor</a> &nbsp; <a href="/?offline=1">Jogar sozinho</a></div>
  </div>
  <p class="ini-verso">Todo poder cobra algo de quem o usa.</p>`;
const corpoIni = raizInicio.querySelector('.ini-corpo') as HTMLElement;
const erroIni = raizInicio.querySelector('.ini-erro') as HTMLElement;

function telaFichas(sessao: Sessao, login: string): void {
  const livres = sessao.fichas.filter((f) => !f.dono || f.dono === login);
  corpoIni.innerHTML = `<p class="ini-sub">Quem é você nesta história?</p><div class="ini-fichas"></div>`;
  const lista = corpoIni.querySelector('.ini-fichas') as HTMLElement;
  for (const f of livres) {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.setProperty('--cor', f.visual.cor);
    b.append(f.nome);
    const vinc = document.createElement('small');
    vinc.textContent = f.vinculos.map((v) => v[0].toUpperCase() + v.slice(1)).join(' · ') || 'sem Vínculo';
    b.append(vinc);
    b.onclick = () => {
      erroIni.textContent = '';
      void rede!.entrar({ login, ficha: f.id }).then(entrarNoMundo).catch((e) => {
        erroIni.textContent = (e as Error).message;
      });
    };
    lista.append(b);
  }
  const sem = document.createElement('button');
  sem.type = 'button';
  sem.innerHTML = `Só assistir<small>sem personagem</small>`;
  sem.onclick = () => entrarNoMundo();
  lista.append(sem);
}

async function entrarNoMundo(): Promise<void> {
  const s = rede!.sessao();
  if (rede!.papel === 'jogador' && !rede!.fichaId && s && s.fichas.some((f) => !f.dono)) {
    telaFichas(s, rede!.login);
    return;
  }
  raizInicio.remove();
  if (!s) {
    ui.aviso('O servidor não mandou a sessão.');
    return;
  }
  await criarMundo(s);
  if (rede!.papel === 'mestre') {
    mestreAberto = true;
    atualizarMestre();
  }
  if (s.batalha) aoBatalhaMsg(s.batalha, s.fila, []);
  ui.aviso(`WASD andar · E interagir · G mandala${rede!.papel === 'mestre' ? ' · M mestre' : ''}`);
}

function telaLogin(): void {
  corpoIni.innerHTML = `
    <p class="ini-sub">A mesa espera. Diga o seu nome.</p>
    <label class="ini-rotulo" for="ini-login">Nome</label>
    <input class="ini-login" id="ini-login" maxlength="24" placeholder="como a mesa o chama" autocomplete="off" />
    <button class="ini-gm" type="button">Sou o mestre</button>
    <div class="ini-cx-chave" style="display:none">
      <label class="ini-rotulo" for="ini-chave">Chave do mestre</label>
      <input class="ini-chave" id="ini-chave" type="password" placeholder="a palavra combinada" autocomplete="off" />
    </div>
    <button class="ini-entrar" type="button"><span><b>↵</b></span>Sentar à mesa</button>`;
  const login = corpoIni.querySelector('.ini-login') as HTMLInputElement;
  const chave = corpoIni.querySelector('.ini-chave') as HTMLInputElement;
  const gm = corpoIni.querySelector('.ini-gm') as HTMLElement;
  const cxChave = corpoIni.querySelector('.ini-cx-chave') as HTMLElement;
  const botao = corpoIni.querySelector('.ini-entrar') as HTMLButtonElement;
  login.value = localStorage.getItem(CHAVE_LOGIN) ?? '';
  gm.onclick = () => {
    const aberto = cxChave.style.display !== 'none';
    cxChave.style.display = aberto ? 'none' : 'block';
    gm.classList.toggle('aberto', !aberto);
    if (aberto) chave.value = '';
    else chave.focus();
  };
  const entrar = () => {
    const nome = login.value.trim().toLowerCase();
    if (!nome) {
      erroIni.textContent = 'Falta o nome.';
      return;
    }
    botao.disabled = true;
    erroIni.textContent = 'Chamando a mesa…';
    localStorage.setItem(CHAVE_LOGIN, nome);
    // mestre: criador de inimigos na aba Bestiário (cliente/ui/criador.ts) com a chave para o upload; só carrega para o mestre
    const chaveCriador = chave.value;
    if (chaveCriador) void import('./ui/criador').then((m) => m.ligarCriador(rede!, chaveCriador));
    void rede!.entrar({ login: nome, chaveMestre: chave.value || undefined })
      .then(() => void entrarNoMundo())
      .catch((e: Error) => {
        erroIni.textContent = e.message;
        botao.disabled = false;
      });
  };
  botao.onclick = entrar;
  for (const i of [login, chave]) {
    i.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') entrar();
    });
  }
  login.focus();
  // a trilha só pode começar depois de um gesto: tenta no primeiro toque ou tecla
  const comecarMenu = () => {
    if (raizInicio.isConnected) ctx.musica('menu');
  };
  window.addEventListener('pointerdown', comecarMenu, { once: true });
  window.addEventListener('keydown', comecarMenu, { once: true });
}

// ---------- vista do jogador → mestre (~4 Hz, só quando muda) ----------
let ultimaVista = '';
setInterval(() => {
  if (!rede || rede.papel !== 'jogador' || !rede.online()) return;
  const v: VistaJogador = {
    ficha: rede.fichaId,
    tela: batalha ? 'batalha' : mandalaAberta ? 'grafo' : ui.menuAberto() ? 'menu' : 'mundo',
  };
  if (!batalha && mundo?.cameraAtual) v.camera = mundo.cameraAtual();
  if (vistaFoco) v.foco = vistaFoco;
  if (vistaAlvos?.length) v.alvos = vistaAlvos;
  if (vistaQte) v.qte = vistaQte;
  const chave = JSON.stringify(v);
  if (chave !== ultimaVista) {
    ultimaVista = chave;
    rede.enviar({ t: 'vista', vista: v });
  }
}, 250);

// ---------- mestre dirige a ficha controlada no mundo (WASD vira mestre.mover, ~10 Hz) ----------
setInterval(() => {
  if (!rede || rede.papel !== 'mestre' || !controlando || batalha || !rede.online()) return;
  const eixo = entrada.eixo();
  const andando = Math.hypot(eixo.x, eixo.y) > 0.1;
  const pos = rede.sessao()?.posicoes.find((p) => p.id === controlando);
  if (!pos) return;
  if (!andando) {
    if (pos.andando) rede.enviar({ t: 'mestre.mover', ficha: controlando, x: pos.x, z: pos.z, dir: pos.dir, andando: false });
    return;
  }
  const vel = 4.5;
  const nx = pos.x + eixo.x * vel * 0.1;
  const nz = pos.z + eixo.y * vel * 0.1;
  rede.enviar({ t: 'mestre.mover', ficha: controlando, x: nx, z: nz, dir: Math.atan2(eixo.x, eixo.y), andando: true });
}, 100);

// ---------- arranque ----------
if (OFFLINE) {
  const zona = zonaPorId('vila')!;
  sessaoLocal = sessaoDe(zona);
  raizInicio.remove();
  void criarMundo(sessaoLocal).then(() => {
    ui.aviso('Modo local · WASD andar · E interagir · G mandala');
  });
} else {
  telaLogin();
}

// gancho de depuração/e2e no console (?debug=1): posição do personagem, sessão e batalha correntes
if (new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __vj: Record<string, unknown> }).__vj = {
    pos: () => mundo?.posicao() ?? null,
    sessao: () => rede?.sessao() ?? sessaoLocal,
    estado: () => batalha?.estado ?? null,
    meus: () => meusIds(),
    enviar: (m: unknown) => rede?.enviar(m as never),
    seq: () => ultimoTelSeq,
    perf: () => ({ ...perfT }), // marcos ?perf=1: cmd, antecipado, tel, qte, timing, ev
    latencia: () => rede?.latenciaMs() ?? null,
  };
}
