// Demo da UI: cada peça exercitada com dados de exemplo sobre um fundo 2D que imita uma cena de batalha.
// `?ver=arco|tecnicas|votos|qte|sequencia|apice|martelar|defesa|resultado|derrota|mestre|mundo|dialogo|numeros|dado`
// abre a peça direto (usado nas capturas).
// Não usa WebGL nem servidor: só `criarUI` e um canvas 2D com "câmera" balançando (o leque segue a âncora).
import type { Combatente, Elemento, EstadoBatalha, Ficha, NoGrafo, OpcaoComando } from '../shared/tipos';
import type { MsgCliente, Sessao } from '../shared/protocolo';
import { fichasExemplo } from '../shared/exemplos';
import { grafo } from '../grafo';
import { criarUI, registrarTecnicas } from '../cliente/ui';
import type { PassoQTE, TeclaQTE } from '../cliente/nucleo/contratos';

const canvas = document.getElementById('cena') as HTMLCanvasElement;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const ui = criarUI(document.getElementById('ui') as HTMLElement);
const controles = document.getElementById('controles') as HTMLElement;

// ---------- técnicas de exemplo (12, em 5 elementos) ----------
function tec(id: string, nome: string, elemento: Elemento, grau: NoGrafo['grau'], extra: Partial<NoGrafo>): NoGrafo {
  return {
    id, nome, setor: elemento === 'fis' || elemento === 'frio' ? 'marcial' : elemento, ramo: 'Demo', tipo: 'ataque', grau, xp: grau * 15,
    rel: 'raiz', requer: [], elemento, desc: '', ...extra,
  };
}
const TECNICAS: NoGrafo[] = [
  tec('demo-faisca', 'Faísca', 'indra', 1, { poder: 8, attr: 'INT', alvo: 'inimigo', ct: 70, custo: { aura: 3 }, desc: 'Um estalo elétrico que salta da mão para o inimigo.', efeitos: [{ t: 'cond', cond: 'paralisia', turnos: 1, chance: 15 }], anim: { familia: 'raio', kanji: '雷' } }),
  tec('demo-lamina', 'Lâmina de Indra', 'indra', 2, { numero: 2, anim: { familia: 'corte', kanji: '刃' }, poder: 16, attr: 'INT', alvo: 'inimigo', custo: { aura: 6 }, desc: 'Eletricidade estável na forma de um fio que corta antes do trovão.', efeitos: [{ t: 'quebra', v: 8 }, { t: 'perfurar', pct: 20 }] }),
  tec('demo-manto', 'Manto da Tempestade', 'indra', 2, { tipo: 'forma', alvo: 'self', custo: { aura: 4 }, desc: 'O corpo envolto em Indra, energizado e difícil de acertar.', forma: { turnos: 3, estagio: 1, mods: { agi: 10, acerto: 5 }, dreno: { rec: 'san', v: 2 }, fim: [{ t: 'cond', cond: 'exausto', turnos: 1, em: 'self' }] } }),
  tec('demo-trovao', 'Trovão que Parte o Céu', 'indra', 3, { numero: 3, choque: true, poder: 24, attr: 'INT', alvo: 'inimigo', custo: { aura: 10 }, desc: 'A mesma lâmina, agora solta: o raio atravessa o campo e quem estiver no caminho.', efeitos: [{ t: 'quebra', v: 10 }], anim: { familia: 'raio', cutin: true, kanji: '轟' } }),
  tec('demo-julgamento', 'Julgamento do Céu', 'indra', 5, { poder: 46, alvo: 'inimigos', limite: true, desc: 'O céu inteiro desce num único golpe. Depois, silêncio.', efeitos: [{ t: 'certeiro' }, { t: 'cond', cond: 'atordoado', turnos: 1, chance: 50 }] }),
  tec('demo-corte', 'Corte de Vento', 'fuhaku', 1, { numero: 1, poder: 10, golpes: 2, attr: 'DES', alvo: 'inimigo', custo: { aura: 4 }, desc: 'Dois cortes que chegam antes do som.', efeitos: [{ t: 'empurrar', v: 15 }] }),
  tec('demo-vendaval', 'Vendaval Cortante', 'fuhaku', 3, { poder: 20, golpes: 4, alvo: 'inimigos', custo: { aura: 10 }, desc: 'O ar vira lâmina e ninguém à frente fica de pé.', efeitos: [{ t: 'cond', cond: 'sangramento', turnos: 3, chance: 40 }] }),
  tec('demo-wakaze-trovejante', 'Wakaze Trovejante', 'fuhaku', 3, { rel: 'infusao', infusao: 'indra', requerLiberacao: 'indra', poder: 22, golpes: 2, attr: 'DES', alvo: 'inimigo', custo: { aura: 9 }, desc: 'O mesmo corte de vento, agora com o trovão preso na lâmina.', efeitos: [{ t: 'cond', cond: 'paralisia', turnos: 1, chance: 30 }] }),
  tec('demo-ten', 'Ten', 'aura', 1, { tipo: 'suporte', alvo: 'self', custo: { aura: 3 }, desc: 'A aura fecha os poros e envolve o corpo como uma segunda pele.', efeitos: [{ t: 'escudo', v: 12 }, { t: 'cond', cond: 'defUp', turnos: 3, em: 'self' }] }),
  tec('demo-canhao', 'Canhão de Aura', 'aura', 3, { choque: true, poder: 24, attr: 'INT', alvo: 'inimigo', carga: 1, custo: { aura: 9 }, desc: 'Toda a aura num só ponto, e então o disparo.', efeitos: [{ t: 'quebra', v: 12 }] }),
  tec('demo-ko', 'Ko', 'aura', 4, { poder: 34, attr: 'FOR', alvo: 'inimigo', custo: { aura: 14, hpPct: 5 }, desc: 'Cem por cento da aura no punho. O resto do corpo fica nu.', efeitos: [{ t: 'furia', mult: 1.5 }, { t: 'cond', cond: 'exposto', turnos: 1, em: 'self' }] }),
  tec('demo-pacto', 'Pacto de Sangue', 'oculto', 2, { tipo: 'mental', poder: 14, attr: 'SAB', alvo: 'inimigo', custo: { san: 3 }, desc: 'Um nome sussurrado ao contrário. Algo responde.', efeitos: [{ t: 'cond', cond: 'maldicao', turnos: 3 }, { t: 'drenar', rec: 'san', pct: 30 }] }),
  tec('demo-selo', 'Selo de Cinzas', 'kagutsuchi', 2, { poder: 6, alvo: 'inimigo', custo: { aura: 5 }, desc: 'Marca o alvo com brasa viva. A conta chega depois.', efeitos: [{ t: 'selo', turnos: 2, poder: 22 }, { t: 'cond', cond: 'queimadura', turnos: 2, chance: 60 }] }),
  tec('demo-cura', 'Sopro Restaurador', 'fuhaku', 2, { tipo: 'cura', alvo: 'aliados', custo: { aura: 7 }, desc: 'Um vento morno que fecha feridas e leva embora o cheiro de sangue.', efeitos: [{ t: 'ganhar', rec: 'hp', v: 18, em: 'aliados' }, { t: 'purificar', em: 'aliados' }] }),
  tec('demo-voto-folego', 'Voto do Último Fôlego', 'fis', 2, { tipo: 'voto', alvo: 'self', ct: 30, desc: 'Jura não recuar. A guarda fica no chão, junto com o medo.', voto: { mods: { atk: 8, crit: 10 }, restricao: { t: 'semDefender' } }, anim: { familia: 'selo', kanji: '誓' } }),
  tec('demo-voto-alvo', 'Voto do Nome Marcado', 'oculto', 3, { tipo: 'voto', alvo: 'self', ct: 30, custo: { san: 2 }, desc: 'Diz um nome em voz baixa. Até ele cair, não existe outro.', voto: { mods: { acerto: 15, atk: 5 }, restricao: { t: 'alvoJurado' } }, anim: { familia: 'selo', kanji: '誓' } }),
];
registrarTecnicas(TECNICAS);

