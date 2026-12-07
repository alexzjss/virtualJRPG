// Áudio do jogo (skill `audio-jogo`): efeitos, ambiência e trilha, todos em arquivos de public/audio (créditos em CREDITOS.md).
// Um nome é resolvido assim: 1) arquivo(s) em /audio (tabelas EVENTOS, TRILHA e ARQUIVOS); 2) silêncio. Não há síntese.
// Um único AudioContext, criado no primeiro gesto do usuário. Antes do gesto tudo é no-op, sem erro no console
// (a faixa pedida a `tocarMusica` fica guardada e começa no primeiro gesto; `preCarregar` só baixa os bytes e decodifica depois).
// Barramentos: fx, ui, amb, musica → compressor suave → master. Volume geral e mudo em localStorage.

type Barra = 'fx' | 'ui' | 'amb' | 'musica';
export interface OpcoesSom { volume?: number; laco?: boolean }

const VOL: Record<Barra, number> = { musica: 0.35, amb: 0.3, fx: 0.8, ui: 0.5 };
const CHAVE_VOLUME = 'vj_volume';
const CHAVE_MUDO = 'vj_mudo';
const MAX_VOZES = 12;
const INTERVALO_MIN = 0.04; // s: o mesmo nome não dispara 2× nesse intervalo
const CROSSFADE = 1.2; // s
const DUCK = 0.35; // ambiência durante a batalha
/** variação aleatória de velocidade (e altura) por disparo: ±4% nos efeitos, ±1,5% na interface */
const VARIACAO: Record<Barra, number> = { fx: 0.04, ui: 0.015, amb: 0, musica: 0 };
/** um arquivo que ainda carrega toca se ficar pronto até este atraso; depois disso o disparo se perde */
const ATRASO_MAX = 0.5; // s

// ---------- arquivos em public/audio (ao adicionar um arquivo, registre aqui e em CREDITOS.md) ----------
const FX_MP3 = ['agua-2', 'agua', 'aparar', 'aparo-perfeito', 'arco', 'armadura-2', 'armadura', 'barreira', 'bolhas', 'brk', 'campainha',
  'carga-combate', 'carga-curta', 'carga', 'chime', 'choque', 'clique', 'corrente', 'corte-3', 'cut', 'derrota', 'disparo-2', 'disparo',
  'dominio', 'el-aura', 'el-fis', 'el-frio', 'el-hiruko', 'el-oculto', 'el-shukketsu', 'erro', 'estalo', 'faisca-curta', 'faiscas-2',
  'faiscas', 'fanfarra', 'fogo', 'golpe-agua', 'golpe-fogo', 'golpe-raio', 'golpe-sombra', 'gong', 'grito', 'hit-2', 'hit-3', 'hit',
  'impacto-forte-2', 'impacto', 'lamina-critico', 'lamina-golpe-2', 'lamina-golpe', 'lamina-movimento-2', 'lamina-movimento', 'latido',
  'luz', 'madeira', 'martelar-2', 'martelar-3', 'martelar', 'metal', 'moeda', 'movimento-2', 'movimento', 'passo-2', 'passo-3', 'passo',
  'passos-2', 'passos-3', 'passos', 'pedra', 'porta', 'pulso', 'qte-aviso', 'qte-bom-2', 'qte-bom', 'qte-corte', 'qte-estrela',
  'qte-falha', 'qte-perfeito', 'qte-secreto', 'qte-segurar', 'qte-taiko', 'qte-traco', 'queda-2', 'queda', 'rajada', 'rasgo', 'retirada',
  'seu-turno', 'sino', 'sombra', 'tensao', 'tick', 'trovao-2', 'trovao',
  'turno-extra', 'turno-inimigo', 'turno', 'ui-aprender', 'ui-foco-2', 'ui-foco', 'ui-ok', 'ui-voltar', 'vapor', 'whoosh'];
