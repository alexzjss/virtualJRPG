// Demo do áudio: um botão por efeito e por faixa, com os arquivos de cada nome, volume geral, mudo
// e a conferência de que todo nome toca um arquivo (nenhum fica em silêncio por falta).
import {
  NOMES_ARQUIVO, NOMES_FX, NOMES_MUSICA, definirVolume, estadoAudio, mudo, musicaAtual, origemSom, pararSom, preCarregar,
  tocarMusica, tocarSom, verificarArquivos, volume,
} from '../cliente/nucleo/som';

const lista = document.getElementById('lista') as HTMLElement;
const barra = document.getElementById('barra') as HTMLElement;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, filhos: (Node | string)[] = []): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}

// ---------- barra: estado, volume, mudo, silêncio ----------
const estado = el('span', { id: 'estado' });
const faixaVolume = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(volume()) });
faixaVolume.addEventListener('input', () => definirVolume(Number(faixaVolume.value)));
const caixaMudo = el('input', { type: 'checkbox', checked: mudo() });
caixaMudo.addEventListener('change', () => { mudo(caixaMudo.checked); });
const calar = el('button', { className: 'acao', textContent: 'Silêncio' });
barra.append(estado, el('label', {}, ['Volume', faixaVolume]), el('label', {}, [caixaMudo, 'Mudo']), calar);

const ROTULO = { 'sem-gesto': 'Dormindo. Toque em qualquer botão.', ativo: 'Desperto', suspenso: 'Suspenso' } as const;
const cartoesMusica = new Map<string, HTMLElement>();
const lacosLigados = new Set<string>();
function pintar(): void {
  const m = musicaAtual();
  estado.textContent = `${ROTULO[estadoAudio()]}${m ? ` · ${m}` : ''}`;
  for (const [nome, cartao] of cartoesMusica) cartao.classList.toggle('ativa', nome === m || lacosLigados.has(nome));
}
setInterval(pintar, 300);
calar.addEventListener('click', () => {
  tocarMusica(null);
  for (const n of lacosLigados) pararSom(n);
  lacosLigados.clear();
  pintar();
});

// ---------- seções ----------
function origem(nome: string): string {
  const o = origemSom(nome);
  const base = o.arquivos.map((a) => a.split('/').pop()).join(' · ');
  return o.laco ? `${base} · laço ${o.laco[0].toFixed(1)}–${o.laco[1].toFixed(1)} s` : base;
}
function secao(titulo: string, nota: string, nomes: string[], tocar: (nome: string) => void, musica = false): void {
  const grade = el('div', { className: 'grade' });
  for (const nome of nomes) {
    const principal = el('button', { className: 'nome' }, [nome, el('small', { textContent: origem(nome) })]);
    principal.dataset.som = nome;
    principal.addEventListener('click', () => { tocar(nome); pintar(); });
    const cartao = el('div', { className: 'som' }, [principal]);
    if (musica) cartoesMusica.set(nome, cartao);
    grade.append(cartao);
  }
  lista.append(el('h2', {}, [titulo, el('small', { textContent: nota })]), grade);
}
const fx = (nome: string) => tocarSom(nome);
const de = (teste: (n: string) => boolean) => NOMES_FX.filter(teste);
const eCombate = (n: string) => !n.startsWith('fx/el-') && !n.startsWith('fx/qte-') && !n.startsWith('fx/ui-') && n !== 'fx/martelar' && n !== 'fx/cutin' && n !== 'fx/titulo-forma';

secao('Trilha', 'crossfade de 1,2 s · pedir a mesma faixa não reinicia · laço sem emenda', NOMES_MUSICA, (n) => tocarMusica(n), true);
secao('Combate', 'barramento fx · até 12 vozes · gravações alternadas e altura ±4%', de(eCombate), fx);
secao('Elementos', 'fx/el-<elemento>', de((n) => n.startsWith('fx/el-')), fx);
secao('QTE e cortes', '', de((n) => n.startsWith('fx/qte-') || n === 'fx/martelar' || n === 'fx/cutin' || n === 'fx/titulo-forma'), fx);
secao('Interface', 'barramento ui', de((n) => n.startsWith('fx/ui-')), fx);
secao('Ambiências', 'arquivos em laço · clique de novo para parar', NOMES_ARQUIVO.filter((n) => n.startsWith('amb/')), (n) => {
  if (lacosLigados.delete(n)) pararSom(n);
  else { lacosLigados.add(n); tocarSom(n, { laco: true }); }
}, true);
const usados = new Set(NOMES_FX.flatMap((n) => origemSom(n).arquivos));
secao('Gravações avulsas', 'nomes antigos, ainda chamados pelas cenas', NOMES_ARQUIVO.filter((n) => n.startsWith('fx/') && !usados.has(`${n}.mp3`)), fx);
pintar();

// ---------- conferência ----------
export interface Conferido { nome: string; caminho: string; ok: boolean; dur: number }
async function conferirTodos(): Promise<Conferido[]> {
  return verificarArquivos([...NOMES_FX, ...NOMES_MUSICA, ...NOMES_ARQUIVO]);
}
const medicao = document.getElementById('medicao') as HTMLElement;
(document.getElementById('medir') as HTMLButtonElement).addEventListener('click', async () => {
  medicao.textContent = 'Conferindo…';
  const linhas = await conferirTodos();
  const faltam = linhas.filter((l) => !l.ok);
  const tabela = el('table', {}, [el('tr', {}, ['nome', 'arquivo', 'duração', ''].map((t) => el('th', { textContent: t })))]);
  for (const m of [...faltam, ...linhas.filter((l) => l.ok)]) {
    tabela.append(el('tr', {}, [
      el('td', { textContent: m.nome }), el('td', { textContent: m.caminho }),
      el('td', { textContent: `${m.dur.toFixed(2)} s`, className: m.ok ? 'bom' : 'ruim' }),
      el('td', { textContent: m.ok ? '' : 'falta', className: 'ruim' }),
    ]));
  }
  medicao.replaceChildren(el('p', { textContent: faltam.length ? `${faltam.length} sem arquivo.` : `Todos os ${linhas.length} arquivos tocam.` }), tabela);
});

// para a verificação automática (CDP)
(window as unknown as { __som: unknown }).__som = { conferirTodos, preCarregar, tocarSom, tocarMusica, estadoAudio, musicaAtual, origemSom };
