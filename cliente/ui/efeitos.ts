// Peças curtas por cima da cena: dado d100, números de dano, faixa da técnica, falas, avisos,
// resultado da batalha e caixa de diálogo. Nada aqui segura a entrada por mais que o necessário.
import {
  KANJI_ELEMENTO, NOME_SETOR, SUAVE, type Teclado, classe, corElemento, criarDivisor, criarTecla, div, ehConfirmar, el, nomeForma, paraRaiz,
  som, tecnicaPorNome, texto,
} from './base';

type Res = 'critico' | 'acerto' | 'falha' | 'desastre';
const CARIMBO: Record<Res, string> = { critico: 'Crítico', acerto: 'Acerto', falha: 'Falha', desastre: 'Desastre' };

// ---------- dado d100 ----------
export function criarDado(raiz: HTMLElement, teclado: Teclado) {
  let encerrarAtual: (() => void) | null = null;

  return function dado(d: { d100: number; chance: number; res: Res; quem: string }): Promise<void> {
    encerrarAtual?.();
    const valor = Math.max(1, Math.min(100, Math.round(d.d100)));
    const dez = valor === 100 ? 0 : Math.floor(valor / 10);
    const uni = valor % 10;

    const caixa = div(`vj-dado ${d.res}`);
    const quem = div('vj-dd-quem', d.quem);
    const dados = div('vj-dd-dados');
    const d1 = div('vj-d10 dezena');
    const n1 = el('span', '', '0');
    d1.append(n1);
    const d2 = div('vj-d10 unidade');
    const n2 = el('span', '', '0');
    d2.append(n2);
    dados.append(d1, d2);
    const chance = div('vj-dd-chance');
    chance.append(el('small', '', 'd100 · precisa'), el('b', '', `≤ ${Math.round(d.chance)}`));
    const carimbo = div('vj-dd-carimbo', CARIMBO[d.res] ?? String(d.res));
    caixa.append(quem, dados, chance, carimbo);
    raiz.append(caixa);
    caixa.animate({ translate: ['24px 0', '0 0'], opacity: [0, 1] }, { duration: 140, easing: SUAVE });

    const T_DEZ = 480;
    const T_UNI = 660;
    const T_FIM = 900;
    return new Promise<void>((resolve) => {
      const inicio = performance.now();
      let quadro = 0;
      let fase = 0; // 0 girando, 1 dezena parada, 2 tudo parado
      let feito = false;
      let ultimoGiro = 0;

      const parar = (qual: 1 | 2) => {
        if (qual === 1) {
          texto(n1, `${dez}`);
          d1.classList.add('parado');
        } else {
          texto(n2, `${uni}`);
          d2.classList.add('parado');
          caixa.classList.add('revelado');
        }
      };
      const terminar = () => {
        if (feito) return;
        feito = true;
        cancelAnimationFrame(quadro);
        clearTimeout(reserva);
        soltarTecla();
        soltarClique();
        if (fase < 1) parar(1);
        if (fase < 2) parar(2);
        fase = 2;
        if (encerrarAtual === remover) encerrarAtual = null;
        // some sozinho sem segurar quem espera a Promise
        const a = caixa.animate({ opacity: [1, 1, 0], translate: ['0 0', '0 0', '16px 0'] }, { duration: 620, easing: 'ease-in' });
        a.onfinish = a.oncancel = () => caixa.remove();
        resolve();
      };
      const remover = () => {
        terminar();
        caixa.remove();
      };
      encerrarAtual = remover;

      const passo = (agora: number) => {
        const t = agora - inicio;
        if (agora - ultimoGiro > 40) {
          ultimoGiro = agora;
          if (fase < 1) texto(n1, `${Math.floor(Math.random() * 10)}`);
          if (fase < 2) texto(n2, `${Math.floor(Math.random() * 10)}`);
        }
        if (fase < 1 && t >= T_DEZ) {
          fase = 1;
          parar(1);
        }
        if (fase < 2 && t >= T_UNI) {
          fase = 2;
          parar(2);
        }
        if (t >= T_FIM) return terminar();
        quadro = requestAnimationFrame(passo);
      };
      quadro = requestAnimationFrame(passo);
      // aba em segundo plano não roda requestAnimationFrame: garante o fim
      const reserva = setTimeout(terminar, T_FIM + 600);
      const soltarTecla = teclado.registrar(60, (e) => {
        if (!ehConfirmar(e)) return false;
        if (!e.repeat) terminar();
        return true;
      });
      const soltarClique = teclado.aoClicar(() => {
        if (performance.now() - inicio > 80) terminar();
      });
    });
  };
}

