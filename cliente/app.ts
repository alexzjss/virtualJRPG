// Cliente do jogo (index.html): tela inicial (login + chave do mestre + ficha) → mundo pela rede,
// ou modo local com ?offline=1 (mesma tela de batalha, motor real dirigido no cliente).
// Um renderer, um laço requestAnimationFrame, uma cena corrente; as mensagens de batalha passam
// por UMA fila de promessas para as animações nunca se atropelarem.
import * as THREE from 'three';
import { criarEntrada } from './nucleo/entrada';
import { tocarSom } from './nucleo/som';
import { criarUI } from './ui';
import { criarRig } from './personagens';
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
  Comando, DefInimigo, EstadoBatalha, EstiloRig, EventoBatalha, Ficha, OpcaoComando, Telegrafo, ZonaDef,
} from '../shared/tipos';

// ---------- base: renderer, entrada, ui ----------
const canvas = document.getElementById('tela') as HTMLCanvasElement;
const raizUi = document.getElementById('ui')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const ui = criarUI(raizUi);
const entrada = criarEntrada(canvas);

const ESTILOS: EstiloRig[] = ['billboard', 'procedural', 'vrm'];
const CHAVE_ESTILO = 'vj_estilo';
let estilo: EstiloRig = (() => {
  const s = localStorage.getItem(CHAVE_ESTILO) as EstiloRig | null;
  return s && ESTILOS.includes(s) ? s : 'procedural';
})();

type CenaRender = Cena & { renderizar?(r: THREE.WebGLRenderer): void };

const OFFLINE = new URLSearchParams(location.search).has('offline');
const rede: RedeJogo | null = OFFLINE ? null : criarRede();
const ctx: Contexto = { renderer, ui, entrada, rede, motor, grafo, criarRig, estilo: () => estilo, som: tocarSom };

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

// ---------- estado do jogo ----------
let mundo: CenaMundoDiorama | null = null;
let mundoZonaId = '';
let batalha: { cena: CenaBatalha; estado: EstadoBatalha } | null = null;
let fimBatalha: { resultado: string; xp: number } | null = null;
let pedindoComando: string | null = null;
let mandalaAberta = false;
let mestreAberto = false;
// fila serial: todas as encenações de batalha passam por aqui, uma de cada vez
let filaAnim: Promise<void> = Promise.resolve();
const naFila = (f: () => Promise<void>) => {
  filaAnim = filaAnim.then(f).catch((e) => console.error('fila de batalha', e));
};

/** combatentes que ESTE cliente controla na batalha (mestre: os de controle 'mestre'; jogador: a própria ficha) */
const meusIds = (): string[] => {
  if (!batalha) return [];
  if (rede?.papel === 'mestre') return batalha.estado.combatentes.filter((c) => c.controle === 'mestre').map((c) => c.id);
  const dono = rede?.login ?? 'local';
  return batalha.estado.combatentes
    .filter((c) => (OFFLINE ? c.lado === 'herois' && c.controle === 'jogador' : c.controle === 'jogador' && (c.id === rede?.fichaId || c.dono === dono)))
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
    const ancoraTela = b.cena.focarAtor(atorId);
    const opcoes = motor.opcoes(b.estado, atorId);
    const op: OpcaoComando | null = await ui.leque({ ator: atorId, opcoes, estado: b.estado, ancoraTela });
    if (batalha !== b) return null;
    if (!op) continue; // Esc fechou: reabre
    if (!op.usavel) {
      ui.aviso(op.motivo ?? 'Indisponível');
      continue;
    }
    let alvos: string[] | null = op.alvosValidos;
    if (op.alvo === 'inimigo' || op.alvo === 'aliado') alvos = await b.cena.escolherAlvos(op.alvosValidos, false);
    else if (op.alvo === 'inimigos' || op.alvo === 'aliados') alvos = await b.cena.escolherAlvos(op.alvosValidos, true);
    if (batalha !== b) return null;
    if (!alvos) continue; // Esc na mira: volta ao leque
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
      if (cmd) rede?.enviar({ t: 'comando', comando: cmd });
    })
    .catch((e) => console.error('comando', e))
    .finally(() => {
      if (pedindoComando === ator) pedindoComando = null;
    });
}

// ---------- batalha (online) ----------
async function abrirBatalha(estado: EstadoBatalha, fila: string[], eventos: EventoBatalha[]): Promise<void> {
  mundo?.pausar(true);
  const cena = await criarCenaBatalha(ctx, estado);
  batalha = { cena, estado };
  fimBatalha = null;
  atual = cena;
  await cena.abrir(eventos);
  hudBatalha(fila);
  talvezComandar();
}

