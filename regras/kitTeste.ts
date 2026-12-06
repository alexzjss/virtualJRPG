// Kit de teste: técnicas simples no espírito do kit atual, usadas quando o grafo ainda não tem os nós dos heróis
// (simulação) e como base estável para testes. Ids `teste-*` nunca colidem com o grafo.
import type { NoGrafo } from '../shared/tipos';

type Parcial = Pick<NoGrafo, 'id' | 'nome' | 'tipo' | 'elemento'> & Partial<NoGrafo>;
export function noTeste(p: Parcial): NoGrafo {
  return { setor: 'marcial', ramo: 'Teste', desc: '', grau: 1, xp: 10, rel: 'raiz', requer: [], ...p };
}

export const KIT_TESTE: Record<string, NoGrafo[]> = {
  shinkai: [
    noTeste({ id: 'teste-faisca', nome: 'Faísca', tipo: 'ataque', elemento: 'indra', attr: 'INT', alvo: 'inimigo', poder: 10, ct: 70, custo: { aura: 3 }, efeitos: [{ t: 'cond', cond: 'paralisia', turnos: 1, chance: 15 }] }),
    noTeste({ id: 'teste-lamina-de-indra', nome: 'Lâmina de Indra', tipo: 'ataque', elemento: 'indra', attr: 'FOR', alvo: 'inimigo', poder: 15, custo: { aura: 4 } }),
    noTeste({ id: 'teste-selo-de-indra', nome: 'Selo de Indra', tipo: 'ataque', elemento: 'indra', attr: 'INT', alvo: 'inimigo', poder: 8, custo: { aura: 3 }, efeitos: [{ t: 'selo', turnos: 2, poder: 14 }] }),
    noTeste({ id: 'teste-manto-da-tempestade', nome: 'Manto da Tempestade', tipo: 'forma', elemento: 'indra', alvo: 'self', custo: { aura: 3 }, forma: { turnos: 3, mods: { agi: 10, atk: 15 } } }),
  ],
  mikhail: [
    noTeste({ id: 'teste-lamina-de-vento', nome: 'Lâmina de Vento', tipo: 'ataque', elemento: 'fuhaku', attr: 'DES', alvo: 'inimigo', poder: 10, ct: 70, custo: { aura: 3 } }),
    noTeste({ id: 'teste-corte-de-fuhaku', nome: 'Corte de Fuhaku', tipo: 'ataque', elemento: 'fuhaku', attr: 'DES', alvo: 'inimigo', poder: 14, golpes: 2, ct: 85, custo: { aura: 5 } }),
    noTeste({ id: 'teste-empurrao', nome: 'Empurrão', tipo: 'ataque', elemento: 'fuhaku', attr: 'DES', alvo: 'inimigo', poder: 9, ct: 65, custo: { aura: 4 }, efeitos: [{ t: 'empurrar', v: 40 }] }),
    noTeste({ id: 'teste-canhao-de-aura', nome: 'Canhão de Aura', tipo: 'ataque', elemento: 'aura', attr: 'SAB', alvo: 'inimigo', poder: 21, ct: 110, custo: { aura: 7 } }),
  ],
  thomas: [
    noTeste({ id: 'teste-golpe-pesado', nome: 'Golpe Pesado', tipo: 'ataque', elemento: 'fis', attr: 'FOR', alvo: 'inimigo', poder: 13, custo: { aura: 3 }, efeitos: [{ t: 'quebra', v: 6 }] }),
    noTeste({ id: 'teste-chute-doentio', nome: 'Chute Doentio', tipo: 'ataque', elemento: 'hiruko', attr: 'FOR', alvo: 'inimigo', poder: 17, custo: { aura: 7 }, efeitos: [{ t: 'acumular', cond: 'doenca', n: 2, em: 'self' }] }),
    noTeste({ id: 'teste-evolucao-forcada', nome: 'Evolução Forçada', tipo: 'cura', elemento: 'hiruko', attr: 'CON', alvo: 'aliado', poder: 16, custo: { aura: 4 } }),
    noTeste({ id: 'teste-colera', nome: 'Cólera', tipo: 'forma', elemento: 'fis', alvo: 'self', custo: { aura: 3 }, forma: { turnos: 3, mods: { atk: 20, def: -10 } } }),
  ],
};
