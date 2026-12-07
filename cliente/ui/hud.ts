// HUD de batalha (fila de turnos em coluna, grupo, inimigos com Quebra, Votos ativos, Domínio) e HUD de exploração.
// Estilo Clair Obscur: filetes finos, losangos, serifada em caixa alta; a cena fica com o centro da tela.
// Tudo atualiza por diferença: os elementos são criados uma vez por combatente e só os valores mudam.
import type { Combatente, CondAtiva, EstadoBatalha, Ficha } from '../../shared/tipos';
import {
  KANJI_ELEMENTO, NOME_COND, NOME_ELEMENTO, SIGLA_COND, SUAVE, classe, condBonus, consultarTecnica, corElemento, criarRetrato,
  criarTecla, derivarFicha, div, el, limitar, texto,
} from './base';
import { descreverMods, descreverRestricao } from './texto';

// ---------- barra com rastro de dano ----------
interface Barra { el: HTMLDivElement; definir(v: number, max: number): void }
function criarBarra(tipo: string): Barra {
  const b = div(`vj-barra ${tipo}`);
  const rastro = div('vj-rastro');
  const cheio = div('vj-cheio');
  b.append(rastro, cheio);
  let ultimo = -1;
  return {
    el: b,
    definir(v, max) {
      const p = max > 0 ? limitar((v / max) * 100, 0, 100) : 0;
      if (p === ultimo) return;
      // o rastro fica atrás do preenchimento e anda com atraso (CSS): na perda aparece, no ganho fica escondido
      if (ultimo >= 0 && p < ultimo) {
        b.classList.remove('vj-golpe');
        void b.offsetWidth;
        b.classList.add('vj-golpe');
      }
      cheio.style.width = `${p}%`;
      rastro.style.width = `${p}%`;
      ultimo = p;
    },
  };
}

// ---------- selos de condição ----------
function chaveConds(c: Combatente): string {
  return c.conds.map((x) => `${x.cond}:${x.turnos}:${x.n ?? ''}`).join('|') + (c.escudo > 0 ? `|esc:${c.escudo}` : '') + `|s${c.selos.length}`;
}
function criarSelo(c: CondAtiva): HTMLElement {
  const s = el('span', `vj-selo ${condBonus(c.cond) ? 'bonus' : 'mal'}`);
  s.title = `${NOME_COND[c.cond] ?? c.cond}${c.n ? ` ×${c.n}` : ''} · ${c.turnos} turno(s)`;
  s.append(el('b', '', SIGLA_COND[c.cond] ?? c.cond.slice(0, 3).toUpperCase()));
  s.append(el('i', '', c.n ? `×${c.n}` : `${c.turnos}`));
  return s;
}
function preencherSelos(alvo: HTMLElement, c: Combatente): void {
  alvo.replaceChildren();
  if (c.escudo > 0) {
    const s = el('span', 'vj-selo bonus escudo');
    s.title = `Escudo ${c.escudo}`;
    s.append(el('b', '', 'ESC'), el('i', '', `${c.escudo}`));
    alvo.append(s);
  }
  for (const s of c.selos) {
    const e = el('span', 'vj-selo mal selo');
    e.style.setProperty('--cor', corElemento(s.elemento));
    e.title = `Selo de ${NOME_ELEMENTO[s.elemento] ?? s.elemento}: detona em ${s.turnos} turno(s)`;
    e.append(el('b', '', '封'), el('i', '', `${s.turnos}`));
    alvo.append(e);
  }
  for (const x of c.conds) alvo.append(criarSelo(x));
}

// ---------- Votos ativos ----------
function preencherVotos(alvo: HTMLElement, c: Combatente): void {
  alvo.replaceChildren();
  for (const id of c.votos ?? []) {
    const no = consultarTecnica(id);
    const v = el('span', 'vj-voto');
    v.append(el('i', '', '誓'), el('b', '', no?.nome ?? 'Voto'));
    const mods = descreverMods(no?.voto?.mods);
    v.title = `Voto: ${no?.nome ?? id}${mods ? ` · ${mods}` : ''}${no?.voto ? ` · ${descreverRestricao(no.voto.restricao)}` : ''}`;
    alvo.append(v);
  }
}

