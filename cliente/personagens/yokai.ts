// Visual procedural de reserva dos yokai (ids de regras/bestiario-yokai.ts): forma, cores, arma e traços.
import type { VisualPersonagem } from '../../shared/tipos';

/** Os 13 yokai do bestiário (seção 7). Visual de reserva: vale enquanto `motor.inimigo(id)` não devolver o oficial
 *  (vitrine e mundo usam esta tabela). */
export const VISUAIS_YOKAI: Record<string, VisualPersonagem> = {
  hitodama: { nome: 'Hitodama', cor: '#6fd8c8', forma: 'espectro', escala: 0.62, roupa: '#3aa89c', pele: '#d6fff4', arma: 'nenhuma', tracos: ['chamas'] },
  'kappa-do-brejo': { nome: 'Kappa do Brejo', cor: '#8fd400', forma: 'humanoide', escala: 0.8, pele: '#5f8a5a', roupa: '#3a4a34', cabelo: '#1f2a1c', arma: 'garras', tracos: ['presas'] },
  'noppera-bo': { nome: 'Noppera-bō', cor: '#b9b2c8', forma: 'humanoide', escala: 1.0, pele: '#e6dfd2', roupa: '#2a2836', cabelo: '#15141c', arma: 'nenhuma', tracos: ['cabelo-longo'] },
  'oni-menor': { nome: 'Oni Menor', cor: '#d1123f', forma: 'humanoide', escala: 1.2, pele: '#a8443e', roupa: '#2d2526', cabelo: '#1b1b1b', arma: 'clava', tracos: ['chifres', 'presas'] },
  'nure-onna': { nome: 'Nure-onna', cor: '#4a9a8a', forma: 'espectro', escala: 1.1, pele: '#c9d6d2', roupa: '#274a4a', cabelo: '#10161c', arma: 'garras', tracos: ['cabelo-longo', 'cauda', 'presas'] },
  'tengu-caido': { nome: 'Tengu Caído', cor: '#a3122a', forma: 'humanoide', escala: 1.1, pele: '#b8a89a', roupa: '#22202c', cabelo: '#16141c', arma: 'naginata', tracos: ['asas', 'mascara'] },
  jorogumo: { nome: 'Jorōgumo', cor: '#c8a45a', forma: 'humanoide', escala: 1.05, pele: '#e2d6cc', roupa: '#3a1a2a', cabelo: '#120f16', arma: 'garras', tracos: ['cabelo-longo', 'olhos'] },
  'oni-de-clava': { nome: 'Oni de Clava', cor: '#e0314a', forma: 'colosso', escala: 1.35, pele: '#8e3a3a', roupa: '#2a2228', cabelo: '#141218', arma: 'clava', tracos: ['chifres', 'presas'] },
  onryo: { nome: 'Onryō', cor: '#b9a8e8', forma: 'espectro', escala: 1.05, pele: '#cfd3e6', roupa: '#e2dcec', cabelo: '#100e18', arma: 'nenhuma', tracos: ['cabelo-longo'] },
  tsuchigumo: { nome: 'Tsuchigumo', cor: '#8fd400', forma: 'besta', escala: 1.5, pele: '#3a3040', roupa: '#3a3040', cabelo: '#1c1622', arma: 'garras', tracos: ['olhos', 'presas'] },
  gashadokuro: { nome: 'Gashadokuro', cor: '#6f8fd8', forma: 'colosso', escala: 2.1, pele: '#d9d2bd', roupa: '#1d1a28', arma: 'nenhuma', tracos: ['ossos'] },
  nue: { nome: 'Nue', cor: '#f5c518', forma: 'besta', escala: 1.7, pele: '#4a3a34', roupa: '#4a3a34', cabelo: '#1a1418', arma: 'garras', tracos: ['cauda', 'chamas', 'presas', 'chifres'] },
  'shuten-doji': { nome: 'Shuten-dōji', cor: '#e0314a', forma: 'colosso', escala: 1.6, pele: '#7a2a30', roupa: '#1c1620', cabelo: '#e4dcc6', arma: 'naginata', tracos: ['chifres', 'presas', 'cabelo-longo'] },
};
