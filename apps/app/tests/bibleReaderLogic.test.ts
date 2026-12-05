import { planStatus, type BiblePlan } from '@glife/domain/bible';
import { describe, expect, it } from 'vitest';

import {
  activePlanForChapter,
  chapterCopyText,
  estimateVerseFromScroll,
  lineHeightPresetIndex,
  readChaptersInBook,
  verseGapForLineHeight,
} from '../src/features/bible/components/readerLogic';
import type { PlanView } from '../src/features/bible/hooks/usePlanStatuses';

const PLAN: BiblePlan = {
  id: 'p1',
  user_id: 'u1',
  name: 'Romanos em 16 dias',
  groups: [],
  ranges: [{ from: 'ROM.1', to: 'ROM.16' }],
  days: 16,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  start_date: '2026-12-01',
  reminder_time: '07:00',
  color_hue: 350,
  pauses: [],
  completed_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
};

function makeView(reads: { ref: string; read_on: string }[], today = '2026-12-04'): PlanView {
  const status = planStatus(PLAN, reads, today);
  return { plan: PLAN, reads, status, done: status.completed };
}

describe('regras do leitor do protótipo', () => {
  it('converte entrelinhas para Compacto (0), Normal (1) ou Amplo (2) e calcula o vão entre versículos', () => {
    expect(lineHeightPresetIndex(1.55)).toBe(0);
    expect(lineHeightPresetIndex(1.6)).toBe(0);
    expect(lineHeightPresetIndex(1.75)).toBe(1);
    expect(lineHeightPresetIndex(1.85)).toBe(1);
    expect(lineHeightPresetIndex(1.95)).toBe(2);
    expect(lineHeightPresetIndex(2.0)).toBe(2);
    expect(verseGapForLineHeight(1.55)).toBe(2);
    expect(verseGapForLineHeight(1.75)).toBe(4);
    expect(verseGapForLineHeight(2.0)).toBe(8);
  });

  it('estima o versículo visível conforme a rolagem acompanha a lista', () => {
    const pos = new Map([
      [1, 0],
      [2, 80],
      [3, 180],
      [4, 290],
    ]);
    expect(estimateVerseFromScroll(0, new Map(), 100)).toBeNull();
    expect(estimateVerseFromScroll(50, pos, 100)).toBe(1);
    expect(estimateVerseFromScroll(160, pos, 100)).toBe(2);
    expect(estimateVerseFromScroll(320, pos, 100)).toBe(3);
    expect(estimateVerseFromScroll(500, pos, 100)).toBe(4);
  });

  it('reúne os capítulos do livro marcados como lidos em qualquer plano', () => {
    const set = readChaptersInBook('ROM', [
      { reads: [{ ref: 'ROM.1', read_on: '2026-12-01' }, { ref: 'ROM.2', read_on: '2026-12-02' }, { ref: 'PSA.23', read_on: '2026-12-02' }] },
      { reads: [{ ref: 'ROM.7', read_on: '2026-12-03' }] },
    ]);
    expect([...set].sort((a, b) => a - b)).toEqual([1, 2, 7]);
  });

  it('encontra o plano ligado ao capítulo, priorizando a leitura de hoje', () => {
    const view = makeView([
      { ref: 'ROM.1', read_on: '2026-12-01' },
      { ref: 'ROM.2', read_on: '2026-12-02' },
      { ref: 'ROM.3', read_on: '2026-12-03' },
    ], '2026-12-04');
    const todayMatch = activePlanForChapter('ROM', 4, null, [view], '2026-12-04');
    expect(todayMatch?.day.n).toBe(4);
    expect(todayMatch?.isToday).toBe(true);
    const otherMatch = activePlanForChapter('ROM', 8, null, [view], '2026-12-04');
    expect(otherMatch?.day.n).toBe(8);
    expect(otherMatch?.isToday).toBe(false);
    expect(activePlanForChapter('GEN', 1, null, [view], '2026-12-04')).toBeNull();
  });

  it('formata o capítulo inteiro com sigla da tradução para copiar ou compartilhar', () => {
    expect(chapterCopyText('ROM', 8, ['Primeira frase.', '', 'Terceira frase.'], 'BLIVRE')).toBe(
      'Romanos 8 (BLIVRE)\n\n1 Primeira frase.\n3 Terceira frase.',
    );
  });
});
