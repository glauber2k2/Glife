-- Galeria (Fase 5): fotos, álbuns e o controle dos arquivos.
-- O app sincroniza só metadados (`media`). Onde cada arquivo está, e quanto ocupa, fica em `private.media_objects`, que só a
-- Edge Function `media-sign` (service_role) alcança, pelas funções abaixo: o aparelho pede pelo id da foto e nunca escolhe
-- caminho de arquivo. Arquivo se apaga pela API do Storage, nunca por SQL (por SQL ele ficaria órfão).

create table public.media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  caption text not null default '' check (char_length(caption) <= 200),
  taken_at timestamptz not null,
  mime text not null check (mime in ('image/webp', 'image/jpeg')),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  bytes bigint not null check (bytes > 0),
  thumb_bytes bigint not null check (thumb_bytes > 0),
  uploaded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
select public.vida_apply_standard('public.media');

create table public.albums (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
select public.vida_apply_standard('public.albums');

create table public.album_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  album_id uuid not null,
  media_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (album_id, user_id) references public.albums (id, user_id) on delete cascade,
  foreign key (media_id, user_id) references public.media (id, user_id) on delete cascade
);
select public.vida_apply_standard('public.album_items');
create unique index album_items_once on public.album_items (album_id, media_id) where deleted_at is null;
create index album_items_media on public.album_items (media_id);

alter publication powersync add table public.media, public.albums, public.album_items;

-- ---------- Onde está cada arquivo (só o servidor) ----------
-- Sem chave estrangeira: a foto pode subir antes de a linha em `media` chegar, e o registro precisa sobreviver a ela (e à
-- conta) para o arquivo ser apagado depois.
--   reserved  = espaço reservado, esperando o envio      stored  = os dois arquivos medidos e guardados
--   discarded = excluída de vez, arquivos a apagar       removed = arquivos apagados; a linha só barra um envio atrasado

create table private.media_objects (
  user_id uuid not null,
  media_id uuid not null,
  provider text not null default 'supabase' check (provider in ('supabase', 'r2')),
  object_key text,
  thumb_key text,
  mime text,
  bytes bigint not null default 0 check (bytes >= 0),
  thumb_bytes bigint not null default 0 check (thumb_bytes >= 0),
  state text not null check (state in ('reserved', 'stored', 'discarded', 'removed')),
  reserved_at timestamptz not null default now(),
  discarded_at timestamptz,
  primary key (user_id, media_id),
  check (state = 'removed' or (object_key is not null and thumb_key is not null))
);
alter table private.media_objects enable row level security;
revoke all on private.media_objects from public, anon, authenticated;

-- Reserva o espaço e monta as chaves. Trava por usuário: dois envios ao mesmo tempo não furam o limite.
create function public.media_reserve(p_user uuid, p_media uuid, p_mime text, p_bytes bigint, p_thumb_bytes bigint, p_limit bigint)
returns table (status text, provider text, object_key text, thumb_key text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old private.media_objects;
  v_used bigint;
  v_base text;
  v_ext text := case p_mime when 'image/jpeg' then '.jpg' when 'image/webp' then '.webp' end;
begin
  if v_ext is null or p_bytes < 1 or p_thumb_bytes < 1 then
    raise exception 'pedido inválido' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('media:' || p_user::text));

  select o.* into v_old from private.media_objects o where o.user_id = p_user and o.media_id = p_media;
  if v_old.state in ('discarded', 'removed') then
    return query select 'gone'::text, null::text, null::text, null::text;
    return;
  elsif v_old.state = 'stored' then
    return query select 'stored'::text, v_old.provider, v_old.object_key, v_old.thumb_key;
    return;
  end if;

  select coalesce(sum(o.bytes + o.thumb_bytes), 0) into v_used
  from private.media_objects o where o.user_id = p_user and o.media_id <> p_media;
  if v_used + p_bytes + p_thumb_bytes > p_limit then
    return query select 'no_space'::text, null::text, null::text, null::text;
    return;
  end if;

  v_base := p_user::text || '/' || pg_catalog.to_char(pg_catalog.now() at time zone 'utc', 'YYYY/MM') || '/' || p_media::text;
  return query
    insert into private.media_objects as o (user_id, media_id, object_key, thumb_key, mime, bytes, thumb_bytes, state)
    values (p_user, p_media, v_base || v_ext, v_base || '_thumb' || v_ext, p_mime, p_bytes, p_thumb_bytes, 'reserved')
    on conflict on constraint media_objects_pkey do update
      set bytes = excluded.bytes, thumb_bytes = excluded.thumb_bytes, reserved_at = pg_catalog.now()
    returning 'ok'::text, o.provider, o.object_key, o.thumb_key;
