import { createInMemoryFinance } from '@glife/domain/testing';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { useFinanceActions } from '../src/features/finance/hooks/useFinanceActions';

const context = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../src/features/finance/hooks/FinanceData', () => ({ useFinance: () => context.value }));

const USER = '00000000-0000-4000-8000-000000000001';

function setup(refreshFails = true) {
  const repos = createInMemoryFinance(USER);
  context.value = { repos, data: null, refresh: async () => { if (refreshFails) throw new Error('releitura indisponível'); } };
  let actions: ReturnType<typeof useFinanceActions>;
  function Probe() { actions = useFinanceActions(); return null; }
  renderToStaticMarkup(createElement(Probe));
  return { repos, actions: actions! };
}

describe('persistência da nova conta e do novo cartão', () => {
  it('confirma a conta gravada mesmo quando a atualização da lista falha', async () => {
    const { repos, actions } = setup();
    const result = await actions.createAccount({ kind: 'checking', name: 'Nubank', initialCents: -10000 });
    expect(result.refreshFailed).toBe(true);
    expect((await repos.accounts.list()).map((a) => [a.name, a.initial_balance_cents])).toEqual([['Nubank', -10000]]);
  });

  it('confirma cartão e histórico gravados mesmo quando a atualização da lista falha', async () => {
    const { repos, actions } = setup();
    const payer = await repos.accounts.create({ kind: 'checking', name: 'Conta pagadora' });
    const result = await actions.createCard({ name: 'Cartão', closingDay: 3, dueDay: 10, limitCents: null, payerId: payer.id, existing: { openCents: 40000, parcels: [{ description: 'Notebook', cents: 10000, index: 2, count: 3 }] } }, '2026-11-29');
    expect(result.refreshFailed).toBe(true);
    expect((await repos.accounts.list()).filter((a) => a.kind === 'credit_card')).toHaveLength(1);
    const firstInvoice = await repos.transactions.listRange({ from: '2026-11-01', to: '2026-12-31' });
    expect(firstInvoice.filter((tx) => tx.invoice_month === '2026-12').reduce((total, tx) => total + tx.amount_cents, 0)).toBe(50000);
  });

  it('uma falha de gravação continua sendo erro e não deixa conta criada', async () => {
    const { repos, actions } = setup(false);
    await expect(actions.createAccount({ kind: 'checking', name: '', initialCents: 0 })).rejects.toThrow();
    expect(await repos.accounts.list()).toHaveLength(0);
  });
});
