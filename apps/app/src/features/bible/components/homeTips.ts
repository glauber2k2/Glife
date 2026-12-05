// Dicas contextuais do Glife no início da Bíblia e células da grade de dias dos planos (regras puras).
import { getBook } from '@glife/domain/bible';

export interface HomeTipsInput {
  last: { book: string; chapter: number; verse: number | null } | null;
  activePlan: { name: string; remainingDays: number; streak: number } | null;
}

/** Três frases vivas do Glife no cartão da raiz, sempre a partir dos dados reais do usuário. */
export function buildHomeTips({ last, activePlan }: HomeTipsInput): [string, string, string] {
  const resumeBook = last ? getBook(last.book)?.name : null;
  const tip1 =
    last && resumeBook
      ? `Você parou em ${resumeBook} ${last.chapter}${last.verse ? `:${last.verse}` : ''}. Quer um resumo do que vem a seguir?`
      : 'Comece por Gênesis 1 ou peça uma sugestão de leitura para hoje.';
  const tip2 = activePlan
    ? `Faltam ${activePlan.remainingDays} ${activePlan.remainingDays === 1 ? 'dia' : 'dias'} para terminar ${activePlan.name}.${activePlan.streak > 1 ? ` Você está em ${activePlan.streak} dias seguidos!` : ''}`
    : 'Diga quanto tempo você tem por dia e eu monto um plano de leitura para você.';
  const tip3 = 'Grife um versículo e toque em mim: eu explico em palavras simples.';
  return [tip1, tip2, tip3];
}

export type PlanCellState = 'done' | 'current' | 'missed' | 'todo';

export interface PlanGridCell {
  day: number;
  state: PlanCellState;
}

/**
 * Monta até `maxCells` células da grade de progresso de um plano (8 colunas, como no protótipo).
 * Planos mais longos mostram uma janela centrada no dia atual.
 */
export function buildPlanGridCells(
  totalDays: number,
  doneDays: readonly number[],
  missedDays: readonly number[],
  currentDay: number | null,
  maxCells = 16,
): PlanGridCell[] {
  const count = Math.min(totalDays, maxCells);
  const doneSet = new Set(doneDays);
  const missedSet = new Set(missedDays);
  let start = 1;
  if (totalDays > count && currentDay !== null) {
    start = Math.max(1, Math.min(totalDays - count + 1, currentDay - Math.floor(count / 2)));
  }
  return Array.from({ length: count }, (_, i) => {
    const day = start + i;
    const state: PlanCellState = doneSet.has(day)
      ? 'done'
      : currentDay === day
        ? 'current'
        : missedSet.has(day)
          ? 'missed'
          : 'todo';
    return { day, state };
  });
}
