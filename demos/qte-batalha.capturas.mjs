// Capturas dos QTEs SOBRE a cena de batalha (Edge headless 1600×900 via CDP). Uso: node demos/qte-batalha.capturas.mjs <porta> [filtro]
// Usa os ganchos da demo de batalha (window.__treino.tocar + marco 'qte'/'choque' + __btPausa). Salva docs/capturas/qte-batalha-*.png.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORTA = process.argv[2] ?? '5299';
const FILTRO = process.argv[3];
const BASE = `http://localhost:${PORTA}/demos/batalha.html`;
const OUT = new URL('../docs/capturas/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CDP = 9243;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

const CENAS = [
  { nome: 'toque', pedido: { familia: 'corte', elemento: 'indra', grau: 2, golpes: 1, timing: true, nome: 'Corte' }, atraso: 560 },
  { nome: 'segurar', pedido: { familia: 'projetil', elemento: 'kagutsuchi', grau: 3, golpes: 2, timing: true, nome: 'Bala de Fogo' }, atraso: 700 },
  { nome: 'simultaneo', pedido: { familia: 'area', elemento: 'susanoo', grau: 3, golpes: 2, timing: true, nome: 'Onda em Leque' }, atraso: 620 },
  { nome: 'tracar', pedido: { familia: 'corte', elemento: 'fuhaku', grau: 5, golpes: 1, timing: true, nome: 'Corte do Vendaval' }, atraso: 2400 },
  { nome: 'ritmo', pedido: { familia: 'soco', elemento: 'hiruko', grau: 3, golpes: 3, timing: true, nome: 'Rajada de Punhos' }, atraso: 800 },
  { nome: 'apice', pedido: { familia: 'area', elemento: 'indra', grau: 6, cutscene: true, timing: true, nome: 'Julgamento de Indra' }, atraso: 1400 },
  { nome: 'martelar', pedido: { familia: 'raio', elemento: 'indra', grau: 4, choque: 'ia', timing: true, cutin: true, nome: 'Lança de Trovão' }, marco: 'choque', atraso: 1500 },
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

async function main() {
  const perfil = mkdtempSync(join(tmpdir(), 'vj-qb-'));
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
    await cdp('Page.navigate', { url: BASE + '?treino=1&cenario=floresta' });
    await ate('!!window.__treino');
    await esperar(1300);
    const marco = c.marco ?? 'qte';
    await avaliar(`document.getElementById('painel').style.display = 'none'; window.__btPausa = false; window.__pronto = false; window.__n = 0;` +
      `window.__btMarco = (m) => { if (m === '${marco}' && ++window.__n === 1) setTimeout(() => { window.__btPausa = true; window.__pronto = true; }, ${c.atraso ?? 0}); };` +
      `void window.__treino.tocar(${JSON.stringify(c.pedido)}); 1`);
    await ate('window.__pronto', 25000).catch((e) => erros.push(`[${c.nome}] ${e.message}`));
    await esperar(180);
    await avaliar("document.querySelectorAll('vite-error-overlay').forEach((e) => e.remove()); 1");
    const r = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `qte-batalha-${c.nome}.png`), Buffer.from(r.data, 'base64'));
    console.log('captura', `qte-batalha-${c.nome}.png`);
  }
  console.log(erros.length ? `ERROS DE CONSOLE (${erros.length}):\n${erros.join('\n')}` : 'console sem erros');
  edge.kill();
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
