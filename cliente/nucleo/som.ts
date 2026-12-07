// Áudio do jogo (skill `audio-jogo`): efeitos, ambiência e trilha com WebAudio.
// Um nome é resolvido assim: 1) arquivo em /audio (tabelas ARQUIVOS e APELIDOS); 2) receita sintetizada; 3) silêncio.
// Um único AudioContext, criado no primeiro gesto do usuário. Antes do gesto tudo é no-op, sem erro no console
// (a faixa pedida a `tocarMusica` fica guardada e começa no primeiro gesto).
// Barramentos: fx, ui, amb, musica → compressor suave → master. Volume geral e mudo em localStorage.

type Ctx = BaseAudioContext;
/** contexto + nó de saída: toda receita escreve aqui, ao vivo ou num OfflineAudioContext */
interface Kit { c: Ctx; s: AudioNode }
type Barra = 'fx' | 'ui' | 'amb' | 'musica';
export interface OpcoesSom { volume?: number; laco?: boolean; /** ignora o arquivo e usa a receita (página de demo) */ sintese?: boolean }

const VOL: Record<Barra, number> = { musica: 0.35, amb: 0.3, fx: 0.8, ui: 0.5 };
const CHAVE_VOLUME = 'vj_volume';
const CHAVE_MUDO = 'vj_mudo';
const MAX_VOZES = 12;
const INTERVALO_MIN = 0.04; // s: a mesma amostra não dispara 2× nesse intervalo
const CROSSFADE = 1.2; // s
const DUCK = 0.35; // ambiência durante a batalha

// ---------- arquivos em public/audio (ao adicionar um arquivo, registre aqui e em CREDITOS.md) ----------
const FX_MP3 = ['agua-2', 'agua', 'aparar', 'arco', 'armadura-2', 'armadura', 'barreira', 'bolhas', 'brk', 'campainha', 'carga-combate',
  'carga-curta', 'carga', 'chime', 'choque', 'clique', 'corrente', 'cut', 'derrota', 'disparo-2', 'disparo', 'erro', 'estalo',
  'faisca-curta', 'faiscas-2', 'faiscas', 'fanfarra', 'fogo', 'golpe-agua', 'golpe-fogo', 'golpe-raio', 'golpe-sombra', 'gong', 'grito',
  'hit-2', 'hit-3', 'hit', 'impacto', 'lamina-critico', 'lamina-golpe-2', 'lamina-golpe', 'lamina-movimento-2', 'lamina-movimento',
  'latido', 'luz', 'madeira', 'metal', 'moeda', 'movimento-2', 'movimento', 'passos-2', 'passos-3', 'passos', 'pedra', 'porta', 'pulso',
  'rajada', 'rasgo', 'retirada', 'seu-turno', 'sino', 'sombra', 'tensao', 'tick', 'trovao-2', 'trovao', 'turno-extra', 'turno-inimigo',
  'turno', 'vapor', 'whoosh'];
const AMB_MP3 = ['caldeira', 'caverna', 'chuva', 'floresta', 'fogueira', 'mar', 'multidao', 'noite', 'pantano', 'rio', 'tempestade', 'vento'];
/** nome → caminho relativo a /audio/ */
const ARQUIVOS: Record<string, string> = {
  // trilha CC0 (ver CREDITOS.md). Apague a linha para voltar à faixa sintetizada.
  'batalha/chefe': 'batalha/chefe.ogg',
};
for (const n of FX_MP3) ARQUIVOS[`fx/${n}`] = `fx/${n}.mp3`;
for (const n of AMB_MP3) ARQUIVOS[`amb/${n}`] = `amb/${n}.mp3`;
/** nomes de evento da skill servidos por gravações que já existiam; os demais nomes da skill são sintetizados */
const APELIDOS: Record<string, string> = {
  'fx/corte': 'fx/lamina-golpe',
  'fx/impacto-forte': 'fx/hit-3',
  'fx/aparo': 'fx/aparar',
  'fx/esquiva': 'fx/whoosh',
  'fx/critico': 'fx/lamina-critico',
  'fx/quebra': 'fx/brk',
  'fx/cura': 'fx/luz',
  'fx/buff': 'fx/carga-curta',
  'fx/forma': 'fx/carga-combate',
  'fx/cutin': 'fx/rasgo',
  'fx/titulo-forma': 'fx/gong',
  'fx/ui-erro': 'fx/erro',
  'fx/el-kagutsuchi': 'fx/golpe-fogo',
  'fx/el-susanoo': 'fx/golpe-agua',
  'fx/el-atlas': 'fx/pedra',
  'fx/el-indra': 'fx/golpe-raio',
  'fx/el-fuhaku': 'fx/rajada',
  'fx/el-amaterasu': 'fx/luz',
  'fx/el-tsukuyomi': 'fx/golpe-sombra',
};

