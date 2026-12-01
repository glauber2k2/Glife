alter table public.accounts
  add column is_reserve boolean not null default false;

alter table public.accounts
  add column annual_rate_bps bigint not null default 0;

alter table public.accounts
  add constraint accounts_reserve_metadata_check check (
    (is_reserve and kind = 'savings' and annual_rate_bps between 0 and 9007199254740991)
    or (not is_reserve and annual_rate_bps = 0)
  );
