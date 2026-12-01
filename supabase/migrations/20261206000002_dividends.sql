-- Rendimento interno (sem conta) pode ser negativo. Dividendo em conta é um crédito positivo.
alter table public.investment_movements
  drop constraint investment_movements_check,
  drop constraint investment_movements_check1,
  add constraint investment_movements_amount_check check (
    case when kind = 'income' and account_id is null then amount_cents <> 0 else amount_cents > 0 end
  ),
  add constraint investment_movements_quantity_kind_check check (
    kind in ('contribution', 'withdrawal') or quantity is null
  ),
  add constraint investment_movements_account_kind_check check (
    kind <> 'quote' or account_id is null
  );
