// Capturas do menu do jogador (Edge headless 1600×900 via CDP). Uso: node demos/menu.capturas.mjs <porta do vite> [filtro]
// Abre demos/menu.html em cada aba e estado; salva em docs/capturas/menu-*.png e lista erros de console.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORTA = process.argv[2] ?? '5299';
const FILTRO = process.argv[3];
const BASE = `http://localhost:${PORTA}/demos/menu.html`;
const OUT = new URL('../docs/capturas/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const CDP = 9243;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** `espera` = ms depois de montado; `w`/`h` trocam o tamanho da tela */
const CENAS = [
  { nome: 'status', url: '?limpo=1', espera: 900 },
  { nome: 'tecnicas', url: '?limpo=1&aba=tecnicas&foco=3', espera: 900 },
  { nome: 'mandala', url: '?limpo=1&aba=mandala&foco=1', espera: 900 },
  { nome: 'grupo', url: '?limpo=1&aba=grupo', espera: 900 },
  { nome: 'sem-imagem', url: '?limpo=1&semimg=1&ficha=1', espera: 900 },
  { nome: 'outra-ficha', url: '?limpo=1&ficha=2&aba=tecnicas&foco=1', espera: 900 },
  { nome: '720p-status', url: '?limpo=1', espera: 900, w: 1280, h: 720 },
  { nome: '720p-tecnicas', url: '?limpo=1&aba=tecnicas&foco=2', espera: 900, w: 1280, h: 720 },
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
  const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result?.value;
}
async function ate(expr, ms = 20000) {
  const lim = Date.now() + ms;
  while (Date.now() < lim) {
    try {
      if (await avaliar(expr)) return true;
    } catch { /* carregando */ }
    await esperar(40);
  }
  throw new Error(`tempo esgotado: ${expr}`);
}

async function main() {
  const perfil = mkdtempSync(join(tmpdir(), 'vj-menu-'));
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${CDP}`, `--user-data-dir=${perfil}`, '--window-size=1600,900', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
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
  let cena = '';
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) p.falha(new Error(m.error.message));
      else p.ok(m.result);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      erros.push(`[${cena}] ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400)}`);
    } else if (m.method === 'Runtime.exceptionThrown') {
      erros.push(`[${cena}] EXCEÇÃO ${m.params.exceptionDetails.exception?.description?.slice(0, 400) ?? m.params.exceptionDetails.text}`);
    }
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  for (const c of CENAS) {
    if (FILTRO && !c.nome.includes(FILTRO)) continue;
    cena = c.nome;
    await cdp('Emulation.setDeviceMetricsOverride', { width: c.w ?? 1600, height: c.h ?? 900, deviceScaleFactor: 1, mobile: false });
    await cdp('Page.navigate', { url: 'about:blank' });
    await esperar(100);
    await cdp('Page.navigate', { url: BASE + c.url });
    await ate('window.__menuPronto === true').catch((e) => erros.push(`[${c.nome}] ${e.message}`));
    await esperar(c.espera);
    await avaliar("document.querySelectorAll('vite-error-overlay').forEach((e) => e.remove()); 1");
    const r = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `menu-${c.nome}.png`), Buffer.from(r.data, 'base64'));
    console.log('captura', `menu-${c.nome}.png`);
  }
  console.log(erros.length ? `ERROS DE CONSOLE (${erros.length}):\n${erros.join('\n')}` : 'console sem erros');
  edge.kill();
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
