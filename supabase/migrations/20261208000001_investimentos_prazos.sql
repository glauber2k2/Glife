-- Investimentos: vencimento, taxa e liquidez do ativo (autorizada pelo usuário em 04/12/2026).
-- Colunas opcionais numa tabela que já tem RLS e sync (`select *`): nada muda nas permissões.
alter table public.investment_assets add column maturity_date date;
alter table public.investment_assets add column rate_label text check (char_length(rate_label) between 1 and 40);
alter table public.investment_assets add column liquidity text check (liquidity in ('same_day', 'd1', 'd2', 'd30', 'maturity'));