const AMB_MP3 = ['caldeira', 'caverna', 'chuva', 'floresta', 'fogueira', 'mar', 'multidao', 'noite', 'pantano', 'rio', 'tempestade', 'vento'];
/** gravação avulsa → caminho relativo a /audio/ (as cenas ainda chamam alguns destes nomes direto) */
const ARQUIVOS: Record<string, string> = {};
for (const n of FX_MP3) ARQUIVOS[`fx/${n}`] = `fx/${n}.mp3`;
for (const n of AMB_MP3) ARQUIVOS[`amb/${n}`] = `amb/${n}.mp3`;

/** nomes de evento da skill → gravações alternadas a cada disparo (sem repetir a anterior) */
const EVENTOS: Record<string, string[]> = {
  'fx/corte': ['fx/lamina-golpe', 'fx/lamina-golpe-2', 'fx/corte-3'],
  'fx/impacto': ['fx/impacto', 'fx/hit', 'fx/hit-2'],
  'fx/impacto-forte': ['fx/hit-3', 'fx/impacto-forte-2'],
  'fx/aparo': ['fx/aparar'],
  'fx/aparo-perfeito': ['fx/aparo-perfeito'],
  'fx/esquiva': ['fx/whoosh', 'fx/lamina-movimento', 'fx/lamina-movimento-2'],
  'fx/critico': ['fx/lamina-critico'],
  'fx/quebra': ['fx/brk'],
  'fx/queda': ['fx/queda', 'fx/queda-2'],
  'fx/cura': ['fx/luz'],
  'fx/buff': ['fx/carga-curta'],
  'fx/forma': ['fx/carga-combate'],
  'fx/dominio': ['fx/dominio'],
  'fx/choque': ['fx/choque'],
  'fx/passo': ['fx/passo', 'fx/passo-2', 'fx/passo-3'],
  // elementos (temas em docs/DESIGN.md)
  'fx/el-fis': ['fx/el-fis'],
  'fx/el-aura': ['fx/el-aura'],
  'fx/el-oculto': ['fx/el-oculto'],
  'fx/el-frio': ['fx/el-frio'],
  'fx/el-kagutsuchi': ['fx/golpe-fogo'],
  'fx/el-susanoo': ['fx/golpe-agua'],
  'fx/el-atlas': ['fx/pedra'],
  'fx/el-indra': ['fx/golpe-raio'],
  'fx/el-fuhaku': ['fx/rajada'],
  'fx/el-amaterasu': ['fx/luz'],
  'fx/el-tsukuyomi': ['fx/golpe-sombra'],
  'fx/el-shukketsu': ['fx/el-shukketsu'],
  'fx/el-hiruko': ['fx/el-hiruko'],
  // QTE: perfeito = sino claro, bom = madeira seca, falha = pancada surda
  'fx/qte-aviso': ['fx/qte-aviso'],
  'fx/qte-perfeito': ['fx/qte-perfeito'],
  'fx/qte-bom': ['fx/qte-bom', 'fx/qte-bom-2'],
  'fx/qte-falha': ['fx/qte-falha'],
  'fx/qte-estrela': ['fx/qte-estrela'],
  'fx/martelar': ['fx/martelar', 'fx/martelar-2', 'fx/martelar-3'],
  'fx/qte-corte': ['fx/qte-corte'], // entrada do QTE: corte diagonal de papel
  'fx/qte-segurar': ['fx/qte-segurar'], // carga que sobe (~0,9 s, um disparo no keydown; a UI não para o som)
  'fx/qte-traco': ['fx/qte-traco'], // pincelada
  'fx/qte-taiko': ['fx/qte-taiko'], // batida do QTE de ritmo (sempre a mesma pele, para marcar o tempo)
  'fx/qte-secreto': ['fx/qte-secreto'], // final secreto: taiko, gongo e sino de templo
  // interface: toques curtos de koto e madeira
  'fx/ui-foco': ['fx/ui-foco', 'fx/ui-foco-2'],
  'fx/ui-ok': ['fx/ui-ok'],
  'fx/ui-voltar': ['fx/ui-voltar'],
  'fx/ui-erro': ['fx/erro'],
  'fx/ui-aprender': ['fx/ui-aprender'],
  'fx/cutin': ['fx/rasgo'],
  'fx/titulo-forma': ['fx/gong'],
};

