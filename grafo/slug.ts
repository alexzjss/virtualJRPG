// Regra única de ids do grafo: `${setor}-${slug(nome)}`. Os escritores dos setores usam estas funções.
import type { Setor } from '../shared/tipos';

/** Minúsculas, sem acento; tudo que não é [a-z0-9] vira '-'; sem '-' repetido nem nas pontas. */
export function slug(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Id de uma técnica do kit atual (ou de qualquer nó nomeado): 'indra' + 'Faísca Dupla' → 'indra-faisca-dupla'. */
export function idAtual(setor: Setor, nome: string): string {
  return `${setor}-${slug(nome)}`;
}