// ---------- utilidades de síntese ----------
const ruidos = new WeakMap<Ctx, { branco: AudioBuffer; marrom: AudioBuffer }>();
function ruido(k: Kit, cor: 'branco' | 'marrom' = 'branco'): AudioBufferSourceNode {
  let par = ruidos.get(k.c);
  if (!par) {
    const n = Math.floor(k.c.sampleRate * 2);
    const branco = k.c.createBuffer(1, n, k.c.sampleRate);
    const marrom = k.c.createBuffer(1, n, k.c.sampleRate);
    const b = branco.getChannelData(0);
    const m = marrom.getChannelData(0);
    let acum = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 2 - 1;
      b[i] = x;
      acum = (acum + 0.02 * x) / 1.02;
      m[i] = acum * 3.5;
    }
    par = { branco, marrom };
    ruidos.set(k.c, par);
  }
  const fonte = k.c.createBufferSource();
  fonte.buffer = par[cor];
  fonte.loop = true;
  fonte.loopStart = 0;
  fonte.loopEnd = 2;
  return fonte;
}
/** ataque linear até `pico` e queda exponencial em `d` segundos */
function env(p: AudioParam, t: number, a: number, pico: number, d: number): void {
  p.setValueAtTime(0.0001, t);
  p.linearRampToValueAtTime(Math.max(pico, 0.0002), t + a);
  p.exponentialRampToValueAtTime(0.0001, t + a + d);
}
/** ataque, sustentação e soltura (notas longas) */
function sust(p: AudioParam, t: number, a: number, pico: number, dur: number, r: number): void {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(pico, t + a);
  p.setValueAtTime(pico, Math.max(t + a, t + dur - r));
  p.linearRampToValueAtTime(0, t + dur);
}
interface Tom { tipo?: OscillatorType; f: number; f2?: number; gl?: number; a?: number; d: number; g: number; lp?: number; lp2?: number; cents?: number }
/** oscilador com envelope percussivo; f→f2 desliza em `gl` s; passa-baixa opcional lp→lp2 */
function tom(k: Kit, t: number, o: Tom): void {
  const osc = k.c.createOscillator();
  osc.type = o.tipo ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gl ?? o.d));
  if (o.cents) osc.detune.value = o.cents;
  const a = o.a ?? 0.003;
  const v = k.c.createGain();
  env(v.gain, t, a, o.g, o.d);
  let no: AudioNode = osc;
  if (o.lp) {
    const f = k.c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(o.lp, t);
    if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + o.d);
    no.connect(f);
    no = f;
  }
  no.connect(v);
  v.connect(k.s);
  osc.start(t);
  osc.stop(t + a + o.d + 0.02);
  osc.onended = () => v.disconnect();
}
interface Sopro { cor?: 'branco' | 'marrom'; tipo: BiquadFilterType; f: number; f2?: number; gl?: number; q?: number; a?: number; d: number; g: number }
/** ruído filtrado com envelope; a frequência do filtro varre f→f2 em `gl` s */
function sopro(k: Kit, t: number, o: Sopro): void {
  const fonte = ruido(k, o.cor);
  const f = k.c.createBiquadFilter();
  f.type = o.tipo;
  f.Q.value = o.q ?? 0.7;
  f.frequency.setValueAtTime(o.f, t);
  if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gl ?? o.d));
  const a = o.a ?? 0.002;
  const v = k.c.createGain();
  env(v.gain, t, a, o.g, o.d);
  fonte.connect(f);
  f.connect(v);
  v.connect(k.s);
  fonte.start(t, Math.random() * 1.5);
  fonte.stop(t + a + o.d + 0.02);
  fonte.onended = () => v.disconnect();
}

// ---------- instrumentos ----------
/** sino: duas parciais (f e 1,5 f) e um brilho curto */
function sino(k: Kit, t: number, f: number, g: number, d = 0.6): void {
  tom(k, t, { f, d, g });
  tom(k, t, { f: f * 1.5, d: d * 0.8, g: g * 0.55 });
  tom(k, t, { f: f * 2.76, d: d * 0.25, g: g * 0.2 });
}
/** estalo seco (ruído agudo muito curto) */
function estalo(k: Kit, t: number, g: number): void {
  sopro(k, t, { tipo: 'highpass', f: 3500, d: 0.018, g });
}
/** koto/madeira: dente de serra com passa-baixa que fecha rápido */
function koto(k: Kit, t: number, f: number, g: number, d = 0.7): void {
  tom(k, t, { tipo: 'sawtooth', f: f * 1.012, f2: f, gl: 0.04, d, g, lp: Math.min(f * 9, 9000), lp2: Math.max(f * 1.2, 300) });
  tom(k, t, { tipo: 'triangle', f: f * 2, d: d * 0.35, g: g * 0.3 });
}
/** shakuhachi: seno com vibrato tardio e sopro */
function shaku(k: Kit, t: number, f: number, dur: number, g: number): void {
  const { c } = k;
  const o = c.createOscillator();
  o.frequency.setValueAtTime(f * 0.965, t);
  o.frequency.linearRampToValueAtTime(f, t + 0.14);
  const o2 = c.createOscillator();
  o2.type = 'triangle';
  o2.frequency.value = f * 2;
  const g2 = c.createGain();
  g2.gain.value = 0.12;
  const lfo = c.createOscillator();
  lfo.frequency.value = 5.2;
  const prof = c.createGain();
  prof.gain.setValueAtTime(0, t + 0.25);
  prof.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(dur, 0.9));
  lfo.connect(prof);
  prof.connect(o.frequency);
  const ar = ruido(k);
  const fa = c.createBiquadFilter();
  fa.type = 'bandpass';
  fa.frequency.value = f * 2;
  fa.Q.value = 1.4;
  const ga = c.createGain();
  ga.gain.value = 0.22;
  const v = c.createGain();
  sust(v.gain, t, 0.11, g, dur, Math.min(0.35, dur * 0.4));
  o.connect(v);
  o2.connect(g2);
  g2.connect(v);
  ar.connect(fa);
  fa.connect(ga);
  ga.connect(v);
  v.connect(k.s);
  for (const n of [o, o2, lfo]) { n.start(t); n.stop(t + dur + 0.05); }
  ar.start(t, Math.random());
  ar.stop(t + dur + 0.05);
  o.onended = () => v.disconnect();
}
/** taiko: seno com queda de afinação + pele (ruído grave) */
function taiko(k: Kit, t: number, g: number, f = 60): void {
  tom(k, t, { f: f * 2.3, f2: f, gl: 0.07, d: 0.42, g });
  sopro(k, t, { tipo: 'lowpass', f: 900, f2: 200, d: 0.07, g: g * 0.55 });
}
/** batida no aro do taiko */
function aro(k: Kit, t: number, g: number): void {
  sopro(k, t, { tipo: 'bandpass', f: 1900, q: 3, d: 0.04, g });
  tom(k, t, { tipo: 'square', f: 820, d: 0.025, g: g * 0.25 });
}
/** clave: madeira aguda e seca */
function clave(k: Kit, t: number, f: number, g: number): void {
  tom(k, t, { f, d: 0.06, g, a: 0.001 });
  tom(k, t, { tipo: 'triangle', f: f * 0.5, d: 0.045, g: g * 0.5, a: 0.001 });
  estalo(k, t, g * 0.25);
}
/** coro: duas serras por três formantes (vogal fechada) */
function coro(k: Kit, t: number, f: number, dur: number, g: number): void {
  const { c } = k;
  const v = c.createGain();
  sust(v.gain, t, Math.min(0.5, dur * 0.3), g, dur, Math.min(0.6, dur * 0.35));
  const mix = c.createGain();
  const fontes: OscillatorNode[] = [];
  for (const cents of [-7, 6]) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = cents;
    o.connect(mix);
    fontes.push(o);
  }
  const formantes: [number, number, number][] = [[420, 5, 1], [800, 6, 0.5], [2500, 8, 0.18]];
  for (const [ff, q, gg] of formantes) {
    const b = c.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = ff;
    b.Q.value = q;
    const gf = c.createGain();
    gf.gain.value = gg;
    mix.connect(b);
    b.connect(gf);
    gf.connect(v);
  }
  v.connect(k.s);
  for (const o of fontes) { o.start(t); o.stop(t + dur + 0.05); }
  fontes[0].onended = () => v.disconnect();
}
/** drone grave: duas serras desafinadas + sub, passa-baixa que respira. Devolve a função de parada. */
function drone(k: Kit, t: number, f: number, g: number, corte = 240): () => void {
  const { c } = k;
  const v = c.createGain();
  v.gain.setValueAtTime(0, t);
  v.gain.linearRampToValueAtTime(g, t + 2);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = corte;
  lp.Q.value = 0.8;
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.07;
  const prof = c.createGain();
  prof.gain.value = corte * 0.35;
  lfo.connect(prof);
  prof.connect(lp.frequency);
  const fontes: OscillatorNode[] = [lfo];
  for (const cents of [-8, 7]) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = cents;
    o.connect(lp);
    fontes.push(o);
  }
  const sub = c.createOscillator();
  sub.frequency.value = f / 2;
  const gs = c.createGain();
  gs.gain.value = 0.6;
  sub.connect(gs);
  gs.connect(v);
  fontes.push(sub);
  lp.connect(v);
  v.connect(k.s);
  for (const o of fontes) o.start(t);
  return () => {
    for (const o of fontes) { try { o.stop(); } catch { /* já parado */ } }
    v.disconnect();
  };
}