// ---------- cartão do grupo ----------
interface Cartao {
  el: HTMLDivElement;
  atualizar(c: Combatente, e: EstadoBatalha, meuId?: string): void;
}
function criarCartaoHeroi(c: Combatente): Cartao {
  const raiz = div('vj-cartao');
  raiz.style.setProperty('--cor', c.visual.cor || '#c9a56a');
  const retrato = criarRetrato(c.nome, c.visual.cor, c.visual.sprites?.retrato, 'faixa');
  const corpo = div('vj-c-corpo');
  const topo = div('vj-c-topo');
  const nome = el('b', 'vj-c-nome', c.nome);
  const forma = el('span', 'vj-c-forma');
  topo.append(nome, forma);
  const hp = criarBarra('hp');
  const hpNum = el('span', 'vj-num grande');
  const hpMax = el('small', 'vj-num-max');
  const linhaHp = div('vj-c-linha hp');
  linhaHp.append(hpNum, hpMax, hp.el);
  const aura = criarBarra('aura');
  const auraNum = el('span', 'vj-num');
  const san = criarBarra('san');
  const sanNum = el('span', 'vj-num');
  const linha2 = div('vj-c-linha fina');
  linha2.append(el('span', 'vj-rot', 'AURA'), aura.el, auraNum, el('span', 'vj-rot', 'SAN'), san.el, sanNum);
  const lim = criarBarra('limite');
  const limRot = el('span', 'vj-rot lim', 'LIMITE');
  const linha3 = div('vj-c-linha fina limite');
  linha3.append(limRot, lim.el);
  const votos = div('vj-votos');
  const selos = div('vj-selos');
  corpo.append(topo, linhaHp, linha2, linha3, votos, selos);
  raiz.append(retrato, corpo);
  let conds = '';
  let chaveVotos = '';
  return {
    el: raiz,
    atualizar(x, e, meuId) {
      texto(nome, x.nome);
      classe(raiz, 'invocacao', typeof x.x?.invocador === 'string');
      classe(raiz, 'eu', x.id === meuId);
      classe(raiz, 'vez', x.id === e.daVez);
      classe(raiz, 'caido', !x.vivo);
      classe(raiz, 'limite-cheio', x.limite >= 100);
      classe(raiz, 'aflito', x.conds.some((k) => k.cond === 'aflicao'));
      hp.definir(x.hp, x.hpMax);
      texto(hpNum, x.vivo ? `${Math.max(0, Math.round(x.hp))}` : 'Caído');
      texto(hpMax, x.vivo ? `/ ${x.hpMax}` : '');
      const kv = (x.votos ?? []).join(',');
      if (kv !== chaveVotos) {
        chaveVotos = kv;
        preencherVotos(votos, x);
      }
      aura.definir(x.aura, x.auraMax);
      texto(auraNum, `${Math.round(x.aura)}`);
      san.definir(x.san, x.sanMax);
      texto(sanNum, `${Math.round(x.san)}`);
      lim.definir(x.limite, 100);
      texto(limRot, x.limite >= 100 ? 'LIMITE PRONTO' : 'LIMITE');
      const nomeForma = x.forma ? `${consultarTecnica(x.forma.no)?.nome ?? 'Forma'} · ${x.forma.turnos}` : '';
      texto(forma, nomeForma);
      classe(forma, 'escondido', !nomeForma);
      const k = chaveConds(x);
      if (k !== conds) {
        conds = k;
        preencherSelos(selos, x);
      }
    },
  };
}