// ---------- estado de exemplo ----------
let fichas: Ficha[] = fichasExemplo(grafo);
const ATTRS = { FOR: 50, CON: 50, DES: 50, AGI: 50, INT: 50, SAB: 50, CAR: 50, SOR: 50 };

function heroi(f: Ficha, i: number): Combatente {
  return {
    id: f.id, nome: f.nome, lado: 'herois', controle: 'jogador', dono: f.nome.toLowerCase(), attrs: f.attrs,
    hp: f.hp, hpMax: f.hp, aura: f.aura, auraMax: f.aura, san: f.san, sanMax: f.san, limite: [35, 100, 60][i % 3],
    quebrado: 0, escudo: 0, fraquezas: [], resistencias: [], nos: TECNICAS.map((t) => t.id), arma: f.arma, conds: [], selos: [],
    espera: i * 10, vivo: true, visual: f.visual,
  };
}
function inimigo(id: string, nome: string, patente: Combatente['patente'], hp: number, quebra: number, cor: string, fraquezas: Elemento[]): Combatente {
  return {
    id, nome, lado: 'inimigos', controle: 'ia', patente, attrs: ATTRS, hp, hpMax: hp, aura: 20, auraMax: 20, san: 10, sanMax: 10, limite: 0,
    quebra, quebraMax: quebra, quebrado: 0, escudo: 0, fraquezas, resistencias: ['fis'], nos: [], arma: { nome: 'garras', cat: 'corte', poder: 6 },
    conds: [], selos: [], espera: 30, vivo: true, visual: { nome, cor, forma: patente === 'chefe' ? 'colosso' : 'besta' },
  };
}
function novoEstado(): EstadoBatalha {
  const herois = fichas.map(heroi);
  herois[0].conds.push({ cond: 'atkUp', turnos: 2 });
  herois[0].forma = { no: 'demo-manto', turnos: 3 };
  if (herois[1]) herois[1].votos = ['demo-voto-folego'];
  if (herois[2]) herois[2].conds.push({ cond: 'doenca', turnos: 9, n: 6 }, { cond: 'veneno', turnos: 2 });
  const inimigos = [
    inimigo('oni', 'Shuten-dōji', 'chefe', 260, 60, '#c2412a', ['susanoo', 'indra']),
    inimigo('lacaio', 'Hitodama', 'lacaio', 70, 8, '#7a6cc8', ['amaterasu']),
  ];
  inimigos[0].selos.push({ poder: 20, turnos: 2, elemento: 'kagutsuchi', origem: 'shinkai' });
  return { id: `demo-${Date.now()}`, rodada: 1, combatentes: [...herois, ...inimigos], daVez: herois[0].id, cenario: 'floresta' };
}
let estado: EstadoBatalha | null = novoEstado();
let fila: string[] = [];
function refazerFila(): void {
  if (!estado) return;
  const vivos = estado.combatentes.filter((c) => c.vivo && c.quebrado === 0).map((c) => c.id);
  const i = Math.max(0, vivos.indexOf(estado.daVez ?? ''));
  fila = Array.from({ length: 9 }, (_, k) => vivos[(i + k) % vivos.length]);
}
refazerFila();
let modo: 'batalha' | 'mundo' = 'batalha';
const eu = (): string | undefined => fichas[0]?.id;

