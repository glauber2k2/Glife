// Acesso das funções do Open Finance ao banco (service_role) e a montagem das linhas da fila.
// O handler só conhece a interface; a implementação com supabase-js fica em `createSupabaseOpenFinanceStore`.
import type { BankImportDraft } from '@glife/domain/openfinance';

export interface ConnectionRow {
  id: string;
  user_id: string;
  item_id: string;
  bank_name: string;
  import_from: string;
  status: string;
  last_sync_at: string | null;
}
export interface LinkRow {
  id: string;
  user_id: string;
  connection_id: string;
  provider_account_id: string;
  kind: string;
  name: string;
  number_hint: string | null;
  account_id: string | null;
}
export type LinkInput = Pick<LinkRow, 'provider_account_id' | 'kind' | 'name' | 'number_hint' | 'account_id'>;
export type ImportRow = Omit<BankImportDraft, 'provider_account_id'> & { user_id: string; connection_id: string; link_id: string; status?: string };

export interface OpenFinanceStore {
  connectionsByItem(itemId: string): Promise<ConnectionRow[]>;
  connection(id: string, userId: string): Promise<ConnectionRow | null>;
  links(connectionId: string): Promise<LinkRow[]>;
  saveConnection(userId: string, input: Pick<ConnectionRow, 'item_id' | 'bank_name' | 'import_from'>): Promise<ConnectionRow>;
  saveLinks(userId: string, connectionId: string, links: readonly LinkInput[]): Promise<LinkRow[]>;
  /** Insere ignorando o que já existe (mesmo usuário + mesma movimentação). Devolve quantas entraram. */
  insertImports(rows: readonly ImportRow[]): Promise<number>;
  updateConnection(id: string, patch: Partial<Pick<ConnectionRow, 'status' | 'last_sync_at'>> & { status_detail?: string | null; consent_expires_at?: string | null }): Promise<void>;
  discardPending(userId: string, providerTxIds: readonly string[]): Promise<void>;
}

/** Só entra o que é de conta ligada a uma conta do Glife e a partir da data escolhida na conexão. */
export function buildImportRows(conn: Pick<ConnectionRow, 'id' | 'user_id' | 'import_from'>, links: readonly LinkRow[], drafts: readonly BankImportDraft[]): ImportRow[] {
  const byProvider = new Map(links.filter((l) => l.account_id !== null).map((l) => [l.provider_account_id, l]));
  const rows: ImportRow[] = [];
  for (const { provider_account_id, ...d } of drafts) {
    const link = byProvider.get(provider_account_id);
    if (!link || d.date < conn.import_from) continue;
    rows.push({ ...d, user_id: conn.user_id, connection_id: conn.id, link_id: link.id });
  }
  return rows;
}

/** Subconjunto do cliente supabase-js usado aqui (facilita trocar nos testes). */
// deno-lint-ignore no-explicit-any
type Admin = { from: (table: string) => any };

const CONN_COLS = 'id, user_id, item_id, bank_name, import_from, status, last_sync_at';
const LINK_COLS = 'id, user_id, connection_id, provider_account_id, kind, name, number_hint, account_id';

function must<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw new Error('Falha ao gravar no banco.');
  return r.data as T;
}

export function createSupabaseOpenFinanceStore(admin: Admin): OpenFinanceStore {
  return {
    async connectionsByItem(itemId) {
      return must(await admin.from('bank_connections').select(CONN_COLS).eq('item_id', itemId).is('deleted_at', null)) ?? [];
    },
    async connection(id, userId) {
      return must(await admin.from('bank_connections').select(CONN_COLS).eq('id', id).eq('user_id', userId).is('deleted_at', null).maybeSingle());
    },
    async links(connectionId) {
      return must(await admin.from('bank_account_links').select(LINK_COLS).eq('connection_id', connectionId).is('deleted_at', null)) ?? [];
    },
    async saveConnection(userId, input) {
      const found = must<ConnectionRow | null>(
        await admin.from('bank_connections').select(CONN_COLS).eq('user_id', userId).eq('item_id', input.item_id).is('deleted_at', null).maybeSingle(),
      );
      const values = { ...input, status: 'active', status_detail: null };
      if (found) return must(await admin.from('bank_connections').update(values).eq('id', found.id).select(CONN_COLS).single());
      return must(await admin.from('bank_connections').insert({ ...values, user_id: userId }).select(CONN_COLS).single());
    },
    async saveLinks(userId, connectionId, links) {
      for (const l of links) {
        const found = must<{ id: string } | null>(
          await admin.from('bank_account_links').select('id').eq('user_id', userId).eq('provider_account_id', l.provider_account_id).is('deleted_at', null).maybeSingle(),
        );
        if (found) must(await admin.from('bank_account_links').update({ ...l, connection_id: connectionId }).eq('id', found.id));
        else must(await admin.from('bank_account_links').insert({ ...l, user_id: userId, connection_id: connectionId }));
      }
      return this.links(connectionId);
    },
    async insertImports(rows) {
      if (!rows.length) return 0;
      const data = must<{ id: string }[]>(
        await admin.from('bank_imports').upsert(rows, { onConflict: 'user_id,provider_tx_id', ignoreDuplicates: true }).select('id'),
      );
      return data?.length ?? 0;
    },
    async updateConnection(id, patch) {
      must(await admin.from('bank_connections').update(patch).eq('id', id));
    },
    async discardPending(userId, providerTxIds) {
      if (!providerTxIds.length) return;
      must(
        await admin.from('bank_imports').update({ status: 'discarded', resolved_at: new Date().toISOString() })
          .eq('user_id', userId).eq('status', 'pending').in('provider_tx_id', providerTxIds),
      );
    },
  };
}
