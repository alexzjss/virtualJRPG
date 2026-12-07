// UI em DOM por cima do canvas 3D (Clair Obscur + toques de Persona/Metaphor). Monta as peças e as expõe pelo contrato `UI`.
// A raiz não recebe cliques (pointer-events: none); só os painéis da UI os recebem.
import type { UI } from '../nucleo/contratos';
import { criarTeclado, definirSom } from './base';
import { criarAvisos, criarDado, criarDialogo, criarFaixa, criarFalas, criarNarrador, criarNumeros, criarResultado, type NomeResultado } from './efeitos';
import { criarHudBatalha, criarHudMundo } from './hud';
import { criarLeque } from './leque';
import { criarMandala } from './mandala';
import { criarMenu } from './menu';
import { criarPainelMestre } from './mestre';
import { criarQTE } from './qte';
import './ui.css';
import './mandala.css';
import './menu.css';

export { registrarTecnicas } from './base';
export { descreverCusto, descreverEfeito, descreverMods, descreverNo, descreverRestricao } from './texto';
export { layoutMandala } from './mandala';

export interface OpcoesUI {
  /** função de som (padrão: `tocarSom` de cliente/nucleo/som.ts); null = UI muda */
  som?: ((nome: string, opts?: { volume?: number; laco?: boolean }) => void) | null;
  /** ouvintes locais fora do contrato UI: foco do leque e progresso do QTE (vista do mestre) */
  ouvintes?: {
    aoFocar?: (chave: string) => void;
    aoProgressoQTE?: (modo: string, passo: number, total: number, resultados: import('../../shared/tipos').Qualidade[]) => void;
  };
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
  leque.aoFocar = opcoes.ouvintes?.aoFocar;
  const faixa = criarFaixa(raiz);
  const fala = criarFalas(raiz);
  const qte = criarQTE(raiz, teclado);
  qte.aoProgressoQTE = opcoes.ouvintes?.aoProgressoQTE;
  const dado = criarDado(raiz, teclado);
  const mestre = criarPainelMestre(raiz);
  const dialogo = criarDialogo(raiz, teclado);
  const menu = criarMenu(raiz, teclado);
  const mandala = criarMandala(raiz, teclado);
  const resultado = criarResultado(raiz, teclado, () => grupo);
  const aviso = criarAvisos(raiz);
  const narrador = criarNarrador(raiz);

  // diálogo: conta as caixas abertas e, ao abrir uma, tira menu e mandala da frente (ela precisa do teclado)
  let dialogosAbertos = 0;
  let dadosMandala: Parameters<UI['grafo']>[0] = null;
  const dialogoComControle: UI['dialogo'] = (t, quem) => {
    if (t === null) return dialogo(t, quem);
    if (menu.aberto()) menu.fecharPorFora();
    dadosMandala?.aoFechar();
    dialogosAbertos++;
    return dialogo(t, quem).finally(() => {
      dialogosAbertos = Math.max(0, dialogosAbertos - 1);
    });
  };

  return {
    mundo: (d) => hudMundo.atualizar(d),
    dialogo: dialogoComControle,
    dialogoAberto: () => dialogosAbertos > 0,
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
    menu: (d) => menu.definir(d),
    menuAberto: () => menu.aberto(),
    grafo: (d) => {
      dadosMandala = d;
      mandala.definir(d);
    },
    mestre: (d) => mestre.definir(d),
    narrar: (t) => narrador(t),
    aviso,
    resultado,
  };
}
