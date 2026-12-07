import { describe, expect, it } from 'vitest';
import { grafo } from '../../grafo';
import { motor } from '../../regras';
import { fichasExemplo } from '../../shared/exemplos';
import type { Ficha } from '../../shared/tipos';
import {
  ABAS, agruparTecnicas, deslocamento, escalaRadar, girar, grupoDoNo, imagemHeroi, podeAbrirMenu, pontosRadar, resumirBuild,
  setoresAcessiveis, type EstadoAbertura,
} from './menu-logica';

const fichas = (): Ficha[] => fichasExemplo(grafo);
const base: EstadoAbertura = { emBatalha: false, mandalaAberta: false, outraTela: false, temFicha: true, papel: 'jogador' };

describe('quando o menu abre', () => {
  it('abre no mundo, para jogador e offline', () => {
    expect(podeAbrirMenu(base)).toBe(true);
    expect(podeAbrirMenu({ ...base, papel: 'offline' })).toBe(true);
  });
  it('nunca na batalha, sobre a mandala, sobre outra tela, sem ficha ou para o mestre', () => {
    expect(podeAbrirMenu({ ...base, emBatalha: true })).toBe(false);
    expect(podeAbrirMenu({ ...base, mandalaAberta: true })).toBe(false);
    expect(podeAbrirMenu({ ...base, outraTela: true })).toBe(false);
    expect(podeAbrirMenu({ ...base, temFicha: false })).toBe(false);
    expect(podeAbrirMenu({ ...base, papel: 'mestre' })).toBe(false);
  });
});

describe('arco de abas', () => {
  it('quatro abas com kanji, na ordem combinada', () => {
    expect(ABAS.map((a) => a.id)).toEqual(['status', 'tecnicas', 'mandala', 'grupo']);
    expect(ABAS.map((a) => a.kanji)).toEqual(['身', '技', '曼荼羅', '仲間']);
  });
  it('gira sem fim nos dois sentidos', () => {
    expect(girar(0, -1, 4)).toBe(3);
    expect(girar(3, 1, 4)).toBe(0);
    expect(girar(1, 9, 4)).toBe(2);
  });
  it('deslocamento com sinal em volta da aba ativa', () => {
    expect([0, 1, 2, 3].map((i) => deslocamento(i, 0, 4))).toEqual([0, 1, 2, -1]);
    expect([0, 1, 2, 3].map((i) => deslocamento(i, 2, 4))).toEqual([2, -1, 0, 1]);
  });
});

describe('técnicas aprendidas', () => {
  it('agrupa todas as técnicas da ficha sem perder nenhuma, sem grupo vazio', () => {
    for (const f of fichas()) {
      const g = agruparTecnicas(f, grafo);
      const total = g.reduce((s, x) => s + x.itens.length, 0);
      expect(total).toBe(f.nos.filter((id) => grafo.porId[id]).length);
      expect(g.every((x) => x.itens.length > 0)).toBe(true);
      for (const x of g) for (const n of x.itens) expect(grupoDoNo(n)).toBe(x.id);
    }
  });
  it('técnicas do Vínculo da ficha vêm antes das de outros setores', () => {
    const f = fichas()[0];
    for (const g of agruparTecnicas(f, grafo)) {
      const idx = g.itens.map((n) => (f.vinculos.includes(n.setor as never) ? 0 : 1));
      expect([...idx].sort()).toEqual(idx);
    }
  });
});

describe('resumo da build', () => {
  it('ramos em progresso batem com os nós aprendidos', () => {
    const f = fichas()[0];
    const r = resumirBuild(f, grafo, motor, fichas());
    expect(r.ramos.length).toBeGreaterThan(0);
    expect(r.ramos.reduce((s, x) => s + x.feitos, 0)).toBe(f.nos.filter((id) => grafo.porId[id]).length);
    for (const x of r.ramos) expect(x.feitos).toBeLessThanOrEqual(x.total);
  });
  it('só lista o que o motor deixa aprender agora, mais barato primeiro', () => {
    const grupo = fichas();
    const f = grupo[0];
    const r = resumirBuild(f, grafo, motor, grupo);
    for (const a of r.aprendiveis) {
      expect(f.nos).not.toContain(a.no.id);
      expect(motor.podeAprender(f, a.no.id, grupo).ok).toBe(true);
      expect(a.custo).toBeLessThanOrEqual(f.xp);
    }
    for (let i = 1; i < r.aprendiveis.length; i++) expect(r.aprendiveis[i].custo).toBeGreaterThanOrEqual(r.aprendiveis[i - 1].custo);
  });
  it('sem XP livre, nada aparece para aprender', () => {
    const grupo = fichas();
    const f = { ...grupo[0], xp: 0 };
    expect(resumirBuild(f, grafo, motor, grupo).aprendiveis).toEqual([]);
  });
  it('setores acessíveis: os três abertos, os Vínculos e as liberações', () => {
    const f = { ...fichas()[0], vinculos: ['indra'], liberados: ['kagutsuchi'] } as Ficha;
    expect(setoresAcessiveis(f).sort()).toEqual(['aura', 'indra', 'kagutsuchi', 'marcial', 'oculto']);
  });
});

describe('radar de atributos', () => {
  const attrs = { FOR: 10, CON: 20, DES: 5, AGI: 0, INT: 15, SAB: 10, CAR: 10, SOR: 10 };
  it('escala fixa em 20 e sobe em degraus de 5', () => {
    expect(escalaRadar(attrs)).toBe(20);
    expect(escalaRadar({ ...attrs, FOR: 23 })).toBe(25);
  });
  it('oito pontas, a primeira no topo, raio proporcional', () => {
    const p = pontosRadar(attrs, 100);
    expect(p).toHaveLength(8);
    expect(p[0].x).toBeCloseTo(0);
    expect(p[0].y).toBeCloseTo(-50); // FOR 10/20
    expect(Math.hypot(p[1].x, p[1].y)).toBeCloseTo(100); // CON no teto
    expect(Math.hypot(p[3].x, p[3].y)).toBeCloseTo(0); // AGI 0
  });
});

describe('imagem do herói', () => {
  it('frente, depois retrato, senão nada (silhueta)', () => {
    const f = fichas()[0];
    expect(imagemHeroi(f)).toBe(f.visual.sprites?.frente);
    expect(imagemHeroi({ ...f, visual: { ...f.visual, sprites: { frente: '', costas: '', retrato: '/r.png' } } })).toBe('/r.png');
    expect(imagemHeroi({ ...f, visual: { ...f.visual, sprites: undefined } })).toBeUndefined();
  });
});

describe('XP offline (mesma conta do servidor)', () => {
  it('podeAprender recusa sem saldo livre em `xp`', () => {
    const grupo = fichas();
    const f = grupo[0];
    const r = resumirBuild(f, grafo, motor, grupo).aprendiveis[0];
    if (!r) return;
    expect(motor.podeAprender({ ...f, xp: r.custo - 1 }, r.no.id, grupo).ok).toBe(false);
  });
});
