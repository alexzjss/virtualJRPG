// UI em DOM por cima do canvas 3D: tinta e ouro. Monta as peças e as expõe pelo contrato `UI`.
// A raiz não recebe cliques (pointer-events: none); só os painéis da UI os recebem.
import type { UI } from '../nucleo/contratos';
import { criarTeclado } from './base';
import { criarAnel, criarAvisos, criarDado, criarDialogo, criarFaixa, criarNumeros, criarResultado } from './efeitos';
import { criarHudBatalha, criarHudMundo } from './hud';
import { criarLeque } from './leque';
import { criarMandala } from './mandala';
import { criarPainelMestre } from './mestre';
import './ui.css';
import './mandala.css';

export { registrarTecnicas } from './base';
export { descreverCusto, descreverEfeito, descreverMods, descreverNo } from './texto';
export { layoutMandala } from './mandala';

export function criarUI(raiz: HTMLElement): UI {
  raiz.classList.add('vj-ui');
  const teclado = criarTeclado(raiz);

  // a ordem de criação é a ordem das camadas (as últimas ficam por cima)
  const hudMundo = criarHudMundo(raiz);
  const hudBatalha = criarHudBatalha(raiz);
  const anel = criarAnel(raiz);
  const numeros = criarNumeros(raiz);
  const leque = criarLeque(raiz, teclado);
  const faixa = criarFaixa(raiz);
  const dado = criarDado(raiz, teclado);
  const mestre = criarPainelMestre(raiz);
  const dialogo = criarDialogo(raiz, teclado);
  const mandala = criarMandala(raiz, teclado);
  const resultado = criarResultado(raiz, teclado);
  const aviso = criarAvisos(raiz);

  return {
    mundo: (d) => hudMundo.atualizar(d),
    dialogo,
    batalha: (d) => hudBatalha.atualizar(d),
    leque: (d) => leque.abrir(d),
    fecharLeque: () => leque.fechar(),
    dado,
    numero: numeros,
    faixa,
    anelTiming: anel,
    grafo: (d) => mandala.definir(d),
    mestre: (d) => mestre.definir(d),
    aviso,
    resultado,
  };
}
