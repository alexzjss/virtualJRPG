// Regras de aprendizado de nós do grafo (fora de combate).
import type { Ficha, Vinculo } from '../shared/tipos';
import { VINCULOS } from '../shared/tipos';
import { tecnica } from './base';

const ehVinculo = (s: string): s is Vinculo => (VINCULOS as string[]).includes(s);

export function podeAprender(f: Ficha, id: string, grupo: Ficha[]): { ok: boolean; motivo?: string; custo: number } {
  const no = tecnica(id);
  if (!no) return { ok: false, motivo: `Nó inexistente: ${id}`, custo: 0 };
  const custo = no.xp;
  const nao = (motivo: string) => ({ ok: false, motivo, custo });
  if (f.nos.includes(id)) return nao('Já aprendido');
  if (ehVinculo(no.setor) && !f.vinculos.includes(no.setor)) return nao(`Setor trancado: exige o Vínculo ${no.setor}`);
  for (const pai of no.requer) {
    if (!f.nos.includes(pai)) return nao(`Falta aprender: ${tecnica(pai)?.nome ?? pai}`);
  }
  if (no.requerUm?.length && !no.requerUm.some((p) => f.nos.includes(p))) {
    return nao(`Falta aprender um destes: ${no.requerUm.map((p) => tecnica(p)?.nome ?? p).join(', ')}`);
  }
  for (const [a, v] of Object.entries(no.attrReq ?? {})) {
    if ((f.attrs[a as keyof Ficha['attrs']] ?? 0) < (v ?? 0)) return nao(`Exige ${a} ${v}`);
  }
  if (no.despertar) {
    // Despertar do patrono: o do setor; em setor aberto, o do elemento (ou qualquer um, se o elemento não é um Vínculo)
    const patrono = ehVinculo(no.setor) ? no.setor : ehVinculo(no.elemento) ? no.elemento : null;
    const tem = patrono ? f.despertares.includes(patrono) : f.despertares.length > 0;
    if (!tem) return nao(patrono ? `Exige o Despertar de ${patrono}` : 'Exige um Despertar');
  }
  if (no.rel === 'dupla') {
    const par = no.dupla?.parceiro;
    if (!par) throw new Error(`nó '${no.id}' campo dupla.parceiro: ausente em rel 'dupla'`);
    const setorPar = tecnica(par)?.setor;
    const tem = grupo.some((g) => g.id !== f.id && (g.nos.includes(par) || (setorPar !== undefined && ehVinculo(setorPar) && g.vinculos.includes(setorPar))));
    if (!tem) return nao(`Exige um aliado com ${tecnica(par)?.nome ?? par}`);
  }
  if (f.xp < custo) return nao(`XP insuficiente: ${f.xp}/${custo}`);
  return { ok: true, custo };
}
