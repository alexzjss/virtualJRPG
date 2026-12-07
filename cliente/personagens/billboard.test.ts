// Testes do rig billboard: escolha de direção com histerese, mapeamento AnimNome→Pose,
// linha do tempo dos quadros e validação dos manifestos em public/.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { validarManifesto } from '../../shared/sprites';
import { escolherDirecao, poseDeAnim, quadroIndex, type EscolhaDir } from './billboard/logica';
import type { PoseSprite } from '../../shared/tipos';
import type { AnimNome } from '../nucleo/contratos';

const dir = (d: 'frente' | 'perfil' | 'costas', e = false): EscolhaDir => ({ dir: d, espelho: e });
const seq = (rel: number, e: EscolhaDir) => escolherDirecao(rel, e);

describe('escolherDirecao', () => {
  it('frente perto de 0, costas perto de π, perfil no meio', () => {
    expect(seq(0, dir('costas')).dir).toBe('frente');
    expect(seq(Math.PI, dir('frente')).dir).toBe('costas');
    expect(seq(Math.PI / 2, dir('frente')).dir).toBe('perfil');
    expect(seq(-Math.PI / 2, dir('costas')).dir).toBe('perfil');
  });
  it('histerese: não pisca na fronteira frente/perfil', () => {
    const lim = Math.PI / 3;
    let e = dir('frente');
    e = seq(lim + 0.05, e); // passou da fronteira mas dentro da margem: continua frente
    expect(e.dir).toBe('frente');
    e = seq(lim + 0.2, e); // cruzou a margem: vira perfil
    expect(e.dir).toBe('perfil');
    e = seq(lim + 0.05, e); // voltando: segura perfil dentro da margem
    expect(e.dir).toBe('perfil');
    e = seq(lim - 0.2, e);
    expect(e.dir).toBe('frente');
  });
  it('histerese na fronteira perfil/costas', () => {
    const lim = (2 * Math.PI) / 3;
    let e = seq(lim + 0.05, dir('perfil'));
    expect(e.dir).toBe('perfil');
    e = seq(lim + 0.2, e);
    expect(e.dir).toBe('costas');
    e = seq(lim - 0.05, e);
    expect(e.dir).toBe('costas');
  });
  it('perfil espelha pelo lado', () => {
    const e1 = seq(Math.PI / 2, dir('frente'));
    const e2 = seq(-Math.PI / 2, dir('frente'));
    expect(e1.dir).toBe('perfil');
    expect(e2.dir).toBe('perfil');
    expect(e1.espelho).not.toBe(e2.espelho);
  });
});

describe('poseDeAnim', () => {
  const casos: [AnimNome, PoseSprite][] = [
    ['parado', 'parado'], ['andar', 'andar'], ['correr', 'andar'], ['guarda', 'parado'],
    ['ataque', 'ataque'], ['investida', 'ataque'], ['conjurar', 'conjurar'], ['atingido', 'atingido'],
    ['aparar', 'aparar'], ['esquivar', 'esquivar'], ['caido', 'caido'], ['vitoria', 'vitoria'], ['erguer', 'atingido'],
  ];
  it.each(casos)('%s → %s', (a, p) => expect(poseDeAnim(a).pose).toBe(p));
  it('correr é andar mais rápido', () => expect(poseDeAnim('correr').vel).toBeGreaterThan(1));
  it('erguer toca atingido de trás para frente', () => expect(poseDeAnim('erguer').reverso).toBe(true));
});

describe('quadroIndex (animação em dois)', () => {
  const pd = (n: number, impacto?: number) => ({
    quadros: Array.from({ length: n }, (_, i) => i), fps: 12, laco: false, impacto,
  });
  it('laço: troca no fps e dá a volta', () => {
    const p = { ...pd(4), laco: true };
    expect(quadroIndex(p, 0, 0, true)).toBe(0);
    expect(quadroIndex(p, 0.09, 0, true)).toBe(1); // 12 fps → ~83 ms por quadro
    expect(quadroIndex(p, 1.0, 0, true)).toBe(0); // 12 quadros de 4 → volta
  });
  it('uma vez só: segura o quadro de impacto', () => {
    const p = pd(3, 1);
    const dur = 0.95;
    expect(quadroIndex(p, 0.02, dur, false)).toBe(0);
    expect(quadroIndex(p, 0.2, dur, false)).toBe(1); // impacto
    expect(quadroIndex(p, 0.5, dur, false)).toBe(1); // segurado
    expect(quadroIndex(p, dur - 0.01, dur, false)).toBe(2); // último só no fim
  });
  it('nunca passa do último quadro', () => {
    expect(quadroIndex(pd(3), 99, 0.95, false)).toBe(2);
    expect(quadroIndex(pd(1), 5, 1, false)).toBe(0);
  });
});

describe('manifestos em public/', () => {
  const pastas = ['shinkai', 'mikhail-artes-batalha', 'mikhail', 'thomas', 'satan-renascido'];
  it.each(pastas)('%s valida', (id) => {
    const m = JSON.parse(readFileSync(`public/personagens/${id}/manifesto.json`, 'utf8')) as unknown;
    expect(validarManifesto(m)).toEqual([]);
  });
});
