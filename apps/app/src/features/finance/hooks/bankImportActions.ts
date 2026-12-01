// Resolver uma movimentação da fila do banco. Tudo ou nada: se marcar a importação ou lembrar a categoria falhar,
// o lançamento recém-criado sai de novo e a movimentação continua na fila.
import type { BankImport, ResolvedStatus } from '@glife/domain/openfinance';

import type { Undo } from './settlePlanned';
import type { CreatedEntry, EntryForm } from './useFinanceActions';

export interface BankImportDeps {
  discardEntry: (c: CreatedEntry) => Promise<void>;
  resolve: (id: string, status: ResolvedStatus, transactionId: string | null) => Promise<void>;
  reopen: (id: string) => Promise<void>;
  upsertRule: (merchantKey: string, categoryId: string | null, description: string) => Promise<unknown>;
}

export async function launchImport(deps: BankImportDeps, imp: BankImport, created: CreatedEntry, form: EntryForm, remember: boolean): Promise<Undo> {
  let resolved = false;
  try {
    await deps.resolve(imp.id, 'launched', created.txIds[0] ?? null);
    resolved = true;
    if (remember && imp.merchant_key) await deps.upsertRule(imp.merchant_key, form.categoryId, form.description.trim());
  } catch (e) {
    await deps.discardEntry(created).catch(() => undefined);
    if (resolved) await deps.reopen(imp.id).catch(() => undefined);
    throw e;
  }
  return async () => {
    await deps.discardEntry(created);
    await deps.reopen(imp.id);
  };
}

export async function discardImport(deps: Pick<BankImportDeps, 'resolve' | 'reopen'>, imp: BankImport): Promise<Undo> {
  await deps.resolve(imp.id, 'discarded', null);
  return () => deps.reopen(imp.id);
}
