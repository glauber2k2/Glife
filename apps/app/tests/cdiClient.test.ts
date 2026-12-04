import { describe, expect, it, vi } from 'vitest';

import { createCdiClient } from '../src/features/finance/data/cdiClient';

const answer = (body: unknown, ok = true) => vi.fn(async (_url: string) => ({ ok, json: async () => body }));

describe('CDI do Banco Central', () => {
  it('converte datas e taxas e pede só o período', async () => {
    const fetch = answer([{ data: '02/12/2026', valor: '0.050788' }, { data: '03/12/2026', valor: '0.05' }]);
    expect(await createCdiClient(fetch).rates('2026-12-01', '2026-12-04')).toEqual([
      { date: '2026-12-02', pct: 0.050788 },
      { date: '2026-12-03', pct: 0.05 },
    ]);
    expect(fetch.mock.calls[0]![0]).toContain('dataInicial=01/12/2026&dataFinal=04/12/2026');
  });
  it('resposta com erro ou formato inesperado é falha', async () => {
    await expect(createCdiClient(answer([], false)).rates('2026-12-01', '2026-12-04')).rejects.toThrow();
    await expect(createCdiClient(answer({ error: 'x' })).rates('2026-12-01', '2026-12-04')).rejects.toThrow();
    await expect(createCdiClient(answer([{ data: 'ontem', valor: 'muito' }])).rates('2026-12-01', '2026-12-04')).rejects.toThrow();
  });
});
