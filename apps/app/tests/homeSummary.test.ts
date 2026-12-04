import { newEvent, newReminder } from '@glife/domain/agenda';
import { describe, expect, it } from 'vitest';

import { todayAgenda } from '../src/features/agenda/components/todaySummary';
import { spentOn } from '../src/features/finance/components/todayFinance';
import { doneLabel, homeDate } from '../src/features/today/screens/greeting';

const day = '2026-12-04';

describe('resumo da agenda no Início', () => {
  it('conta compromissos, lembretes e o que já foi feito; Próximos só com o que ainda vem', () => {
    const events = [
      newEvent({ title: 'Reunião', start_date: day, start_time: '08:00', end_time: '09:00' }, 'u'),
      newEvent({ title: 'Culto', start_date: day, start_time: '19:00', end_time: '20:30', location: 'Igreja' }, 'u'),
    ];
    const reminders = [
      { ...newReminder({ title: 'Vitamina', start_date: day, time: '07:00' }, 'u'), done_at: `${day}T10:00:00.000Z` },
      newReminder({ title: 'Conta de luz', start_date: day, time: '14:00' }, 'u'),
    ];
    const r = todayAgenda({ events, reminders }, { date: day, time: '10:00' });
    expect(r.events).toBe(2);
    expect(r.reminders).toBe(2);
    expect(r.total).toBe(4);
    expect(r.done).toBe(2);
    expect(r.upcoming.map((i) => [i.title, i.time, i.meta])).toEqual([
      ['Conta de luz', '14:00', 'Lembrete'],
      ['Culto', '19:00', 'Agenda · Igreja'],
    ]);
  });

  it('lembrete atrasado de outro dia vem primeiro', () => {
    const reminders = [newReminder({ title: 'Pagar boleto', start_date: '2026-12-02', time: '09:00' }, 'u')];
    const r = todayAgenda({ events: [], reminders }, { date: day, time: '10:00' });
    expect(r.upcoming[0]).toMatchObject({ title: 'Pagar boleto', time: 'Atrasado', meta: 'Lembrete atrasado' });
  });
});

describe('gasto de hoje', () => {
  it('soma só despesas confirmadas do dia, sem ajustes nem excluídas', () => {
    const tx = (o: object) => ({ type: 'expense', status: 'confirmed', is_adjustment: false, date: day, deleted_at: null, amount_cents: 1000, ...o });
    const transactions = [tx({}), tx({ amount_cents: 2490 }), tx({ status: 'planned' }), tx({ type: 'income' }), tx({ is_adjustment: true }), tx({ date: '2026-12-03' }), tx({ deleted_at: 'x' })];
    expect(spentOn({ transactions } as never, day)).toBe(3490);
  });
});

describe('cabeçalho do Início', () => {
  it('data curta e contagem do dia', () => {
    expect(homeDate(new Date(2026, 11, 4))).toBe('Sexta, 4 de dezembro');
    expect(doneLabel(3, 7)).toBe('3 de 7 feitos');
    expect(doneLabel(1, 1)).toBe('1 de 1 feito');
    expect(doneLabel(0, 0)).toBe('Nada marcado');
  });
});