async function fecharBatalha(): Promise<void> {
  const b = batalha;
  if (!b) return;
  batalha = null;
  pedindoComando = null;
  ui.fecharLeque();
  ui.anelTiming(null);
  const fim = fimBatalha;
  if (fim && fim.resultado !== 'fuga') await b.cena.fechar(fim.resultado === 'vitoria');
  ui.batalha(null);
  atual = mundo;
  mundo?.pausar(false);
  b.cena.descartar();
  if (fim) await ui.resultado({ vitoria: fim.resultado === 'vitoria', xp: fim.xp });
}

// ---------- mundo ----------
function ligarMundo(cena: CenaMundoDiorama): void {
  cena.aoMover = (p) => rede?.enviar({ t: 'mover', x: p.x, z: p.z, dir: p.dir, andando: p.andando });
  cena.aoInteragir = (o) => {
    if (rede) rede.enviar({ t: 'interagir', objeto: o });
    else aoInteragirLocal(o);
  };
  cena.aoEncontro = (id, vantagem) => {
    if (rede) rede.enviar({ t: 'encontro', inimigo: id, vantagem });
    else void batalhaLocal(id, vantagem);
  };
}

async function criarMundo(s: Sessao): Promise<void> {
  const antiga = mundo;
  mundo = null; // evita a cena velha responder mensagens durante a troca
  const cena = await criarCenaMundo(ctx, {
    zona: s.zona, fichas: s.fichas, meuId: rede ? rede.fichaId : 'shinkai', posicoes: s.posicoes, inimigos: s.inimigos,
  });
  mundo = cena;
  mundoZonaId = s.zona.id;
  ligarMundo(cena);
  if (!batalha) atual = cena;
  antiga?.descartar();
}

function aoSessao(s: Sessao): void {
  for (const i of s.inimigos) if (i.derrotado) mundo?.derrotar(i.id);
  if (s.zona.id !== mundoZonaId) void criarMundo(s).catch((e) => console.error('mundo', e));
  if (mandalaAberta) atualizarMandala();
  if (mestreAberto) atualizarMestre();
  // reconexão no meio de uma batalha: a sessão traz o estado vivo
  if (s.batalha && !batalha) aoBatalhaMsg(s.batalha, s.fila, []);
  if (!s.batalha && batalha) naFila(fecharBatalha);
}

function aoBatalhaMsg(estado: EstadoBatalha | null, fila: string[], eventos: EventoBatalha[]): void {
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
  }
}

async function batalhaLocal(inimigoId: string, vantagem: boolean): Promise<void> {
  const zona = sessaoLocal?.zona;
  const ini = zona?.inimigos.find((i) => i.id === inimigoId);
  if (!zona || !ini || batalha) return;
  const defs = (ini.grupo ?? [ini.def]).map((g) => motor.inimigo(g)).filter((d): d is DefInimigo => !!d);
  if (!defs.length) {
    ui.aviso(`${ini.def}: inimigo fora do bestiário`);
    return;
  }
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
        ctx.som('fx/seu-turno', { volume: 0.5 });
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
      f.hp = k.hp;
      f.aura = k.aura;
      f.san = k.san;
      if (fim === 'vitoria') f.xp += xp;
    }
    batalha = null;
    if (fim !== 'fuga') await cena.fechar(fim === 'vitoria');
    ui.batalha(null);
    atual = mundo;
    mundo?.pausar(false);
    cena.descartar();
    await ui.resultado({ vitoria: fim === 'vitoria', xp });
  } catch (e) {
    console.error('batalha local', e);
    ui.aviso(`Erro na batalha: ${(e as Error).message}`);
    batalha = null;
    ui.fecharLeque();
    ui.anelTiming(null);
    ui.batalha(null);
    atual = mundo;
    mundo?.pausar(false);
    cena.descartar();
  }
}

// ---------- mandala (G) e painel do mestre (M) ----------
function atualizarMandala(): void {
  const ficha = OFFLINE
    ? fichasLocal[0]
    : rede?.sessao()?.fichas.find((f) => f.id === rede.fichaId);
  if (!ficha) {
    mandalaAberta = false;
    ui.grafo(null);
    return;
  }
  ui.grafo({
    grafo, ficha, grupo: rede?.sessao()?.fichas ?? fichasLocal,
    aoAprender: (no) => {
      if (rede) {
        rede.enviar({ t: 'aprender', ficha: ficha.id, no });
      } else {
        const r = motor.podeAprender(ficha, no, fichasLocal);
        if (r.ok && ficha.xp - ficha.xpGasto >= r.custo) {
          ficha.nos.push(no);
          ficha.xpGasto += r.custo;
          atualizarMandala();
        } else ui.aviso(r.ok ? 'XP insuficiente' : (r.motivo ?? 'Não dá para aprender'));
      }
    },
    aoFechar: () => {
      mandalaAberta = false;
      ui.grafo(null);
    },
  });
}
entrada.aoPressionar('grafo', () => {
  if (batalha || (!OFFLINE && !rede?.fichaId)) return;
  mandalaAberta = !mandalaAberta;
  if (mandalaAberta) atualizarMandala();
  else ui.grafo(null);
});

