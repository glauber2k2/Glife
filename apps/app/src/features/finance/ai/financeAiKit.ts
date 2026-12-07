// Executor de `finance_spending` (definição em `@glife/domain/finance` → ai-tools): gasto do mês no total ou numa
// categoria, com o mês anterior e o orçamento. Usa a mesma visão do mês das telas de Finanças. Só lê.
import { AiToolError, type AiToolKit } from '@glife/domain/ai';
import { addMonths, collectOccurrences, formatBRL, lastDayOf, monthOf, monthOverview, type FinanceData, type Month } from '@glife/domain/finance';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const monthName = (m: Month) => MONTHS[Number(m.slice(5, 7)) - 1]!;
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

function spentIn(data: FinanceData, today: string, month: Month, categoryId: string | null) {
  const rows = monthOverview(data, collectOccurrences(data, lastDayOf(month)), today, month).budgets;
  const picked = categoryId ? rows.filter((r) => r.category.id === categoryId) : rows;
  return { spent: picked.reduce((s, r) => s + r.spent, 0), budget: categoryId ? (picked[0]?.budget ?? null) : null };
}

export function createFinanceAiKit(getData: () => Promise<FinanceData | null>): AiToolKit {
  return {
    executors: {
      async finance_spending(input, ctx) {
        const data = await getData();
        if (!data) throw new AiToolError('Finanças ainda não carregaram. Tente de novo em instantes.');
        const { month = monthOf(ctx.today), category } = input as { month?: Month; category?: string };
        const expense = data.categories.filter((c) => c.deleted_at === null && !c.archived && c.kind === 'expense');
        const found = category ? expense.find((c) => fold(c.name) === fold(category)) ?? expense.find((c) => fold(c.name).includes(fold(category))) : null;
        if (category && !found) throw new AiToolError(`Não achei a categoria "${category}". Categorias: ${expense.map((c) => c.name).join(', ')}.`);

        const now = spentIn(data, ctx.today, month, found?.id ?? null);
        const prevMonth = addMonths(month, -1);
        const prev = spentIn(data, ctx.today, prevMonth, found?.id ?? null);
        const changePct = prev.spent > 0 ? Math.round(((now.spent - prev.spent) / prev.spent) * 100) : null;
        const ratio = now.budget ? Math.min(1, Math.round((now.spent / now.budget) * 1000) / 1000) : null;
        const caption =
          now.budget && ratio !== null
            ? `${Math.round((now.spent / now.budget) * 100)}% do orçamento de ${formatBRL(now.budget)}`
            : changePct === null
              ? `Sem gastos em ${monthName(prevMonth)} para comparar`
              : `${Math.abs(changePct)}% ${changePct <= 0 ? 'a menos' : 'a mais'} que em ${monthName(prevMonth)}`;
        return {
          output: {
            month,
            category: found?.name ?? null,
            spent: formatBRL(now.spent),
            previous: formatBRL(prev.spent),
            change_pct: changePct,
            budget: now.budget ? formatBRL(now.budget) : null,
          },
          touches: [],
          summary: '',
          display: { kind: 'stat', module: 'wallet', label: `${found?.name ?? 'Gastos'} · ${monthName(month)}`, value: formatBRL(now.spent), ratio, caption },
        };
      },
    },
    undo: {},
  };
}
