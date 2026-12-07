// Demo do áudio: um botão por efeito e por faixa, com a origem de cada nome (arquivo ou síntese),
// volume geral, mudo e medição das receitas num OfflineAudioContext.
import {
  NOMES_ARQUIVO, NOMES_FX, NOMES_MUSICA, definirVolume, estadoAudio, medirReceita, mudo, musicaAtual, origemSom, pararSom,
  tocarMusica, tocarSom, volume,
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
  if (o.arquivo) return `arquivo · ${o.arquivo}`;
  return o.sintese ? 'síntese' : 'silêncio';
}
function secao(titulo: string, nota: string, nomes: string[], tocar: (nome: string, sintese: boolean) => void, musica = false): void {
  const grade = el('div', { className: 'grade' });
  for (const nome of nomes) {
    const o = origemSom(nome);
    const principal = el('button', { className: 'nome' }, [nome, el('small', { textContent: origem(nome) })]);
    principal.dataset.som = nome;
    principal.addEventListener('click', () => { tocar(nome, false); pintar(); });
    const cartao = el('div', { className: 'som' }, [principal]);
    // quando o nome vem de arquivo e também tem receita, o segundo botão toca só a receita
    if (o.arquivo && o.sintese && !musica) {
      const s = el('button', { className: 'sint', textContent: 'síntese', title: 'toca a receita sintetizada' });
      s.addEventListener('click', () => tocar(nome, true));
      cartao.append(s);
    }
    if (musica) cartoesMusica.set(nome, cartao);
    grade.append(cartao);
  }
  lista.append(el('h2', {}, [titulo, el('small', { textContent: nota })]), grade);
}
const fx = (nome: string, sintese: boolean) => tocarSom(nome, { sintese });
const de = (teste: (n: string) => boolean) => NOMES_FX.filter(teste);
const eCombate = (n: string) => !n.startsWith('fx/el-') && !n.startsWith('fx/qte-') && !n.startsWith('fx/ui-') && n !== 'fx/martelar' && n !== 'fx/cutin' && n !== 'fx/titulo-forma';

secao('Trilha', 'crossfade de 1,2 s · pedir a mesma faixa não reinicia', NOMES_MUSICA, (n) => tocarMusica(n), true);
secao('Combate', 'barramento fx · até 12 vozes', de(eCombate), fx);
secao('Elementos', 'fx/el-<elemento>', de((n) => n.startsWith('fx/el-')), fx);
secao('QTE e cortes', '', de((n) => n.startsWith('fx/qte-') || n === 'fx/martelar' || n === 'fx/cutin' || n === 'fx/titulo-forma'), fx);
secao('Interface', 'barramento ui', de((n) => n.startsWith('fx/ui-')), fx);
secao('Ambiências', 'arquivos em laço · clique de novo para parar', NOMES_ARQUIVO.filter((n) => n.startsWith('amb/')), (n) => {
  if (lacosLigados.delete(n)) pararSom(n);
  else { lacosLigados.add(n); tocarSom(n, { laco: true }); }
}, true);
secao('Gravações avulsas', 'nomes antigos, ainda chamados pelas cenas', NOMES_ARQUIVO.filter((n) => n.startsWith('fx/') && !NOMES_FX.includes(n)), fx);
pintar();

// ---------- medição ----------
export interface Medida { nome: string; pico: number; rms: number; dur: number }
async function medirTodas(): Promise<Medida[]> {
  const saida: Medida[] = [];
  for (const nome of [...NOMES_FX, ...NOMES_MUSICA]) {
    const m = await medirReceita(nome);
    if (m) saida.push({ nome, ...m });
  }
  return saida;
}
const medicao = document.getElementById('medicao') as HTMLElement;
(document.getElementById('medir') as HTMLButtonElement).addEventListener('click', async () => {
  medicao.textContent = 'Medindo…';
  const linhas = await medirTodas();
  const tabela = el('table', {}, [el('tr', {}, ['nome', 'pico', 'RMS', 'duração', ''].map((t) => el('th', { textContent: t })))]);
  for (const m of linhas) {
    const ruim = m.pico >= 0.98 ? 'estoura' : m.pico < 0.05 ? 'quase mudo' : '';
    tabela.append(el('tr', {}, [
      el('td', { textContent: m.nome }), el('td', { textContent: m.pico.toFixed(3), className: ruim ? 'ruim' : 'bom' }),
      el('td', { textContent: m.rms.toFixed(3) }), el('td', { textContent: `${m.dur.toFixed(2)} s` }), el('td', { textContent: ruim, className: 'ruim' }),
    ]));
  }
  medicao.replaceChildren(tabela);
});

// para a verificação automática (CDP)
(window as unknown as { __som: unknown }).__som = { medirTodas, tocarSom, tocarMusica, estadoAudio, musicaAtual, origemSom };
