// Ações da fila do banco com aviso e Desfazer: lançar (depois que a folha criou o lançamento), descartar, lançar várias
// com a sugestão (tudo ou nada) e confirmar um previsto sugerido com o valor do banco.
import type { PlannedItem } from '@glife/domain/finance';
import type { BankImport, EntryPrefill } from '@glife/domain/openfinance';
import { useCallback, useMemo } from 'react';

import { useToast } from '@/shared/ui';

import { discardImport, launchImport, type BankImportDeps } from './bankImportActions';
import { useOpenFinance } from './OpenFinanceData';
import type { Undo } from './settlePlanned';
import { useFinanceActions, type CreatedEntry, type EntryForm } from './useFinanceActions';

export const formFromPrefill = (p: EntryPrefill, accountId: string): EntryForm => ({
  type: p.type,
  cents: p.cents * p.installments,
  description: p.description,
  categoryId: p.categoryId,
  accountId,
  toAccountId: null,
  installments: p.installments,
  date: p.date,
  planned: false,
  repeat: null,
});

export function useBankImportActions() {
  const of = useOpenFinance();
  const toast = useToast();
  const { createEntry, discardEntry, settle } = useFinanceActions();
  const repo = of?.repo ?? null;

  const deps = useMemo<BankImportDeps | null>(
    () =>
      repo
        ? {
            discardEntry,
            resolve: (id, status, txId) => repo.resolve(id, status, txId),
            reopen: (id) => repo.reopen(id),
            upsertRule: (key, cat, desc) => repo.upsertRule(key, cat, desc),
          }
        : null,
    [repo, discardEntry],
  );

  const offerUndo = useCallback(
    (message: string, undo: Undo) =>
      toast({ message, actionLabel: 'Desfazer', onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)) }),
    [toast],
  );

  return useMemo(
    () => ({
      async launch(imp: BankImport, created: CreatedEntry, form: EntryForm, remember: boolean) {
        if (!deps) throw new Error('Sem sessão');
        const undo = await launchImport(deps, imp, created, form, remember);
        offerUndo(`${form.description || 'Lançamento'} lançado`, undo);
      },
      async discard(imp: BankImport, name: string) {
        if (!deps) return;
        try {
          offerUndo(`${name} descartado`, await discardImport(deps, imp));
        } catch (e) {
          console.warn('Falha ao descartar', e);
          toast({ message: 'Não foi possível descartar agora.' });
        }
      },
      /** Lança todas com a sugestão. Se uma falhar, desfaz as anteriores e nada fica pela metade. */
      async launchMany(items: readonly { imp: BankImport; form: EntryForm }[]) {
        if (!deps) return;
        const done: Undo[] = [];
        try {
          for (const { imp, form } of items) {
            const created = await createEntry(form);
            done.push(await launchImport(deps, imp, created, form, false));
          }
          offerUndo(`${items.length} lançamentos criados com a sugestão`, async () => {
            for (const u of done.reverse()) await u();
          });
        } catch (e) {
          for (const u of done.reverse()) await u().catch(() => undefined);
          console.warn('Falha ao lançar em lote', e);
          toast({ message: 'Não foi possível lançar todas. Nada foi alterado.' });
        }
      },
      /** Já está lançado (parcela 2 de N em diante): só liga a movimentação ao lançamento existente. */
      async linkExisting(imp: BankImport, transactionId: string, name: string) {
        if (!repo) return;
        try {
          await repo.resolve(imp.id, 'launched', transactionId);
          offerUndo(`${name} ligada ao lançamento existente`, () => repo.reopen(imp.id));
        } catch (e) {
          console.warn('Falha ao ligar a parcela', e);
          toast({ message: 'Não foi possível ligar agora.' });
        }
      },
      /** "É esse": confirma o previsto com o valor e a data do banco e tira a movimentação da fila. */
      async confirmPlanned(imp: BankImport, item: PlannedItem) {
        if (!deps || !repo) return;
        try {
          const undoSettle = await settle(item, 'confirmed', { amount_cents: imp.amount_cents, date: imp.date });
          try {
            await repo.resolve(imp.id, 'auto_paid', item.transactionId ?? item.key);
          } catch (e) {
            await undoSettle().catch(() => undefined);
            throw e;
          }
          offerUndo(`${item.description || 'Previsto'} pago`, async () => {
            await undoSettle();
            await repo.reopen(imp.id);
          });
        } catch (e) {
          console.warn('Falha ao confirmar o previsto', e);
          toast({ message: 'Não foi possível confirmar agora.' });
        }
      },
    }),
    [deps, repo, offerUndo, toast, createEntry, settle],
  );
}
