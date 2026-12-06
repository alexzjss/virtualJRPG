// Montagem do grafo da mandala: índices porId/filhos e posição PROVISÓRIA por fatia de setor.
// O layout definitivo (ramos em espiral, duplas vizinhas) é trabalho do agente de narrativa.
import { SETORES, type Grafo, type NoGrafo, type PosNo } from '../shared/tipos';

export function montarGrafo(nos: NoGrafo[]): Grafo {
  const porId: Record<string, NoGrafo> = {};
  const filhos: Record<string, string[]> = {};
  const pos: Record<string, PosNo> = {};
  const contagemSetor = new Map<string, number>();
  const fatia = (Math.PI * 2) / SETORES.length;

  for (const no of nos) {
    porId[no.id] = no;
    filhos[no.id] ??= [];
    for (const pai of [...no.requer, ...(no.requerUm ?? [])]) {
      (filhos[pai] ??= []).push(no.id);
    }
    const i = contagemSetor.get(no.setor) ?? 0;
    contagemSetor.set(no.setor, i + 1);
    // provisório: fatia igual por setor, leque interno pelo índice no setor, raio pelo grau
    const ang = SETORES.indexOf(no.setor) * fatia + (i - 6) * 0.03;
    const raio = no.grau * 100;
    pos[no.id] = { id: no.id, x: Math.cos(ang) * raio, y: Math.sin(ang) * raio, ang, raio };
  }
  return { nos, porId, pos, filhos };
}