function mostrarHud(): void {
  if (modo === 'batalha' && estado) {
    ui.mundo(null);
    ui.batalha({ estado, fila, meuId: eu() });
  } else {
    ui.batalha(null);
    ui.mundo({ zona: 'Vila de Kurogane', grupo: fichas, dica: dicaMundo });
  }
  if (painelMestre) abrirMestre();
}
let dicaMundo: string | undefined = 'E  Falar';
const c = (id: string): Combatente | undefined => estado?.combatentes.find((x) => x.id === id);
const sorteio = <T,>(l: T[]): T => l[Math.floor(Math.random() * l.length)];

// ---------- cena de fundo ----------
interface Boneco { id: string; x: number; y: number; alt: number; cor: string }
let bonecos: Boneco[] = [];
let camX = 0;
let camY = 0;
function arrumarCena(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const chao = innerHeight * 0.66;
  const herois = estado?.combatentes.filter((x) => x.lado === 'herois') ?? [];
  const inimigos = estado?.combatentes.filter((x) => x.lado === 'inimigos') ?? [];
  bonecos = [
    ...herois.map((h, i) => ({ id: h.id, x: innerWidth * (0.36 - i * 0.09), y: chao + i * 26 - 10, alt: 150, cor: h.visual.cor })),
    ...inimigos.map((h, i) => ({ id: h.id, x: innerWidth * (0.66 + i * 0.13), y: chao + i * 30 - 20, alt: h.patente === 'chefe' ? 250 : 120, cor: h.visual.cor })),
  ];
}
function posTela(id: string, fracAltura = 0.75): { x: number; y: number } {
  const b = bonecos.find((x) => x.id === id) ?? bonecos[0];
  return b ? { x: b.x + camX, y: b.y - b.alt * fracAltura + camY } : { x: innerWidth / 2, y: innerHeight / 2 };
}
function desenharCena(t: number): void {
  requestAnimationFrame(desenharCena);
  camX = Math.sin(t / 2300) * 26;
  camY = Math.cos(t / 3100) * 8;
  const l = innerWidth;
  const a = innerHeight;
  const ceu = ctx.createLinearGradient(0, 0, 0, a);
  ceu.addColorStop(0, '#0b0d12');
  ceu.addColorStop(0.45, '#27345e');
  ceu.addColorStop(0.68, '#6b5a78');
  ceu.addColorStop(0.69, '#1a2030');
  ceu.addColorStop(1, '#0b0d12');
  ctx.fillStyle = ceu;
  ctx.fillRect(0, 0, l, a);
  ctx.fillStyle = '#e9e2d0';
  ctx.beginPath();
  ctx.arc(l * 0.56 + camX * 0.2, a * 0.3, 70, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 2; k++) {
    ctx.fillStyle = k ? '#141a2a' : '#222b48';
    ctx.beginPath();
    ctx.moveTo(-40, a * 0.69);
    for (let x = -40; x <= l + 40; x += 40) {
      ctx.lineTo(x, a * (0.56 + k * 0.05) - Math.abs(Math.sin(x / (170 + k * 90) + k * 2)) * (90 - k * 30) + camX * (0.3 + k * 0.2) * 0.2);
    }
    ctx.lineTo(l + 40, a * 0.69);
    ctx.fill();
  }
  for (const b of [...bonecos].sort((p, q) => p.y - q.y)) {
    const vivo = c(b.id)?.vivo !== false;
    const x = b.x + camX;
    const y = b.y + camY;
    const larg = b.alt * 0.32;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath();
    ctx.ellipse(x, y, larg, larg * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = vivo ? 1 : 0.3;
    ctx.fillStyle = '#12161c';
    ctx.strokeStyle = b.cor;
    ctx.lineWidth = 3;
    const balanco = Math.sin(t / 420 + b.x) * 3;
    ctx.beginPath();
    ctx.moveTo(x - larg * 0.7, y);
    ctx.lineTo(x - larg * 0.5, y - b.alt * 0.72 + balanco);
    ctx.lineTo(x + larg * 0.5, y - b.alt * 0.72 + balanco);
    ctx.lineTo(x + larg * 0.7, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y - b.alt * 0.86 + balanco, b.alt * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
addEventListener('resize', arrumarCena);
arrumarCena();
requestAnimationFrame(desenharCena);

// ---------- ações da demo ----------
function opcoes(ator: Combatente): OpcaoComando[] {
  const inimigos = estado?.combatentes.filter((x) => x.lado === 'inimigos' && x.vivo).map((x) => x.id) ?? [];
  const aliados = estado?.combatentes.filter((x) => x.lado === 'herois' && x.vivo).map((x) => x.id) ?? [];
  const base: OpcaoComando[] = [
    { tipo: 'atacar', nome: 'Atacar', usavel: true, alvo: 'inimigo', alvosValidos: inimigos },
    { tipo: 'defender', nome: 'Defender', usavel: true, alvo: 'self', alvosValidos: [ator.id] },
    { tipo: 'passar', nome: 'Passar', usavel: true, alvo: 'self', alvosValidos: [ator.id] },
    { tipo: 'fugir', nome: 'Fugir', usavel: false, motivo: 'Não há como fugir de um chefe', alvo: 'self', alvosValidos: [] },
  ];
  const tecnicas = TECNICAS.map((no): OpcaoComando => {
    let motivo: string | undefined;
    if (no.limite && ator.limite < 100) motivo = 'Limite ainda não está cheio';
    else if ((no.custo?.aura ?? 0) > ator.aura) motivo = `Aura insuficiente (${ator.aura}/${no.custo?.aura})`;
    else if ((no.custo?.san ?? 0) > ator.san) motivo = 'Sanidade insuficiente';
    else if (ator.forma?.no === no.id) motivo = 'Esta forma já está ativa';
    const alvo = no.alvo ?? 'inimigo';
    return { tipo: 'tecnica', no: no.id, nome: no.nome, usavel: !motivo, motivo, custo: no.custo, alvo, alvosValidos: alvo.startsWith('inimigo') ? inimigos : aliados };
  });
  return [...base, ...tecnicas];
}

function passarVez(): void {
  if (!estado) return;
  for (const x of estado.combatentes) if (x.quebrado > 0 && x.id === fila[1]) x.quebrado = 0;
  const vivos = estado.combatentes.filter((x) => x.vivo).map((x) => x.id);
  const i = vivos.indexOf(estado.daVez ?? '');
  estado.daVez = vivos[(i + 1) % vivos.length];
  if (i + 1 >= vivos.length) estado.rodada++;
  refazerFila();
  mostrarHud();
}

function ferir(alvoId: string, dano: number, tipo: 'dano' | 'critico' | 'fraqueza'): void {
  const alvo = c(alvoId);
  if (!alvo || !estado) return;
  alvo.hp = Math.max(0, alvo.hp - dano);
  const p = posTela(alvoId, 0.6);
  ui.numero({ x: p.x, y: p.y, texto: `${dano}`, tipo });
  if (alvo.lado === 'herois') alvo.limite = Math.min(100, alvo.limite + 18);
  if (alvo.quebraMax && alvo.quebrado === 0) {
    alvo.quebra = Math.max(0, (alvo.quebra ?? 0) - (tipo === 'dano' ? alvo.quebraMax / 6 : alvo.quebraMax / 2.5));
    if (alvo.quebra === 0) {
      alvo.quebrado = 1;
      alvo.quebra = alvo.quebraMax;
      ui.numero({ x: p.x, y: p.y - 60, texto: 'QUEBRA', tipo: 'quebra' });
    }
  }
  if (alvo.hp === 0) {
    alvo.vivo = false;
    alvo.conds = [];
  }
  refazerFila();
  mostrarHud();
}

async function abrirLeque(): Promise<void> {
  if (!estado) estado = novoEstado();
  modo = 'batalha';
  let ator = c(estado.daVez ?? '');
  if (!ator || ator.lado !== 'herois' || !ator.vivo) {
    ator = estado.combatentes.find((x) => x.lado === 'herois' && x.vivo);
    if (!ator) return ui.aviso('O grupo inteiro caiu: use "Reiniciar".');
    estado.daVez = ator.id;
    refazerFila();
  }
  mostrarHud();
  const idAtor = ator.id;
  const op = await ui.leque({ ator: idAtor, opcoes: opcoes(ator), estado, ancoraTela: () => posTela(idAtor) });
  if (!op) return ui.aviso('Arco cancelado (resolveu null)');
  const no = TECNICAS.find((t) => t.id === op.no);
  if (op.tipo === 'defender' || op.tipo === 'passar') {
    if (op.tipo === 'defender') ator.conds.push({ cond: 'defUp', turnos: 1 });
    ui.aviso(`${ator.nome}: ${op.nome}`);
    return passarVez();
  }
  if (no) {
    ator.aura = Math.max(0, ator.aura - (no.custo?.aura ?? 0));
    ator.san = Math.max(0, ator.san - (no.custo?.san ?? 0));
    if (no.limite) ator.limite = 0;
    ui.faixa(no.nome, no.elemento);
  }
  if (no?.tipo === 'voto') {
    ator.votos = [...(ator.votos ?? []), no.id].slice(-2);
    return passarVez();
  }
  if (no?.tipo === 'forma') {
    ator.forma = { no: no.id, turnos: no.forma?.turnos ?? 3 };
    return passarVez();
  }
  if (no && (no.tipo === 'cura' || no.tipo === 'suporte')) {
    for (const h of estado.combatentes.filter((x) => x.lado === 'herois' && x.vivo && (no.alvo === 'aliados' || x.id === idAtor))) {
      if (no.tipo === 'cura') {
        h.hp = Math.min(h.hpMax, h.hp + 18);
        const p = posTela(h.id, 0.6);
        ui.numero({ x: p.x, y: p.y, texto: '+18', tipo: 'cura' });
      } else h.escudo = 12;
    }
    return passarVez();
  }
  const alvo = estado.combatentes.find((x) => x.lado === 'inimigos' && x.vivo);
  if (!alvo) return;
  const chance = 72;
  const d100 = 1 + Math.floor(Math.random() * 100);
  const res = d100 >= 96 ? 'desastre' : d100 <= 9 ? 'critico' : d100 <= chance ? 'acerto' : 'falha';
  await ui.dado({ d100, chance, res, quem: ator.nome });
  if (res === 'falha' || res === 'desastre') {
    const p = posTela(alvo.id, 0.6);
    ui.numero({ x: p.x, y: p.y, texto: '', tipo: 'errou' });
  } else {
    const fraco = !!no && alvo.fraquezas.includes(no.elemento);
    const dano = Math.round((no?.poder ?? 9) * (res === 'critico' ? 1.5 : 1) * (fraco ? 1.5 : 1) * (1 + Math.random() * 0.3));
    ferir(alvo.id, dano, res === 'critico' ? 'critico' : fraco ? 'fraqueza' : 'dano');
  }
  if (estado.combatentes.every((x) => x.lado !== 'inimigos' || !x.vivo)) {
    ui.batalha(null);
    await ui.resultado({ vitoria: true, xp: 120 });
    estado = novoEstado();
    arrumarCena();
    refazerFila();
    return mostrarHud();
  }
  passarVez();
}

// ---------- QTE estilo Storm ----------
const TECLAS: TeclaQTE[] = ['w', 'a', 's', 'd', 'j', 'k', 'l'];
function sequencia(n: number, primeiroMs: number, passoMs: number, teclas: TeclaQTE[] = TECLAS): PassoQTE[] {
  const passos: PassoQTE[] = [];
  for (let i = 0; i < n; i++) {
    let t = sorteio(teclas);
    // nunca a mesma tecla 3 vezes seguidas
    while (i >= 2 && passos[i - 1].tecla === t && passos[i - 2].tecla === t) t = sorteio(teclas);
    passos.push({ tecla: t, emMs: primeiroMs + i * passoMs });
  }
  return passos;
}
async function qteDemo(modo: 'ataque' | 'defesa' | 'apice', passos: PassoQTE[], alvo?: string): Promise<void> {
  const ancora = alvo ? () => posTela(alvo, 0.55) : undefined;
  const janela = modo === 'defesa' ? { perfeitoMs: 80, bomMs: 170 } : {};
  const r = await ui.qte({ modo, passos, ancora, ...janela });
  const estrelas = (r.reduce((s, q) => s + (q === 'perfeito' ? 1 : q === 'bom' ? 0.5 : 0), 0) / r.length) * 5;
  ui.aviso(`qte resolveu: ${r.join(' · ')}${modo === 'apice' ? ` — ${estrelas.toFixed(1)} estrelas${estrelas >= 5 ? ' (final secreto)' : ''}` : ''}`);
}
async function martelarDemo(): Promise<void> {
  ui.fala('Shuten-dōji', 'Empurre. Eu também já acreditei que bastava.');
  const f = await ui.martelar({ tecla: 'l', duracaoMs: 2600, rival: 0.6, rotulo: 'MARTELE!' });
  ui.aviso(`martelar resolveu: força ${f.toFixed(2)} (${f > 0.6 ? 'venceu' : 'perdeu'} contra 0,60)`);
}

async function dialogoDemo(): Promise<void> {
  await ui.dialogo('Vocês demoraram. A névoa já desceu até o santuário, e o que anda dentro dela não tem mais nome.', 'Anciã Hotaru');
  await ui.dialogo('Levem isto. Não cura nada, mas lembra ao corpo de que ele ainda é de vocês.', 'Anciã Hotaru');
  await ui.dialogo('(Você recebeu: Amuleto de Cinzas.)');
  ui.aviso('Diálogo terminou (3 falas)');
}

// painel do mestre: aplica as mensagens localmente para a demo reagir
let painelMestre = false;
function abrirMestre(): void {
  const sessao: Sessao = {
    zona: { id: 'vila', nome: 'Vila de Kurogane', tema: 'vila', grade: [], entrada: { x: 0, z: 0 }, objetos: [], inimigos: [] },
    fichas,
    jogadores: [
      { login: 'mestre', papel: 'mestre', online: true },
      ...fichas.map((f, i) => ({ login: f.nome.toLowerCase(), papel: 'jogador' as const, ficha: f.id, online: i !== 2 })),
    ],
    posicoes: [], inimigos: [], batalha: modo === 'batalha' ? estado : null, fila,
  };
  ui.mestre({
    sessao,
    inimigos: [
      { id: 'hitodama', nome: 'Hitodama' }, { id: 'kappa-do-brejo', nome: 'Kappa do Brejo' }, { id: 'oni-menor', nome: 'Oni Menor' },
      { id: 'nure-onna', nome: 'Nure-onna' }, { id: 'tengu-caido', nome: 'Tengu Caído' }, { id: 'onryo', nome: 'Onryō' },
      { id: 'gashadokuro', nome: 'Gashadokuro' }, { id: 'shuten-doji', nome: 'Shuten-dōji' },
    ],
    enviar: aoMestre,
  });
}
function aoMestre(m: MsgCliente): void {
  ui.aviso(`enviar → ${JSON.stringify(m)}`);
  if (m.t === 'mestre.xp') fichas = fichas.map((f) => (f.id === m.ficha ? { ...f, xp: f.xp + m.v } : f));
  if (m.t === 'mestre.despertar') {
    fichas = fichas.map((f) => (f.id === m.ficha && !f.despertares.includes(m.vinculo as never) ? { ...f, despertares: [...f.despertares, m.vinculo as never] } : f));
  }
  if (m.t === 'mestre.liberar') {
    fichas = fichas.map((f) => {
      if (f.id !== m.ficha) return f;
      const atuais = (f.liberados ?? []).filter((v) => v !== m.elemento);
      return { ...f, liberados: m.liberar ? [...atuais, m.elemento as never] : atuais };
    });
  }
  if (m.t === 'mestre.assumir') {
    const x = c(m.combatente);
    if (x) x.controle = m.assumir ? 'mestre' : 'ia';
  }
  if (m.t === 'mestre.encerrar') modo = 'mundo';
  if (m.t === 'mestre.batalha') {
    estado = novoEstado();
    modo = 'batalha';
    arrumarCena();
    refazerFila();
  }
  mostrarHud();
}

// clique na cena: número no ponto (prova que a UI não bloqueia o canvas)
const TIPOS_NUM = ['dano', 'critico', 'fraqueza', 'cura', 'errou', 'aparado', 'esquivou', 'quebra', 'timing'] as const;
let iNum = 0;
canvas.addEventListener('pointerdown', (e) => {
  const tipo = TIPOS_NUM[iNum++ % TIPOS_NUM.length];
  const txt = tipo === 'cura' ? '+24' : tipo === 'timing' ? sorteio(['PERFEITO', 'BOM']) : tipo === 'dano' || tipo === 'critico' || tipo === 'fraqueza' ? `${10 + Math.floor(Math.random() * 60)}` : '';
  ui.numero({ x: e.clientX, y: e.clientY, texto: txt, tipo });
});

// ---------- botões ----------
function grupo(titulo: string, itens: [string, () => void][]): void {
  const h = document.createElement('h2');
  h.textContent = titulo;
  const d = document.createElement('div');
  for (const [rotulo, f] of itens) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = rotulo;
    b.onclick = () => {
      b.blur(); // devolve o teclado à UI
      f();
    };
    d.append(b);
  }
  controles.append(h, d);
}
controles.innerHTML = '<h1>Demo da UI</h1><p>Clique na cena para soltar números. <a href="./mandala.html">Mandala →</a></p>';
grupo('Menu em arco', [
  ['Abrir arco', () => void abrirLeque()],
  ['Fechar (fecharLeque)', () => ui.fecharLeque()],
]);
grupo('QTE', [
  ['1 botão', () => void qteDemo('ataque', sequencia(1, 900, 0, ['j']), 'oni')],
  ['Sequência curta', () => void qteDemo('ataque', sequencia(3, 900, 470), 'oni')],
  ['Ápice (estrelas)', () => void qteDemo('apice', sequencia(6, 1100, 480))],
  ['Martelar', () => void martelarDemo()],
  ['Defesa', () => void qteDemo('defesa', sequencia(2, 1000, 700, ['j', 'k']), eu())],
  ['Cancelar (cancelarQTE)', () => ui.cancelarQTE()],
  ['Fala', () => ui.fala('Shuten-dōji', sorteio(['Bebam comigo. Ninguém mais bebe.', 'Eu tinha um nome. Você o conhece?', 'A montanha lembra. Eu não.']))],
]);
grupo('HUD de batalha', [
  ['Golpe no grupo', () => {
    const h = sorteio(estado?.combatentes.filter((x) => x.lado === 'herois' && x.vivo) ?? []);
    if (!h) return;
    h.conds = [...h.conds.filter((k) => k.cond !== 'queimadura'), { cond: 'queimadura', turnos: 3 }];
    ferir(h.id, 12 + Math.floor(Math.random() * 20), 'dano');
  }],
  ['Golpe no inimigo', () => {
    const i = estado?.combatentes.find((x) => x.lado === 'inimigos' && x.vivo);
    if (i) ferir(i.id, 20 + Math.floor(Math.random() * 25), Math.random() < 0.3 ? 'critico' : 'dano');
  }],
  ['Fraqueza (quebra)', () => {
    const i = estado?.combatentes.find((x) => x.lado === 'inimigos' && x.vivo);
    if (i) ferir(i.id, 30, 'fraqueza');
  }],
  ['Curar tudo', () => {
    for (const x of estado?.combatentes ?? []) {
      if (x.lado !== 'herois') continue;
      x.vivo = true;
      x.hp = x.hpMax;
      x.aura = x.auraMax;
      x.san = x.sanMax;
      x.conds = [];
    }
    refazerFila();
    mostrarHud();
  }],
  ['Passar a vez', passarVez],
  ['Embaralhar fila', () => {
    fila = [...fila].sort(() => Math.random() - 0.5);
    if (estado) estado.daVez = fila[0];
    mostrarHud();
  }],
  ['Limite cheio', () => {
    for (const x of estado?.combatentes ?? []) if (x.lado === 'herois') x.limite = x.limite >= 100 ? 20 : 100;
    mostrarHud();
  }],
  ['Domínio', () => {
    if (!estado) return;
    estado.dominio = estado.dominio ? undefined : { no: 'demo-julgamento', dono: eu() ?? '', turnos: 3 };
    mostrarHud();
  }],
  ['Reiniciar', () => {
    estado = novoEstado();
    modo = 'batalha';
    arrumarCena();
    refazerFila();
    mostrarHud();
  }],
]);
grupo('Dado e efeitos', [
  ['Dado', () => {
    const d100 = 1 + Math.floor(Math.random() * 100);
    void ui.dado({ d100, chance: 72, res: d100 >= 96 ? 'desastre' : d100 <= 9 ? 'critico' : d100 <= 72 ? 'acerto' : 'falha', quem: 'Shinkai' }).then(() => ui.aviso(`dado resolveu: ${d100}`));
  }],
  ['Dado crítico', () => void ui.dado({ d100: 4, chance: 72, res: 'critico', quem: 'Mikhail' })],
  ['Dado desastre', () => void ui.dado({ d100: 100, chance: 72, res: 'desastre', quem: 'Thomas' })],
  ['Números', () => {
    TIPOS_NUM.forEach((tipo, i) => setTimeout(() => ui.numero({ x: innerWidth * (0.2 + i * 0.07), y: innerHeight * 0.45, texto: tipo === 'cura' ? '+30' : tipo === 'timing' ? 'PERFEITO' : ['dano', 'critico', 'fraqueza'].includes(tipo) ? `${23 + i * 9}` : '', tipo }), i * 130));
  }],
  ['Faixa', () => {
    const t = sorteio(TECNICAS);
    ui.faixa(t.nome, t.elemento);
  }],
  ['Aviso', () => ui.aviso(sorteio(['Thomas entrou na sessão', 'Portão do santuário aberto', 'Estilo: procedural']))],
]);
grupo('Telas', [
  ['Diálogo', () => void dialogoDemo()],
  ['Vitória', () => void ui.resultado({ vitoria: true, xp: 120 }).then(() => ui.aviso('resultado resolveu'))],
  ['Derrota', () => void ui.resultado({ vitoria: false, xp: 0 })],
  ['Mundo ↔ batalha', () => {
    modo = modo === 'batalha' ? 'mundo' : 'batalha';
    ui.fecharLeque();
    mostrarHud();
  }],
  ['Dica de interação', () => {
    dicaMundo = dicaMundo === 'E  Falar' ? 'E  Abrir baú' : dicaMundo ? undefined : 'E  Falar';
    mostrarHud();
  }],
  ['Painel do mestre', () => {
    painelMestre = !painelMestre;
    if (painelMestre) abrirMestre();
    else ui.mestre(null);
  }],
]);

mostrarHud();

// ---------- abertura direta por URL (capturas) ----------
const ver = new URLSearchParams(location.search).get('ver') ?? 'arco';
const tecla = (code: string): void => {
  dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
};
/** aperta a tecla no instante exato (contado de agora), por requestAnimationFrame: aba sem foco atrasa o setTimeout */
const noInstante = (ms: number, code: string): void => {
  const alvo = performance.now() + ms;
  const passo = (): void => {
    if (performance.now() < alvo - 8) requestAnimationFrame(passo);
    else tecla(code);
  };
  requestAnimationFrame(passo);
};
const PARADO: PassoQTE[] = [{ tecla: 'j', emMs: 60_000 }];
// espera a página assentar (primeiros quadros são lentos) para os QTE de exemplo não vencerem antes de aparecer
const abrirVer = (): void => {
switch (ver) {
  case 'tecnicas':
    void abrirLeque();
    setTimeout(() => {
      tecla('KeyK');
      for (let i = 0; i < 3; i++) tecla('KeyS');
    }, 300);
    break;
  case 'votos':
    void abrirLeque();
    setTimeout(() => tecla('KeyI'), 300);
    break;
  case 'qte': void ui.qte({ modo: 'ataque', passos: [{ tecla: 'j', emMs: 1500 }, ...PARADO], ancora: () => posTela('oni', 0.55) }); break;
  case 'sequencia': void ui.qte({ modo: 'ataque', passos: [{ tecla: 'd', emMs: 400 }, { tecla: 'j', emMs: 1900 }, { tecla: 'k', emMs: 60_000 }], ancora: () => posTela('oni', 0.55) }); noInstante(400, 'KeyD'); break;
  case 'defesa': void ui.qte({ modo: 'defesa', passos: [{ tecla: 'j', emMs: 1500 }, { tecla: 'k', emMs: 60_000 }], ancora: () => posTela(eu() ?? '', 0.55), perfeitoMs: 80, bomMs: 170 }); break;
  case 'apice': {
    void ui.qte({ modo: 'apice', passos: [{ tecla: 'w', emMs: 300 }, { tecla: 'j', emMs: 600 }, { tecla: 'a', emMs: 900 }, { tecla: 'k', emMs: 2400 }, { tecla: 'd', emMs: 60_000 }, { tecla: 'l', emMs: 60_500 }, { tecla: 'j', emMs: 61_000 }] });
    noInstante(300, 'KeyW');
    noInstante(600, 'KeyJ');
    noInstante(1010, 'KeyA');
    break;
  }
  case 'martelar': {
    void ui.martelar({ tecla: 'l', duracaoMs: 60_000, rival: 0.55 });
    ui.fala('Shuten-dōji', 'Empurre. Eu também já acreditei que bastava.');
    setInterval(() => tecla('KeyL'), 95);
    break;
  }
  case 'resultado': ui.batalha(null); void ui.resultado({ vitoria: true, xp: 120 }); break;
  case 'derrota': ui.batalha(null); void ui.resultado({ vitoria: false, xp: 0 }); break;
  case 'mestre': painelMestre = true; fichas[1] = { ...fichas[1], liberados: ['indra', 'kagutsuchi'] }; abrirMestre(); break;
  case 'mundo': modo = 'mundo'; mostrarHud(); break;
  case 'dialogo': modo = 'mundo'; mostrarHud(); void dialogoDemo(); break;
  case 'numeros':
    TIPOS_NUM.forEach((tipo, i) => ui.numero({ x: innerWidth * (0.22 + i * 0.07), y: innerHeight * (0.4 + (i % 2) * 0.12), texto: tipo === 'cura' ? '+30' : tipo === 'timing' ? 'PERFEITO' : ['dano', 'critico', 'fraqueza'].includes(tipo) ? `${23 + i * 9}` : '', tipo }));
    break;
  case 'dado': void ui.dado({ d100: 7, chance: 72, res: 'critico', quem: 'Shinkai' }); break;
  case 'nada': break;
  default: void abrirLeque();
}
};
let quadrosEspera = 20;
const esperar = (): void => {
  if (--quadrosEspera > 0) requestAnimationFrame(esperar);
  else abrirVer();
};
requestAnimationFrame(esperar);
// `&limpo=1` esconde os botões da demo (capturas)
if (new URLSearchParams(location.search).has('limpo')) controles.classList.add('oculto');
// gancho de depuração no console
(window as unknown as { __ui: typeof ui }).__ui = ui;
