-- Open Finance pelo MeuPluggy (autorizado pelo usuário em 28/11/2026).
-- Conexões com o banco, contas do banco ligadas às do Glife, a fila de movimentações importadas ("Para revisar") e
-- as regras de categoria aprendidas por estabelecimento. A Edge Function `pluggy-webhook`/`pluggy-sync` grava a fila
-- com service_role; o app lê e resolve pelo PowerSync. Os `check` repetem domain/openfinance/model.ts.

create table public.bank_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  provider text not null default 'pluggy' check (provider in ('pluggy')),
  item_id text not null check (char_length(item_id) between 1 and 120),
  bank_name text not null check (char_length(bank_name) between 1 and 60),
  import_from date not null,
  status text not null default 'active' check (status in ('active', 'error', 'expired', 'disconnected')),
  status_detail text check (char_length(status_detail) <= 200),
  consent_expires_at timestamptz,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
select public.vida_apply_standard('public.bank_connections');
create unique index bank_connections_item_unique on public.bank_connections (user_id, item_id) where deleted_at is null;
-- O webhook acha o dono pelo itemId.
create index bank_connections_item on public.bank_connections (item_id) where deleted_at is null;

create table public.bank_account_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  connection_id uuid not null,
  provider_account_id text not null check (char_length(provider_account_id) between 1 and 120),
  kind text not null check (kind in ('checking', 'savings', 'credit_card')),
  name text not null check (char_length(name) between 1 and 80),
  number_hint text check (char_length(number_hint) <= 8),
  account_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (connection_id, user_id) references public.bank_connections (id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
select public.vida_apply_standard('public.bank_account_links');
create unique index bank_account_links_provider_unique on public.bank_account_links (user_id, provider_account_id) where deleted_at is null;

-- transaction_id é referência leve (sem FK): apagar o lançamento não pode quebrar a fila.
create table public.bank_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  connection_id uuid not null,
  link_id uuid,
  provider_tx_id text not null check (char_length(provider_tx_id) between 1 and 120),
  date date not null,
  amount_cents bigint not null check (amount_cents > 0),
  direction text not null check (direction in ('debit', 'credit')),
  description_raw text not null default '' check (char_length(description_raw) <= 300),
  merchant_key text not null default '' check (char_length(merchant_key) <= 80),
  provider_category text check (char_length(provider_category) <= 80),
  installment_index smallint,
  installment_count smallint,
  status text not null default 'pending' check (status in ('pending', 'launched', 'discarded', 'auto_paid')),
  transaction_id uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (
    (installment_index is null and installment_count is null)
    or (installment_index is not null and installment_count is not null
        and installment_index between 1 and installment_count and installment_count <= 120)
  ),
  foreign key (connection_id, user_id) references public.bank_connections (id, user_id) on delete cascade,
  foreign key (link_id, user_id) references public.bank_account_links (id, user_id) on delete set null (link_id)
);
select public.vida_apply_standard('public.bank_imports');
-- Único total (inclusive apagadas): é o alvo do `on conflict` e garante que a mesma movimentação nunca volta.
create unique index bank_imports_provider_unique on public.bank_imports (user_id, provider_tx_id);
create index bank_imports_status on public.bank_imports (user_id, status, date);

create table public.merchant_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  merchant_key text not null check (char_length(merchant_key) between 1 and 80),
  category_id uuid,
  description text not null default '' check (char_length(description) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);
select public.vida_apply_standard('public.merchant_rules');
create unique index merchant_rules_key_unique on public.merchant_rules (user_id, merchant_key) where deleted_at is null;

alter publication powersync add table public.bank_connections, public.bank_account_links, public.bank_imports, public.merchant_rules;

-- As Edge Functions do Open Finance (service_role) gravam conexões, contas ligadas e a fila.
grant select, insert, update on public.bank_connections, public.bank_account_links, public.bank_imports to service_role;
