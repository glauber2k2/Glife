// Folha "Orçamento de {categoria}" (protótipo v2, folha `orc`): limite por mês que vale deste mês em diante; zero tira
// a categoria do orçamento. Desfazer volta ao limite de antes.
import type { Category, Month } from '@glife/domain/finance';
import { useState } from 'react';

import { Button, Sheet, useToast } from '@/shared/ui';

import { useFinanceActions } from '../hooks/useFinanceActions';
import { failureReason } from './errors';
import { MONTH_NAMES } from './format';
import { InfoNote } from './kit';
import { MoneyField } from './ui';

export function BudgetLimitSheet({
  category,
  month,
  current,
  onClose,
}: {
  /** null fecha a folha */
  category: Category | null;
  month: Month;
  current: number | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const { changeBudgets } = useFinanceActions();
  const [cents, setCents] = useState<number | null>(current);
  const [busy, setBusy] = useState(false);
  // Reabriu (outra categoria ou a mesma): começa do limite atual.
  const [shownFor, setShownFor] = useState<string | null>(null);
  if ((category?.id ?? null) !== shownFor) {
    setShownFor(category?.id ?? null);
    if (category) setCents(current);
  }
  const monthName = MONTH_NAMES[Number(month.slice(5, 7)) - 1];

  const save = async () => {
    if (!category || busy) return;
    setBusy(true);
    try {
      const value = cents ?? 0;
      const undo = await changeBudgets([{ categoryId: category.id, cents: value }], month);
      onClose();
      toast({
        message: value ? 'Orçamento definido' : 'Categoria fora do orçamento',
        actionLabel: 'Desfazer',
        onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)),
      });
    } catch (e) {
      console.warn('Falha ao salvar o orçamento', e);
      toast({ message: `Não foi possível salvar o orçamento: ${failureReason(e)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={!!category} onClose={onClose} title={category ? `Orçamento de ${category.name}` : undefined} subtitle={`Vale a partir de ${monthName}`}>
      <MoneyField large label="Limite por mês" cents={cents} onChange={setCents} />
      <InfoNote>Vale a partir deste mês; os meses anteriores não mudam. Zero tira a categoria do orçamento.</InfoNote>
      <Button label="Salvar orçamento" haptic fullWidth loading={busy} onPress={() => void save()} />
    </Sheet>
  );
}
