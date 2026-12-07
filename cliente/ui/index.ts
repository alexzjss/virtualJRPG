// UI em DOM por cima do canvas 3D (Clair Obscur + toques de Persona/Metaphor). Monta as peças e as expõe pelo contrato `UI`.
// A raiz não recebe cliques (pointer-events: none); só os painéis da UI os recebem.
import type { UI } from '../nucleo/contratos';
import { criarTeclado, definirSom } from './base';
import { criarAvisos, criarDado, criarDialogo, criarFaixa, criarFalas, criarNumeros, criarResultado, type NomeResultado } from './efeitos';
import { criarHudBatalha, criarHudMundo } from './hud';
import { criarLeque } from './leque';
import { criarMandala } from './mandala';
import { criarPainelMestre } from './mestre';
import { criarQTE } from './qte';
import './ui.css';
import './mandala.css';

export { registrarTecnicas } from './base';
export { descreverCusto, descreverEfeito, descreverMods, descreverNo, descreverRestricao } from './texto';
export { layoutMandala } from './mandala';

export interface OpcoesUI {
  /** função de som (padrão: `tocarSom` de cliente/nucleo/som.ts); null = UI muda */
  som?: ((nome: string, opts?: { volume?: number; laco?: boolean }) => void) | null;
}

export function criarUI(raiz: HTMLElement, opcoes: OpcoesUI = {}): UI {
  raiz.classList.add('vj-ui');
  if (opcoes.som !== undefined) definirSom(opcoes.som);
  const teclado = criarTeclado(raiz);
  let grupo: NomeResultado[] = [];

  // a ordem de criação é a ordem das camadas (as últimas ficam por cima)
  const hudMundo = criarHudMundo(raiz);
  const hudBatalha = criarHudBatalha(raiz);
  const numeros = criarNumeros(raiz);
  const leque = criarLeque(raiz, teclado);
  const faixa = criarFaixa(raiz);
  const fala = criarFalas(raiz);
  const qte = criarQTE(raiz, teclado);
  const dado = criarDado(raiz, teclado);
  const mestre = criarPainelMestre(raiz);
  const dialogo = criarDialogo(raiz, teclado);
  const mandala = criarMandala(raiz, teclado);
  const resultado = criarResultado(raiz, teclado, () => grupo);
  const aviso = criarAvisos(raiz);

  return {
    mundo: (d) => hudMundo.atualizar(d),
    dialogo,
    batalha: (d) => {
      // a tela de resultado lista quem lutou: guarda o último grupo visto
      if (d) grupo = d.estado.combatentes.filter((c) => c.lado === 'herois').map((c) => ({ nome: c.nome, cor: c.visual.cor, vivo: c.vivo }));
      hudBatalha.atualizar(d);
    },
    leque: (d) => leque.abrir(d),
    fecharLeque: () => leque.fechar(),
    dado,
    numero: numeros,
    faixa,
    qte: (d) => qte.qte(d),
    martelar: (d) => qte.martelar(d),
    cancelarQTE: () => qte.cancelar(),
    fala,
    grafo: (d) => mandala.definir(d),
    mestre: (d) => mestre.definir(d),
    aviso,
    resultado,
  };
}
