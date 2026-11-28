// Conferência em segundo plano (app fechado): pergunta ao Supabase, com a sessão guardada, se chegaram movimentações
// do banco depois do último aviso e mostra um aviso local. Só contagem e texto curto; nada é gravado na fila aqui.
import { instantMs, type BankImport } from '@glife/domain/openfinance';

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

/**
 * O que chegou depois de `last`, comparando o instante (o sync traz o formato do Postgres, o app grava ISO), e o
 * carimbo mais novo já em ISO para guardar como próximo ponto de partida.
 */
export function unseenSince<T extends Pick<BankImport, 'created_at'>>(rows: readonly T[], last: string): { unseen: T[]; newestIso: string | null } {
  const since = instantMs(last);
  const unseen = rows.filter((r) => instantMs(r.created_at) > (Number.isNaN(since) ? -Infinity : since));
  const newest = Math.max(...unseen.map((r) => instantMs(r.created_at)).filter((ms) => !Number.isNaN(ms)));
  return { unseen, newestIso: Number.isFinite(newest) ? new Date(newest).toISOString() : null };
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
  const lastMs = instantMs(last);
  const since = Number.isNaN(lastMs) ? new Date(0).toISOString() : new Date(lastMs).toISOString();
  const { unseen, newestIso } = unseenSince(await deps.fetchPending(since), last);
  if (unseen.length === 0) return { count: 0 };
  const notice = bankNoticeFor({ paid: [], fresh: unseen, bankName: await deps.bankName(), money: deps.money });
  if (notice) await deps.showNow(notice);
  if (newestIso) await deps.setLastNotified(newestIso);
  return { count: unseen.length };
}