interface Faixa {
  arquivo: string;
  /** início e fim do laço em segundos (o arquivo traz a emenda já cruzada; a introdução toca só na primeira vez) */
  laco: [number, number];
  /** nivelamento do arquivo (RMS medido → -19 dBFS) já multiplicado pela intenção da cena */
  ganho: number;
  /** ambiência tocada junto, no barramento amb */
  amb?: string;
}
const TRILHA: Record<string, Faixa> = {
  // a vila à noite quase não tem música: koto solo, baixo, sobre os grilos
  'mundo/vila': { arquivo: 'mundo/vila.ogg', laco: [24.66, 77.3937], ganho: 0.9, amb: 'amb/noite' },
  'mundo/floresta': { arquivo: 'mundo/floresta.ogg', laco: [19.389, 159.8768], ganho: 1.8, amb: 'amb/floresta' },
  'mundo/masmorra': { arquivo: 'mundo/masmorra.ogg', laco: [3.715, 72.3045], ganho: 0.85, amb: 'amb/caverna' },
  'batalha/comum': { arquivo: 'batalha/comum.ogg', laco: [57.98, 137.98], ganho: 1 },
  'batalha/elite': { arquivo: 'batalha/elite.ogg', laco: [35.712, 128.3433], ganho: 1.29 },
  'batalha/chefe': { arquivo: 'batalha/chefe.ogg', laco: [18.135, 69.827], ganho: 0.56 },
  // "O silêncio volta."
  'vitoria': { arquivo: 'trilha/vitoria.ogg', laco: [17.856, 64.7388], ganho: 0.9 },
  'derrota': { arquivo: 'trilha/derrota.ogg', laco: [41.587, 154.3995], ganho: 1 },
  'menu': { arquivo: 'trilha/menu.ogg', laco: [75.697, 140.8986], ganho: 1.6 },
};

