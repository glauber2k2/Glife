import { describe, expect, it } from 'vitest';

import { dayBlocks, weekHours, weekStart } from '../src/features/agenda/components/week';

describe('weekStart', () => {
  it('volta para a segunda-feira da semana', () => {
    expect(weekStart('2026-11-26')).toBe('2026-11-23'); // quinta
    expect(weekStart('2026-11-23')).toBe('2026-11-23'); // segunda
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // domingo
    expect(weekStart('2026-12-01')).toBe('2026-11-30'); // virada de mês
  });
});

describe('grade da semana', () => {
  const ev = (id: string, time: string | null, end_time: string | null = null, end_date = '2026-12-28') => ({ id, date: '2026-12-28', time, end_time, end_date });

  it('vai das 7 às 22 e alarga quando a semana pede', () => {
    expect(weekHours([ev('a', '09:00')])).toEqual({ from: 7, to: 22 });
    expect(weekHours([ev('a', '05:30'), ev('b', '22:30', '23:15')])).toEqual({ from: 5, to: 24 });
    expect(weekHours([ev('a', null)])).toEqual({ from: 7, to: 22 });
  });

  it('põe lado a lado só o que se sobrepõe', () => {
    const blocks = dayBlocks([ev('c', '12:00'), ev('a', '09:00', '11:00'), ev('b', '10:00', '10:30')], 7);
    expect(blocks.map((b) => [b.event.id, b.top, b.height, b.lane, b.lanes])).toEqual([
      ['a', 2, 2, 0, 2],
      ['b', 3, 0.5, 1, 2],
      ['c', 5, 1, 0, 1],
    ]);
  });

  it('evento que vira a noite vai até o fim do dia; sem hora fica fora', () => {
    expect(dayBlocks([ev('a', '22:00', '02:00', '2026-12-29'), ev('b', null)], 7).map((b) => [b.event.id, b.height])).toEqual([['a', 2]]);
  });
});
