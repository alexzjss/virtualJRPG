// Bootstrap das demos offline: Contexto sem rede + laço de renderização.
// Uso numa demo: const ctx = await criarContextoDemo(canvas, raizUi); const cena = await criarCenaX(ctx, ...); rodar(ctx, cena);
import * as THREE from 'three';
import { criarEntrada } from './entrada';
import { tocarMusica, tocarSom } from './som';
import { criarUI } from '../ui';
import { criarRig } from '../personagens';
import { motor } from '../../regras';
import { grafo } from '../../grafo';
import type { Cena, Contexto } from './contratos';
import type { EstiloRig } from '../../shared/tipos';

const ESTILOS: EstiloRig[] = ['billboard', 'procedural', 'vrm'];
const CHAVE_ESTILO = 'vj_estilo';

// a cena em execução — para a tecla V (ação 'estilo') alcançar o trocarEstilo dela
let cenaAtual: Cena | null = null;

export async function criarContextoDemo(canvas: HTMLCanvasElement, raizUi: HTMLElement): Promise<Contexto> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const entrada = criarEntrada(canvas);
  const ui = criarUI(raizUi);

  const salvo = localStorage.getItem(CHAVE_ESTILO) as EstiloRig | null;
  let estilo: EstiloRig = salvo && ESTILOS.includes(salvo) ? salvo : 'procedural';
  entrada.aoPressionar('estilo', () => {
    estilo = ESTILOS[(ESTILOS.indexOf(estilo) + 1) % ESTILOS.length];
    localStorage.setItem(CHAVE_ESTILO, estilo);
    ui.aviso(`estilo: ${estilo}`);
    cenaAtual?.trocarEstilo?.();
  });

  return { renderer, ui, entrada, rede: null, motor, grafo, criarRig, estilo: () => estilo, som: tocarSom, musica: tocarMusica };
}

/** Laço requestAnimationFrame (dt limitado a 50 ms) com resize. Devolve a função de parada. */
export function rodar(ctx: Contexto, cena: Cena): () => void {
  cenaAtual = cena;
  const aplicarTamanho = () => {
    const l = window.innerWidth;
    const a = window.innerHeight;
    ctx.renderer.setSize(l, a);
    cena.redimensionar(l, a);
  };
  window.addEventListener('resize', aplicarTamanho);
  aplicarTamanho();

  let rodando = true;
  let ultimo = performance.now();
  const quadro = (agora: number) => {
    if (!rodando) return;
    const dt = Math.min((agora - ultimo) / 1000, 0.05);
    ultimo = agora;
    cena.atualizar(dt);
    ctx.renderer.render(cena.cena, cena.camera);
    requestAnimationFrame(quadro);
  };
  requestAnimationFrame(quadro);

  return () => {
    rodando = false;
    window.removeEventListener('resize', aplicarTamanho);
    if (cenaAtual === cena) cenaAtual = null;
  };
}