// ---------- placa de inimigo ----------
function criarPlacaInimigo(c: Combatente): Cartao {
  const raiz = div('vj-inimigo');
  const topo = div('vj-i-topo');
  const nome = el('b', 'vj-i-nome', c.nome);
  const patente = el('span', 'vj-i-patente');
  const controle = el('span', 'vj-i-controle', '師');
  controle.title = 'controlado pelo mestre';
  topo.append(controle, patente, nome);
  const hp = criarBarra('hp inimigo');
  const hpNum = el('span', 'vj-num');
  const linhaHp = div('vj-c-linha');
  linhaHp.append(hpNum, hp.el);
  const quebra = div('vj-quebra');
  const carimbo = el('span', 'vj-quebrado', 'QUEBRADO');
  const fraq = div('vj-fraq');
  const votos = div('vj-votos');
  const selos = div('vj-selos');
  const linhaQ = div('vj-i-linha');
  linhaQ.append(fraq, quebra);
  raiz.append(topo, linhaHp, linhaQ, votos, selos, carimbo);
  let chaveVotos = '';

  const nSeg = c.quebraMax ? (c.quebraMax <= 10 ? Math.max(1, Math.round(c.quebraMax)) : 8) : 0;
  const segs: HTMLElement[] = [];
  for (let i = 0; i < nSeg; i++) {
    const s = el('span', 'vj-seg');
    const f = el('i');
    s.append(f);
    segs.push(f);
    quebra.append(s);
  }
  classe(quebra, 'escondido', nSeg === 0);

  let conds = '';
  let fraquezas = '';
  let estavaQuebrado = false;
  let primeira = true;
  return {
    el: raiz,
    atualizar(x, e) {
      texto(nome, x.nome);
      texto(patente, x.patente && x.patente !== 'comum' ? x.patente.toUpperCase() : '');
      classe(raiz, 'chefe', x.patente === 'chefe');
      classe(raiz, 'elite', x.patente === 'elite');
      const kv = (x.votos ?? []).join(',');
      if (kv !== chaveVotos) {
        chaveVotos = kv;
        preencherVotos(votos, x);
      }
      classe(controle, 'escondido', x.controle !== 'mestre');
      classe(raiz, 'vez', x.id === e.daVez);
      classe(raiz, 'caido', !x.vivo);
      hp.definir(x.hp, x.hpMax);
      texto(hpNum, `${Math.max(0, Math.round((x.hp / Math.max(1, x.hpMax)) * 100))}%`);

      const quebrado = x.quebrado > 0;
      if (nSeg > 0) {
        const cheios = quebrado ? 0 : ((x.quebra ?? 0) / Math.max(1, x.quebraMax ?? 1)) * nSeg;
        segs.forEach((f, i) => {
          f.style.width = `${limitar(cheios - i, 0, 1) * 100}%`;
        });
        if (quebrado && !estavaQuebrado && !primeira) {
          // estilhaça: cada segmento voa para um lado
          for (const f of segs) {
            const seg = f.parentElement as HTMLElement;
            const dx = (Math.random() - 0.5) * 90;
            const dy = -20 - Math.random() * 50;
            const rot = (Math.random() - 0.5) * 240;
            seg.animate(
              [
                { translate: '0 0', rotate: '45deg', opacity: 1, background: '#f0d48a' },
                { translate: `${dx}px ${dy}px`, rotate: `${rot}deg`, opacity: 0, offset: 0.8 },
                { translate: '0 0', rotate: '45deg', opacity: 0 },
              ],
              { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)' },
            );
          }
        }
      }
      classe(raiz, 'quebrado', quebrado);
      estavaQuebrado = quebrado;
      primeira = false;

      const kf = x.fraquezas.join(',') + '/' + x.resistencias.join(',');
      if (kf !== fraquezas) {
        fraquezas = kf;
        fraq.replaceChildren();
        if (x.fraquezas.length) fraq.append(el('span', 'vj-rot', 'FRAQUEZA'));
        for (const f of x.fraquezas) {
          const chip = el('span', 'vj-elem', KANJI_ELEMENTO[f] ?? '?');
          chip.style.setProperty('--cor', corElemento(f));
          chip.title = `Fraqueza: ${NOME_ELEMENTO[f] ?? f}`;
          fraq.append(chip);
        }
        if (x.resistencias.length) fraq.append(el('span', 'vj-rot res', 'RESISTE'));
        for (const f of x.resistencias) {
          const chip = el('span', 'vj-elem res', KANJI_ELEMENTO[f] ?? '?');
          chip.style.setProperty('--cor', corElemento(f));
          chip.title = `Resistência: ${NOME_ELEMENTO[f] ?? f}`;
          fraq.append(chip);
        }
      }
      const k = chaveConds(x);
      if (k !== conds) {
        conds = k;
        preencherSelos(selos, x);
      }
    },
  };
}

// ---------- HUD de batalha ----------
export interface HudBatalha { atualizar(d: { estado: EstadoBatalha; fila: string[]; meuId?: string } | null): void }

