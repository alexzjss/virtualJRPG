// Demo offline da batalha: jogável do começo ao fim com o condutor local, mais o painel de depuração
// (?treino=1) que toca qualquer família × elemento num boneco de treino, com grau, Forma numerada, Choque, Voto, fala,
// invocação e estágios. Parâmetros: ?cenario=<tema>&treino=1&mentira=1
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
  // gancho de captura: window.__btPausa = true congela a cena no quadro atual
  const pausada = () => !!(window as unknown as { __btPausa?: boolean }).__btPausa;
  const ligar = (cena: Parameters<typeof rodar>[1]) => rodar(ctx, { ...cena, atualizar: (dt: number) => cena.atualizar(pausada() ? 0 : dt) });

  if (!treino) {
    const demo = await iniciarBatalhaDemo(ctx, { cenario, rodar: ligar, forcarMentira: params.has('mentira') });
    const topo = montarTopo('BATALHA');
    painel.classList.add('fechado');
    botao('reiniciar', topo, () => location.reload());
    botao('treino de animações', topo, () => ir((p) => p.set('treino', '1')));
    criar('span', demo.mentira ? 'motor: de mentira (demo)' : 'motor: regras/', topo);
    const ajuda = criar('div', '', painel);
    ajuda.className = 'ajuda';
    ajuda.innerHTML = 'Menu em arco: clique no comando · Alvo: A/D ou mouse, Enter/Espaço/clique confirma, Esc volta<br>' +
      'QTE: aperte o botão mostrado (<b>W A S D · J K L</b>) quando o aro toca o disco · Defesa: <b>J</b> apara, <b>K</b> esquiva (o botão indicado)<br>' +
      'Choque: martele <b>L</b> · Título e cutscene: Espaço pula · <b>V</b> troca o estilo dos personagens';
    (window as unknown as { __batalha?: unknown }).__batalha = demo;
    return;
  }

  const t = await iniciarTreino(ctx, { cenario, rodar: ligar, heroi: Number(params.get('heroi') ?? 0) });
  // gancho de depuração e de captura: window.__treino.tocar({ familia, elemento, grau, numero, ... })
  (window as unknown as { __treino?: unknown }).__treino = t;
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
  criar('span', 'grau', linha);
  const grau = seletor(['auto', '1', '2', '3', '4', '5', '6'], 'auto', linha, () => {});
  criar('span', 'forma nº', linha);
  const numero = seletor(['–', '1', '2', '3', '4', '5', '6', '7'], '–', linha, () => {});
  criar('span', 'choque', linha);
  const choque = seletor(['–', 'ia', 'livre', 'forcado'], '–', linha, () => {});
  criar('span', 'câmera', linha);
  const camera = seletor(['auto', ...CAMERAS], 'auto', linha, () => {});
  let ultimo: { familia: FamiliaAnim; elemento: Elemento } = { familia: 'corte', elemento: 'indra' };
  const tocar = (extra: Partial<PedidoTreino> = {}) => {
    void t.tocar({
      ...ultimo, cutin: cutin.checked, cutscene: cutscene.checked, timing: timing.checked, bonecoAtaca: inverter.checked,
      golpes: Number(golpes.value), camera: camera.value === 'auto' ? undefined : (camera.value as CameraAnim),
      grau: grau.value === 'auto' ? undefined : Number(grau.value), numero: numero.value === '–' ? undefined : Number(numero.value),
      choque: choque.value === '–' ? undefined : (choque.value as PedidoTreino['choque']), ...extra,
    });
  };
  const linha2 = criar('div', '', painel);
  linha2.className = 'linha';
  botao('▶ cut-in', linha2, () => tocar({ cutin: true, cutscene: false }));
  botao('▶ cutscene', linha2, () => tocar({ cutscene: true }));
  botao('quebra', linha2, () => void t.alternarQuebra());
  botao('voto', linha2, () => void t.evento('voto'));
  botao('fala', linha2, () => void t.evento('fala'));
  botao('invocar', linha2, () => void t.evento('entrou'));
  botao('dispensar', linha2, () => void t.evento('saiu'));
  for (const e of [1, 2, 3]) botao(`estágio ${e}`, linha2, () => tocar({ familia: 'forma', estagio: e, cutin: false, cutscene: false }));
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
  const ajuda = criar('div', 'Clique numa célula para tocar a família (linha) no elemento (coluna). Com "medir timing": QTE de ataque (W A S D · J K L); com "boneco ataca": defesa J/K; Choque: martelar L · V = estilo', painel);
  ajuda.className = 'ajuda';
}

principal().catch((e) => {
  console.error(e);
  const erro = document.getElementById('erro') as HTMLDivElement;
  erro.style.display = 'flex';
  erro.textContent = `A demo de batalha não abriu:\n${(e as Error).stack ?? e}`;
});
