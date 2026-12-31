-- Antipausa: sinal de vida gravado pelo vigia (apps/vigia) quatro vezes por dia, para o plano grátis não pausar.
-- O vigia entra com uma conta-robô de sessão aal1, que as políticas do banco já recusam em todas as tabelas; ela só
-- alcança `keep_alive`. O id da conta NUNCA vai em migração (repositório público): é inserido à mão no projeto hospedado.
-- Aprovado pelo dono em 31/12/2026 (docs/superpowers/specs/2026-12-31-senhas-design.md).

create table private.keep_alive_robots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.keep_alive_robots enable row level security;
revoke all on private.keep_alive_robots from public, anon, authenticated;

create table private.keep_alive_signals (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  powersync_ok boolean not null
);
create index keep_alive_signals_at on private.keep_alive_signals (at desc);
alter table private.keep_alive_signals enable row level security;
revoke all on private.keep_alive_signals from public, anon, authenticated;

-- Chamada só pela conta-robô. Repetir em menos de 10 minutos atualiza o último sinal, sem criar linhas; guarda 60 dias.
create function public.keep_alive(powersync_ok boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  recent bigint;
begin
  if not exists (select 1 from private.keep_alive_robots r where r.user_id = (select auth.uid())) then
    raise exception 'não permitido' using errcode = '42501';
  end if;
  if keep_alive.powersync_ok is null then
    raise exception 'sinal inválido' using errcode = '22023';
  end if;
  select s.id into recent from private.keep_alive_signals s
    where s.at > pg_catalog.now() - interval '10 minutes' order by s.at desc limit 1;
  if recent is null then
    insert into private.keep_alive_signals (powersync_ok) values (keep_alive.powersync_ok);
  else
    update private.keep_alive_signals s
      set at = pg_catalog.now(), powersync_ok = s.powersync_ok or keep_alive.powersync_ok where s.id = recent;
  end if;
  delete from private.keep_alive_signals s where s.at < pg_catalog.now() - interval '60 days';
end;
$$;
revoke execute on function public.keep_alive(boolean) from public, anon;
grant execute on function public.keep_alive(boolean) to authenticated;

-- Lida pelo app (Ajustes › Servidores), só com segundo fator. Devolve horários, nenhum dado pessoal.
create function public.server_signals() returns table (at timestamptz, powersync_ok boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'não permitido' using errcode = '42501';
  end if;
  return query select s.at, s.powersync_ok from private.keep_alive_signals s order by s.at desc;
end;
$$;
revoke execute on function public.server_signals() from public, anon;
grant execute on function public.server_signals() to authenticated;