/** Nivelamento por arquivo de efeito: RMS da janela de 100 ms mais forte levada a -17 dBFS (limitado a 0,5–2,5). */
const GANHO: Record<string, number> = {
  'aparar': 2.42, 'aparo-perfeito': 0.95, 'brk': 0.57, 'carga-combate': 1.21, 'carga-curta': 2.5, 'choque': 1.16, 'corte-3': 0.94,
  'dominio': 0.94, 'el-aura': 0.94, 'el-fis': 0.94, 'el-frio': 0.94, 'el-hiruko': 0.93, 'el-oculto': 0.94, 'el-shukketsu': 0.94,
  'erro': 0.75, 'golpe-agua': 2.18, 'golpe-fogo': 2.5, 'golpe-raio': 2.5, 'golpe-sombra': 1.24, 'gong': 0.79, 'hit': 1.3, 'hit-2': 1.16,
  'hit-3': 2.06, 'impacto': 0.82, 'impacto-forte-2': 0.94, 'lamina-critico': 0.89, 'lamina-golpe': 1.34, 'lamina-golpe-2': 2.02,
  'lamina-movimento': 1.29, 'lamina-movimento-2': 1.19, 'luz': 1.51, 'martelar': 1.26, 'martelar-2': 1.26, 'martelar-3': 1.23,
  'passo': 1.1, 'passo-2': 0.99, 'passo-3': 1.19, 'pedra': 0.53, 'qte-aviso': 0.94, 'qte-bom': 0.94, 'qte-bom-2': 0.93,
  'qte-corte': 0.94, 'qte-estrela': 0.94, 'qte-falha': 0.95, 'qte-perfeito': 1, 'qte-secreto': 0.94,
  'qte-segurar': 0.94, 'qte-taiko': 0.94, 'qte-traco': 1.1, 'queda': 0.94, 'queda-2': 0.94, 'rajada': 0.89, 'rasgo': 1.43,
  'ui-aprender': 0.93, 'ui-foco': 0.94, 'ui-foco-2': 0.93, 'ui-ok': 0.94, 'ui-voltar': 0.93, 'whoosh': 0.64,
};
/** intenção por evento, sobre o nivelamento: o forte pesa mais, o passo e o foco de menu ficam atrás */
const NIVEL: Record<string, number> = {
  'fx/impacto-forte': 1.3, 'fx/critico': 1.25, 'fx/quebra': 1.2, 'fx/dominio': 1.25, 'fx/titulo-forma': 1.15, 'fx/forma': 1.1,
  'fx/passo': 0.55, 'fx/ui-foco': 0.7, 'fx/martelar': 0.8, 'fx/esquiva': 0.85, 'fx/qte-aviso': 0.9,
  'fx/qte-secreto': 1.2, 'fx/qte-taiko': 0.9,
};
const ganhoDe = (caminho: string): number => GANHO[caminho.replace(/^fx\//, '').replace(/\.mp3$/, '')] ?? 1;

// ---------- catálogo (página de demo, testes e pré-carga) ----------
export const NOMES_FX: string[] = Object.keys(EVENTOS);
export const NOMES_MUSICA: string[] = Object.keys(TRILHA);
export const NOMES_ARQUIVO: string[] = Object.keys(ARQUIVOS);
/** eventos que a batalha dispara: pré-carregue com `preCarregar([...SONS_BATALHA, 'batalha/comum'])` ao entrar na luta */
export const SONS_BATALHA: string[] = NOMES_FX.filter((n) => !n.startsWith('fx/ui-'));

/** caminhos (relativos a /audio/) que servem um nome; vazio = silêncio. Nome desconhecido: uma tentativa em /audio/<nome>.mp3. */
export function caminhosDe(nome: string): string[] {
  const ev = EVENTOS[nome];
  if (ev) return ev.map((n) => ARQUIVOS[n]).filter(Boolean);
  const faixa = TRILHA[nome];
  if (faixa) return faixa.amb ? [faixa.arquivo, ARQUIVOS[faixa.amb]] : [faixa.arquivo];
  if (ARQUIVOS[nome]) return [ARQUIVOS[nome]];
  return [`${nome}.mp3`];
}
/** de onde sai um nome: os arquivos alternados e o laço da trilha */
export function origemSom(nome: string): { arquivos: string[]; laco: [number, number] | null } {
  const faixa = TRILHA[nome];
  return { arquivos: faixa ? [faixa.arquivo] : caminhosDe(nome), laco: faixa?.laco ?? null };
}

// ---------- motor ao vivo ----------
let ctx: AudioContext | null = null;
let barras: Record<Barra, GainNode> | null = null;
let master: GainNode | null = null;
let volumeGeral = 0.8;
let estaMudo = false;
try {
  const v = Number(localStorage.getItem(CHAVE_VOLUME));
  if (localStorage.getItem(CHAVE_VOLUME) !== null && Number.isFinite(v)) volumeGeral = Math.min(1, Math.max(0, v));
  estaMudo = localStorage.getItem(CHAVE_MUDO) === '1';
} catch { /* sem localStorage (testes, modo privado) */ }

function ativo(): AudioContext | null {
  return ctx && ctx.state === 'running' ? ctx : null;
}
function aplicarVolume(): void {
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(estaMudo ? 0 : volumeGeral, ctx.currentTime, 0.03);
}
function destravar(): void {
  try {
    if (!ctx) {
      const Classe = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Classe) return;
      const c = new Classe({ latencyHint: 'interactive' });
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.005;
      comp.release.value = 0.2;
      const m = c.createGain();
      m.gain.value = estaMudo ? 0 : volumeGeral;
      comp.connect(m);
      m.connect(c.destination);
      const criar = (b: Barra) => {
        const g = c.createGain();
        g.gain.value = VOL[b];
        g.connect(comp);
        return g;
      };
      barras = { fx: criar('fx'), ui: criar('ui'), amb: criar('amb'), musica: criar('musica') };
      master = m;
      ctx = c;
      c.addEventListener('statechange', aoMudarEstado);
      // o que foi pedido antes do gesto (só baixado) é decodificado agora
      for (const caminho of aquecer) void carregar(caminho);
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    else aoMudarEstado();
  } catch { /* sem áudio, segue o jogo */ }
}
let efeitosAquecidos = false;
function aoMudarEstado(): void {
  if (!ativo()) return;
  if (!efeitosAquecidos) {
    efeitosAquecidos = true;
    // os efeitos da skill (pequenos) ficam prontos antes do primeiro golpe
    for (const nome of NOMES_FX) for (const caminho of caminhosDe(nome)) void carregar(caminho);
  }
  if (desejada !== (atual?.nome ?? null)) tocarMusica(desejada);
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(ev, destravar, { capture: true, passive: true });
}

// ---------- arquivos ----------
const baixados = new Map<string, Promise<ArrayBuffer | null>>();
const decodificando = new Map<string, Promise<AudioBuffer | null>>();
const prontos = new Map<string, AudioBuffer | null>(); // null = ausente ou ilegível (não tenta de novo)
/** pedidos de pré-carga anteriores ao gesto: decodificados assim que o AudioContext nascer */
const aquecer = new Set<string>();
function baixar(caminho: string): Promise<ArrayBuffer | null> {
  let p = baixados.get(caminho);
  if (!p) {
    p = (async () => {
      try {
        if (typeof fetch === 'undefined') return null;
        const r = await fetch(`/audio/${caminho}`);
        // o servidor de desenvolvimento devolve index.html para caminhos que não existem
        if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return null;
        return await r.arrayBuffer();
      } catch {
        return null;
      }
    })();
    baixados.set(caminho, p);
  }
  return p;
}
/** baixa e decodifica (uma vez por caminho). Sem AudioContext ainda: só baixa e devolve null, sem marcar como ausente. */
function carregar(caminho: string): Promise<AudioBuffer | null> {
  const c = ctx;
  if (!c) {
    aquecer.add(caminho);
    return baixar(caminho).then(() => null);
  }
  let p = decodificando.get(caminho);
  if (!p) {
    p = baixar(caminho)
      .then((bytes) => (bytes ? c.decodeAudioData(bytes.slice(0)) : null))
      .catch(() => null)
      .then((buf) => {
        prontos.set(caminho, buf);
        if (buf) baixados.delete(caminho); // os bytes já viraram AudioBuffer
        return buf;
      });
    decodificando.set(caminho, p);
  }
  return p;
}
/**
 * Baixa (e, depois do primeiro gesto, decodifica) os arquivos de efeitos e trilhas, para o primeiro disparo não atrasar.
 * Ex.: ao entrar na batalha, `preCarregar([...SONS_BATALHA, 'batalha/chefe'])`. Nunca rejeita.
 */
export async function preCarregar(nomes: string[]): Promise<void> {
  try {
    const caminhos = new Set<string>();
    for (const n of nomes) for (const c of caminhosDe(n)) caminhos.add(c);
    await Promise.all([...caminhos].map((c) => carregar(c)));
  } catch { /* sem rede: o som chega quando puder */ }
}
/** Confere cada nome: o arquivo carrega e decodifica? (página de demo; precisa do áudio desperto) */
export async function verificarArquivos(nomes: string[]): Promise<{ nome: string; caminho: string; ok: boolean; dur: number }[]> {
  const saida: { nome: string; caminho: string; ok: boolean; dur: number }[] = [];
  for (const nome of nomes) {
    for (const caminho of origemSom(nome).arquivos) {
      const buf = await carregar(caminho);
      saida.push({ nome, caminho, ok: !!buf, dur: buf?.duration ?? 0 });
    }
  }
  return saida;
}

// ---------- efeitos ----------
interface Voz { g: GainNode; fim: number; parar(): void }
const vozes: Voz[] = [];
const lacos = new Map<string, Voz>();
const ultimoDisparo = new Map<string, number>();
const ultimaVariante = new Map<string, string>();
const barraDe = (nome: string): Barra => (nome.startsWith('fx/ui-') ? 'ui' : nome.startsWith('amb/') ? 'amb' : 'fx');

function registrar(c: AudioContext, barra: Barra, voz: Voz): void {
  if (barra !== 'fx') return;
  const agora = c.currentTime;
  for (let i = vozes.length - 1; i >= 0; i--) if (vozes[i].fim <= agora) vozes.splice(i, 1);
  while (vozes.length >= MAX_VOZES) vozes.shift()?.parar(); // rouba a voz mais antiga
  vozes.push(voz);
}
function tocarBuffer(c: AudioContext, nome: string, buf: AudioBuffer, barra: Barra, volume: number, laco: boolean): void {
  if (laco && lacos.has(nome)) return;
  const g = c.createGain();
  g.gain.value = volume;
  g.connect((barras as Record<Barra, GainNode>)[barra]);
  const fonte = c.createBufferSource();
  fonte.buffer = buf;
  fonte.loop = laco;
  const v = laco ? 0 : VARIACAO[barra];
  if (v) fonte.playbackRate.value = 1 + (Math.random() * 2 - 1) * v;
  fonte.connect(g);
  const voz: Voz = {
    g, fim: laco ? Infinity : c.currentTime + buf.duration / fonte.playbackRate.value,
    parar() {
      g.gain.setTargetAtTime(0, c.currentTime, 0.015);
      try { fonte.stop(c.currentTime + 0.1); } catch { /* já parou */ }
    },
  };
  fonte.onended = () => g.disconnect();
  fonte.start();
  if (laco) lacos.set(nome, voz);
  else registrar(c, barra, voz);
}
/** escolhe a gravação do disparo: sorteia entre as prontas, sem repetir a anterior */
function escolher(nome: string, caminhos: string[]): string {
  if (caminhos.length === 1) return caminhos[0];
  const ultima = ultimaVariante.get(nome);
  const prontas = caminhos.filter((c) => prontos.get(c));
  let opcoes = (prontas.length ? prontas : caminhos).filter((c) => c !== ultima);
  if (!opcoes.length) opcoes = prontas.length ? prontas : caminhos;
  const escolhida = opcoes[Math.floor(Math.random() * opcoes.length)];
  ultimaVariante.set(nome, escolhida);
  return escolhida;
}

/** Efeito por nome ('fx/corte', 'fx/qte-perfeito', 'amb/chuva'...). Sem gesto do usuário ainda: não faz nada. */
export function tocarSom(nome: string, opts?: OpcoesSom): void {
  try {
    const c = ativo();
    if (!c) return;
    const agora = c.currentTime;
    const antes = ultimoDisparo.get(nome);
    if (antes !== undefined && agora - antes < INTERVALO_MIN) return;
    ultimoDisparo.set(nome, agora);
    const barra = barraDe(nome);
    const laco = opts?.laco ?? false;
    if (laco && lacos.has(nome)) return;
    const caminho = escolher(nome, caminhosDe(nome));
    const volume = Math.max(0, opts?.volume ?? 1) * ganhoDe(caminho) * (NIVEL[nome] ?? 1);
    const buf = prontos.get(caminho);
    if (buf) { tocarBuffer(c, nome, buf, barra, volume, laco); return; }
    if (buf === null) return; // arquivo ausente: silêncio
    void carregar(caminho).then((b) => {
      const c2 = ativo();
      if (b && c2 && (laco || c2.currentTime - agora < ATRASO_MAX)) tocarBuffer(c2, nome, b, barra, volume, laco);
    });
  } catch {
    /* sem som, segue o jogo */
  }
}
/** encerra um som em laço iniciado por `tocarSom(nome, { laco: true })` */
export function pararSom(nome: string): void {
  const voz = lacos.get(nome);
  if (!voz) return;
  lacos.delete(nome);
  voz.parar();
}

// ---------- música ----------
interface Tocando { nome: string; vivo: boolean; g: GainNode; gAmb: GainNode | null; encerrar: (() => void)[] }
let desejada: string | null = null;
let atual: Tocando | null = null;

function lacoDeArquivo(c: AudioContext, t: Tocando, saida: GainNode, caminho: string, laco?: [number, number], ganho = 1): void {
  void carregar(caminho).then((buf) => {
    if (!t.vivo || !buf) return;
    const fonte = c.createBufferSource();
    fonte.buffer = buf;
    fonte.loop = true;
    if (laco && laco[1] <= buf.duration + 0.01) {
      fonte.loopStart = laco[0];
      fonte.loopEnd = Math.min(laco[1], buf.duration);
    } else {
      // ambiência sem ponto marcado: o laço fecha onde o som acaba (corta o silêncio do fim da gravação)
      const dados = buf.getChannelData(0);
      let fim = dados.length - 1;
      while (fim > buf.sampleRate && Math.abs(dados[fim]) < 0.004) fim--;
      fonte.loopEnd = Math.min(buf.duration, fim / buf.sampleRate + 0.05);
    }
    const nivel = c.createGain();
    nivel.gain.value = ganho;
    fonte.connect(nivel);
    nivel.connect(saida);
    fonte.start();
    t.encerrar.push(() => { try { fonte.stop(); } catch { /* já parou */ } nivel.disconnect(); });
  });
}
/** Trilha ou ambiência em laço com crossfade de 1,2 s; null silencia. Pedir a faixa que já toca não reinicia. */
export function tocarMusica(nome: string | null): void {
  try {
    desejada = nome;
    const c = ativo();
    if (!c || !barras) return; // começa no primeiro gesto
    if ((atual?.nome ?? null) === nome) return;
    const agora = c.currentTime;
    if (atual) {
      const velha = atual;
      velha.vivo = false;
      for (const g of [velha.g, velha.gAmb]) {
        if (!g) continue;
        g.gain.cancelScheduledValues(agora);
        g.gain.setValueAtTime(g.gain.value, agora);
        g.gain.linearRampToValueAtTime(0, agora + CROSSFADE);
      }
      setTimeout(() => {
        for (const f of velha.encerrar) f();
        velha.g.disconnect();
        velha.gAmb?.disconnect();
      }, CROSSFADE * 1000 + 100);
      atual = null;
    }
    // batalha abaixa a ambiência
    barras.amb.gain.setTargetAtTime(VOL.amb * (nome?.startsWith('batalha/') ? DUCK : 1), agora, 0.4);
    if (!nome) return;
    const g = c.createGain();
    g.gain.setValueAtTime(0, agora);
    g.gain.linearRampToValueAtTime(1, agora + CROSSFADE);
    g.connect(nome.startsWith('amb/') ? barras.amb : barras.musica);
    const t: Tocando = { nome, vivo: true, g, gAmb: null, encerrar: [] };
    atual = t;
    const faixa = TRILHA[nome];
    if (!faixa) { lacoDeArquivo(c, t, g, caminhosDe(nome)[0]); return; }
    lacoDeArquivo(c, t, g, faixa.arquivo, faixa.laco, faixa.ganho);
    if (faixa.amb) {
      const gAmb = c.createGain();
      gAmb.gain.setValueAtTime(0, agora);
      gAmb.gain.linearRampToValueAtTime(1, agora + CROSSFADE);
      gAmb.connect(barras.amb);
      t.gAmb = gAmb;
      lacoDeArquivo(c, t, gAmb, ARQUIVOS[faixa.amb]);
    }
  } catch {
    /* sem música, segue o jogo */
  }
}
/** faixa pedida por último (mesmo que o áudio ainda espere o primeiro gesto) */
export function musicaAtual(): string | null {
  return desejada;
}

// ---------- volume ----------
/** volume geral 0..1, guardado em localStorage */
export function definirVolume(v: number): void {
  volumeGeral = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
  try { localStorage.setItem(CHAVE_VOLUME, String(volumeGeral)); } catch { /* sem localStorage */ }
  aplicarVolume();
}
export function volume(): number {
  return volumeGeral;
}
/** sem argumento consulta; com argumento liga/desliga o mudo (guardado em localStorage) */
export function mudo(ligar?: boolean): boolean {
  if (ligar !== undefined) {
    estaMudo = ligar;
    try { localStorage.setItem(CHAVE_MUDO, ligar ? '1' : '0'); } catch { /* sem localStorage */ }
    aplicarVolume();
  }
  return estaMudo;
}
/** estado do motor, para a página de demo: 'sem-gesto' até o primeiro toque ou tecla */
export function estadoAudio(): 'sem-gesto' | 'ativo' | 'suspenso' {
  return !ctx ? 'sem-gesto' : ctx.state === 'running' ? 'ativo' : 'suspenso';
}
