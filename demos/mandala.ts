// Demo da mandala: grafo real (ou sintético, enquanto os setores estão sendo escritos), seletor de personagem
// e aprendizado local (desconta XP e marca o nó).
import { SETORES, VINCULOS, type Elemento, type Ficha, type Grafo, type NoGrafo, type Setor, type Vinculo } from '../shared/tipos';
import { fichasExemplo } from '../shared/exemplos';
import { grafo as grafoReal } from '../grafo';
import { criarUI, layoutMandala } from '../cliente/ui';

/** ~130 nós: 10 por setor (duas cadeias, infusão, fusão, maestria, ápice, domínio) e duplas entre Vínculos vizinhos. */
function grafoSintetico(): Grafo {
  const nos: NoGrafo[] = [];
  const XP = [0, 12, 25, 40, 70, 110, 180];
  const add = (n: Partial<NoGrafo> & Pick<NoGrafo, 'id' | 'nome' | 'setor' | 'ramo' | 'tipo' | 'grau' | 'rel' | 'requer'>) => {
    const elemento: Elemento = n.setor === 'marcial' ? 'fis' : n.setor;
    nos.push({ desc: 'Nó de demonstração: o texto definitivo vem do agente de narrativa.', xp: XP[n.grau], elemento, ...n });
  };
  for (const s of SETORES) {
    const N = s[0].toUpperCase() + s.slice(1);
    add({ id: `${s}-golpe`, nome: `Golpe de ${N}`, setor: s, ramo: 'Ofensiva', tipo: 'ataque', grau: 1, rel: 'raiz', requer: [], poder: 10, attr: 'FOR', alvo: 'inimigo', custo: { aura: 3 } });
    add({ id: `${s}-golpe-2`, nome: `Golpe Duplo de ${N}`, setor: s, ramo: 'Ofensiva', tipo: 'ataque', grau: 2, rel: 'evolucao', requer: [`${s}-golpe`], poder: 16, golpes: 2, alvo: 'inimigo', custo: { aura: 6 } });
    add({ id: `${s}-golpe-3`, nome: `Tormenta de ${N}`, setor: s, ramo: 'Ofensiva', tipo: 'ataque', grau: 3, rel: 'evolucao', requer: [`${s}-golpe-2`], poder: 22, alvo: 'inimigos', custo: { aura: 10 }, efeitos: [{ t: 'quebra', v: 10 }, { t: 'empurrar', v: 20 }] });
    add({ id: `${s}-gelido`, nome: `${N} Gélido`, setor: s, ramo: 'Ofensiva', tipo: 'ataque', grau: 4, rel: 'infusao', infusao: 'frio', requer: [`${s}-golpe-3`], poder: 30, alvo: 'inimigo', custo: { aura: 14 }, efeitos: [{ t: 'cond', cond: 'congelado', turnos: 1, chance: 40 }] });
    add({ id: `${s}-guarda`, nome: `Guarda de ${N}`, setor: s, ramo: 'Corpo', tipo: 'suporte', grau: 1, rel: 'raiz', requer: [], alvo: 'self', custo: { aura: 3 }, efeitos: [{ t: 'cond', cond: 'defUp', turnos: 3, em: 'self' }] });
    add({ id: `${s}-forma`, nome: `Manto de ${N}`, setor: s, ramo: 'Corpo', tipo: 'forma', grau: 2, rel: 'derivada', requer: [`${s}-guarda`], alvo: 'self', custo: { aura: 5 }, forma: { turnos: 3, mods: { atk: 6, agi: 5 }, dreno: { rec: 'aura', v: 2 } } });
    add({ id: `${s}-maestria`, nome: `Maestria de ${N}`, setor: s, ramo: 'Corpo', tipo: 'passiva', grau: 3, rel: 'maestria', requer: [`${s}-golpe`], requerUm: [`${s}-forma`, `${s}-golpe-2`], passiva: { amplia: { no: `${s}-golpe`, poder: 4 }, mods: { crit: 5 } } });
    add({ id: `${s}-fusao`, nome: `Fusão de ${N}`, setor: s, ramo: 'Corpo', tipo: s === 'oculto' || s === 'tsukuyomi' ? 'mental' : 'cura', grau: 4, rel: 'fusao', requer: [`${s}-golpe-3`, `${s}-forma`], alvo: 'aliados', custo: { aura: 12, san: 2 }, efeitos: [{ t: 'ganhar', rec: 'hp', v: 20, em: 'aliados' }, { t: 'purificar', em: 'aliados' }] });
    add({ id: `${s}-apice`, nome: `Ápice de ${N}`, setor: s, ramo: 'Ofensiva', tipo: 'ataque', grau: 5, rel: 'evolucao', requer: [`${s}-gelido`], limite: true, poder: 48, alvo: 'inimigos', efeitos: [{ t: 'certeiro' }, { t: 'perfurar', pct: 30 }] });
    add({ id: `${s}-dominio`, nome: `Domínio de ${N}`, setor: s, ramo: 'Corpo', tipo: 'dominio', grau: 6, rel: 'derivada', requer: [`${s}-fusao`], despertar: true, alvo: 'campo', custo: { aura: 20 }, dominio: { turnos: 3, aliados: { atk: 8 }, inimigos: { def: -5 }, pulso: [{ t: 'perder', rec: 'san', v: 2 }] } });
  }
  const pares: [Vinculo, Vinculo][] = [['indra', 'fuhaku'], ['fuhaku', 'hiruko'], ['hiruko', 'indra'], ['kagutsuchi', 'atlas'], ['susanoo', 'tsukuyomi'], ['amaterasu', 'shukketsu']];
  for (const [a, b] of pares) {
    for (const [x, y] of [[a, b], [b, a]] as [Vinculo, Vinculo][]) {
      add({ id: `${x}-dupla-${y}`, nome: `Dupla ${x[0].toUpperCase() + x.slice(1)} × ${y[0].toUpperCase() + y.slice(1)}`, setor: x, ramo: 'Ofensiva', tipo: 'ataque', grau: 3, rel: 'dupla', requer: [`${x}-golpe-2`], dupla: { parceiro: `${y}-dupla-${x}` }, poder: 26, alvo: 'inimigo', custo: { aura: 9 } });
    }
  }
  const porId: Record<string, NoGrafo> = {};
  const filhos: Record<string, string[]> = {};
  for (const no of nos) {
    porId[no.id] = no;
    filhos[no.id] ??= [];
    for (const pai of [...no.requer, ...(no.requerUm ?? [])]) (filhos[pai] ??= []).push(no.id);
  }
  const ramos = SETORES.flatMap((st) => ['Ofensiva', 'Corpo'].map((ramo) => ({ setor: st, ramo, tema: `Linha de demonstração de ${st}.`, progressao: 'Do golpe simples ao ápice, um elo por vez.' })));
  return { ramos, nos, porId, filhos, pos: layoutMandala(nos) };
}