// ---------- números de dano ----------
type TipoNumero = 'dano' | 'critico' | 'fraqueza' | 'cura' | 'errou' | 'aparado' | 'esquivou' | 'quebra' | 'timing';
const PALAVRA: Partial<Record<TipoNumero, string>> = { errou: 'Errou', aparado: 'Aparado', esquivou: 'Esquivou', quebra: 'Quebra' };
const RACHADURA = '<svg viewBox="0 0 120 40" preserveAspectRatio="none"><path d="M2 22l18-6 9 9 14-15 10 13 13-9 9 12 15-10 12 8 16-5"/></svg>';

export function criarNumeros(raiz: HTMLElement) {
  const camada = div('vj-numeros');
  raiz.append(camada);
  let vez = 0;
  return function numero(d: { x: number; y: number; texto: string; tipo: TipoNumero }): void {
    const p = paraRaiz(raiz, d.x, d.y);
    const txt = d.texto || PALAVRA[d.tipo] || '';
    const n = div(`vj-numero ${d.tipo}`);
    const palavra = d.tipo === 'errou' || d.tipo === 'aparado' || d.tipo === 'esquivou' || d.tipo === 'quebra' || d.tipo === 'timing';
    if (d.tipo === 'critico') n.append(el('i', 'vj-n-traco'));
    if (d.tipo === 'quebra') {
      const r = el('i', 'vj-n-racha');
      r.innerHTML = RACHADURA;
      n.append(r);
    }
    n.append(el('b', '', txt));
    if (d.tipo === 'critico') n.append(el('small', 'vj-n-selo', 'Crítico'));
    if (d.tipo === 'fraqueza') n.append(el('small', 'vj-n-selo', 'Fraqueza'));
    if (d.tipo === 'timing') {
      classe(n, 'perfeito', /perf/i.test(txt));
      classe(n, 'falha', /falh/i.test(txt));
    }
    n.style.left = `${p.x}px`;
    n.style.top = `${p.y}px`;
    camada.append(n);
    // sai em arco (alternando o lado para números seguidos não se cobrirem) e assenta
    const lado = vez++ % 2 === 0 ? 1 : -1;
    const dx = lado * (26 + Math.random() * 30);
    const sobe = 46 + Math.random() * 18;
    const giro = palavra ? -6 : 0;
    const t = (x: number, y: number, s: number) => `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${giro}deg) scale(${s})`;
    const a = n.animate(
      [
        { transform: t(0, 0, 0.5), opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1)' },
        { transform: t(dx * 0.55, -sobe, 1.18), opacity: 1, offset: 0.2, easing: 'ease-in' },
        { transform: t(dx, -sobe * 0.62, 1), opacity: 1, offset: 0.38 },
        { transform: t(dx, -sobe * 0.62, 1), opacity: 1, offset: 0.8 },
        { transform: t(dx, -sobe * 0.62 - 14, 0.96), opacity: 0 },
      ],
      { duration: d.tipo === 'critico' || d.tipo === 'quebra' ? 1250 : 1000 },
    );
    a.onfinish = a.oncancel = () => n.remove();
  };
}

// ---------- faixa da técnica ----------
export function criarFaixa(raiz: HTMLElement) {
  let atual: HTMLElement | null = null;
  return function faixa(nome: string, elemento: string): void {
    atual?.remove();
    const f = div('vj-faixa');
    atual = f;
    f.style.setProperty('--cor', corElemento(elemento));
    const no = tecnicaPorNome(nome);
    const meio = div('vj-fx-meio');
    if (no?.numero) meio.append(el('em', '', `Estilo de ${NOME_SETOR[no.setor] ?? no.setor} · ${nomeForma(no.numero)}`));
    else if (no?.tipo === 'voto') meio.append(el('em', '', 'Voto'));
    meio.append(el('b', '', nome));
    f.append(el('i', 'vj-fx-linha'), el('span', 'vj-fx-kanji', no?.anim?.kanji ?? (KANJI_ELEMENTO as Record<string, string>)[elemento] ?? '技'), meio, el('i', 'vj-fx-linha dir'));
    raiz.append(f);
    const a = f.animate(
      [
        { clipPath: 'inset(0 50% 0 50%)', opacity: 0 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.16 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.8 },
        { clipPath: 'inset(0 0 0 0)', opacity: 0 },
      ],
      { duration: 1500, easing: 'cubic-bezier(.3,.9,.3,1)' },
    );
    a.onfinish = a.oncancel = () => {
      f.remove();
      if (atual === f) atual = null;
    };
  };
}

