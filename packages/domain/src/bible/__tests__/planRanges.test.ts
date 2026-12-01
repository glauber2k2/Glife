import { describe, expect, it } from 'vitest';
import { schedule, type PlanRule } from '../index.ts';

const today = '2026-11-27';
const rule: PlanRule = { groups: [], days: 2, weekdays: [0, 1, 2, 3, 4, 5, 6], start_date: today, pauses: [] };

describe('cronograma de trechos em sequência', () => {
  it('lê 86 capítulos na ordem escolhida, inclusive na passagem entre Testamentos', () => {
    const refs = schedule({
      ...rule,
      ranges: [{ from: 'MAT.1', to: 'MRK.3' }, { from: 'GEN.1', to: 'EXO.5' }],
    }, today).flatMap((day) => day.refs);
    expect(refs).toHaveLength(86);
    expect(refs.slice(0, 4)).toEqual(['MAT.1', 'MAT.2', 'MAT.3', 'MAT.4']);
    expect(refs.slice(27, 32)).toEqual(['MAT.28', 'MRK.1', 'MRK.2', 'MRK.3', 'GEN.1']);
    expect(refs.slice(80)).toEqual(['GEN.50', 'EXO.1', 'EXO.2', 'EXO.3', 'EXO.4', 'EXO.5']);
    expect(new Set(refs).size).toBe(86);
  });

  it('combina os trechos descontínuos no rótulo, mesmo dentro do mesmo livro', () => {
    const [day] = schedule({
      ...rule,
      days: 1,
      ranges: [{ from: 'MRK.3', to: 'MRK.3' }, { from: 'GEN.1', to: 'GEN.1' }, { from: 'GEN.3', to: 'GEN.4' }],
    }, today);
    expect(day?.label).toBe('Marcos 3 + Gênesis 1 + Gênesis 3–4');
  });

  it('usa os grupos quando a coluna de trechos chega nula', () => {
    const [day] = schedule({ ...rule, days: 1, groups: ['apoc'], ranges: null }, today);
    expect(day?.label).toBe('Apocalipse 1–22');
  });

  it('nunca inclui dias vazios, inclusive com duração acima da fonte em dados legados', () => {
    const days = schedule({
      ...rule,
      days: 7,
      ranges: [{ from: 'MRK.3', to: 'MRK.3' }, { from: 'GEN.1', to: 'GEN.1' }],
    }, today);
    expect(days.map((day) => day.refs)).toEqual([['MRK.3'], ['GEN.1']]);
  });
});
