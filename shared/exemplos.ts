// Fichas de exemplo (Shinkai, Mikhail, Thomas) para demos e testes offline.
// Atributos e XP vêm de docs/conceitos/kit-atual.json; `nos` casa pelo NOME das técnicas do kit.
import type { Atributo, CategoriaArma, Ficha, Grafo, Vinculo, VisualPersonagem } from './tipos';
import { motor } from '../regras';
import kit from '../docs/conceitos/kit-atual.json';

interface KitPersonagem {
  vinc: string[];
  attrs: Record<Atributo, number>;
  xp: number;
  skills: { name: string }[];
}
const kits = kit as unknown as Record<string, KitPersonagem>;

interface DefExemplo {
  id: string;
  nome: string;
  vinculos: Vinculo[];
  cor: string;
  arma: { nome: string; cat: CategoriaArma; poder: number };
  armaVisual: VisualPersonagem['arma'];
  manifesto: string;
  sprites: { frente: string; costas: string; retrato: string };
}

const DEFS: DefExemplo[] = [
  {
    id: 'shinkai',
    nome: 'Shinkai',
    vinculos: ['indra'],
    cor: '#f5c518',
    arma: { nome: 'katana', cat: 'corte', poder: 8 },
    armaVisual: 'katana',
    manifesto: '/personagens/shinkai/manifesto.json',
    sprites: {
      frente: '/personagens/shinkai/frente.png',
      costas: '/personagens/shinkai/costas.png',
      retrato: '/personagens/shinkai/retrato.png',
    },
  },
  {
    id: 'mikhail',
    nome: 'Mikhail',
    vinculos: ['fuhaku'],
    cor: '#3ddc97',
    arma: { nome: 'revólver', cat: 'distancia', poder: 8 },
    armaVisual: 'revolver',
    manifesto: '/personagens/mikhail-artes-batalha/manifesto.json',
    sprites: {
      frente: '/personagens/mikhail-artes-batalha/frente.png',
      costas: '/personagens/mikhail-artes-batalha/costas.png',
      retrato: '/personagens/mikhail-artes-batalha/retrato.png',
    },
  },
  {
    id: 'thomas',
    nome: 'Thomas',
    vinculos: ['hiruko'],
    cor: '#8fd400',
    arma: { nome: 'manoplas', cat: 'impacto', poder: 8 },
    armaVisual: 'manoplas',
    manifesto: '/personagens/thomas/manifesto.json',
    sprites: {
      frente: '/characters/thomas-frente-sem-capa-v2.png',
      costas: '/characters/thomas-costas-sem-capa-v2.png',
      retrato: '/characters/thomas-retrato-sem-capa-v2.png',
    },
  },
];

export function fichasExemplo(grafo: Grafo): Ficha[] {
  return DEFS.map((def) => {
    const dados = kits[def.nome];
    const nomesTecnicas = new Set(dados.skills.map((s) => s.name));
    const nos = grafo.nos.filter((no) => nomesTecnicas.has(no.nome)).map((no) => no.id);
    const ficha: Ficha = {
      id: def.id,
      nome: def.nome,
      vinculos: def.vinculos,
      despertares: [],
      attrs: dados.attrs,
      xp: dados.xp,
      xpGasto: 0,
      nos,
      arma: def.arma,
      visual: { nome: def.nome, cor: def.cor, forma: 'humanoide', arma: def.armaVisual, manifesto: def.manifesto, sprites: def.sprites },
      hp: 0,
      aura: 0,
      san: 0,
    };
    const max = motor.derivar(ficha);
    return { ...ficha, hp: max.hpMax, aura: max.auraMax, san: max.sanMax };
  });
}