export function criarHudBatalha(raiz: HTMLElement): HudBatalha {
  const painel = div('vj-bt escondido');
  const topo = div('vj-bt-fila');
  const rodada = div('vj-rodada');
  const rodadaN = el('i');
  rodada.append(el('span', '', 'Rodada'), rodadaN);
  const fila = div('vj-fila');
  const dominio = div('vj-dominio escondido');
  topo.append(rodada, fila);
  const inimigos = div('vj-inimigos');
  const grupo = div('vj-grupo');
  painel.append(topo, dominio, inimigos, grupo);
  raiz.append(painel);

  const cartoes = new Map<string, Cartao>();
  const fichas = new Map<string, HTMLElement>(); // chave = id#ocorrência
  let chaveFila = '';
  let batalhaId = '';
  let chaveDominio = '';

  function limpar(): void {
    cartoes.clear();
    fichas.clear();
    chaveFila = '';
    chaveDominio = '';
    fila.replaceChildren();
    inimigos.replaceChildren();
    grupo.replaceChildren();
  }

  function atualizarFila(ordem: string[], e: EstadoBatalha): void {
    const porId = new Map(e.combatentes.map((c) => [c.id, c]));
    const conta = new Map<string, number>();
    const chaves = ordem.map((id) => {
      const n = conta.get(id) ?? 0;
      conta.set(id, n + 1);
      return `${id}#${n}`;
    });
    const nova = chaves.join(',');
    const mudou = nova !== chaveFila;
    if (mudou) {
      const antes = new Map<string, number>();
      for (const [k, f] of fichas) antes.set(k, f.getBoundingClientRect().top);
      const usados = new Set(chaves);
      for (const [k, f] of fichas) {
        if (!usados.has(k)) {
          f.remove();
          fichas.delete(k);
        }
      }
      const novos: HTMLElement[] = [];
      chaves.forEach((k, i) => {
        let f = fichas.get(k);
        if (!f) {
          const c = porId.get(ordem[i]);
          f = div('vj-ficha');
          const nome = c?.nome ?? ordem[i];
          f.title = nome;
          f.append(criarRetrato(nome, c?.visual.cor ?? '#a99f8c', c?.visual.sprites?.retrato), el('span', 'vj-f-nome', nome));
          fichas.set(k, f);
          novos.push(f);
        }
        fila.append(f); // reordena sem recriar
      });
      // FLIP: quem mudou de lugar desliza; quem entrou cresce
      for (const [k, f] of fichas) {
        const x0 = antes.get(k);
        if (x0 === undefined) continue;
        const dy = x0 - f.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) f.animate({ translate: [`0 ${dy}px`, '0 0'] }, { duration: 240, easing: SUAVE });
      }
      if (chaveFila) for (const f of novos) f.animate({ scale: [0.3, 1], opacity: [0, 1] }, { duration: 200, easing: 'ease-out' });
      chaveFila = nova;
    }
    // destaque: a primeira ficha do combatente da vez
    let marcado = false;
    chaves.forEach((k, i) => {
      const f = fichas.get(k);
      if (!f) return;
      const c = porId.get(ordem[i]);
      const vez = !marcado && ordem[i] === e.daVez;
      if (vez) marcado = true;
      classe(f, 'vez', vez);
      classe(f, 'inimigo', c?.lado === 'inimigos');
      classe(f, 'caido', !!c && !c.vivo);
    });
  }

  return {
    atualizar(d) {
      classe(painel, 'escondido', !d);
      if (!d) {
        if (batalhaId) limpar();
        batalhaId = '';
        return;
      }
      const e = d.estado;
      if (e.id !== batalhaId) {
        limpar();
        batalhaId = e.id;
      }
      texto(rodadaN, `${e.rodada}`);
      classe(grupo, 'compacto', e.combatentes.filter((c) => c.lado === 'herois').length > 3);

      const vivos = new Set<string>();
      for (const c of e.combatentes) {
        vivos.add(c.id);
        let cartao = cartoes.get(c.id);
        if (!cartao) {
          cartao = c.lado === 'herois' ? criarCartaoHeroi(c) : criarPlacaInimigo(c);
          cartoes.set(c.id, cartao);
          (c.lado === 'herois' ? grupo : inimigos).append(cartao.el);
        }
        cartao.atualizar(c, e, d.meuId);
      }
      for (const [id, cartao] of cartoes) {
        if (!vivos.has(id)) {
          cartao.el.remove();
          cartoes.delete(id);
        }
      }
      atualizarFila(d.fila, e);

      const dom = e.dominio;
      const kd = dom ? `${dom.no}|${dom.dono}|${dom.turnos}` : '';
      if (kd !== chaveDominio) {
        const entrou = !chaveDominio && !!dom;
        chaveDominio = kd;
        classe(dominio, 'escondido', !dom);
        if (dom) {
          const no = consultarTecnica(dom.no);
          const dono = e.combatentes.find((c) => c.id === dom.dono);
          dominio.style.setProperty('--cor', corElemento(no?.elemento ?? 'oculto'));
          dominio.replaceChildren(
            el('span', 'vj-d-kanji', '域'),
            el('small', '', 'Domínio'),
            el('b', '', no?.nome ?? 'Domínio'),
            el('span', 'vj-d-dono', `${dono?.nome ?? dom.dono} · ${dom.turnos === 1 ? '1 turno' : `${dom.turnos} turnos`}`),
          );
          if (entrou) dominio.animate({ clipPath: ['inset(0 50% 0 50%)', 'inset(0 0 0 0)'], opacity: [0, 1] }, { duration: 260, easing: SUAVE });
        }
      }
    },
  };
}