end;
$$;

-- Guarda o tamanho medido no provedor. Repetir dá o mesmo resultado; false = não existe ou foi excluída.
create function public.media_confirm(p_user uuid, p_media uuid, p_bytes bigint, p_thumb_bytes bigint)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with done as (
    update private.media_objects o
    set state = 'stored', bytes = p_bytes, thumb_bytes = p_thumb_bytes
    where o.user_id = p_user and o.media_id = p_media and o.state in ('reserved', 'stored')
    returning 1
  )
  select exists (select 1 from done)
$$;

create function public.media_keys(p_user uuid, p_ids uuid[])
returns table (media_id uuid, state text, provider text, object_key text, thumb_key text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.media_id, o.state, o.provider, o.object_key, o.thumb_key
  from private.media_objects o
  where o.user_id = p_user and o.media_id = any (p_ids)
$$;

create function public.media_usage(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(o.bytes + o.thumb_bytes), 0)::bigint from private.media_objects o where o.user_id = p_user
$$;

-- O que a faxina precisa olhar: excluídas de vez e reservas com mais de 24 horas.
create function public.media_sweep_list(p_user uuid)
returns table (media_id uuid, state text, provider text, object_key text, thumb_key text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.media_id, o.state, o.provider, o.object_key, o.thumb_key
  from private.media_objects o
  where o.user_id = p_user
    and (o.state = 'discarded' or (o.state = 'reserved' and o.reserved_at < pg_catalog.now() - interval '24 hours'))
  order by o.reserved_at
  limit 100
$$;

-- Os arquivos dessas fotos não existem mais. A descartada só é esquecida 3 horas depois: um endereço de envio vale 2 horas e
-- ainda poderia trazer o arquivo de volta.
create function public.media_sweep_done(p_user uuid, p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.media_objects o
  where o.user_id = p_user and o.media_id = any (p_ids)
    and o.state = 'reserved' and o.reserved_at < pg_catalog.now() - interval '24 hours';
  update private.media_objects o
  set bytes = 0, thumb_bytes = 0,
      state = case when o.discarded_at < pg_catalog.now() - interval '3 hours' then 'removed' else o.state end
  where o.user_id = p_user and o.media_id = any (p_ids) and o.state = 'discarded';
$$;

revoke execute on function public.media_reserve(uuid, uuid, text, bigint, bigint, bigint) from public, anon, authenticated;
revoke execute on function public.media_confirm(uuid, uuid, bigint, bigint) from public, anon, authenticated;
revoke execute on function public.media_keys(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.media_usage(uuid) from public, anon, authenticated;
revoke execute on function public.media_sweep_list(uuid) from public, anon, authenticated;
revoke execute on function public.media_sweep_done(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.media_reserve(uuid, uuid, text, bigint, bigint, bigint) to service_role;
grant execute on function public.media_confirm(uuid, uuid, bigint, bigint) to service_role;
grant execute on function public.media_keys(uuid, uuid[]) to service_role;
grant execute on function public.media_usage(uuid) to service_role;
grant execute on function public.media_sweep_list(uuid) to service_role;
grant execute on function public.media_sweep_done(uuid, uuid[]) to service_role;

-- Excluir a foto de vez (também offline, pela fila do PowerSync) marca os arquivos para a faxina. Se ela nem tinha subido,
-- fica o registro `removed`, para um envio atrasado ser recusado.
create function private.discard_media_object() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.media_objects as o (user_id, media_id, state, discarded_at)
  values (old.user_id, old.id, 'removed', pg_catalog.now())
  on conflict on constraint media_objects_pkey do update
    set state = 'discarded', discarded_at = pg_catalog.now()
    where o.state in ('reserved', 'stored');
  return null;
end;
$$;
revoke execute on function private.discard_media_object() from public, anon, authenticated;
create trigger discard_object after delete on public.media for each row execute function private.discard_media_object();

-- ---------- Balde ----------
-- Privado e sem nenhuma política em storage.objects: só se lê ou grava com endereço assinado pela `media-sign`.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 5000000, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