function atualizarMestre(): void {
  const sessao = rede?.sessao();
  if (!rede || !sessao || rede.papel !== 'mestre') {
    mestreAberto = false;
    ui.mestre(null);
    return;
  }
  ui.mestre({ sessao, inimigos: motor.inimigos().map((i) => ({ id: i.id, nome: i.nome })), enviar: (m) => rede.enviar(m) });
}
window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (rede?.papel !== 'mestre') return;
  mestreAberto = !mestreAberto;
  if (mestreAberto) atualizarMestre();
  else ui.mestre(null);
});

// ---------- estilo dos bonecos (V) ----------
entrada.aoPressionar('estilo', () => {
  estilo = ESTILOS[(ESTILOS.indexOf(estilo) + 1) % ESTILOS.length];
  localStorage.setItem(CHAVE_ESTILO, estilo);
  ui.aviso(`estilo: ${estilo}`);
  void mundo?.trocarEstilo?.();
  void batalha?.cena.trocarEstilo?.();
});

// ---------- rede: ligação das mensagens ----------
if (rede) {
  rede.em('pos', (m) => mundo?.sincronizar(m.posicoes, m.inimigos));
  rede.em('sessao', (m) => aoSessao(m.sessao));
  rede.em('fichas', () => {
    if (mandalaAberta) atualizarMandala();
  });
  rede.em('dialogo', (m) => {
    const o = rede.sessao()?.zona.objetos.find((x) => x.id === m.objeto);
    const quem = o?.tipo === 'npc' ? (o.nome ?? /^([^:]{1,28}):\s*(.+)$/s.exec(o.texto ?? '')?.[1]) : undefined;
    void ui.dialogo(m.texto, quem);
  });
  rede.em('erro', (m) => ui.aviso(m.msg));
  rede.em('batalha', (m) => aoBatalhaMsg(m.estado, m.fila, m.eventos ?? []));
  rede.em('telegrafo', (m) => {
    naFila(async () => {
      if (!batalha) return;
      const respostas = await batalha.cena.encenar(m.tel, meusIds());
      for (const r of respostas) rede.enviar({ t: 'timing', resposta: r });
    });
  });
  rede.em('eventos', (m) => {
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
    ui.aviso(online ? 'conexão restabelecida' : 'conexão perdida — tentando de novo…');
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
    #inicio { display: flex; align-items: center; justify-content: center;
      background: radial-gradient(ellipse at 50% 35%, #1b2229 0%, #0e1114 70%); }
    .ini-caixa { width: 330px; padding: 30px 34px 26px; color: #e8e2d0; text-align: center;
      background: #141a1fdd; border: 1px solid #2a3640; border-top: 3px solid #d8a94e;
      box-shadow: 0 18px 60px #000c, inset 0 0 60px #0a0d10; font-family: Georgia, 'Times New Roman', serif; }
    .ini-caixa h1 { margin: 0 0 4px; font-size: 26px; letter-spacing: 3px; color: #d8a94e; font-weight: normal; }
    .ini-caixa .ini-sub { margin: 0 0 22px; font-size: 12px; color: #8a96a0; font-style: italic; }
    .ini-caixa input { width: 100%; box-sizing: border-box; margin: 5px 0; padding: 9px 11px; font-size: 14px;
      background: #0d1216; color: #e8e2d0; border: 1px solid #33424e; font-family: inherit; }
    .ini-caixa input:focus { outline: none; border-color: #d8a94e; }
    .ini-caixa button { width: 100%; margin-top: 14px; padding: 10px; font-size: 14px; letter-spacing: 2px; cursor: pointer;
      background: #d8a94e; color: #181410; border: 0; font-family: inherit; }
    .ini-caixa button:hover { background: #eec25e; }
    .ini-caixa button:disabled { opacity: .5; cursor: default; }
    .ini-gm { margin: 10px 0 2px; font-size: 12px; color: #8a96a0; cursor: pointer; user-select: none; }
    .ini-gm:hover { color: #d8a94e; }
    .ini-erro { min-height: 18px; margin-top: 8px; font-size: 12px; color: #e06a5a; }
    .ini-links { margin-top: 18px; font-size: 11px; color: #66727c; }
    .ini-links a { color: #7fa8ba; }
    .ini-fichas button { display: block; width: 100%; margin: 6px 0; padding: 9px; font-size: 13px; cursor: pointer;
      background: #1c252d; color: #e8e2d0; border: 1px solid #33424e; font-family: inherit; }
    .ini-fichas button:hover { border-color: #d8a94e; }
    .ini-fichas small { display: block; color: #8a96a0; }
  </style>
  <div class="ini-caixa">
    <h1>virtualJRPG</h1>
    <p class="ini-sub">a mesa espera o grupo</p>
    <div class="ini-corpo"></div>
    <div class="ini-erro"></div>
    <div class="ini-links"><a href="/demos/">demos offline</a></div>
  </div>`;
const corpoIni = raizInicio.querySelector('.ini-corpo') as HTMLElement;
const erroIni = raizInicio.querySelector('.ini-erro') as HTMLElement;

function telaFichas(sessao: Sessao, login: string): void {
  const livres = sessao.fichas.filter((f) => !f.dono || f.dono === login);
  corpoIni.innerHTML = `<p style="font-size:13px;color:#aab4c0">Quem é você na história?</p><div class="ini-fichas"></div>`;
  const lista = corpoIni.querySelector('.ini-fichas') as HTMLElement;
  for (const f of livres) {
    const b = document.createElement('button');
    b.innerHTML = `${f.nome}<small>${f.vinculos.join(' · ')}</small>`;
    b.onclick = () => {
      erroIni.textContent = '';
      void rede!.entrar({ login, ficha: f.id }).then(entrarNoMundo).catch((e) => {
        erroIni.textContent = (e as Error).message;
      });
    };
    lista.append(b);
  }
  const sem = document.createElement('button');
  sem.innerHTML = `Entrar sem ficha<small>só olhar, sem personagem</small>`;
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
    ui.aviso('sem sessão do servidor');
    return;
  }
  await criarMundo(s);
  if (rede!.papel === 'mestre') {
    mestreAberto = true;
    atualizarMestre();
  }
  if (s.batalha) aoBatalhaMsg(s.batalha, s.fila, []);
  ui.aviso(`${s.zona.nome} — WASD anda · E interage · G grafo · V estilo${rede!.papel === 'mestre' ? ' · M mestre' : ''}`);
}

function telaLogin(): void {
  corpoIni.innerHTML = `
    <input class="ini-login" maxlength="24" placeholder="seu nome (login)" autocomplete="off" />
    <div class="ini-gm">▸ sou o mestre</div>
    <input class="ini-chave" placeholder="chave do mestre" style="display:none" autocomplete="off" />
    <button class="ini-entrar">Sentar à mesa</button>`;
  const login = corpoIni.querySelector('.ini-login') as HTMLInputElement;
  const chave = corpoIni.querySelector('.ini-chave') as HTMLInputElement;
  const gm = corpoIni.querySelector('.ini-gm') as HTMLElement;
  const botao = corpoIni.querySelector('.ini-entrar') as HTMLButtonElement;
  login.value = localStorage.getItem(CHAVE_LOGIN) ?? '';
  gm.onclick = () => {
    const aberto = chave.style.display !== 'none';
    chave.style.display = aberto ? 'none' : 'block';
    gm.textContent = aberto ? '▸ sou o mestre' : '▾ sou o mestre';
    if (!aberto) chave.focus();
  };
  const entrar = () => {
    const nome = login.value.trim().toLowerCase();
    if (!nome) {
      erroIni.textContent = 'digite um login';
      return;
    }
    botao.disabled = true;
    erroIni.textContent = 'conectando…';
    localStorage.setItem(CHAVE_LOGIN, nome);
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
}

// ---------- arranque ----------
if (OFFLINE) {
  const zona = zonaPorId('vila')!;
  sessaoLocal = sessaoDe(zona);
  raizInicio.remove();
  void criarMundo(sessaoLocal).then(() => {
    ui.aviso(`${zona.nome} — modo local · WASD anda · E interage · G grafo · V estilo`);
  });
} else {
  telaLogin();
}

// gancho de depuração/e2e no console: posição do personagem, sessão e batalha correntes
(window as unknown as { __vj: Record<string, unknown> }).__vj = {
  pos: () => mundo?.posicao() ?? null,
  sessao: () => rede?.sessao() ?? sessaoLocal,
  estado: () => batalha?.estado ?? null,
  meus: () => meusIds(),
};
