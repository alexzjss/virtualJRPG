// Peças curtas por cima da cena: dado d100, números flutuantes, faixa da técnica, anel de timing,
// avisos, resultado da batalha e caixa de diálogo.
import { KANJI_ELEMENTO, type Teclado, classe, corElemento, div, ehConfirmar, el, paraRaiz, texto } from './base';

type Res = 'critico' | 'acerto' | 'falha' | 'desastre';
const CARIMBO: Record<Res, string> = { critico: 'CRÍTICO', acerto: 'ACERTO', falha: 'FALHA', desastre: 'DESASTRE' };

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
    d1.append(n1, el('i', '', '0'));
    const d2 = div('vj-d10 unidade');
    const n2 = el('span', '', '0');
    d2.append(n2);
    dados.append(d1, d2);
    const chance = div('vj-dd-chance');
    chance.append(el('small', '', 'precisa'), el('b', '', `≤ ${Math.round(d.chance)}`));
    const carimbo = div('vj-dd-carimbo', CARIMBO[d.res] ?? String(d.res).toUpperCase());
    caixa.append(quem, dados, chance, carimbo);
    raiz.append(caixa);
    caixa.animate({ translate: ['0 -14px', '0 0'], opacity: [0, 1] }, { duration: 120, easing: 'ease-out' });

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
        const a = caixa.animate({ opacity: [1, 1, 0], translate: ['0 0', '0 0', '0 -10px'] }, { duration: 520, easing: 'ease-in' });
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

// ---------- números flutuantes ----------
type TipoNumero = 'dano' | 'critico' | 'fraqueza' | 'cura' | 'errou' | 'aparado' | 'esquivou' | 'quebra' | 'timing';
const PALAVRA: Partial<Record<TipoNumero, string>> = { errou: 'ERROU', aparado: 'APARADO', esquivou: 'ESQUIVOU', quebra: 'QUEBRA' };

