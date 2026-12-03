-- Conector MCP (Claude) para agenda e lembretes. O token OAuth 2.1 que o Supabase Auth emite para o conector vem com
-- `aal = aal1` mesmo quando quem aprovou estava com MFA (Etapa 0, 02/12/2026). A página de autorização do Glife só
-- aprova com sessão aal2, então a garantia de MFA passa a ser o consentimento.
-- Por isso, SÓ em `events` e `reminders`, a política restritiva "exige mfa" vira: aal2 OU token de um cliente OAuth
-- confiável. As políticas de dono continuam valendo (cada um só vê as próprias linhas); todo o resto segue exigindo aal2.
-- O id do cliente NUNCA vai em migração (repositório público): é inserido à mão no projeto hospedado.

create schema if not exists private;

create table private.trusted_oauth_clients (
  client_id uuid primary key,
  created_at timestamptz not null default now()
);
alter table private.trusted_oauth_clients enable row level security;
revoke all on private.trusted_oauth_clients from public, anon, authenticated;

-- Lê o client_id do JWT da requisição; security definer para o usuário não precisar ler a tabela.
create function private.is_trusted_oauth_client() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.trusted_oauth_clients c
    where c.client_id::text = (select auth.jwt() ->> 'client_id')
  )
$$;
revoke execute on function private.is_trusted_oauth_client() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_trusted_oauth_client() to authenticated;

drop policy "exige mfa" on public.events;
create policy "exige mfa ou mcp" on public.events as restrictive for all to authenticated
  using (((select auth.jwt() ->> 'aal') = 'aal2') or (select private.is_trusted_oauth_client()))
  with check (((select auth.jwt() ->> 'aal') = 'aal2') or (select private.is_trusted_oauth_client()));

drop policy "exige mfa" on public.reminders;
create policy "exige mfa ou mcp" on public.reminders as restrictive for all to authenticated
  using (((select auth.jwt() ->> 'aal') = 'aal2') or (select private.is_trusted_oauth_client()))
  with check (((select auth.jwt() ->> 'aal') = 'aal2') or (select private.is_trusted_oauth_client()));
