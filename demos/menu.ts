// Demo do menu do jogador (Esc) sobre uma captura do mundo. Parâmetros:
//   ?ficha=0|1|2   qual ficha de exemplo abre o menu
//   &aba=status|tecnicas|mandala|grupo   aba inicial
//   &foco=N        desce N itens na lista da aba (mostra o cartão da técnica)
//   &semimg=1      ficha sem PNG (silhueta na cor-tema)
//   &limpo=1       sem o painel de controle (capturas)
// Gancho de captura: window.__menuPronto fica true quando o menu está montado.
import { criarUI } from '../cliente/ui';
import { grafo } from '../grafo';
import { motor } from '../regras';
import { fichasExemplo } from '../shared/exemplos';
import type { Ficha } from '../shared/tipos';

const params = new URLSearchParams(location.search);
if (params.has('limpo')) document.body.classList.add('limpo');
const raiz = document.getElementById('ui') as HTMLElement;
const painel = document.getElementById('painel') as HTMLDivElement;
const ui = criarUI(raiz, { som: null });
const fichas: Ficha[] = fichasExemplo(grafo);
let indice = Math.min(fichas.length - 1, Number(params.get('ficha') ?? 0));
if (params.has('semimg')) fichas[indice] = { ...fichas[indice], visual: { ...fichas[indice].visual, sprites: undefined, manifesto: undefined } };

const ABAS = ['status', 'tecnicas', 'mandala', 'grupo'];
const tecla = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));

function abrir(): void {
  ui.menu({
    ficha: fichas[indice], grupo: fichas, grafo, motor,
    aoMandala: () => {
      ui.grafo({ grafo, ficha: fichas[indice], grupo: fichas, aoAprender: () => {}, aoFechar: () => ui.grafo(null) });
    },
    aoFechar: () => ui.aviso('Menu fechado. Esc abre de novo.'),
  });
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !ui.menuAberto()) abrir();
});

for (const [i, f] of fichas.entries()) {
  const b = document.createElement('button');
  b.textContent = f.nome;
  b.onclick = () => {
    indice = i;
    ui.menu(null);
    abrir();
  };
  painel.append(b);
}

abrir();
const aba = ABAS.indexOf(params.get('aba') ?? 'status');
if (aba > 0) tecla(`Digit${aba + 1}`);
for (let i = 0; i < Number(params.get('foco') ?? 0); i++) tecla('ArrowDown');
(window as unknown as { __menuPronto: boolean }).__menuPronto = true;
