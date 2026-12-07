import { describe, expect, it } from 'vitest';
import type { Telegrafo } from '../../shared/tipos';
import {
  AVISO_MS, ESPACO_MS, avaliarSegurar, avaliarSimultaneo, avaliarToque, avaliarTraco,
  estrelas, media, planejarAtaque, planejarDefesa, respostaAtaque, respostaDefesa,
} from './qte';

const tel = (x: Partial<Telegrafo>): Telegrafo => ({
  seq: 1, comando: { ator: 'a', tipo: 'tecnica', no: 'indra-faisca', alvos: ['b'] }, nome: 'Faísca', elemento: 'indra',
  anim: { familia: 'corte' }, golpes: [{ alvo: 'b', i: 0, defesa: 'aparar' }], grau: 1, esperaDe: ['a'], prazoMs: 8000, ...x,
});

describe('plano de QTE', () => {
  it('grau 1–2: um botão no impacto, com aviso', () => {
    const p = planejarAtaque(tel({ grau: 2 }), 'corte', [660]);
    expect(p.passos).toHaveLength(1);
    expect(p.passos[0].tecla).toBe('j');
    expect(p.passos[0].emMs).toBe(p.impactos[0]);
    expect(p.passos[0].emMs).toBeGreaterThanOrEqual(AVISO_MS);
    expect(planejarAtaque(tel({}), 'investida', [660]).passos[0].tecla).toBe('d');
  });
  it('grau 3–4: 2 a 3 botões terminando no impacto; menos passos que golpes repete o último', () => {
    const t = tel({ grau: 3, golpes: [0, 1, 2, 3].map((i) => ({ alvo: 'b', i })) });
    const p = planejarAtaque(t, 'corte', [660, 380, 620, 420]);
    expect(p.passos).toHaveLength(3);
    for (let i = 1; i < 3; i++) expect(p.passos[i].emMs - p.passos[i - 1].emMs).toBeGreaterThanOrEqual(ESPACO_MS);
    const r = respostaAtaque(t, p, [0, 1, 2, 3], ['perfeito', 'bom', 'falha']);
    expect(r.ataque).toEqual(['perfeito', 'bom', 'falha', 'falha']);
    const um = planejarAtaque(tel({ grau: 4 }), 'raio', [660]);
    expect(um.passos.length).toBe(2);
    expect(um.passos[um.passos.length - 1].emMs).toBe(um.impactos[0]);
  });
  it('ápice: 5 a 7 botões, determinístico, nunca 3 iguais seguidos; 5 estrelas = final secreto', () => {
    const t = tel({ grau: 6, apice: true });
    const p = planejarAtaque(t, 'area', [660]);
    expect(p.passos.length).toBeGreaterThanOrEqual(5);
    expect(p.passos.length).toBeLessThanOrEqual(7);
    expect(planejarAtaque(t, 'area', [660])).toEqual(p);
    for (let i = 2; i < p.passos.length; i++) expect(p.passos[i].tecla === p.passos[i - 1].tecla && p.passos[i].tecla === p.passos[i - 2].tecla).toBe(false);
    for (let i = 1; i < p.passos.length; i++) {
      const d = p.passos[i].emMs - p.passos[i - 1].emMs;
      expect(d).toBeGreaterThanOrEqual(420);
      expect(d).toBeLessThanOrEqual(520);
    }
    expect(respostaAtaque(t, p, [0], p.passos.map(() => 'perfeito'))).toEqual({ ataque: ['perfeito'], secreto: true });
    expect(respostaAtaque(t, p, [0], p.passos.map(() => 'bom')).secreto).toBe(false);
  });
  it('defesa: botão indicado por golpe; sem defesa pedida não há botão', () => {
    const t = tel({ golpes: [{ alvo: 'h', i: 0, defesa: 'aparar' }, { alvo: 'h', i: 1, defesa: 'esquivar' }, { alvo: 'h', i: 2 }] });
    const p = planejarDefesa(t, [[0], [1], [2]], new Set(['h']), [820, 540, 800]);
    expect(p.passos.map((x) => x.tecla)).toEqual(['j', 'k']);
    expect(p.passoDaBatida).toEqual([0, 1, -1]);
    expect(respostaDefesa(t, p, [0, 1, 2], 'h', ['perfeito', 'falha'])).toEqual([
      { tipo: 'aparar', q: 'perfeito' }, { tipo: 'nenhuma', q: 'falha' }, { tipo: 'nenhuma', q: 'falha' },
    ]);
  });
  it('ápice inimigo: sequência de 4 a 6 para sobreviver; os golpes que sobram levam a média', () => {
    const t = tel({ apice: true, golpes: Array.from({ length: 8 }, (_, i) => ({ alvo: 'h', i, defesa: 'aparar' as const })) });
    const p = planejarDefesa(t, [[0, 1, 2, 3, 4, 5, 6, 7]], new Set(['h']), [820]);
    expect(p.modo).toBe('apice');
    expect(p.passos.length).toBeGreaterThanOrEqual(4);
    expect(p.passos.length).toBeLessThanOrEqual(6);
    const d = respostaDefesa(t, p, new Array(8).fill(0), 'h', p.passos.map(() => 'perfeito'));
    expect(d).toHaveLength(8);
    expect(d.every((x) => x.tipo === 'aparar' && x.q === 'perfeito')).toBe(true);
  });
  it('estrelas e média', () => {
    expect(estrelas(['perfeito', 'bom', 'falha'])).toBe(1.5);
    expect(media(['perfeito', 'perfeito', 'bom'])).toBe('perfeito');
    expect(media(['bom', 'falha'])).toBe('falha');
    expect(media([])).toBe('falha');
  });
});

