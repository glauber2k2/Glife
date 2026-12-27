// Prováveis repetidos ao registrar um extrato ou proventos a partir de um print (sem identificador do banco).
// Compara o efeito na conta: conta, direção, data e valor. Conta por quantidade: cada linha existente só "gasta" um
// candidato, então duas compras iguais no mesmo dia entram as duas. Provento, aporte e resgate com conta também mexem
// no saldo, por isso lançamentos e movimentos são cruzados.
import { isAlive } from '../core/index.ts';
import type { InvestmentMovement } from './investments.ts';
import type { Transaction } from './model.ts';

type TxLike = Pick<Transaction, 'type' | 'amount_cents' | 'date' | 'account_id' | 'to_account_id'>;
type MovementLike = Pick<InvestmentMovement, 'asset_id' | 'kind' | 'amount_cents' | 'date' | 'account_id'>;

export interface DuplicateOf {
  kind: 'transaction' | 'movement';
  id: string;
}
export interface DuplicateSplit {
  /** índices dos candidatos novos */
  fresh: number[];
  duplicates: { index: number; existing: DuplicateOf }[];
}

const effect = (accountId: string, direction: 'in' | 'out', date: string, cents: number) => `${accountId}|${direction}|${date}|${cents}`;

function effectsOfTransaction(t: TxLike): string[] {
  if (t.type === 'income') return [effect(t.account_id, 'in', t.date, t.amount_cents)];
  const out = effect(t.account_id, 'out', t.date, t.amount_cents);
  return t.type === 'transfer' && t.to_account_id ? [out, effect(t.to_account_id, 'in', t.date, t.amount_cents)] : [out];
}
function effectsOfMovement(m: MovementLike): string[] {
  if (m.account_id === null || m.kind === 'quote') return [];
  return [effect(m.account_id, m.kind === 'contribution' ? 'out' : 'in', m.date, m.amount_cents)];
}
const movementKey = (m: MovementLike) => `${m.asset_id}|${m.kind}|${m.date}|${m.amount_cents}`;

type Existing = DuplicateOf & { keys: string[] };

function split(candidates: readonly string[][], existing: readonly Existing[]): DuplicateSplit {
  const byKey = new Map<string, Existing[]>();
  for (const e of existing) for (const k of e.keys) byKey.set(k, [...(byKey.get(k) ?? []), e]);
  const used = new Set<string>();
  const result: DuplicateSplit = { fresh: [], duplicates: [] };
  candidates.forEach((keys, index) => {
    const match = keys.flatMap((k) => byKey.get(k) ?? []).find((e) => !used.has(e.id));
    if (!match) return void result.fresh.push(index);
    used.add(match.id);
    result.duplicates.push({ index, existing: { kind: match.kind, id: match.id } });
  });
  return result;
}

const countedTransactions = (txs: readonly Transaction[]): Existing[] =>
  txs
    .filter((t) => isAlive(t) && t.status !== 'skipped' && !t.is_adjustment)
    .map((t) => ({ kind: 'transaction', id: t.id, keys: effectsOfTransaction(t) }));

export function splitDuplicateTransactions(candidates: readonly TxLike[], txs: readonly Transaction[], movements: readonly InvestmentMovement[]): DuplicateSplit {
  return split(candidates.map(effectsOfTransaction), [
    ...countedTransactions(txs),
    ...movements.filter(isAlive).map((m): Existing => ({ kind: 'movement', id: m.id, keys: effectsOfMovement(m) })),
  ]);
}

export function splitDuplicateMovements(candidates: readonly MovementLike[], txs: readonly Transaction[], movements: readonly InvestmentMovement[]): DuplicateSplit {
  return split(
    candidates.map((m) => [movementKey(m), ...effectsOfMovement(m)]),
    [...movements.filter(isAlive).map((m): Existing => ({ kind: 'movement', id: m.id, keys: [movementKey(m)] })), ...countedTransactions(txs)],
  );
}
