// Bestiário da campanha (criador do mestre): registrarInimigos soma ao fixo, substitui por id e entra na batalha real.
import { afterEach, describe, expect, it } from 'vitest';
import type { DefInimigo, NoGrafo } from '../shared/tipos';
import { motor } from './index';
import { normalizarTecnica } from '../shared/bestiario';
import { rngSemeado } from './rng';
import { def, ficha } from './testes.util';

const TEC: NoGrafo = normalizarTecnica({
  id: 'campanha-teste-lamento', nome: 'Lamento', tipo: 'ataque', elemento: 'oculto', attr: 'INT', alvo: 'inimigo', poder: 30,
  desc: 'Canta o nome que perdeu. Quem ouve sangra pelo ouvido.', anim: { familia: 'onda', camera: 'aproximacao' },
});
const NOVO: DefInimigo = def('campanha-teste-viuva', { nome: 'Viúva do Poço', nos: [TEC.id], hpMax: 40 });

afterEach(() => motor.registrarInimigos!([], []));

describe('registrarInimigos', () => {
  it('soma ao bestiário fixo e expõe as técnicas próprias', () => {
    const antes = motor.inimigos().length;
    motor.registrarInimigos!([NOVO], [TEC]);
    expect(motor.inimigos().length).toBe(antes + 1);
    expect(motor.inimigo(NOVO.id)?.nome).toBe('Viúva do Poço');
    expect(motor.tecnica(TEC.id)?.poder).toBe(30);
  });
  it('mesmo id substitui o fixo sem mudar a ordem; nova chamada troca o conjunto inteiro', () => {
    const fixo = motor.inimigos()[0];
    motor.registrarInimigos!([{ ...fixo, nome: 'Outro' }]);
    expect(motor.inimigos()[0].nome).toBe('Outro');
    expect(motor.inimigo(fixo.id)?.nome).toBe('Outro');
    motor.registrarInimigos!([]);
    expect(motor.inimigo(fixo.id)?.nome).toBe(fixo.nome);
  });
  it('o inimigo da campanha luta com a técnica própria, de forma determinística', () => {
    motor.registrarInimigos!([NOVO], [TEC]);
    const rodar = () => {
      const { estado } = motor.criarBatalha({ id: 'b', herois: [ficha('h')], inimigos: [motor.inimigo(NOVO.id)!], cenario: 'teste' }, rngSemeado(3));
      const ator = estado.combatentes.find((c) => c.lado === 'inimigos')!.id;
      estado.daVez = ator;
      const cmd = { ator, tipo: 'tecnica' as const, no: TEC.id, alvos: ['h'] };
      expect(motor.telegrafar(estado, cmd).nome).toBe('Lamento');
      return motor.resolver(estado, cmd, [], rngSemeado(7));
    };
    expect(rodar()).toEqual(rodar());
  });
});