describe('tipos de passo por contexto', () => {
  const tipo = (p: { tipo?: string }) => p.tipo ?? 'toque';
  it('carga/conjuração (ritual, projetil, selo): segurar', () => {
    for (const familia of ['ritual', 'projetil', 'selo', 'onda'] as const) {
      const p = planejarAtaque(tel({ grau: 1 }), familia, [700]);
      expect(p.passos[0].tipo).toBe('segurar');
      expect(p.passos[0].segurarMs).toBeGreaterThan(200);
    }
  });
  it('corte de grau alto: o último passo é traçar', () => {
    const p = planejarAtaque(tel({ grau: 5 }), 'corte', [700]);
    const ultimo = p.passos[p.passos.length - 1];
    expect(ultimo.tipo).toBe('tracar');
    expect(ultimo.traco?.length).toBeGreaterThanOrEqual(3);
    for (const t of ultimo.traco ?? []) {
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x).toBeLessThanOrEqual(1);
    }
  });
  it('área / alvos múltiplos: primeiro passo simultâneo com tecla2', () => {
    const p = planejarAtaque(tel({ grau: 3, golpes: [{ alvo: 'b', i: 0 }, { alvo: 'c', i: 0, simultaneo: true }] }), 'area', [660, 400]);
    expect(p.passos[0].tipo).toBe('simultaneo');
    expect(p.passos[0].tecla2).toBeDefined();
    expect(p.passos[0].tecla2).not.toBe(p.passos[0].tecla);
  });
  it('taijutsu de vários golpes: ritmo', () => {
    const p = planejarAtaque(tel({ grau: 3, golpes: [0, 1, 2].map((i) => ({ alvo: 'b', i })) }), 'soco', [660, 400, 500]);
    expect(p.passos.every((s) => tipo(s) === 'ritmo')).toBe(true);
  });
  it('ápice: mistura com segurar, simultâneo e traço final com kanji do elemento', () => {
    const t = tel({ grau: 6, apice: true, anim: { familia: 'area', kanji: '雷' } });
    const p = planejarAtaque(t, 'area', [660]);
    const tipos = p.passos.map(tipo);
    expect(tipos[p.passos.length - 1]).toBe('tracar');
    expect(p.passos[p.passos.length - 1].kanji).toBe('雷');
    expect(tipos).toContain('segurar');
    expect(tipos).toContain('simultaneo');
    // determinístico: mesma técnica + seq → mesmo plano
    expect(planejarAtaque(t, 'area', [660])).toEqual(p);
  });
  it('ápice inimigo: último passo segurado (aparo de ápice)', () => {
    const t = tel({ apice: true, golpes: [{ alvo: 'h', i: 0, defesa: 'aparar' }] });
    const p = planejarDefesa(t, [[0]], new Set(['h']), [820]);
    expect(p.passos[p.passos.length - 1].tipo).toBe('segurar');
  });
});

describe('pontuação dos tipos', () => {
  it('toque', () => {
    expect(avaliarToque(30, 70, 160)).toBe('perfeito');
    expect(avaliarToque(-120, 70, 160)).toBe('bom');
    expect(avaliarToque(300, 70, 160)).toBe('falha');
  });
  it('segurar: exige carga mínima e soltar na faixa', () => {
    expect(avaliarSegurar(20, 400, 400, 70, 160)).toBe('perfeito');
    expect(avaliarSegurar(-140, 400, 400, 70, 160)).toBe('bom');
    expect(avaliarSegurar(10, 150, 400, 70, 160)).toBe('falha'); // soltou rápido demais
    expect(avaliarSegurar(500, 400, 400, 70, 160)).toBe('falha'); // segurou além da faixa
  });
  it('simultâneo: ±60 ms pleno, até 250 ms vale bom, mais que isso falha', () => {
    expect(avaliarSimultaneo(30, 40, 70, 160)).toBe('perfeito');
    expect(avaliarSimultaneo(30, 120, 70, 160)).toBe('bom'); // longe demais para perfeito
    expect(avaliarSimultaneo(30, 300, 70, 160)).toBe('falha');
    expect(avaliarSimultaneo(300, 20, 70, 160)).toBe('falha'); // juntas mas fora do tempo
  });
  it('traçar: cobertura + prazo', () => {
    expect(avaliarTraco(0.95, -100, 160)).toBe('perfeito');
    expect(avaliarTraco(0.8, 50, 160)).toBe('bom');
    expect(avaliarTraco(0.9, 200, 160)).toBe('falha'); // preciso mas atrasado
    expect(avaliarTraco(0.4, -100, 160)).toBe('falha');
  });
});
