-- Cofre de senhas (módulo Senhas). O servidor só guarda texto cifrado no aparelho: a chave do cofre nunca chega aqui.
-- Desenho: docs/superpowers/specs/2026-12-31-senhas-design.md

-- A chave do cofre embrulhada por dois caminhos (senha-mestra e kit de recuperação).
create table public.vaults (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  format integer not null check (format >= 1),
  kdf jsonb not null check (jsonb_typeof(kdf) = 'object'),
  wrapped_master text not null check (wrapped_master ~ '^[A-Za-z0-9+/]{83}=$'),
  wrapped_recovery text not null check (wrapped_recovery ~ '^[A-Za-z0-9+/]{83}=$'),
  recovery_created_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
select public.vida_apply_standard('public.vaults');
create unique index vaults_one_alive on public.vaults (user_id) where deleted_at is null;

-- Só o endereço do item e a lixeira: nome, usuário e site ficam dentro do texto cifrado.
create table public.vault_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  vault_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (vault_id, user_id) references public.vaults (id, user_id) on delete cascade
);
select public.vida_apply_standard('public.vault_items');
create index vault_items_vault on public.vault_items (vault_id);

-- Cada edição é uma linha nova; nenhuma muda depois de gravada.
create table public.vault_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  item_id uuid not null,
  sealed text not null check (char_length(sealed) between 64 and 131072 and char_length(sealed) % 4 = 0 and sealed ~ '^[A-Za-z0-9+/]+={0,2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (item_id, user_id) references public.vault_items (id, user_id) on delete cascade
);
select public.vida_apply_standard('public.vault_versions');
create index vault_versions_item on public.vault_versions (item_id);

-- Token de conector (MCP) tem `client_id`: fica fora do cofre, mesmo confiável e mesmo com segundo fator.
create policy "só o app" on public.vaults as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null) with check ((select auth.jwt() ->> 'client_id') is null);
create policy "só o app" on public.vault_items as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null) with check ((select auth.jwt() ->> 'client_id') is null);
create policy "só o app" on public.vault_versions as restrictive for all to authenticated
  using ((select auth.jwt() ->> 'client_id') is null) with check ((select auth.jwt() ->> 'client_id') is null);

-- Um erro do app não pode apagar o cofre, uma versão ou um item fora da lixeira. As versões somem junto com o item.
create policy "cofre não se apaga" on public.vaults as restrictive for delete to authenticated using (false);
create policy "cofre não vai para a lixeira" on public.vaults as restrictive for update to authenticated using (true) with check (deleted_at is null);
create policy "versão não se apaga" on public.vault_versions as restrictive for delete to authenticated using (false);
create policy "só da lixeira" on public.vault_items as restrictive for delete to authenticated using (deleted_at is not null);

-- O envio repetido depois de uma queda vira UPDATE: igual passa sem mudar nada, diferente é recusado.
-- Gatilhos rodam em ordem alfabética: este vem depois de `set_updated_at` e devolve a linha como estava.
create function private.vault_versions_append_only() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.user_id, new.item_id, new.sealed, new.created_at, new.deleted_at)
     is distinct from (old.id, old.user_id, old.item_id, old.sealed, old.created_at, old.deleted_at) then
    raise exception 'versão do cofre não muda' using errcode = '42501';
  end if;
  return old;
end;
$$;
revoke execute on function private.vault_versions_append_only() from public, anon, authenticated;
create trigger z_append_only before update on public.vault_versions for each row execute function private.vault_versions_append_only();

alter publication powersync add table public.vaults, public.vault_items, public.vault_versions;