// ---------- receitas de efeitos: (kit, instante) → duração em segundos ----------
type Receita = (k: Kit, t: number) => number;
const al = (a: number, b: number) => a + Math.random() * (b - a);

const corte: Receita = (k, t) => {
  sopro(k, t, { tipo: 'bandpass', f: 6000, f2: 1500, gl: 0.09, q: 1.3, d: 0.11, g: 0.9 });
  tom(k, t, { tipo: 'square', f: 2400, d: 0.012, g: 0.25, a: 0.001 });
  tom(k, t + 0.02, { f: 3150, d: 0.2, g: 0.06 });
  return 0.28;
};
const impacto: Receita = (k, t) => {
  tom(k, t, { f: 110, f2: 45, d: 0.12, g: 1 });
  sopro(k, t, { tipo: 'lowpass', f: 2200, f2: 500, d: 0.05, g: 0.5 });
  return 0.2;
};
const impactoForte: Receita = (k, t) => {
  tom(k, t, { f: 150, f2: 38, d: 0.3, g: 1 });
  tom(k, t, { f: 55, d: 0.45, g: 0.5 });
  sopro(k, t, { cor: 'marrom', tipo: 'lowpass', f: 1200, f2: 250, d: 0.2, g: 0.8 });
  sopro(k, t, { tipo: 'highpass', f: 2200, d: 0.03, g: 0.3 });
  return 0.55;
};
const aparo: Receita = (k, t) => {
  for (const [f, g] of [[1180, 0.4], [1870, 0.3], [2930, 0.22], [4110, 0.12]]) tom(k, t, { tipo: 'triangle', f, d: 0.2, g, a: 0.001 });
  sopro(k, t, { tipo: 'highpass', f: 5000, d: 0.025, g: 0.5 });
  return 0.28;
};
const whoosh: Receita = (k, t) => {
  sopro(k, t, { tipo: 'bandpass', f: 500, f2: 2600, gl: 0.16, q: 2, a: 0.06, d: 0.14, g: 0.9 });
  return 0.25;
};
const R: Record<string, Receita> = {
  'fx/corte': corte,
  'fx/impacto': impacto,
  'fx/impacto-forte': impactoForte,
  'fx/aparo': aparo,
  'fx/aparo-perfeito': (k, t) => {
    aparo(k, t);
    sino(k, t, 1760, 0.35, 0.7);
    estalo(k, t, 0.5);
    return 0.8;
  },
  'fx/esquiva': whoosh,
  'fx/critico': (k, t) => {
    corte(k, t);
    impactoForte(k, t + 0.035);
    sino(k, t + 0.035, 2093, 0.18, 0.45);
    return 0.62;
  },
  'fx/quebra': (k, t) => {
    tom(k, t, { f: 120, f2: 50, d: 0.18, g: 0.8 });
    sopro(k, t, { tipo: 'highpass', f: 3000, d: 0.28, g: 0.5 });
    for (let i = 0; i < 9; i++) tom(k, t + al(0, 0.22), { f: al(1800, 5200), d: al(0.04, 0.14), g: al(0.08, 0.2), a: 0.001 });
    return 0.45;
  },
  'fx/queda': (k, t) => {
    tom(k, t, { f: 90, f2: 35, d: 0.35, g: 0.9 });
    sopro(k, t, { cor: 'marrom', tipo: 'lowpass', f: 400, d: 0.3, g: 0.9 });
    tom(k, t + 0.19, { f: 70, f2: 32, d: 0.25, g: 0.45 });
    sopro(k, t + 0.19, { cor: 'marrom', tipo: 'lowpass', f: 300, d: 0.2, g: 0.4 });
    return 0.6;
  },
  'fx/cura': (k, t) => {
    [659.3, 880, 987.8, 1318.5].forEach((f, i) => sino(k, t + i * 0.09, f, 0.22, 0.55));
    sopro(k, t, { tipo: 'highpass', f: 6000, a: 0.2, d: 0.5, g: 0.06 });
    return 0.95;
  },
  'fx/buff': (k, t) => {
    tom(k, t, { tipo: 'sawtooth', f: 220, f2: 440, gl: 0.3, a: 0.08, d: 0.3, g: 0.35, lp: 600, lp2: 2400 });
    sino(k, t + 0.28, 659.3, 0.3, 0.4);
    return 0.75;
  },
  'fx/forma': (k, t) => {
    // respiração que enche e uma batida de taiko
    sopro(k, t, { tipo: 'bandpass', f: 300, f2: 1400, gl: 0.5, q: 1.5, a: 0.45, d: 0.25, g: 0.6 });
    tom(k, t, { tipo: 'sawtooth', f: 82.4, a: 0.4, d: 0.4, g: 0.3, lp: 200, lp2: 700 });
    taiko(k, t + 0.5, 0.9);
    return 1;
  },
  'fx/dominio': (k, t) => {
    tom(k, t, { f: 55, a: 0.3, d: 2, g: 0.7 });
    for (const cents of [-9, 8]) tom(k, t, { tipo: 'sawtooth', f: 82.4, cents, a: 0.8, d: 1.4, g: 0.22, lp: 160, lp2: 500 });
    sopro(k, t, { cor: 'marrom', tipo: 'lowpass', f: 200, f2: 1200, gl: 0.8, a: 0.8, d: 0.9, g: 0.5 });
    sino(k, t + 0.8, 220, 0.4, 1.5);
    taiko(k, t + 0.8, 0.8, 48);
    return 2.5;
  },
  'fx/choque': (k, t) => {
    aparo(k, t);
    impactoForte(k, t);
    sopro(k, t, { tipo: 'highpass', f: 1500, d: 0.16, g: 0.45 });
    return 0.55;
  },
  'fx/passo': (k, t) => {
    sopro(k, t, { cor: 'marrom', tipo: 'lowpass', f: 700, d: 0.05, g: 0.6 });
    tom(k, t, { f: 120, f2: 70, d: 0.04, g: 0.3 });
    return 0.1;
  },
  // elementos (temas em docs/DESIGN.md)
  'fx/el-fis': (k, t) => {
    sopro(k, t, { tipo: 'bandpass', f: 700, f2: 2200, gl: 0.07, q: 2, a: 0.03, d: 0.06, g: 0.5 });
    impacto(k, t + 0.07);
    return 0.3;
  },
  'fx/el-aura': (k, t) => {
    for (const f of [220, 330, 440]) tom(k, t, { f, a: 0.18, d: 0.5, g: 0.25 });
    sopro(k, t, { tipo: 'bandpass', f: 1200, f2: 3600, gl: 0.3, q: 4, a: 0.2, d: 0.3, g: 0.3 });
    return 0.75;
  },
  'fx/el-oculto': (k, t) => {
    // trítono grave e um sopro: algo que não devia estar ali
    tom(k, t, { f: 196, d: 1.1, g: 0.4 });
    tom(k, t, { f: 277.2, d: 0.9, g: 0.3 });
    tom(k, t, { f: 98, f2: 92, d: 1.1, g: 0.35 });
    sopro(k, t, { tipo: 'bandpass', f: 500, f2: 260, gl: 0.8, q: 3, a: 0.25, d: 0.7, g: 0.4 });
    return 1.2;
  },
  'fx/el-frio': (k, t) => {
    for (let i = 0; i < 5; i++) tom(k, t + i * 0.035 + al(0, 0.02), { f: al(2800, 4600), d: al(0.12, 0.3), g: 0.14, a: 0.001 });
    sopro(k, t, { tipo: 'highpass', f: 7000, a: 0.02, d: 0.35, g: 0.25 });
    return 0.5;
  },
  'fx/el-kagutsuchi': (k, t) => {
    sopro(k, t, { cor: 'marrom', tipo: 'bandpass', f: 350, f2: 1300, gl: 0.2, q: 0.8, a: 0.06, d: 0.5, g: 1 });
    sopro(k, t, { tipo: 'lowpass', f: 2500, f2: 400, a: 0.03, d: 0.35, g: 0.25 });
    for (let i = 0; i < 7; i++) estalo(k, t + al(0.03, 0.45), al(0.1, 0.3));
    return 0.65;
  },
  'fx/el-susanoo': (k, t) => {
    sopro(k, t, { tipo: 'lowpass', f: 300, f2: 2400, gl: 0.25, a: 0.25, d: 0.6, g: 0.5 });
    sopro(k, t + 0.2, { tipo: 'bandpass', f: 1800, f2: 600, q: 1, a: 0.05, d: 0.5, g: 0.3 });
    for (let i = 0; i < 4; i++) tom(k, t + 0.25 + al(0, 0.3), { f: al(700, 1000), f2: al(1200, 1700), d: 0.05, g: 0.1 });
    return 0.95;
  },
  'fx/el-atlas': (k, t) => {
    tom(k, t, { f: 52, f2: 36, d: 0.55, g: 0.9 });
    sopro(k, t, { cor: 'marrom', tipo: 'lowpass', f: 260, a: 0.02, d: 0.6, g: 1 });
    for (let i = 0; i < 4; i++) sopro(k, t + al(0.02, 0.3), { tipo: 'bandpass', f: al(600, 1300), q: 4, d: 0.03, g: 0.3 });
    return 0.7;
  },
  'fx/el-indra': (k, t) => {
    tom(k, t, { tipo: 'sawtooth', f: 1900, f2: 180, gl: 0.07, d: 0.09, g: 0.35 });
    sopro(k, t, { tipo: 'highpass', f: 3000, d: 0.28, g: 0.4 });
    for (let i = 0; i < 8; i++) {
      const ti = t + al(0, 0.26);
      estalo(k, ti, al(0.25, 0.6));
      tom(k, ti, { tipo: 'square', f: al(90, 220), d: 0.012, g: 0.2, a: 0.001 });
    }
    return 0.4;
  },
  'fx/el-fuhaku': (k, t) => {
    sopro(k, t, { tipo: 'bandpass', f: 800, f2: 3400, gl: 0.12, q: 3, a: 0.08, d: 0.16, g: 0.8 });
    sopro(k, t + 0.13, { tipo: 'bandpass', f: 1200, f2: 4200, gl: 0.1, q: 3, a: 0.06, d: 0.2, g: 0.6 });
    return 0.45;
  },
  'fx/el-amaterasu': (k, t) => {
    [1318.5, 1975.5, 2637].forEach((f, i) => sino(k, t + i * 0.07, f, 0.2, 0.7));
    sopro(k, t, { tipo: 'highpass', f: 8000, a: 0.1, d: 0.5, g: 0.08 });
    return 0.95;
  },
  'fx/el-tsukuyomi': (k, t) => {
    // meio-tom que desce (Fá→Mi) e um sopro escuro
    tom(k, t, { f: 349.2, f2: 329.6, gl: 0.5, a: 0.08, d: 0.9, g: 0.35 });
    tom(k, t, { f: 174.6, f2: 164.8, gl: 0.5, a: 0.1, d: 0.9, g: 0.3 });
    sopro(k, t, { tipo: 'bandpass', f: 900, f2: 300, gl: 0.7, q: 2.5, a: 0.3, d: 0.6, g: 0.45 });
    return 1.05;
  },
  'fx/el-shukketsu': (k, t) => {
    // pulso duplo e algo molhado
    for (const dt of [0, 0.16]) {
      tom(k, t + dt, { f: 85, f2: 50, d: 0.12, g: dt ? 0.6 : 0.9 });
      sopro(k, t + dt, { tipo: 'bandpass', f: 700, f2: 350, q: 4, d: 0.07, g: 0.5 });
    }
    sopro(k, t + 0.2, { cor: 'marrom', tipo: 'bandpass', f: 500, q: 2, a: 0.03, d: 0.25, g: 0.5 });
    return 0.5;
  },
  'fx/el-hiruko': (k, t) => {
    for (let i = 0; i < 6; i++) {
      const ti = t + i * 0.07 + al(0, 0.03);
      tom(k, ti, { tipo: 'sawtooth', f: al(90, 150), f2: al(60, 220), d: 0.09, g: 0.3, lp: al(400, 900) });
      sopro(k, ti, { cor: 'marrom', tipo: 'bandpass', f: al(300, 650), q: 5, d: 0.06, g: 0.6 });
    }
    return 0.6;
  },
  // QTE
  'fx/qte-aviso': (k, t) => {
    koto(k, t, 659.3, 0.3, 0.12);
    koto(k, t + 0.07, 987.8, 0.3, 0.16);
    return 0.28;
  },
  'fx/qte-perfeito': (k, t) => {
    sino(k, t, 880, 0.5, 0.6);
    estalo(k, t, 0.5);
    return 0.65;
  },
  'fx/qte-bom': (k, t) => {
    clave(k, t, 1700, 0.6);
    return 0.1;
  },
  'fx/qte-falha': (k, t) => {
    tom(k, t, { f: 160, f2: 60, d: 0.25, g: 0.8 });
    sopro(k, t, { cor: 'marrom', tipo: 'lowpass', f: 300, d: 0.2, g: 0.8 });
    return 0.3;
  },
  'fx/qte-estrela': (k, t) => {
    [1318.5, 1760, 1975.5].forEach((f, i) => sino(k, t + i * 0.05, f, 0.25, 0.45));
    estalo(k, t, 0.3);
    return 0.6;
  },
  'fx/martelar': (k, t) => {
    aro(k, t, 0.7);
    tom(k, t, { f: 180, f2: 110, d: 0.05, g: 0.4 });
    return 0.08;
  },
  // UI: toques curtos de koto e madeira
  'fx/ui-foco': (k, t) => {
    koto(k, t, 659.3, 0.28, 0.07);
    return 0.1;
  },
  'fx/ui-ok': (k, t) => {
    koto(k, t, 659.3, 0.3, 0.08);
    koto(k, t + 0.06, 987.8, 0.3, 0.09);
    return 0.18;
  },
  'fx/ui-voltar': (k, t) => {
    koto(k, t, 493.9, 0.3, 0.07);
    koto(k, t + 0.06, 329.6, 0.3, 0.09);
    return 0.18;
  },
  'fx/ui-erro': (k, t) => {
    for (const dt of [0, 0.1]) tom(k, t + dt, { tipo: 'square', f: 146.8, d: 0.08, g: 0.4, lp: 600 });
    return 0.22;
  },
  'fx/ui-aprender': (k, t) => {
    [329.6, 440, 493.9, 659.3].forEach((f, i) => koto(k, t + i * 0.07, f, 0.28, 0.3));
    sino(k, t + 0.3, 1318.5, 0.2, 0.7);
    return 1.05;
  },
  'fx/cutin': (k, t) => {
    // papel rasgado e uma batida
    sopro(k, t, { tipo: 'bandpass', f: 800, f2: 5200, gl: 0.12, q: 1.2, a: 0.01, d: 0.14, g: 0.8 });
    taiko(k, t + 0.11, 0.9, 52);
    return 0.6;
  },
  'fx/titulo-forma': (k, t) => {
    taiko(k, t, 1, 50);
    sino(k, t, 220, 0.4, 1.5);
    sopro(k, t, { tipo: 'bandpass', f: 5000, f2: 1500, gl: 0.1, q: 1.3, d: 0.12, g: 0.35 });
    return 1.6;
  },
};

