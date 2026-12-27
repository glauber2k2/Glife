// Peças comuns aos executores das ferramentas MCP. A entrada já chega validada pelo handler.
import { RepositoryError } from '@glife/domain/core';

export type McpExecutor = (input: unknown) => Promise<unknown>;

/** Linha para o modelo: sem `user_id` (não serve para nada lá). */
export const publicRow = <T extends { user_id: string }>({ user_id: _owner, ...rest }: T) => rest;

export const defined = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

/** Troca os nomes das ferramentas (`account`) pelos das colunas (`account_id`); o que não veio continua de fora. */
export function renamed(input: object, names: Record<string, string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(defined(input)).map(([k, v]) => [names[k] ?? k, v]));
}

/** Entrada recusada com motivo que pode ir ao cliente (nunca com dados do usuário). */
export const refuse = (reason: string) => new RepositoryError('validation', { cause: new RangeError(reason) });

/** Mais novos primeiro, com limite e o total encontrado. */
export function latest<T extends { date: string; id: string }>(rows: readonly T[], limit: number): { total: number; rows: T[] } {
  const sorted = [...rows].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return { total: rows.length, rows: sorted.slice(0, limit) };
}

/** Período que cobre todas as datas do lote. */
export function spanOf(dates: readonly string[]): { from: string; to: string } {
  const sorted = [...dates].sort();
  return { from: sorted[0]!, to: sorted.at(-1)! };
}
