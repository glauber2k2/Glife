// Tabelas locais (SQLite via PowerSync) do cofre. Só texto cifrado chega aqui. Espelham supabase/migrations (conferido em
// tests/localSchema.test.ts); `vault_unsent` e `vault_generated` só existem neste aparelho.
import { Table, column } from '@powersync/common';

import type { SyncTableLabel } from '@/shared/lib/powersync';

const base = { user_id: column.text, created_at: column.text, updated_at: column.text, deleted_at: column.text };

export const vaultTables = {
  vaults: new Table({
    ...base,
    format: column.integer,
    kdf: column.text,
    wrapped_master: column.text,
    wrapped_recovery: column.text,
    recovery_created_at: column.text,
  }),
  vault_items: new Table({ ...base, vault_id: column.text }),
  vault_versions: new Table({ ...base, item_id: column.text, sealed: column.text }, { indexes: { by_item: ['item_id'] } }),
};

export const vaultLocalTables = {
  /** id = id da versão: cópia cifrada até o servidor confirmar que tem a linha */
  vault_unsent: new Table(
    { user_id: column.text, vault_id: column.text, item_id: column.text, sealed: column.text, created_at: column.text, error: column.text },
    { localOnly: true },
  ),
  /** últimas senhas geradas, cifradas */
  vault_generated: new Table({ user_id: column.text, item_id: column.text, sealed: column.text, created_at: column.text }, { localOnly: true }),
};

/** Nome de cada tabela na fila de envio de Ajustes › Sincronização (nunca o conteúdo). */
export const vaultTableLabels: Record<keyof typeof vaultTables, SyncTableLabel> = {
  vaults: { noun: 'Cofre', gender: 'm' },
  vault_items: { noun: 'Item do cofre', gender: 'm' },
  vault_versions: { noun: 'Senha', gender: 'f' },
};
