// Kit de leitura de Finanças para o Glife IA, composto na raiz. Lê os dados mais recentes já carregados pelas telas
// (o kit não muda a cada atualização). Sem sessão, kit vazio.
import type { AiToolKit } from '@glife/domain/ai';
import type { FinanceData } from '@glife/domain/finance';
import { useEffect, useMemo, useState } from 'react';

import { LatestBox } from '@/shared/lib/latestBox';

import { useFinanceMaybe } from '../hooks/FinanceData';
import { createFinanceAiKit } from './financeAiKit';

const EMPTY: AiToolKit = { executors: {}, undo: {} };


export function useFinanceAiTools(): AiToolKit {
  const finance = useFinanceMaybe();
  // Caixa estável com os dados mais recentes: o kit lê na hora de rodar a ferramenta, não na renderização.
  const [latest] = useState(() => new LatestBox<FinanceData | null>(null));
  const current = finance?.data ?? null;
  useEffect(() => latest.set(current), [latest, current]);
  const signedIn = finance !== null;
  return useMemo(() => (signedIn ? createFinanceAiKit(async () => latest.get()) : EMPTY), [signedIn, latest]);
}
