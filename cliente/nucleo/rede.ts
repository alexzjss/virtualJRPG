// Cliente ws do jogo: um WebSocket em CAMINHO_WS na mesma origem (o Vite faz proxy em `npm run dev`;
// `npm start` serve o jogo e o ws na mesma porta). Reconecta sozinho com recuo e reenvia o último
// `entrar`; mantém a Sessao atualizada a partir das mensagens de snapshot do servidor.
import { CAMINHO_WS, type MsgCliente, type MsgServidor, type Sessao } from '../../shared/protocolo';
import type { Rede } from './contratos';

const RECUO_MS = [400, 800, 1600, 3200, 6000];
type BemVindo = Extract<MsgServidor, { t: 'bemVindo' }>;
type Ouvinte = (m: never) => void;

export interface RedeJogo extends Rede {
  /** abre (ou reusa) o soquete e envia `entrar`; resolve no `bemVindo`, rejeita no `erro` do servidor */
  entrar(o: { login: string; chaveMestre?: string; ficha?: string }): Promise<BemVindo>;
  /** soquete aberto e identificado (bemVindo recebido nesta conexão) */
  online(): boolean;
  /** avisa quando a conexão cai ou volta (reconectou e entrou de novo) */
  aoMudar(f: (online: boolean) => void): () => void;
  /** fecha de vez (sem reconectar) */
  fechar(): void;
  /** último RTT medido (ping→pong), em ms; null antes da primeira medida */
  latenciaMs(): number | null;
}

export function criarRede(): RedeJogo {
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${CAMINHO_WS}`;
  const ouvintes = new Map<MsgServidor['t'], Set<Ouvinte>>();
  const mudaram = new Set<(online: boolean) => void>();
  let ws: WebSocket | null = null;
  let sessaoAtual: Sessao | null = null;
  let ultimoEntrar: MsgCliente | null = null;
  let pendente: { ok: (m: BemVindo) => void; falha: (e: Error) => void } | null = null;
  let identificado = false;
  let tentativa = 0;
  let relogio = 0;
  let relogioPing = 0;
  let rttMs: number | null = null;
  let morto = false;

  const api: RedeJogo = {
    login: '',
    papel: 'jogador',
    fichaId: undefined,
    sessao: () => sessaoAtual,
    online: () => identificado && ws?.readyState === WebSocket.OPEN,
    aoMudar(f) {
      mudaram.add(f);
      return () => mudaram.delete(f);
    },
    em(t, f) {
      let conj = ouvintes.get(t);
      if (!conj) ouvintes.set(t, (conj = new Set()));
      const g = f as Ouvinte;
      conj.add(g);
      return () => {
        conj.delete(g);
      };
    },
    enviar(m) {
      if (m.t === 'entrar') ultimoEntrar = m;
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
    },
    entrar(o) {
      return new Promise<BemVindo>((ok, falha) => {
        pendente?.falha(new Error('outro entrar em andamento'));
        pendente = { ok, falha };
        ultimoEntrar = { t: 'entrar', login: o.login, chaveMestre: o.chaveMestre, ficha: o.ficha };
        api.login = o.login;
        abrir();
      });
    },
    fechar() {
      morto = true;
      clearTimeout(relogio);
      clearInterval(relogioPing);
      ws?.close();
    },
    latenciaMs: () => rttMs,
  };

  const avisar = (online: boolean) => mudaram.forEach((f) => f(online));

  const guardar = (m: MsgServidor) => {
    if (m.t === 'bemVindo' || m.t === 'sessao') sessaoAtual = m.sessao;
    else if (m.t === 'fichas' && sessaoAtual) sessaoAtual.fichas = m.fichas;
    else if (m.t === 'batalha' && sessaoAtual) {
      sessaoAtual.batalha = m.estado;
      sessaoAtual.fila = m.fila;
    } else if (m.t === 'eventos' && sessaoAtual) {
      sessaoAtual.batalha = m.estado;
      sessaoAtual.fila = m.fila;
    } else if (m.t === 'pos' && sessaoAtual) {
      // posições ~10 Hz: funde no snapshot para quem entrar depois
      for (const p of m.posicoes) {
        const q = sessaoAtual.posicoes.find((v) => v.id === p.id);
        if (q) Object.assign(q, p);
        else sessaoAtual.posicoes.push(p);
      }
      for (const i of m.inimigos) {
        const ini = sessaoAtual.inimigos.find((v) => v.id === i.id);
        if (ini) {
          ini.x = i.x;
          ini.z = i.z;
        }
      }
    }
  };

  const receber = (dados: string) => {
    let m: MsgServidor;
    try {
      m = JSON.parse(dados) as MsgServidor;
    } catch {
      return;
    }
    if (m.t === 'bemVindo') {
      const estava = identificado;
      identificado = true;
      tentativa = 0;
      api.login = m.login;
      api.papel = m.papel;
      api.fichaId = m.ficha;
      const p = pendente;
      pendente = null;
      p?.ok(m);
      if (!estava) avisar(true);
      // medição contínua de latência: um ping leve a cada 4 s
      clearInterval(relogioPing);
      relogioPing = window.setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'ping', c: performance.now() }));
      }, 4000);
    } else if (m.t === 'pong') {
      rttMs = Math.max(0, performance.now() - m.c);
    } else if (m.t === 'erro' && pendente && !identificado) {
      const p = pendente;
      pendente = null;
      p.falha(new Error(m.msg));
      return;
    }
    guardar(m);
    ouvintes.get(m.t)?.forEach((f) => (f as (x: MsgServidor) => void)(m));
  };

  const cair = () => {
    const estava = identificado;
    identificado = false;
    if (estava) avisar(false);
    if (morto || !ultimoEntrar) return;
    const espera = RECUO_MS[Math.min(tentativa++, RECUO_MS.length - 1)];
    clearTimeout(relogio);
    relogio = window.setTimeout(abrir, espera);
  };

  const abrir = () => {
    if (morto || (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING))) {
      if (ws?.readyState === WebSocket.OPEN && ultimoEntrar && !identificado) ws.send(JSON.stringify(ultimoEntrar));
      return;
    }
    const s = new WebSocket(url);
    ws = s;
    s.onopen = () => {
      if (ultimoEntrar) s.send(JSON.stringify(ultimoEntrar));
    };
    s.onmessage = (e) => receber(typeof e.data === 'string' ? e.data : '');
    s.onclose = () => {
      if (ws === s) ws = null;
      pendente?.falha(new Error('conexão perdida'));
      pendente = null;
      cair();
    };
    s.onerror = () => {
      // o onclose vem em seguida e agenda a reconexão
    };
  };

  return api;
}
