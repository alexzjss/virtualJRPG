// Demo offline da batalha: jogável do começo ao fim com o condutor local, mais o painel de depuração
// (?treino=1) que toca qualquer família × elemento num boneco de treino. Parâmetros: ?cenario=<tema>&treino=1&mentira=1
import { criarContextoDemo, rodar } from '../cliente/nucleo/demo';
import { ESTILOS_ELEMENTO, LISTA_FAMILIAS, TEMAS_ARENA } from '../cliente/batalha';
import { iniciarBatalhaDemo, iniciarTreino, type PedidoTreino } from '../cliente/batalha/condutor-demo';
import type { CameraAnim, Elemento, FamiliaAnim } from '../shared/tipos';

const params = new URLSearchParams(location.search);
const treino = params.has('treino');
const cenario = params.get('cenario') ?? 'floresta';
const painel = document.getElementById('painel') as HTMLDivElement;
const CAMERAS: CameraAnim[] = ['ombro', 'lateral', 'orbita', 'aproximacao', 'aerea', 'corte-seco', 'travelling'];
const ELEMENTOS = Object.keys(ESTILOS_ELEMENTO) as Elemento[];

const ir = (mudar: (p: URLSearchParams) => void) => {
  const p = new URLSearchParams(location.search);
  mudar(p);
  location.search = p.toString();
};
function criar<K extends keyof HTMLElementTagNameMap>(tag: K, texto = '', pai?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  pai?.append(e);
  return e;
}
/** botão que devolve o foco ao jogo (senão Espaço/Enter clicariam nele de novo) */
function botao(texto: string, pai: HTMLElement, aoClicar: () => void): HTMLButtonElement {
  const b = criar('button', texto, pai);
  b.addEventListener('click', () => {
    b.blur();
    aoClicar();
  });
  return b;
}
function seletor(opcoes: string[], atual: string, pai: HTMLElement, aoMudar: (v: string) => void): HTMLSelectElement {
  const s = criar('select', '', pai);
  for (const o of opcoes) {
    const op = criar('option', o, s);
    op.value = o;
  }
  s.value = atual;
  s.addEventListener('change', () => {
    s.blur();
    aoMudar(s.value);
  });
  return s;
}
function caixa(texto: string, pai: HTMLElement): HTMLInputElement {
  const l = criar('label', '', pai);
  const c = criar('input', '', l);
  c.type = 'checkbox';
  c.addEventListener('change', () => c.blur());
  l.append(texto);
  return c;
}

function montarTopo(titulo: string): HTMLDivElement {
  const topo = criar('div', '', painel);
  topo.className = 'topo';
  criar('b', titulo, topo);
  botao('–', topo, () => painel.classList.toggle('fechado'));
  criar('span', 'cenário', topo);
  seletor(TEMAS_ARENA, (TEMAS_ARENA as string[]).includes(cenario) ? cenario : 'floresta', topo, (v) => ir((p) => p.set('cenario', v)));
  return topo;
}

async function principal(): Promise<void> {
  const canvas = document.getElementById('cena') as HTMLCanvasElement;
  const ctx = await criarContextoDemo(canvas, document.getElementById('ui') as HTMLElement);
  const ligar = (cena: Parameters<typeof rodar>[1]) => rodar(ctx, cena);

  if (!treino) {
    const demo = await iniciarBatalhaDemo(ctx, { cenario, rodar: ligar, forcarMentira: params.has('mentira') });
    const topo = montarTopo('BATALHA');
    painel.classList.add('fechado');
    botao('reiniciar', topo, () => location.reload());
    botao('treino de animações', topo, () => ir((p) => p.set('treino', '1')));
    criar('span', demo.mentira ? 'motor: de mentira (demo)' : 'motor: regras/', topo);
    const ajuda = criar('div', '', painel);
    ajuda.className = 'ajuda';
    ajuda.innerHTML = 'Leque: clique no comando · Alvo: A/D ou mouse, Enter/Espaço/clique confirma, Esc volta<br>' +
      'Ataque: <b>Espaço/Enter/clique</b> quando o anel fecha · Defesa: <b>F</b> apara (janela curta), <b>Espaço</b> esquiva (janela larga)<br>' +
      'Cutscene: Espaço pula · <b>V</b> troca o estilo dos personagens';
    return;
  }

  const t = await iniciarTreino(ctx, { cenario, rodar: ligar });
  const topo = montarTopo('TREINO');
  botao('voltar à batalha', topo, () => ir((p) => p.delete('treino')));
  const linha = criar('div', '', painel);
  linha.className = 'linha';
  const cutin = caixa('cut-in', linha);
  const cutscene = caixa('cutscene', linha);
  const timing = caixa('medir timing', linha);
  const inverter = caixa('boneco ataca (defesa)', linha);
  criar('span', 'golpes', linha);
  const golpes = seletor(['1', '2', '3', '4', '5'], '1', linha, () => {});
  criar('span', 'câmera', linha);
  const camera = seletor(['auto', ...CAMERAS], 'auto', linha, () => {});
  let ultimo: { familia: FamiliaAnim; elemento: Elemento } = { familia: 'corte', elemento: 'indra' };
  const tocar = (extra: Partial<PedidoTreino> = {}) => {
    void t.tocar({
      ...ultimo, cutin: cutin.checked, cutscene: cutscene.checked, timing: timing.checked, bonecoAtaca: inverter.checked,
      golpes: Number(golpes.value), camera: camera.value === 'auto' ? undefined : (camera.value as CameraAnim), ...extra,
    });
  };
  const linha2 = criar('div', '', painel);
  linha2.className = 'linha';
  botao('▶ cut-in', linha2, () => tocar({ cutin: true, cutscene: false }));
  botao('▶ cutscene', linha2, () => tocar({ cutscene: true }));
  botao('quebra', linha2, () => void t.alternarQuebra());
  botao('limpar forma/domínio', linha2, () => void t.limpar());
  const rotulo = criar('span', 'último: corte · indra', linha2);

  // grade famílias × elementos
  const tabela = criar('table', '', painel);
  const cab = criar('tr', '', criar('thead', '', tabela));
  criar('th', '', cab);
  for (const el of ELEMENTOS) criar('th', el.slice(0, 3), cab).title = el;
  const corpo = criar('tbody', '', tabela);
  for (const familia of LISTA_FAMILIAS) {
    const tr = criar('tr', '', corpo);
    criar('th', familia, tr);
    for (const elemento of ELEMENTOS) {
      const b = botao('', criar('td', '', tr), () => {
        ultimo = { familia, elemento };
        rotulo.textContent = `último: ${familia} · ${elemento}`;
        tocar();
      });
      b.style.background = ESTILOS_ELEMENTO[elemento].cor;
      b.title = `${familia} · ${elemento}`;
    }
  }
  const ajuda = criar('div', 'Clique numa célula para tocar a família (linha) no elemento (coluna). Espaço/Enter/clique = ataque · F = aparar · Espaço = esquivar · V = estilo', painel);
  ajuda.className = 'ajuda';
}

principal().catch((e) => {
  console.error(e);
  const erro = document.getElementById('erro') as HTMLDivElement;
  erro.style.display = 'flex';
  erro.textContent = `A demo de batalha não abriu:\n${(e as Error).stack ?? e}`;
});
