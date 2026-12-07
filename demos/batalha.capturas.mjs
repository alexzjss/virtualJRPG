// Capturas da cena de batalha (Edge headless 1600×900 via CDP). Uso: node demos/batalha.capturas.mjs <porta do vite> [filtro]
// Usa os ganchos da demo: window.__treino.tocar(pedido), window.__btMarco (marcos da encenação), window.__btPausa (congela
// a cena) e window.__btImpactoMs (segura o quadro de impacto). Salva em docs/capturas/r2-batalha-*.png e lista erros de console.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORTA = process.argv[2] ?? '5210';
const FILTRO = process.argv[3];
const BASE = `http://localhost:${PORTA}/demos/batalha.html`;
const OUT = new URL('../docs/capturas/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const CDP = 9237;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

const corte = { familia: 'corte', elemento: 'indra', grau: 3, numero: 3, golpes: 3, cutin: true, nome: 'Corte Relâmpago' };
/** cada cena: página nova, um pedido ao treino, pausa no n-ésimo marco (+atraso em ms) e foto */
const CENAS = [
  { nome: 'geral', url: '?mentira=1&cenario=floresta', espera: 6500 },
  // prancha das 13 pinturas (fita + flor de cada elemento), direto das texturas de canvas
  { nome: 'tinta', url: '?treino=1&cenario=masmorra', prancha: true },
  // luta de verdade no piloto automático (aperta teclas ao acaso por `luta` ms): fumaça do fluxo inteiro, nos dois motores
  { nome: 'luta-mentira', url: '?mentira=1&cenario=santuario', luta: 50000 },
  { nome: 'luta-regras', url: '?cenario=ruinas', luta: 50000 },
  { nome: 'titulo', url: '?treino=1&cenario=floresta', pedido: corte, marco: 'titulo', atraso: 420 },
  { nome: 'rastro-indra', url: '?treino=1&cenario=floresta', pedido: corte, marco: 'impacto', n: 2, atraso: 150 },
  { nome: 'rastro-fuhaku', url: '?treino=1&cenario=santuario&heroi=1', pedido: { familia: 'corte', elemento: 'fuhaku', grau: 2, numero: 1, golpes: 2, nome: 'Wakaze' }, marco: 'impacto', n: 1, atraso: 170 },
  { nome: 'rastro-hiruko', url: '?treino=1&cenario=ruinas&heroi=2', pedido: { familia: 'chute', elemento: 'hiruko', grau: 3, numero: 2, golpes: 2, cutin: true, nome: 'Chute Doentio' }, marco: 'impacto', n: 1, atraso: 150 },
  { nome: 'impacto', url: '?treino=1&cenario=floresta', pedido: corte, marco: 'impacto-final', atraso: 60, impactoMs: 4000 },
  { nome: 'qte-ataque', url: '?treino=1&cenario=floresta', pedido: { ...corte, timing: true }, marco: 'qte', atraso: 560 },
  { nome: 'defesa', url: '?treino=1&cenario=vila', pedido: { familia: 'corte', elemento: 'kagutsuchi', grau: 2, golpes: 2, bonecoAtaca: true, timing: true, nome: 'Garras em Brasa' }, marco: 'qte', atraso: 640 },
  { nome: 'choque', url: '?treino=1&cenario=floresta', pedido: { familia: 'raio', elemento: 'indra', grau: 4, numero: 5, choque: 'ia', timing: true, cutin: true, nome: 'Lança de Trovão' }, marco: 'choque', atraso: 1400 },
  { nome: 'apice', url: '?treino=1&cenario=floresta', pedido: { familia: 'area', elemento: 'indra', grau: 6, numero: 7, cutscene: true, nome: 'Julgamento de Indra' }, marco: 'apice', atraso: 520 },
  { nome: 'onda-fuhaku', url: '?treino=1&cenario=santuario&heroi=1', pedido: { familia: 'onda', elemento: 'fuhaku', grau: 2, nome: 'Lâmina de Vento' }, marco: 'impacto', n: 1, atraso: 120 },
  { nome: 'soco-hiruko', url: '?treino=1&cenario=ruinas&heroi=2', pedido: { familia: 'soco', elemento: 'hiruko', grau: 2, numero: 1, nome: 'Força Doentia' }, marco: 'impacto-final', n: 1, atraso: 230 },
  { nome: 'voto', url: '?treino=1&cenario=masmorra', evento: 'voto', espera: 650 },
  { nome: 'estagio', url: '?treino=1&cenario=masmorra', pedido: { familia: 'forma', elemento: 'indra', estagio: 2, grau: 2, nome: 'Raijin Desperto' }, espera: 2300 },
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
  const perfil = mkdtempSync(join(tmpdir(), 'vj-bt-'));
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
    await esperar(300);
    if (c.prancha) {
      await ate('!!window.__treino');
      await avaliar(`(async () => {
        const m = await import('/cliente/batalha/vfx/tinta.ts');
        const els = ['indra', 'fuhaku', 'hiruko', 'kagutsuchi', 'susanoo', 'atlas', 'amaterasu', 'tsukuyomi', 'shukketsu', 'aura', 'oculto', 'frio', 'fis'];
        const d = document.createElement('div');
        d.style.cssText = 'position:fixed;inset:0;z-index:99;background:#14171f;display:grid;grid-template-columns:repeat(3,1fr);gap:6px 14px;padding:14px;align-content:start;font:14px serif;color:#e9e2d0';
        for (const el of els) {
          const c = document.createElement('div');
          c.style.cssText = 'display:flex;align-items:center;gap:8px';
          const f = m.texFita(el).image, g = m.texFlor(el).image;
          f.style.cssText = 'width:250px;height:62px'; g.style.cssText = 'width:108px;height:108px';
          c.append(f, g, el);
          d.append(c);
        }
        document.body.append(d);
        window.__pronto = true;
      })(); 1`);
      await ate('window.__pronto');
      await esperar(200);
    } else if (c.pedido || c.evento) {
      await ate('!!window.__treino');
      await esperar(1300);
      await avaliar(`document.getElementById('painel').style.display = 'none'; window.__btPausa = false; window.__pronto = false; window.__n = 0;` +
        (c.impactoMs ? `window.__btImpactoMs = ${c.impactoMs};` : '') +
        (c.marco ? `window.__btMarco = (m) => { if (m === '${c.marco}' && ++window.__n === ${c.n ?? 1}) setTimeout(() => { window.__btPausa = true; window.__pronto = true; }, ${c.atraso ?? 0}); };` : '') +
        (c.evento ? `void window.__treino.evento('${c.evento}');` : `void window.__treino.tocar(${JSON.stringify(c.pedido)});`) + ' 1');
      if (c.marco) await ate('window.__pronto', 20000).catch((e) => erros.push(`[${c.nome}] ${e.message}`));
      else {
        await esperar(c.espera ?? 1000);
        await avaliar('window.__btPausa = true; 1');
      }
      await esperar(180);
    } else {
      await ate('!!window.__batalha').catch(async (e) => { console.log('página:', await avaliar("(document.getElementById('erro')?.textContent || document.body.innerText).slice(0, 900)"), erros.join(' | ')); throw e; });
      await esperar(c.espera ?? 4000);
      if (c.luta) {
        const teclas = [['Space', ' '], ['KeyJ', 'j'], ['Space', ' '], ['KeyK', 'k'], ['Digit2', '2'], ['Space', ' '], ['KeyL', 'l'], ['KeyD', 'd'], ['Space', ' '], ['KeyW', 'w'], ['KeyJ', 'j'], ['KeyS', 's'], ['KeyA', 'a']];
        const fim = Date.now() + c.luta;
        for (let i = 0; Date.now() < fim; i++) {
          const [code, key] = teclas[i % teclas.length];
          await cdp('Input.dispatchKeyEvent', { type: 'keyDown', code, key });
          await esperar(40);
          await cdp('Input.dispatchKeyEvent', { type: 'keyUp', code, key });
          await esperar(110);
        }
        console.log(c.nome, 'motor de mentira:', await avaliar('window.__batalha.mentira'), '· rodada/HUD:', await avaliar("document.getElementById('ui').innerText.replace(/\s+/g, ' ').slice(0, 160)"));
      }
    }
    await avaliar("document.querySelectorAll('vite-error-overlay').forEach((e) => e.remove()); 1"); // erro de outro módulo em edição não entra na foto
    const r = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `r2-batalha-${c.nome}.png`), Buffer.from(r.data, 'base64'));
    console.log('captura', `r2-batalha-${c.nome}.png`);
  }
  console.log(erros.length ? `ERROS DE CONSOLE (${erros.length}):\n${erros.join('\n')}` : 'console sem erros');
  edge.kill();
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
