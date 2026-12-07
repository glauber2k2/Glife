import { AGENDA_TABLES, createAgendaRepository, type AgendaRows } from '@glife/domain/agenda';
import { AI_MEMORY_TABLES, createAiMemoryRepository, createAiPreferencesRepository, createAliasBook, findAiTool, type AiExecContext, type AiMemoryRows } from '@glife/domain/ai';
import { newAccount, newBudget, newCategory, newTransaction, type FinanceData } from '@glife/domain/finance';
import { createInMemoryNotes, createMemoryRowStore } from '@glife/domain/testing';
import { describe, expect, it, vi } from 'vitest';

import { createMemoryAiKit } from '@/features/ai/data/memoryAiKit';
import { executeToolCall } from '@/features/ai/executor';
import { createAgendaAiKit } from '@/features/agenda/ai/agendaAiKit';
import { createFinanceAiKit } from '@/features/finance/ai/financeAiKit';
import { createNotesAiKit } from '@/features/notes/ai/notesAiKit';

const USER = '00000000-0000-4000-8000-00000000000a';
const ctx = (): AiExecContext => ({ aliases: createAliasBook(), today: '2026-12-04' });

function memorySetup() {
  const store = createMemoryRowStore<AiMemoryRows>(AI_MEMORY_TABLES, USER);
  const memory = createAiMemoryRepository(store, USER);
  const prefs = createAiPreferencesRepository(store, USER);
  return { memory, prefs, kit: createMemoryAiKit(memory, prefs) };
}

describe('memory_save: guardar na memória com o sim do usuário', () => {
  it('a definição pede confirmação com a pergunta própria', () => {
    const def = findAiTool('memory_save')!;
    expect(def.risk).toBe('confirm');
    expect(def.ask).toEqual({ title: 'Guardar na memória?', yes: 'Guardar', no: 'Agora não' });
  });

  it('pergunta antes e só grava com o "Guardar"', async () => {
    const { kit, memory } = memorySetup();
    const confirm = vi.fn(async () => false);
    const log = { record: vi.fn() };
    const out = await executeToolCall({ toolName: 'memory_save', input: { text: 'Recebe o salário no dia 10' } }, { kit, ctx: ctx(), confirm, log, conversationId: 'c1' });
    expect(confirm).toHaveBeenCalledWith('Recebe o salário no dia 10', { title: 'Guardar na memória?', yes: 'Guardar', no: 'Agora não' });
    expect(out).toEqual({ status: 'cancelled' });
    expect(await memory.list()).toEqual([]);
  });

  it('grava o texto real (sem marcadores) e desfazer esquece', async () => {
    const { kit, memory } = memorySetup();
    const c = ctx();
    const r = await kit.executors.memory_save!({ text: c.aliases.mask('Telefone da Bia: 11 98765-4321') }, c);
    const saved = await memory.list();
    expect(saved.map((m) => m.text)).toEqual(['Telefone da Bia: 11 98765-4321']);
    expect(r.touches).toEqual([{ entity: 'memory', id: saved[0]!.id, kind: 'create', before: null }]);
    await kit.undo.memory!(r.touches[0]!);
    expect(await memory.list()).toEqual([]);
  });

  it('com a memória desligada, não grava e explica ao modelo', async () => {
    const { kit, prefs, memory } = memorySetup();
    await prefs.update({ memoryEnabled: false });
    const out = await executeToolCall({ toolName: 'memory_save', input: { text: 'Gosta de café' } }, { kit, ctx: ctx(), confirm: async () => true, log: { record: vi.fn() }, conversationId: 'c1' });
    expect(out).toMatchObject({ error: expect.stringContaining('desligada') });
    expect(await memory.list()).toEqual([]);
  });
});

function financeData(): FinanceData {
  const account = newAccount({ name: 'Conta', kind: 'checking' }, USER);
  const market = newCategory({ name: 'Mercado', kind: 'expense', color: 'sage', icon: 'basket' }, USER);
  const fun = newCategory({ name: 'Lazer', kind: 'expense', color: 'steel', icon: 'film' }, USER);
  const tx = (cents: number, date: string, category = market.id) => newTransaction({ type: 'expense', amount_cents: cents, date, account_id: account.id, category_id: category }, USER);
  return {
    accounts: [account],
    categories: [market, fun],
    transactions: [tx(50000, '2026-12-02'), tx(31240, '2026-12-03'), tx(99000, '2026-11-10'), tx(2000, '2026-12-01', fun.id)],
    rules: [],
    budgets: [newBudget({ category_id: market.id, starts_month: '2026-01', amount_cents: 120000 }, USER)],
  };
}

describe('finance_spending: quanto gastei', () => {
  it('soma a categoria no mês, compara com o mês anterior e mostra o orçamento', async () => {
    const kit = createFinanceAiKit(async () => financeData());
    const r = await kit.executors.finance_spending!({ category: 'mercado' }, ctx());
    expect(r.output).toMatchObject({ month: '2026-12', category: 'Mercado', spent: 'R$ 812,40', previous: 'R$ 990,00', change_pct: -18, budget: 'R$ 1.200,00' });
    expect(r.display).toEqual({ kind: 'stat', module: 'wallet', label: 'Mercado · dezembro', value: 'R$ 812,40', ratio: 0.677, caption: '68% do orçamento de R$ 1.200,00' });
    expect(r.touches).toEqual([]);
  });

  it('sem categoria, soma todas as despesas do mês', async () => {
    const kit = createFinanceAiKit(async () => financeData());
    const r = await kit.executors.finance_spending!({}, ctx());
    expect(r.output).toMatchObject({ spent: 'R$ 832,40' });
    expect(r.display).toMatchObject({ kind: 'stat', label: 'Gastos · dezembro', value: 'R$ 832,40' });
  });

  it('categoria desconhecida volta erro com as categorias que existem', async () => {
    const kit = createFinanceAiKit(async () => financeData());
    await expect(kit.executors.finance_spending!({ category: 'viagem' }, ctx())).rejects.toThrow(/Mercado, Lazer/);
  });
});

describe('cartões das ferramentas de agenda e notas', () => {
  it('lembrete criado vira cartão de ação; agenda vira lista', async () => {
    const agenda = createAgendaRepository(createMemoryRowStore<AgendaRows>(AGENDA_TABLES, USER), USER);
    const kit = createAgendaAiKit(agenda);
    const r = await kit.executors.reminder_create!({ title: 'Pagar a fatura do cartão', start_date: '2026-12-05', time: '09:00' }, ctx());
    expect(r.display).toEqual({ kind: 'action', module: 'alarm', title: 'Pagar a fatura do cartão', meta: 'Lembrete · sáb, 05/12 · 09:00', undone: 'Lembrete desfeito' });
    const list = await kit.executors.agenda_list!({ from: '2026-12-05', to: '2026-12-05' }, ctx());
    expect(list.display).toEqual({ kind: 'list', rows: [{ time: '09:00', title: 'Pagar a fatura do cartão', module: 'alarm' }] });
  });

  it('nota criada vira cartão de ação', async () => {
    const { notes, folders } = createInMemoryNotes(USER);
    const r = await createNotesAiKit(notes, folders).executors.notes_create!({ title: 'Ideia para o fim de semana' }, ctx());
    expect(r.display).toEqual({ kind: 'action', module: 'note', title: 'Ideia para o fim de semana', meta: 'Nota · agora', undone: 'Nota desfeita' });
  });
});
