// Tabelas locais do Open Finance (fila do banco). Espelham supabase/migrations/20261204000001_open_finance.sql
// (conferido em tests/localSchema.test.ts). A fila chega do servidor; o app só resolve.
import { Table, column } from '@powersync/common';

import type { SyncTableLabel } from '@/shared/lib/powersync';

const base = {
  user_id: column.text,
  created_at: column.text,
  updated_at: column.text,
  deleted_at: column.text,
};

export const openFinanceTables = {
  bank_connections: new Table({
    ...base,
    provider: column.text,
    item_id: column.text,
    bank_name: column.text,
    import_from: column.text,
    status: column.text,
    status_detail: column.text,
    consent_expires_at: column.text,
    last_sync_at: column.text,
  }),
  bank_account_links: new Table({
    ...base,
    connection_id: column.text,
    provider_account_id: column.text,
    kind: column.text,
    name: column.text,
    number_hint: column.text,
    account_id: column.text,
  }),
  bank_imports: new Table(
    {
      ...base,
      connection_id: column.text,
      link_id: column.text,
      provider_tx_id: column.text,
      date: column.text,
      amount_cents: column.integer,
      direction: column.text,
      description_raw: column.text,
      merchant_key: column.text,
      provider_category: column.text,
      installment_index: column.integer,
      installment_count: column.integer,
      status: column.text,
      transaction_id: column.text,
      resolved_at: column.text,
      auto_skip: column.integer,
    },
    { indexes: { by_status: ['status', 'date'] } },
  ),
  merchant_rules: new Table({
    ...base,
    merchant_key: column.text,
    category_id: column.text,
    description: column.text,
  }),
};

export const openFinanceTableLabels: Record<keyof typeof openFinanceTables, SyncTableLabel> = {
  bank_connections: { noun: 'Conexão com o banco', gender: 'f' },
  bank_account_links: { noun: 'Conta do banco', gender: 'f' },
  bank_imports: { noun: 'Movimentação do banco', gender: 'f' },
  merchant_rules: { noun: 'Regra de categoria', gender: 'f' },
};
