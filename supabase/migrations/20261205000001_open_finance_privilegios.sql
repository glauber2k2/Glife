-- Open Finance: endurecimento pedido na revisão (28/11/2026).
-- 1) Só as Edge Functions (service_role) criam conexões, contas ligadas e a fila: assim uma conta do Glife não consegue
--    criar uma conexão com o itemId de outra pessoa e receber os dados dela pelo webhook.
-- 2) O app só muda o estado: a importação (status, lançamento ligado, quando resolveu, trava de pagar sozinho) e a
--    conexão (desconectar). Valor, data e texto do banco não mudam pelo app.
-- 3) `auto_skip`: o usuário desfez um "pago automaticamente"; nenhum aparelho paga essa movimentação sozinho de novo.

alter table public.bank_imports add column auto_skip boolean not null default false;

revoke insert, update, delete on public.bank_connections, public.bank_account_links, public.bank_imports from anon, authenticated;
grant update (status, updated_at) on public.bank_connections to authenticated;
grant update (status, transaction_id, resolved_at, auto_skip, updated_at) on public.bank_imports to authenticated;
