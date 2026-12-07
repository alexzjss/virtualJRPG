// Capturas dos QTEs estilo Storm (Edge headless 1600×900 via CDP). Uso: node demos/qte.capturas.mjs <porta do vite> [filtro]
// A demo demos/qte.html dispara cada variação isolada; ?auto=1 faz a página jogar sozinha no tempo certo.
// Salva em docs/capturas/qte-*.png e lista erros de console.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORTA = process.argv[2] ?? '5185';
const FILTRO = process.argv[3];
const BASE = `http://localhost:${PORTA}/demos/qte.html`;
const OUT = new URL('../docs/capturas/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CDP = 9241;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** cada cena: ?tipo + auto quando serve; `espera` = ms depois de montado para a foto */
const CENAS = [
  { nome: 'toque', url: '?limpo=1&tipo=toque&atraso=1500', auto: true, espera: 2200 },
  { nome: 'segurar', url: '?limpo=1&tipo=segurar&atraso=1500', auto: true, espera: 2400 },
  { nome: 'simultaneo', url: '?limpo=1&tipo=simultaneo&atraso=1500', auto: true, espera: 2300 },
  { nome: 'tracar', url: '?limpo=1&tipo=tracar&atraso=1500', auto: true, espera: 2900 },
  { nome: 'ritmo', url: '?limpo=1&tipo=ritmo&atraso=1500', auto: true, espera: 3000 },
  { nome: 'defesa', url: '?limpo=1&tipo=defesa&atraso=1500', auto: true, espera: 2000 },
  { nome: 'apice-estrelas', url: '?limpo=1&tipo=apice&atraso=1500', auto: true, espera: 3000 },
  { nome: 'martelar', url: '?limpo=1&tipo=martelar&auto=1', espera: 1600 },
  { nome: 'secreto', url: '?limpo=1&tipo=secreto&atraso=1500', auto: true, fim: true, espera: 800 },
];

let ws;
let seq = 0;
const pend = new Map();
const erros = [];
function cdp(metodo, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method: metodo, params }));
  return new Promise((ok, falha) => pend.set(id, { ok, falha }));
}
async function avaliar(expr) {
  const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false });
  if (r.exceptionDetails) throw new Error(`evaluate: ${expr.slice(0, 80)} → ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result?.value;
}
async function ate(expr, ms = 30000) {
  const lim = Date.now() + ms;
  while (Date.now() < lim) {
    try {
      if (await avaliar(expr)) return true;
    } catch { /* página carregando */ }
    await esperar(60);
  }
  throw new Error(`tempo esgotado: ${expr.slice(0, 60)}`);
}

/** autoplay dirigido pelo Node (timers de página são estrangulados no headless): lê o plano e o
 *  relógio da página (__qteT0/__qtePlano) e dispara os ganchos __qteTecla/__qtePonteiro no instante certo */
async function autoplayNode() {
  const passos = JSON.parse(await avaliar('JSON.stringify(window.__qtePlano ?? [])') ?? '[]');
  await avaliar("window.__qteTecla('__aquecer__')").catch(() => {}); // primeiro evaluate é mais lento; aquece o caminho
  const base = await avaliar('performance.now() - (window.__qteT0 ?? 0)'); // ms já decorridos do QTE
  const K2 = { w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', j: 'KeyJ', k: 'KeyK', l: 'KeyL' };
  const em = (emMs, fn) => setTimeout(fn, Math.max(0, emMs - base));
  for (const p of passos) {
    const tipo = p.tipo ?? 'toque';
    const tecla = (code, emMs) => em(emMs, async () => {
      const q = await avaliar(`window.__qteTecla('${code}')`).catch(() => null);
      if (q !== null) console.log(`  [auto] ${code} em ${emMs} → página ${q.toFixed(0)}`);
    });
    const solta = (code, emMs) => em(emMs, () => avaliar(`window.__qteTecla('${code}', true)`).catch(() => {}));
    const ponteiro = (t, x, y, emMs) => em(emMs, () => avaliar(`window.__qtePonteiro('${t}', ${x}, ${y})`).catch(() => {}));
    if (tipo === 'segurar') {
      tecla(K2[p.tecla], p.emMs - (p.segurarMs ?? 400) - 60);
      solta(K2[p.tecla], p.emMs);
    } else if (tipo === 'simultaneo') {
      tecla(K2[p.tecla], p.emMs);
      tecla(K2[p.tecla2 ?? 'k'], p.emMs + 30);
    } else if (tipo === 'tracar') {
      // a camada abre ~até 650 ms antes do alvo; arrasta de -260 ms até -30 ms (janela de perfeito)
      const pts = p.traco ?? [];
      ponteiro('down', pts[0].x, pts[0].y, p.emMs - 260);
      const partes = 24;
      for (let i = 1; i <= partes; i++) {
        const f = i / partes;
        const g = f * (pts.length - 1);
        const k = Math.min(pts.length - 2, Math.floor(g));
        const x = pts[k].x + (pts[k + 1].x - pts[k].x) * (g - k);
        const y = pts[k].y + (pts[k + 1].y - pts[k].y) * (g - k);
        ponteiro('move', x, y, p.emMs - 260 + (i / partes) * 230);
      }
      ponteiro('up', pts[pts.length - 1].x, pts[pts.length - 1].y, p.emMs - 30);
    } else {
      tecla(K2[p.tecla], p.emMs);
    }
  }
}

async function main() {
  const perfil = mkdtempSync(join(tmpdir(), 'vj-qte-'));
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${perfil}`, '--window-size=1600,900', '--disable-gpu-sandbox', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => edge.kill());
  let alvo;
  for (let i = 0; i < 60 && !alvo; i++) {
    await esperar(250);
    try {
      alvo = (await (await fetch(`http://127.0.0.1:${CDP}/json`)).json()).find((p) => p.type === 'page');
    } catch { /* subindo */ }
  }
  if (!alvo) throw new Error('Edge não abriu');
  ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok) => (ws.onopen = ok));
  let cenaAtual = '';
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) p.falha(new Error(m.error.message));
      else p.ok(m.result);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      erros.push(`[${cenaAtual}] ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400)}`);
    } else if (m.method === 'Runtime.exceptionThrown') {
      erros.push(`[${cenaAtual}] EXCEÇÃO ${m.params.exceptionDetails.exception?.description?.slice(0, 400) ?? m.params.exceptionDetails.text}`);
    }
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });

  for (const c of CENAS) {
    if (FILTRO && !c.nome.includes(FILTRO)) continue;
    cenaAtual = c.nome;
    await cdp('Page.navigate', { url: 'about:blank' });
    await esperar(150);
    await cdp('Page.navigate', { url: BASE + c.url });
    await ate('window.__qtePronto === true', 20000).catch((e) => erros.push(`[${c.nome}] ${e.message}`));
    if (c.auto) await autoplayNode().catch((e) => erros.push(`[${c.nome}] autoplay: ${e.message}`));
    await esperar(c.espera ?? 700);
    if (c.fim) await ate('window.__qteFim === true', 15000).catch(() => {});
    await avaliar("document.querySelectorAll('vite-error-overlay').forEach((e) => e.remove()); 1");
    const r = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `qte-${c.nome}.png`), Buffer.from(r.data, 'base64'));
    console.log('captura', `qte-${c.nome}.png`, '→', await avaliar('JSON.stringify(window.__qteRes ?? null)'));
    const log = await avaliar('JSON.stringify(window.__qteLog ?? [])').catch(() => null);
    if (log && log !== '[]') console.log('  log:', log);
  }
  console.log(erros.length ? `ERROS DE CONSOLE (${erros.length}):\n${erros.join('\n')}` : 'console sem erros');
  edge.kill();
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
