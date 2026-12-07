import { describe, expect, it } from 'vitest';
import type { Telegrafo } from '../../shared/tipos';
import { AVISO_MS, ESPACO_MS, estrelas, media, planejarAtaque, planejarDefesa, respostaAtaque, respostaDefesa } from './qte';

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