// ---------- HUD de exploração ----------
export interface HudMundo { atualizar(d: { zona: string; grupo: Ficha[]; dica?: string } | null): void }

export function criarHudMundo(raiz: HTMLElement): HudMundo {
  const painel = div('vj-mundo escondido');
  const zona = div('vj-zona');
  const grupo = div('vj-mini-grupo');
  const dica = div('vj-dica escondido');
  const tecla = criarTecla('E');
  const teclaLetra = tecla.firstElementChild as HTMLElement;
  const dicaTexto = el('span');
  dica.append(tecla, dicaTexto);
  painel.append(zona, grupo, dica);
  raiz.append(painel);

  interface Mini { el: HTMLElement; nome: HTMLElement; hp: Barra; aura: Barra; san: Barra }
  const minis = new Map<string, Mini>();
  let zonaAtual = '';
  let dicaAtual = '';

  return {
    atualizar(d) {
      classe(painel, 'escondido', !d);
      if (!d) {
        zonaAtual = '';
        return;
      }
      if (d.zona !== zonaAtual) {
        zonaAtual = d.zona;
        zona.replaceChildren(el('i'), el('span', '', d.zona));
        // título de capítulo (Metaphor): cartaz inclinado sobre uma pincelada, entra em corte diagonal
        const faixa = div('vj-zona-entrada');
        faixa.append(el('small', '', 'Chegada'), el('span', '', d.zona), el('i'));
        raiz.append(faixa);
        const a = faixa.animate(
          [
            { opacity: 0, clipPath: 'polygon(0 0, 0 0, -12% 100%, -12% 100%)' },
            { opacity: 1, clipPath: 'polygon(0 0, 112% 0, 100% 100%, -12% 100%)', offset: 0.16 },
            { opacity: 1, clipPath: 'polygon(0 0, 112% 0, 100% 100%, -12% 100%)', offset: 0.8 },
            { opacity: 0, clipPath: 'polygon(112% 0, 112% 0, 100% 100%, 100% 100%)' },
          ],
          { duration: 2400, easing: 'ease-out' },
        );
        a.onfinish = a.oncancel = () => faixa.remove();
        zona.animate({ opacity: [0, 0, 1] }, { duration: 2400 });
      }

      const vistos = new Set<string>();
      for (const f of d.grupo) {
        vistos.add(f.id);
        let m = minis.get(f.id);
        if (!m) {
          const e = div('vj-mini');
          e.style.setProperty('--cor', f.visual.cor || '#c8a45a');
          const nome = el('b', '', f.nome);
          const hp = criarBarra('hp');
          const aura = criarBarra('aura');
          const san = criarBarra('san');
          const corpo = div('vj-mini-corpo');
          const finas = div('vj-mini-finas');
          finas.append(aura.el, san.el);
          corpo.append(nome, hp.el, finas);
          e.append(criarRetrato(f.nome, f.visual.cor, f.visual.sprites?.retrato), corpo);
          grupo.append(e);
          m = { el: e, nome, hp, aura, san };
          minis.set(f.id, m);
        }
        const max = derivarFicha(f);
        texto(m.nome, f.nome);
        m.hp.definir(f.hp, max.hpMax);
        m.aura.definir(f.aura, max.auraMax);
        m.san.definir(f.san, max.sanMax);
        m.el.title = `${f.nome} · HP ${f.hp}/${max.hpMax} · Aura ${f.aura}/${max.auraMax} · Sanidade ${f.san}/${max.sanMax}`;
      }
      for (const [id, m] of minis) {
        if (!vistos.has(id)) {
          m.el.remove();
          minis.delete(id);
        }
      }

      const nova = d.dica ?? '';
      if (nova !== dicaAtual) {
        dicaAtual = nova;
        classe(dica, 'escondido', !nova);
        if (nova) {
          // "E  Falar": o primeiro pedaço curto é a tecla
          const m = /^(\S{1,6})\s{2,}(.+)$|^([A-Z0-9])\s+(.+)$/.exec(nova.trim());
          texto(teclaLetra, m ? m[1] ?? m[3] : '');
          classe(tecla, 'escondido', !m);
          texto(dicaTexto, m ? m[2] ?? m[4] : nova);
          dica.animate({ translate: ['0 8px', '0 0'], opacity: [0, 1] }, { duration: 160, easing: 'ease-out' });
        }
      }
    },
  };
}