export function criarNumeros(raiz: HTMLElement) {
  const camada = div('vj-numeros');
  raiz.append(camada);
  return function numero(d: { x: number; y: number; texto: string; tipo: TipoNumero }): void {
    const p = paraRaiz(raiz, d.x, d.y);
    const txt = d.texto || PALAVRA[d.tipo] || '';
    const n = div(`vj-numero ${d.tipo}`);
    const palavra = d.tipo === 'errou' || d.tipo === 'aparado' || d.tipo === 'esquivou' || d.tipo === 'quebra' || d.tipo === 'timing';
    n.append(el('b', '', palavra ? txt.toUpperCase() : txt));
    if (d.tipo === 'critico') n.append(el('i', 'vj-n-carimbo', 'CRÍTICO'));
    if (d.tipo === 'fraqueza') n.append(el('i', 'vj-n-carimbo', 'FRACO'));
    if (d.tipo === 'timing') classe(n, 'perfeito', /perf/i.test(txt));
    // espalha um pouco para números seguidos não se cobrirem
    const jx = (Math.random() - 0.5) * 36;
    const jy = (Math.random() - 0.5) * 16;
    n.style.left = `${p.x + jx}px`;
    n.style.top = `${p.y + jy}px`;
    camada.append(n);
    const grande = d.tipo === 'critico' ? 1.25 : 1;
    const giro = palavra ? -6 : 0;
    const a = n.animate(
      [
        { transform: `translate(-50%,-50%) scale(${1.9 * grande}) rotate(${giro}deg)`, opacity: 0 },
        { transform: `translate(-50%,-50%) scale(${grande}) rotate(${giro}deg)`, opacity: 1, offset: 0.14 },
        { transform: `translate(-50%,-70%) scale(${grande}) rotate(${giro}deg)`, opacity: 1, offset: 0.7 },
        { transform: `translate(-50%,-140%) scale(${grande * 0.94}) rotate(${giro}deg)`, opacity: 0 },
      ],
      { duration: d.tipo === 'critico' ? 1150 : 900, easing: 'cubic-bezier(.2,.8,.3,1)' },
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
    f.append(
      el('span', 'vj-fx-tinta'),
      el('span', 'vj-fx-kanji', (KANJI_ELEMENTO as Record<string, string>)[elemento] ?? ''),
      el('b', '', nome),
    );
    raiz.append(f);
    const a = f.animate(
      [
        { clipPath: 'inset(0 100% 0 0)', opacity: 1 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.14 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.78 },
        { clipPath: 'inset(0 0 0 100%)', opacity: 0.6 },
      ],
      { duration: 1300, easing: 'cubic-bezier(.3,.9,.3,1)' },
    );
    a.onfinish = a.oncancel = () => {
      f.remove();
      if (atual === f) atual = null;
    };
  };
}

// ---------- anel de timing ----------
/** escala inicial do aro (1 = encostado no círculo-alvo) */
const ESCALA_ARO = 3.4;

export function criarAnel(raiz: HTMLElement) {
  let atual: { el: HTMLElement; anim: Animation; quadro: number } | null = null;
  return function anelTiming(d: { x: number; y: number; ancora?: () => { x: number; y: number }; duracaoMs: number; tipo: 'ataque' | 'defesa' } | null): void {
    if (atual) {
      atual.anim.onfinish = null;
      atual.anim.cancel();
      cancelAnimationFrame(atual.quadro);
      atual.el.remove();
      atual = null;
    }
    if (!d) return;
    const agora = performance.now();
    const p = paraRaiz(raiz, d.x, d.y);
    const anel = div(`vj-anel ${d.tipo}`);
    anel.style.left = `${p.x}px`;
    anel.style.top = `${p.y}px`;
    const alvo = div('vj-anel-alvo');
    const aro = div('vj-anel-aro');
    anel.append(alvo, aro);
    raiz.append(anel);
    // linear: o raio do aro é proporcional ao tempo que falta; em duracaoMs exatos ele encosta no alvo
    const anim = aro.animate(
      [
        { transform: `scale(${ESCALA_ARO})`, opacity: 0.25 },
        { transform: 'scale(1.6)', opacity: 1, offset: 0.75 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: Math.max(1, d.duracaoMs), easing: 'linear', fill: 'forwards' },
    );
    try {
      // prende o início ao instante da chamada (e não ao próximo quadro), na mesma base de performance.now()
      anim.startTime = agora;
    } catch {
      // navegador sem startTime gravável: fica o início padrão
    }
    const registro = { el: anel, anim, quadro: 0 };
    atual = registro;
    // a âncora (ex.: centro do alvo em tela) é relida a cada quadro: o anel segue a câmera
    if (d.ancora) {
      const ancorar = () => {
        const q = paraRaiz(raiz, d.ancora!().x, d.ancora!().y);
        anel.style.left = `${q.x}px`;
        anel.style.top = `${q.y}px`;
        registro.quadro = requestAnimationFrame(ancorar);
      };
      registro.quadro = requestAnimationFrame(ancorar);
    }
    anim.onfinish = () => {
      cancelAnimationFrame(registro.quadro);
      anel.classList.add('fim');
      const some = anel.animate({ opacity: [1, 0], scale: [1, 1.25] }, { duration: 200, easing: 'ease-out', fill: 'forwards' });
      some.onfinish = () => {
        anel.remove();
        if (atual === registro) atual = null;
      };
    };
  };
}

// ---------- avisos ----------
export function criarAvisos(raiz: HTMLElement) {
  const pilha = div('vj-avisos');
  raiz.append(pilha);
  return function aviso(t: string): void {
    while (pilha.children.length >= 4) pilha.firstElementChild?.remove();
    const a = div('vj-aviso', t);
    pilha.append(a);
    const anim = a.animate(
      [
        { translate: '30px 0', opacity: 0 },
        { translate: '0 0', opacity: 1, offset: 0.06 },
        { translate: '0 0', opacity: 1, offset: 0.9 },
        { translate: '0 -8px', opacity: 0 },
      ],
      { duration: 2800, easing: 'ease-out' },
    );
    anim.onfinish = anim.oncancel = () => a.remove();
  };
}

// ---------- resultado ----------
export function criarResultado(raiz: HTMLElement, teclado: Teclado) {
  let fechar: (() => void) | null = null;
  return function resultado(d: { vitoria: boolean; xp: number } | null): Promise<void> {
    fechar?.();
    if (!d) return Promise.resolve();
    const tela = div(`vj-resultado ${d.vitoria ? 'vitoria' : 'derrota'}`);
    const placa = div('vj-res-placa');
    const xp = el('b', 'vj-res-xp', '+0 XP');
    const botao = el('button', 'vj-botao', 'Continuar');
    botao.type = 'button';
    placa.append(
      el('span', 'vj-res-kanji', d.vitoria ? '勝' : '敗'),
      el('h2', '', d.vitoria ? 'VITÓRIA' : 'DERROTA'),
      el('p', '', d.vitoria ? 'O campo se cala. Só a tinta ainda escorre.' : 'A escuridão cobra o que lhe devem.'),
      xp,
      botao,
    );
    tela.append(placa);
    raiz.append(tela);
    placa.animate({ scale: [1.25, 1], opacity: [0, 1] }, { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });

    const inicio = performance.now();
    let quadro = 0;
    const contar = (agora: number) => {
      const k = Math.min(1, (agora - inicio - 200) / 700);
      texto(xp, `+${Math.round(Math.max(0, k) * d.xp)} XP`);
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
        const a = tela.animate({ opacity: [1, 0] }, { duration: 160 });
        a.onfinish = a.oncancel = () => tela.remove();
        resolve();
      };
      fechar = terminar;
      const pronto = () => performance.now() - inicio > 350;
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
  const caixa = div('vj-dialogo escondido');
  const nome = div('vj-dl-quem');
  const corpo = el('p', 'vj-dl-texto');
  const seta = el('span', 'vj-dl-seta', '▼');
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
    texto(nome, quem ?? '');
    classe(nome, 'escondido', !quem);
    corpo.textContent = '';
    if (!estavaAberta) caixa.animate({ translate: ['0 16px', '0 0'], opacity: [0, 1] }, { duration: 160, easing: 'ease-out' });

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