// ---------- trilha sintetizada ----------
// Escala japonesa in (Mi–Fá–Lá–Si–Dó). G(0) = Mi2, G(5) = Mi3, G(10) = Mi4, G(15) = Mi5.
const SEMITONS = [0, 1, 5, 7, 8];
const G = (i: number) => 82.41 * 2 ** ((SEMITONS[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12);
function aleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
interface Faixa {
  bpm: number;
  /** ambiência em arquivo que acompanha a faixa (barramento amb) */
  amb?: string;
  drone?: { f: number; g: number; corte?: number };
  /** agenda um compasso de 16 semicolcheias: t = início, n = índice, p = duração da semicolcheia, r = sorteio do compasso */
  compasso(k: Kit, t: number, n: number, p: number, r: () => number): void;
}
const RIFFS = [[10, 11, 12, 11, 10, 13, 12, 11], [10, 12, 13, 14, 13, 12, 11, 10], [15, 14, 13, 12, 13, 12, 11, 10], [10, 10, 13, 12, 11, 11, 12, 10]];
const TAIKO_COMUM = [1, 0, 0, 0.5, 0, 0, 0.7, 0, 1, 0, 0.5, 0, 0.7, 0, 0.5, 0.5];
const TAIKO_ELITE = [1, 0, 0.5, 0.5, 0.8, 0, 0.6, 0, 1, 0.5, 0, 0.6, 0.8, 0, 0.6, 0.6];
const TAIKO_CHEFE = [1, 0, 0.6, 0, 1, 0, 0.6, 0.6, 1, 0, 0.6, 0, 1, 0.6, 0.8, 0.8];
function batalha(k: Kit, t: number, n: number, p: number, padrao: number[], oitava: boolean): void {
  const virada = n % 8 === 7;
  for (let i = 0; i < 16; i++) {
    if (virada && i >= 8) taiko(k, t + i * p, 0.35 + (i - 8) * 0.07, i % 2 ? 72 : 58);
    else if (padrao[i]) taiko(k, t + i * p, padrao[i] * 0.8, 58);
  }
  aro(k, t + 4 * p, 0.22);
  aro(k, t + 12 * p, 0.22);
  const riff = RIFFS[Math.floor(n / 2) % 4];
  for (let j = 0; j < 8; j++) {
    koto(k, t + j * 2 * p, G(riff[j]), 0.2, 0.35);
    if (oitava && j % 2 === 0) koto(k, t + j * 2 * p, G(riff[j] + 5), 0.09, 0.25);
  }
  const raiz = G([0, 0, 1, 0][Math.floor(n / 2) % 4]);
  for (const i of [0, 6, 8, 14]) tom(k, t + i * p, { tipo: 'sawtooth', f: raiz, d: 0.22, g: 0.3, lp: 500, lp2: 150 });
}
const FAIXAS: Record<string, Faixa> = {
  // a vila à noite quase não tem música: grilos, um koto que hesita, um sino longe
  'mundo/vila': {
    bpm: 50, amb: 'amb/noite',
    compasso(k, t, n, p, r) {
      if (n % 4 === 1) {
        let grau = 10 + Math.floor(r() * 4);
        const notas = 2 + Math.floor(r() * 2);
        for (let i = 0; i < notas; i++) {
          koto(k, t + i * 5 * p, G(grau), 0.32, 1.6);
          grau += r() < 0.6 ? -1 : 1;
        }
      }
      if (n % 8 === 6) sino(k, t + 4 * p, G(15), 0.12, 2.5);
    },
  },
  'mundo/floresta': {
    bpm: 56, amb: 'amb/floresta', drone: { f: G(0), g: 0.16 },
    compasso(k, t, n, p, r) {
      if (n % 2 === 0) taiko(k, t, 0.35, 52);
      if (n % 4 === 1) {
        let grau = 11 + Math.floor(r() * 4);
        for (let i = 0; i < 3; i++) {
          shaku(k, t + i * 5 * p, G(grau), 4.6 * p, 0.28);
          grau += r() < 0.65 ? -1 : 2;
        }
      }
      if (n % 4 === 3 && r() < 0.6) koto(k, t + 8 * p, G(5 + Math.floor(r() * 5)), 0.2, 1.4);
    },
  },
  'mundo/masmorra': {
    bpm: 44, amb: 'amb/caverna', drone: { f: G(0), g: 0.2, corte: 180 },
    compasso(k, t, n, p, r) {
      taiko(k, t, 0.5, 44);
      if (n % 2 === 1) taiko(k, t + 10 * p, 0.25, 44);
      // Fá contra o Mi do drone: segunda menor que não resolve
      if (n % 4 === 2) shaku(k, t + 2 * p, G(6), 10 * p, 0.14);
      if (n % 8 === 5) { tom(k, t + 6 * p, { f: 196, d: 2.4, g: 0.12 }); tom(k, t + 6 * p, { f: 277.2, d: 2, g: 0.09 }); }
      if (r() < 0.25) aro(k, t + (4 + Math.floor(r() * 10)) * p, 0.08);
    },
  },
  'batalha/comum': {
    bpm: 132, drone: { f: G(0), g: 0.14 },
    compasso(k, t, n, p) { batalha(k, t, n, p, TAIKO_COMUM, false); },
  },
  'batalha/elite': {
    bpm: 144, drone: { f: G(0), g: 0.16 },
    compasso(k, t, n, p) {
      batalha(k, t, n, p, TAIKO_ELITE, true);
      if (n % 2 === 0) shaku(k, t, G([15, 16, 14, 13][Math.floor(n / 2) % 4]), 30 * p, 0.16);
    },
  },
  // taiko dobrado e coro em quintas
  'batalha/chefe': {
    bpm: 152, drone: { f: G(0), g: 0.18, corte: 300 },
    compasso(k, t, n, p) {
      batalha(k, t, n, p, TAIKO_CHEFE, true);
      for (let i = 0; i < 16; i++) if (i % 4 === 2 || i % 4 === 3) taiko(k, t + i * p, 0.3, 92);
      if (n % 2 === 0) {
        const f = G([5, 6, 5, 8][Math.floor(n / 2) % 4]);
        coro(k, t, f, 31 * p, 0.3);
        coro(k, t, f * 1.5, 31 * p, 0.22);
      }
      if (n % 4 === 0) sino(k, t, 220, 0.25, 2);
    },
  },
  // "O silêncio volta.": sem tambor, um sino e uma frase que desce até o Mi
  'vitoria': {
    bpm: 60, drone: { f: G(0), g: 0.08 },
    compasso(k, t, n, p) {
      const c = n % 4;
      if (c === 0) { sino(k, t, G(10), 0.3, 3); [13, 12, 11].forEach((g, i) => koto(k, t + (4 + i * 4) * p, G(g), 0.3, 1.8)); }
      if (c === 1) { koto(k, t, G(10), 0.34, 2.5); koto(k, t + 0.03, G(5), 0.2, 2.5); }
      if (c === 2) shaku(k, t, G(12), 14 * p, 0.2);
    },
  },
  'derrota': {
    bpm: 40, drone: { f: G(0), g: 0.2, corte: 160 },
    compasso(k, t, n, p) {
      if (n % 2 === 0) taiko(k, t, 0.55, 42);
      const frase = [13, 12, 11, 10];
      shaku(k, t + 2 * p, G(frase[n % 4]), 13 * p, 0.2);
      if (n % 4 === 3) sino(k, t + 8 * p, G(5), 0.14, 3);
    },
  },
  'menu': {
    bpm: 54, drone: { f: G(0), g: 0.14 },
    compasso(k, t, n, p, r) {
      if (n % 4 === 0) taiko(k, t, 0.3, 50);
      if (n % 2 === 0) [5, 7, 8, 10].forEach((g, i) => koto(k, t + i * 3 * p, G(g + (n % 8 === 4 ? 1 : 0)), 0.24, 1.6));
      if (n % 4 === 3) {
        let grau = 12 + Math.floor(r() * 3);
        for (let i = 0; i < 2; i++) { shaku(k, t + i * 8 * p, G(grau), 7 * p, 0.2); grau -= 1; }
      }
    },
  },
};
function semente(nome: string): number {
  let h = 2166136261;
  for (let i = 0; i < nome.length; i++) h = Math.imul(h ^ nome.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Ganho por receita, calibrado com `medirReceita` (pico perto de 0,7 nos efeitos e de 0,6 na trilha).
const GANHO: Record<string, number> = {
  'fx/corte': 1.11, 'fx/impacto': 0.63, 'fx/impacto-forte': 0.48, 'fx/aparo': 0.72, 'fx/aparo-perfeito': 0.51, 'fx/esquiva': 2.20,
  'fx/critico': 0.42, 'fx/quebra': 0.51, 'fx/queda': 0.85, 'fx/cura': 1.57, 'fx/buff': 1.53, 'fx/forma': 0.76,
  'fx/dominio': 0.60, 'fx/choque': 0.28, 'fx/passo': 1.17, 'fx/el-fis': 0.67, 'fx/el-aura': 0.96, 'fx/el-oculto': 0.76,
  'fx/el-frio': 1.40, 'fx/el-kagutsuchi': 2.08, 'fx/el-susanoo': 1.72, 'fx/el-atlas': 0.73, 'fx/el-indra': 0.80, 'fx/el-fuhaku': 2.20,
  'fx/el-amaterasu': 1.56, 'fx/el-tsukuyomi': 1.21, 'fx/el-shukketsu': 0.79, 'fx/el-hiruko': 2.20, 'fx/qte-aviso': 2.05, 'fx/qte-perfeito': 0.73,
  'fx/qte-bom': 0.87, 'fx/qte-falha': 0.76, 'fx/qte-estrela': 1.32, 'fx/martelar': 1.31, 'fx/ui-foco': 1.46, 'fx/ui-ok': 1.29,
  'fx/ui-voltar': 1.32, 'fx/ui-erro': 1.01, 'fx/ui-aprender': 1.12, 'fx/cutin': 0.72, 'fx/titulo-forma': 0.52, 'mundo/vila': 1.03,
  'mundo/floresta': 0.90, 'mundo/masmorra': 0.68, 'batalha/comum': 0.45, 'batalha/elite': 0.42, 'batalha/chefe': 0.41, 'vitoria': 0.98,
  'derrota': 0.88, 'menu': 1.09,
};
/** ganho das faixas em arquivo, para ficarem no nível da trilha sintetizada */
const GANHO_ARQUIVO: Record<string, number> = { 'batalha/chefe.ogg': 0.55 };

// ---------- catálogo (página de demo e verificação) ----------
export const NOMES_FX: string[] = Object.keys(R);
export const NOMES_MUSICA: string[] = Object.keys(FAIXAS);
export const NOMES_ARQUIVO: string[] = Object.keys(ARQUIVOS);
/** de onde sai um nome: caminho do arquivo em /audio, 'sintese' ou null (silêncio) */
export function origemSom(nome: string): { arquivo: string | null; sintese: boolean } {
  const arquivo = ARQUIVOS[APELIDOS[nome] ?? nome] ?? null;
  return { arquivo, sintese: nome in R || nome in FAIXAS };
}
/** Renderiza a receita sintetizada num OfflineAudioContext e mede pico e RMS (0..1). Trilha: `seg` segundos (padrão 10). */
export async function medirReceita(nome: string, seg = 10): Promise<{ pico: number; rms: number; dur: number } | null> {
  const receita = nome in R ? R[nome] : undefined;
  const faixa = nome in FAIXAS ? FAIXAS[nome] : undefined;
  if ((!receita && !faixa) || typeof OfflineAudioContext === 'undefined') return null;
  const taxa = 44100;
  const dur = receita ? 3 : seg;
  const c = new OfflineAudioContext(1, Math.ceil(taxa * dur), taxa);
  const s = c.createGain();
  s.gain.value = GANHO[nome] ?? 1;
  s.connect(c.destination);
  const k: Kit = { c, s };
  let util = dur;
  if (receita) util = receita(k, 0.01) + 0.01;
  else if (faixa) {
    const p = 60 / faixa.bpm / 4;
    if (faixa.drone) drone(k, 0, faixa.drone.f, faixa.drone.g, faixa.drone.corte);
    for (let n = 0, t = 0.05; t < dur; n++, t += 16 * p) faixa.compasso(k, t, n, p, aleatorio(semente(nome) + n));
  }
  const dados = (await c.startRendering()).getChannelData(0);
  const fim = Math.min(dados.length, Math.ceil(util * taxa));
  let pico = 0;
  let soma = 0;
  for (let i = 0; i < fim; i++) {
    const x = Math.abs(dados[i]);
    if (x > pico) pico = x;
    soma += x * x;
  }
  return { pico, rms: Math.sqrt(soma / fim), dur: util };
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
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    else aoMudarEstado();
  } catch { /* sem áudio, segue o jogo */ }
}
let preCarregado = false;
function aoMudarEstado(): void {
  if (!ativo()) return;
  if (!preCarregado) {
    preCarregado = true;
    // os efeitos da skill que vêm de arquivo ficam prontos antes do primeiro golpe
    for (const alvo of new Set(Object.values(APELIDOS))) void carregar(ARQUIVOS[alvo]);
  }
  if (desejada !== (atual?.nome ?? null)) tocarMusica(desejada);
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(ev, destravar, { capture: true, passive: true });
}

// ---------- arquivos ----------
const carregando = new Map<string, Promise<AudioBuffer | null>>();
const prontos = new Map<string, AudioBuffer | null>(); // null = ausente ou ilegível (não tenta de novo)
function carregar(caminho: string): Promise<AudioBuffer | null> {
  let p = carregando.get(caminho);
  if (!p) {
    p = (async () => {
      try {
        const c = ctx;
        if (!c) return null;
        const r = await fetch(`/audio/${caminho}`);
        // o servidor de desenvolvimento devolve index.html para caminhos que não existem
        if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return null;
        return await c.decodeAudioData(await r.arrayBuffer());
      } catch {
        return null;
      }
    })().then((b) => { prontos.set(caminho, b); return b; });
    carregando.set(caminho, p);
  }
  return p;
}

// ---------- efeitos ----------
interface Voz { g: GainNode; fim: number; parar(): void }
const vozes: Voz[] = [];
const lacos = new Map<string, Voz>();
const ultimoDisparo = new Map<string, number>();
const barraDe = (nome: string): Barra => (nome.startsWith('fx/ui-') ? 'ui' : nome.startsWith('amb/') ? 'amb' : 'fx');

function abrirVoz(c: AudioContext, barra: Barra, volume: number): GainNode {
  const g = c.createGain();
  g.gain.value = volume;
  g.connect((barras as Record<Barra, GainNode>)[barra]);
  return g;
}
function registrar(c: AudioContext, barra: Barra, voz: Voz): void {
  if (barra !== 'fx') return;
  const agora = c.currentTime;
  for (let i = vozes.length - 1; i >= 0; i--) if (vozes[i].fim <= agora) vozes.splice(i, 1);
  while (vozes.length >= MAX_VOZES) vozes.shift()?.parar(); // rouba a voz mais antiga
  vozes.push(voz);
}
function tocarBuffer(c: AudioContext, nome: string, buf: AudioBuffer, barra: Barra, volume: number, laco: boolean): void {
  if (laco && lacos.has(nome)) return;
  const g = abrirVoz(c, barra, volume);
  const fonte = c.createBufferSource();
  fonte.buffer = buf;
  fonte.loop = laco;
  fonte.connect(g);
  const voz: Voz = {
    g, fim: laco ? Infinity : c.currentTime + buf.duration,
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
function sintetizar(c: AudioContext, nome: string, barra: Barra, volume: number): boolean {
  const receita = nome in R ? R[nome] : undefined;
  if (!receita) return false;
  const g = abrirVoz(c, barra, volume * (GANHO[nome] ?? 1));
  const dur = receita({ c, s: g }, c.currentTime + 0.005);
  const solta = setTimeout(() => g.disconnect(), (dur + 0.4) * 1000);
  registrar(c, barra, {
    g, fim: c.currentTime + dur,
    parar() {
      g.gain.setTargetAtTime(0, c.currentTime, 0.015);
      clearTimeout(solta);
      setTimeout(() => g.disconnect(), 150);
    },
  });
  return true;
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
    const volume = Math.max(0, opts?.volume ?? 1);
    const laco = opts?.laco ?? false;
    if (laco && lacos.has(nome)) return;
    const temReceita = nome in R;
    // nome desconhecido (sem tabela e sem receita): uma tentativa em /audio/<nome>.mp3, lembrada se falhar
    const caminho = opts?.sintese ? undefined : ARQUIVOS[APELIDOS[nome] ?? nome] ?? (temReceita ? undefined : `${nome}.mp3`);
    if (caminho) {
      const buf = prontos.get(caminho);
      if (buf) { tocarBuffer(c, nome, buf, barra, volume, laco); return; }
      if (buf === undefined) {
        // ainda carregando: com receita, toca a síntese agora (o arquivo fica para a próxima); sem receita, espera o arquivo
        const espera = carregar(caminho);
        if (!temReceita || laco) {
          void espera.then((b) => {
            const c2 = ativo();
            if (b && c2 && (laco || c2.currentTime - agora < 1.5)) tocarBuffer(c2, nome, b, barra, volume, laco);
          });
          return;
        }
      }
    }
    if (!laco) sintetizar(c, nome, barra, volume);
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

function lacoDeArquivo(c: AudioContext, t: Tocando, saida: GainNode, caminho: string, senao?: () => void): void {
  void carregar(caminho).then((buf) => {
    if (!t.vivo) return;
    if (!buf) { senao?.(); return; }
    const fonte = c.createBufferSource();
    fonte.buffer = buf;
    fonte.loop = true;
    // o laço fecha onde o som acaba: corta o silêncio do fim da gravação
    const dados = buf.getChannelData(0);
    let fim = dados.length - 1;
    while (fim > buf.sampleRate && Math.abs(dados[fim]) < 0.004) fim--;
    fonte.loopEnd = Math.min(buf.duration, fim / buf.sampleRate + 0.05);
    const nivel = c.createGain();
    nivel.gain.value = GANHO_ARQUIVO[caminho] ?? 1;
    fonte.connect(nivel);
    nivel.connect(saida);
    fonte.start();
    t.encerrar.push(() => { try { fonte.stop(); } catch { /* já parou */ } });
  });
}
function iniciarSintese(c: AudioContext, t: Tocando, nome: string): void {
  const faixa = nome in FAIXAS ? FAIXAS[nome] : undefined;
  if (!faixa) return;
  const s = c.createGain();
  s.gain.value = GANHO[nome] ?? 1;
  s.connect(t.g);
  const k: Kit = { c, s };
  const p = 60 / faixa.bpm / 4;
  let proximo = c.currentTime + 0.1;
  let n = 0;
  if (faixa.drone) t.encerrar.push(drone(k, proximo, faixa.drone.f, faixa.drone.g, faixa.drone.corte));
  const base = semente(nome);
  const agendar = () => {
    // margem larga: abas em segundo plano acordam o temporizador só uma vez por segundo
    while (proximo < c.currentTime + 1.5) {
      faixa.compasso(k, proximo, n, p, aleatorio(base + n));
      proximo += 16 * p;
      n++;
    }
  };
  agendar();
  const relogio = setInterval(agendar, 250);
  t.encerrar.push(() => { clearInterval(relogio); s.disconnect(); });
  if (faixa.amb && barras) {
    const gAmb = c.createGain();
    gAmb.gain.setValueAtTime(0, c.currentTime);
    gAmb.gain.linearRampToValueAtTime(1, c.currentTime + CROSSFADE);
    gAmb.connect(barras.amb);
    t.gAmb = gAmb;
    lacoDeArquivo(c, t, gAmb, ARQUIVOS[faixa.amb]);
  }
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
    const caminho = ARQUIVOS[nome] ?? (nome in FAIXAS ? undefined : `${nome}.mp3`);
    if (caminho) lacoDeArquivo(c, t, g, caminho, () => iniciarSintese(c, t, nome));
    else iniciarSintese(c, t, nome);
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
