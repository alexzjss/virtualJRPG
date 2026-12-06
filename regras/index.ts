// Motor de regras — esqueleto. A implementação real é do agente de lógica
// (docs/DESIGN.md, seção "Regras de combate"; convenções em .devin/skills/regras-combate).
// Aqui só `derivar` funciona (fórmulas do design); o resto lança erro até ser implementado.
import type { MotorRegras } from '../shared/tipos';

const FALTA = 'motor: não implementado';

export const motor: MotorRegras = {
  criarBatalha() {
    throw new Error(FALTA);
  },
  previsaoFila() {
    throw new Error(FALTA);
  },
  opcoes() {
    throw new Error(FALTA);
  },
  telegrafar() {
    throw new Error(FALTA);
  },
  resolver() {
    throw new Error(FALTA);
  },
  decidirIA() {
    throw new Error(FALTA);
  },
  tecnica() {
    return undefined;
  },
  inimigo() {
    return undefined;
  },
  inimigos() {
    return [];
  },
  derivar(f) {
    // HP máx = 30 + CON×1,5 · Aura máx = 10 + (INT+SAB)/4 · Sanidade máx = 10 + (SAB+CAR)/4
    return {
      hpMax: Math.floor(30 + f.attrs.CON * 1.5),
      auraMax: Math.floor(10 + (f.attrs.INT + f.attrs.SAB) / 4),
      sanMax: Math.floor(10 + (f.attrs.SAB + f.attrs.CAR) / 4),
    };
  },
  podeAprender() {
    throw new Error(FALTA);
  },
};
