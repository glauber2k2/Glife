// Busca na Pluggy e grava na fila: usado pelo `pluggy-sync` (conectar/buscar) e pelo `pluggy-webhook`.
import { mapPluggyTransaction, type BankImportDraft } from '@glife/domain/openfinance';

import type { PluggyClient, TransactionsFrom } from './pluggy.ts';
import { buildImportRows, type ConnectionRow, type LinkRow, type OpenFinanceStore } from './openFinanceStore.ts';

export async function pullLinked(
  deps: { pluggy: PluggyClient; store: OpenFinanceStore },
  conn: ConnectionRow,
  links: readonly LinkRow[],
  from: (link: LinkRow) => TransactionsFrom,
): Promise<number> {
  const drafts: BankImportDraft[] = [];
  for (const link of links) {
    if (link.account_id === null) continue;
    for (const raw of await deps.pluggy.transactions(link.provider_account_id, from(link))) {
      const d = mapPluggyTransaction(raw);
      if (d && d.provider_account_id === link.provider_account_id) drafts.push(d);
    }
  }
  return deps.store.insertImports(buildImportRows(conn, links, drafts));
}

/** Data inicial de uma nova busca: 3 dias antes da última (o banco às vezes posta com atraso), nunca antes do início. */
export function pullStart(conn: Pick<ConnectionRow, 'import_from' | 'last_sync_at'>): string {
  if (!conn.last_sync_at) return conn.import_from;
  const d = new Date(new Date(conn.last_sync_at).getTime() - 3 * 86_400_000).toISOString().slice(0, 10);
  return d > conn.import_from ? d : conn.import_from;
}