const sintetico = grafoReal.nos.length < 30;
const g: Grafo = sintetico ? grafoSintetico() : grafoReal;
let fichas: Ficha[] = fichasExemplo(g);
if (sintetico) {
  // no grafo sintético os nomes do kit não existem: começa com as raízes e XP para brincar
  fichas = fichas.map((f) => ({ ...f, xp: f.xp + 150, nos: ['marcial-golpe', ...f.vinculos.flatMap((v) => [`${v}-golpe`, `${v}-guarda`])] }));
}
let atual = fichas[0]?.id ?? '';

const ui = criarUI(document.getElementById('ui') as HTMLElement);
const seletor = document.getElementById('seletor') as HTMLElement;
const ficha = (): Ficha | undefined => fichas.find((f) => f.id === atual);
const trocar = (f: Ficha): void => {
  fichas = fichas.map((x) => (x.id === f.id ? f : x));
};

function abrir(): void {
  const f = ficha();
  if (!f) return;
  ui.grafo({
    grafo: g,
    ficha: f,
    grupo: fichas,
    aoAprender(id) {
      const no = g.porId[id];
      const eu = ficha();
      if (!no || !eu || eu.nos.includes(id)) return;
      if (eu.xp < no.xp) return ui.aviso(`XP insuficiente para ${no.nome}`);
      trocar({ ...eu, xp: eu.xp - no.xp, xpGasto: eu.xpGasto + no.xp, nos: [...eu.nos, id] });
      ui.aviso(`${eu.nome} aprendeu ${no.nome} (−${no.xp} XP)`);
      abrir();
    },
    aoFechar() {
      ui.grafo(null);
      seletor.hidden = true;
    },
  });
  seletor.hidden = false;
  desenharSeletor();
}

function desenharSeletor(): void {
  seletor.replaceChildren();
  for (const f of fichas) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = f.nome;
    b.setAttribute('aria-pressed', String(f.id === atual));
    b.onclick = () => {
      atual = f.id;
      abrir();
    };
    seletor.append(b);
  }
  const xp = document.createElement('button');
  xp.type = 'button';
  xp.textContent = '+50 XP';
  xp.onclick = () => {
    const f = ficha();
    if (f) trocar({ ...f, xp: f.xp + 50 });
    abrir();
  };
  const desp = document.createElement('button');
  desp.type = 'button';
  desp.textContent = 'Despertar';
  desp.title = 'Concede o Despertar dos Vínculos da ficha (libera os Domínios)';
  desp.onclick = () => {
    const f = ficha();
    if (f) trocar({ ...f, despertares: [...new Set([...f.despertares, ...f.vinculos])] });
    ui.aviso('Despertar concedido');
    abrir();
  };
  const lib = document.createElement('button');
  lib.type = 'button';
  lib.textContent = 'Liberar elementos';
  lib.title = 'Simula o mestre: libera (ou tranca de novo) as linhas seladas de todos os Vínculos alheios';
  lib.onclick = () => {
    const f = ficha();
    if (!f) return;
    const tem = (f.liberados?.length ?? 0) > 0;
    trocar({ ...f, liberados: tem ? [] : VINCULOS.filter((v) => !f.vinculos.includes(v)) });
    ui.aviso(tem ? 'Linhas seladas de novo' : 'Linhas de infusão liberadas pelo mestre');
    abrir();
  };
  const nota = document.createElement('small');
  const semSetor = (VINCULOS as Setor[]).filter((s) => !g.nos.some((n) => n.setor === s)).length;
  nota.textContent = sintetico
    ? `grafo sintético (${g.nos.length} nós): o real tem ${grafoReal.nos.length}`
    : `grafo real: ${g.nos.length} nós${semSetor ? ` · ${semSetor} Vínculo(s) ainda vazios` : ''}`;
  seletor.append(xp, desp, lib, nota);
}

document.getElementById('reabrir')?.addEventListener('click', abrir);
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyG' && seletor.hidden) abrir();
});
abrir();
