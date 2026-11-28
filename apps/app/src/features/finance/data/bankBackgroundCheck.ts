// Conferência em segundo plano (app fechado): pergunta ao Supabase, com a sessão guardada, se chegaram movimentações
// do banco depois do último aviso e mostra um aviso local. Só contagem e texto curto; nada é gravado na fila aqui.
import type { BankImport } from '@glife/domain/openfinance';

import type { ImmediateNotice } from '@/shared/lib/notices/types';

import { bankNoticeFor } from '../hooks/bankAutoSettle';
import type { OpenFinancePrefs } from './openFinancePrefs';

export type PendingRow = Pick<BankImport, 'created_at' | 'amount_cents' | 'direction' | 'description_raw'>;

export interface BackgroundCheckDeps {
  signedIn: () => Promise<boolean>;
  prefs: () => Promise<OpenFinancePrefs>;
  lastNotified: () => Promise<string | null>;
  setLastNotified: (iso: string) => Promise<void>;
  /** pendentes criadas depois de `since`, mais antigas primeiro */
  fetchPending: (since: string) => Promise<PendingRow[]>;
  bankName: () => Promise<string>;
  showNow: (n: ImmediateNotice) => Promise<void>;
  money: (cents: number) => string;
  now?: () => Date;
}

export async function checkPendingBankImports(deps: BackgroundCheckDeps): Promise<{ count: number }> {
  if (!(await deps.signedIn())) return { count: 0 };
  if (!(await deps.prefs()).notify) return { count: 0 };
  const last = await deps.lastNotified();
  if (last === null) {
    // Primeira vez neste aparelho: marca o ponto de partida e não avisa a fila antiga.
    await deps.setLastNotified((deps.now?.() ?? new Date()).toISOString());
    return { count: 0 };
  }
  const rows = await deps.fetchPending(last);
  if (rows.length === 0) return { count: 0 };
  const notice = bankNoticeFor({ paid: [], fresh: rows, bankName: await deps.bankName(), money: deps.money });
  if (notice) await deps.showNow(notice);
  await deps.setLastNotified(rows.map((r) => r.created_at).sort().at(-1)!);
  return { count: rows.length };
}
