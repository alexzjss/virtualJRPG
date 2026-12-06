// UI em DOM — implementação mínima e sem enfeite de TODOS os métodos do contrato.
// O agente de UI substitui o visual (leque de tinta, dado, mandala, painel do mestre) mantendo as assinaturas.
import type { OpcaoComando } from '../../shared/tipos';
import type { UI } from '../nucleo/contratos';
import './ui.css';

function div(classe = '', texto = ''): HTMLDivElement {
  const d = document.createElement('div');
  if (classe) d.className = classe;
  if (texto) d.textContent = texto;
  return d;
}

export function criarUI(raiz: HTMLElement): UI {
  raiz.classList.add('vj-ui');
  const hud = div('vj-hud');
  const painelBatalha = div('vj-batalha escondido');
  const modal = div('vj-modal escondido');
  const lequeEl = div('vj-leque escondido');
  const dialogoEl = div('vj-dialogo escondido');
  const topo = div('vj-topo');
  raiz.append(hud, painelBatalha, modal, lequeEl, dialogoEl, topo);

  let resolveLeque: ((o: OpcaoComando | null) => void) | null = null;

  const mostrarBreve = (el: HTMLElement, ms: number) =>
    new Promise<void>((resolve) => {
      raiz.append(el);
      setTimeout(() => {
        el.remove();
        resolve();
      }, ms);
    });

  const fecharLequeInterno = (o: OpcaoComando | null) => {
    lequeEl.classList.add('escondido');
    lequeEl.replaceChildren();
    const r = resolveLeque;
    resolveLeque = null;
    r?.(o);
  };

  return {
    mundo(d) {
      hud.replaceChildren();
      if (!d) return;
      hud.append(div('vj-zona', d.zona));
      for (const f of d.grupo) hud.append(div('vj-membro', `${f.nome} · hp ${f.hp}`));
      if (d.dica) hud.append(div('vj-dica', d.dica));
    },

    dialogo(texto, quem) {
      if (!texto) {
        dialogoEl.classList.add('escondido');
        dialogoEl.replaceChildren();
        return Promise.resolve();
      }
      dialogoEl.replaceChildren();
      if (quem) dialogoEl.append(div('vj-quem', quem));
      dialogoEl.append(div('vj-texto', texto));
      dialogoEl.classList.remove('escondido');
      return new Promise((r) => setTimeout(r, 1200));
    },

    batalha(d) {
      painelBatalha.classList.toggle('escondido', !d);
      painelBatalha.replaceChildren();
      if (!d) return;
      painelBatalha.append(div('vj-fila', `fila: ${d.fila.join(' → ')}`));
      for (const c of d.estado.combatentes) {
        const linha = div(`vj-combatente${c.id === d.meuId ? ' eu' : ''}${c.vivo ? '' : ' caido'}`);
        linha.append(div('vj-nome', `${c.nome}${c.quebrado ? ' (quebrado)' : ''}`));
        const barra = div('vj-barra');
        const fill = div('vj-fill');
        fill.style.width = `${Math.max(0, Math.min(100, (c.hp / c.hpMax) * 100))}%`;
        barra.append(fill);
        linha.append(barra);
        linha.append(
          div('vj-nums', `hp ${c.hp}/${c.hpMax} · aura ${c.aura}/${c.auraMax} · san ${c.san}/${c.sanMax} · lim ${c.limite}`),
        );
        if (c.quebraMax) {
          const qb = div('vj-barra quebra');
          const qf = div('vj-fill');
          qf.style.width = `${Math.max(0, Math.min(100, ((c.quebra ?? 0) / c.quebraMax) * 100))}%`;
          qb.append(qf);
          linha.append(qb);
        }
        painelBatalha.append(linha);
      }
    },

    leque(d) {
      fecharLequeInterno(null);
      lequeEl.replaceChildren();
      lequeEl.classList.remove('escondido');
      const p = d.ancoraTela();
      lequeEl.style.left = `${p.x}px`;
      lequeEl.style.top = `${p.y}px`;
      return new Promise<OpcaoComando | null>((resolve) => {
        resolveLeque = resolve;
        for (const op of d.opcoes) {
          const b = document.createElement('button');
          b.textContent = op.nome + (op.custo?.aura ? ` (${op.custo.aura} aura)` : '');
          b.disabled = !op.usavel;
          if (op.motivo) b.title = op.motivo;
          b.onclick = () => fecharLequeInterno(op);
          lequeEl.append(b);
        }
        const cancelar = document.createElement('button');
        cancelar.textContent = 'cancelar';
        cancelar.onclick = () => fecharLequeInterno(null);
        lequeEl.append(cancelar);
      });
    },

    fecharLeque() {
      fecharLequeInterno(null);
    },

    dado(d) {
      return mostrarBreve(div(`vj-dado ${d.res}`, `${d.quem}: d100 ${d.d100} (≤${d.chance}) → ${d.res}`), 900);
    },

    numero(d) {
      const n = div(`vj-numero ${d.tipo}`, d.texto);
      n.style.left = `${d.x}px`;
      n.style.top = `${d.y}px`;
      void mostrarBreve(n, 900);
    },

    faixa(nome, elemento) {
      const f = div('vj-faixa', nome);
      f.dataset.elemento = elemento;
      topo.append(f);
      setTimeout(() => f.remove(), 1300);
    },

    anelTiming(d) {
      raiz.querySelector('.vj-anel')?.remove();
      if (!d) return;
      const a = div(`vj-anel ${d.tipo}`);
      a.style.left = `${d.x}px`;
      a.style.top = `${d.y}px`;
      a.style.animationDuration = `${d.duracaoMs}ms`;
      raiz.append(a);
      setTimeout(() => a.remove(), d.duracaoMs + 80);
    },

    grafo(d) {
      modal.classList.toggle('escondido', !d);
      modal.replaceChildren();
      if (!d) return;
      modal.append(div('vj-titulo', `mandala · ${d.ficha.nome} · xp ${d.ficha.xp}`));
      const lista = div('vj-nos');
      if (d.grafo.nos.length === 0) lista.append(div('vj-no', '(grafo vazio — nós em construção)'));
      for (const no of d.grafo.nos.slice(0, 80)) {
        const l = div('vj-no', `${no.nome} — ${no.setor} · grau ${no.grau} · ${no.xp} xp`);
        l.onclick = () => d.aoAprender(no.id);
        lista.append(l);
      }
      const fechar = document.createElement('button');
      fechar.textContent = 'fechar';
      fechar.onclick = () => d.aoFechar();
      modal.append(lista, fechar);
    },

    mestre(d) {
      modal.classList.toggle('escondido', !d);
      modal.replaceChildren();
      if (!d) return;
      modal.append(div('vj-titulo', 'painel do mestre'));
      const lista = div('vj-nos');
      if (d.inimigos.length === 0) lista.append(div('vj-no', '(bestiário vazio)'));
      for (const i of d.inimigos) lista.append(div('vj-no', `${i.nome} (${i.id})`));
      modal.append(lista);
    },

    aviso(texto) {
      const a = div('vj-aviso', texto);
      raiz.append(a);
      setTimeout(() => a.remove(), 2500);
    },

    resultado(d) {
      if (!d) return Promise.resolve();
      return mostrarBreve(div('vj-resultado', `${d.vitoria ? 'vitória' : 'derrota'} · +${d.xp} xp`), 1500);
    },
  };
}