// ---------- fala de combatente ----------
export function criarFalas(raiz: HTMLElement) {
  const pilha = div('vj-falas');
  raiz.append(pilha);
  return function fala(quem: string, t: string): void {
    while (pilha.children.length >= 2) pilha.firstElementChild?.remove();
    const f = div('vj-fala');
    f.append(el('small', '', quem), el('p', '', t));
    pilha.append(f);
    const dur = Math.min(6000, 2200 + t.length * 45);
    const a = f.animate(
      [
        { opacity: 0, clipPath: 'polygon(0 0, 0 0, 0 100%, 0 100%)', translate: '-12px 0' },
        { opacity: 1, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', translate: '0 0', offset: 220 / dur },
        { opacity: 1, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', translate: '0 0', offset: 1 - 320 / dur },
        { opacity: 0, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', translate: '0 -6px' },
      ],
      { duration: dur, easing: 'ease-out' },
    );
    a.onfinish = a.oncancel = () => f.remove();
  };
}

// ---------- narração do mestre (faixa de cartaz/pincel, some sozinha) ----------
export function criarNarrador(raiz: HTMLElement) {
  let atual: HTMLElement | null = null;
  let relogio = 0;
  return function narrar(t: string): void {
    clearTimeout(relogio);
    atual?.remove();
    atual = null;
    if (!t) return;
    const f = div('vj-narracao');
    f.append(el('i', 'vj-nr-kanji', '序'), el('p', '', t), el('i', 'vj-nr-linha dir'));
    raiz.append(f);
    atual = f;
    const dur = Math.min(10000, 3600 + t.length * 60);
    // entrada com varredura diagonal (gesto Persona/Metaphor): a faixa abre em diagonal
    f.animate(
      [
        { opacity: 0, clipPath: 'polygon(0 0, 0 0, -28% 100%, -28% 100%)', translate: '-24px 0' },
        { opacity: 1, clipPath: 'polygon(0 0, 128% 0, 100% 100%, -28% 100%)', translate: '0 0', offset: 0.1 },
      ],
      { duration: dur, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' },
    );
    relogio = window.setTimeout(() => {
      const a = f.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400 });
      a.onfinish = () => f.remove();
      if (atual === f) atual = null;
    }, dur - 380);
  };
}

// ---------- avisos ----------
export function criarAvisos(raiz: HTMLElement) {
  const pilha = div('vj-avisos');
  raiz.append(pilha);
  return function aviso(t: string): void {
    while (pilha.children.length >= 4) pilha.firstElementChild?.remove();
    const a = div('vj-aviso');
    a.append(el('i'), el('span', '', t));
    pilha.append(a);
    const anim = a.animate(
      [
        { translate: '0 -10px', opacity: 0 },
        { translate: '0 0', opacity: 1, offset: 0.06 },
        { translate: '0 0', opacity: 1, offset: 0.9 },
        { translate: '0 -6px', opacity: 0 },
      ],
      { duration: 3000, easing: 'ease-out' },
    );
    anim.onfinish = anim.oncancel = () => a.remove();
  };
}

// ---------- resultado ----------
export interface NomeResultado { nome: string; cor: string; vivo: boolean }

export function criarResultado(raiz: HTMLElement, teclado: Teclado, grupo: () => NomeResultado[]) {
  let fechar: (() => void) | null = null;
  return function resultado(d: { vitoria: boolean; xp: number } | null): Promise<void> {
    fechar?.();
    if (!d) return Promise.resolve();
    const tela = div(`vj-resultado ${d.vitoria ? 'vitoria' : 'derrota'}`);
    const fundo = div('vj-res-fundo');
    const kanji = el('span', 'vj-res-kanji', d.vitoria ? '勝' : '敗');
    const painel = div('vj-res-painel');
    const xp = el('b', '', '0');
    const linhaXp = div('vj-res-xp');
    linhaXp.append(el('small', '', 'Experiência'), xp);
    const nomes = div('vj-res-nomes');
    for (const g of grupo()) {
      const l = div(`vj-res-nome ${g.vivo ? '' : 'caido'}`);
      l.style.setProperty('--cor', g.cor);
      l.append(el('i'), el('b', '', g.nome), el('small', '', g.vivo ? 'de pé' : 'caído'));
      nomes.append(l);
    }
    const botao = el('button', 'vj-botao');
    botao.type = 'button';
    botao.append(criarTecla('↵'), el('span', '', 'Seguir'));
    painel.append(
      el('small', 'vj-res-sobre', d.vitoria ? 'Fim do combate' : 'O grupo cai'),
      el('h2', '', d.vitoria ? 'Vitória' : 'Derrota'),
      criarDivisor(),
      nomes,
      linhaXp,
      botao,
    );
    const verso = el('p', 'vj-res-verso', d.vitoria ? 'O silêncio volta. A cinza assenta sobre os nomes.' : 'A noite guarda o que lhe devem. Ninguém acende a lanterna.');
    tela.append(fundo, kanji, painel, verso);
    raiz.append(tela);
    // gesto de Persona: a faixa varre em diagonal e o painel entra inclinado
    fundo.animate({ clipPath: ['polygon(0 0, 0 0, -30% 100%, -30% 100%)', 'polygon(0 0, 130% 0, 100% 100%, -30% 100%)'] }, { duration: 300, easing: SUAVE });
    painel.animate({ translate: ['-60px 0', '0 0'], opacity: [0, 1] }, { duration: 260, delay: 120, easing: SUAVE, fill: 'backwards' });
    kanji.animate({ scale: [1.4, 1], opacity: [0, 1] }, { duration: 300, delay: 80, easing: SUAVE, fill: 'backwards' });
    verso.animate({ opacity: [0, 1] }, { duration: 500, delay: 700, fill: 'backwards' });

    const inicio = performance.now();
    let quadro = 0;
    const contar = (agora: number) => {
      const k = Math.min(1, (agora - inicio - 350) / 800);
      texto(xp, `+${Math.round(Math.max(0, k) * d.xp)}`);
      if (k < 1) quadro = requestAnimationFrame(contar);
    };
    quadro = requestAnimationFrame(contar);

    return new Promise<void>((resolve) => {
      let feito = false;
      const terminar = () => {
        if (feito) return;
        feito = true;
        cancelAnimationFrame(quadro);
        soltarTecla();
        soltarClique();
        if (fechar === terminar) fechar = null;
        som('fx/ui-ok', 0.6);
        const a = tela.animate({ opacity: [1, 0] }, { duration: 180 });
        a.onfinish = a.oncancel = () => tela.remove();
        resolve();
      };
      fechar = terminar;
      const pronto = () => performance.now() - inicio > 450;
      const soltarTecla = teclado.registrar(80, (e) => {
        if (ehConfirmar(e)) {
          if (!e.repeat && pronto()) terminar();
          return true;
        }
        return e.code === 'Escape'; // segura o Esc: não abre menu por baixo
      });
      const soltarClique = teclado.aoClicar(() => {
        if (pronto()) terminar();
      });
    });
  };
}

// ---------- diálogo ----------
const LETRAS_POR_SEGUNDO = 55;

export function criarDialogo(raiz: HTMLElement, teclado: Teclado) {
  const caixa = div('vj-dialogo vj-moldura escondido');
  const nome = div('vj-dl-quem');
  const nomeTexto = el('span');
  nome.append(el('i'), nomeTexto);
  const corpo = el('p', 'vj-dl-texto');
  const seta = el('span', 'vj-dl-seta');
  caixa.append(nome, corpo, seta);
  raiz.append(caixa);

  let encerrar: (() => void) | null = null;
  let fecharDepois = 0;

  const esconder = () => {
    clearTimeout(fecharDepois);
    caixa.classList.add('escondido');
  };

  return function dialogo(t: string | null, quem?: string): Promise<void> {
    encerrar?.();
    clearTimeout(fecharDepois);
    if (!t) {
      esconder();
      return Promise.resolve();
    }
    const estavaAberta = !caixa.classList.contains('escondido');
    caixa.classList.remove('escondido', 'completo');
    texto(nomeTexto, quem ?? '');
    classe(nome, 'escondido', !quem);
    corpo.textContent = '';
    if (!estavaAberta) caixa.animate({ translate: ['0 14px', '0 0'], opacity: [0, 1] }, { duration: 180, easing: SUAVE });

    const letras = Array.from(t);
    const inicio = performance.now();
    let quadro = 0;
    let mostradas = 0;
    let completo = false;

    const completar = () => {
      completo = true;
      cancelAnimationFrame(quadro);
      corpo.textContent = t;
      caixa.classList.add('completo');
    };
    const datilografar = (agora: number) => {
      const n = Math.min(letras.length, Math.floor(((agora - inicio) / 1000) * LETRAS_POR_SEGUNDO) + 1);
      if (n !== mostradas) {
        mostradas = n;
        corpo.textContent = letras.slice(0, n).join('');
      }
      if (n >= letras.length) return completar();
      quadro = requestAnimationFrame(datilografar);
    };
    quadro = requestAnimationFrame(datilografar);

    return new Promise<void>((resolve) => {
      let feito = false;
      const terminar = () => {
        if (feito) return;
        feito = true;
        cancelAnimationFrame(quadro);
        soltarTecla();
        soltarClique();
        if (encerrar === terminar) encerrar = null;
        resolve();
      };
      encerrar = terminar;
      const avancar = () => {
        if (performance.now() - inicio < 120) return;
        if (!completo) return completar();
        som('fx/ui-ok', 0.4);
        terminar();
        // se quem chamou não emendar outra fala logo em seguida, a caixa se fecha sozinha
        fecharDepois = window.setTimeout(esconder, 180);
      };
      const soltarTecla = teclado.registrar(70, (e) => {
        if (!ehConfirmar(e) && e.code !== 'KeyE') return false;
        if (!e.repeat) avancar();
        return true;
      });
      const soltarClique = teclado.aoClicar(avancar);
    });
  };
}
