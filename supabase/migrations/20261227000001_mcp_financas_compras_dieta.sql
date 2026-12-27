-- Conector MCP (Claude): finanças, investimentos, compras, dieta e notas.
-- 1) Libera o cliente OAuth confiável (ver 20261207000001) nas tabelas que as ferramentas usam. As políticas de dono
--    continuam valendo e, para qualquer outro token, segue a exigência de aal2.
-- 2) `mcp_put_rows`: o PostgREST não tem transação entre chamadas; esta função grava um lote inteiro ou nada.
-- Aprovado pelo dono em 27/12/2026 (docs/superpowers/specs/2026-12-27-mcp-financas-investimentos-compras-dieta-design.md).

-- Leitura e gravação.
do $$
declare
  t text;
  ok constant text := '((select auth.jwt() ->> ''aal'') = ''aal2'') or (select private.is_trusted_oauth_client())';
begin
  foreach t in array array[
    'transactions', 'investment_assets', 'investment_movements', 'shopping_lists', 'shopping_items',
    'meal_plans', 'meals', 'diet_goals', 'notes', 'note_folders'
  ] loop
    execute format('drop policy "exige mfa" on public.%I', t);
    execute format('create policy "exige mfa ou mcp" on public.%I as restrictive for all to authenticated using (%s) with check (%s)', t, ok, ok);
  end loop;
end;
$$;

-- Contas e categorias: o conector só lê. As restritivas se somam (E): criar, alterar e apagar continuam exigindo aal2.
do $$
declare
  t text;
  mfa constant text := '(select auth.jwt() ->> ''aal'') = ''aal2''';
begin
  foreach t in array array['accounts', 'categories'] loop
    execute format('drop policy "exige mfa" on public.%I', t);
    execute format('create policy "exige mfa ou mcp" on public.%I as restrictive for all to authenticated using ((%s) or (select private.is_trusted_oauth_client())) with check (%s)', t, mfa, mfa);
    execute format('create policy "exige mfa para criar" on public.%I as restrictive for insert to authenticated with check (%s)', t, mfa);
    execute format('create policy "exige mfa para alterar" on public.%I as restrictive for update to authenticated using (%s) with check (%s)', t, mfa, mfa);
    execute format('create policy "exige mfa para apagar" on public.%I as restrictive for delete to authenticated using (%s)', t, mfa);
  end loop;
end;
$$;

-- `rows`: [{"table": "...", "row": {...}}], gravadas na ordem por `id` (insere ou atualiza as colunas enviadas).
-- Roda como quem chama (security invoker): o RLS vale em cada linha. Um erro desfaz tudo.
create function public.mcp_put_rows(rows jsonb) returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  allowed constant text[] := array[
    'transactions', 'investment_assets', 'investment_movements', 'shopping_lists', 'shopping_items'
  ];
  item jsonb;
  t text;
  r jsonb;
  cols text;
  sets text;
  known integer;
  total integer := 0;
begin
  if rows is null or pg_catalog.jsonb_typeof(rows) <> 'array' or pg_catalog.jsonb_array_length(rows) > 5000 then
    raise exception 'lote inválido' using errcode = '22023';
  end if;
  for item in select e.value from pg_catalog.jsonb_array_elements(rows) with ordinality as e(value, n) order by e.n loop
    t := item ->> 'table';
    r := item -> 'row';
    if t is null or not (t = any (allowed)) then
      raise exception 'tabela não permitida' using errcode = '42501';
    end if;
    if r is null or pg_catalog.jsonb_typeof(r) <> 'object' or (r ->> 'id') is null then
      raise exception 'linha inválida' using errcode = '22023';
    end if;
    select pg_catalog.string_agg(pg_catalog.format('%I', a.attname), ', ' order by a.attnum),
           pg_catalog.string_agg(pg_catalog.format('%1$I = excluded.%1$I', a.attname), ', ' order by a.attnum) filter (where a.attname <> 'id'),
           pg_catalog.count(*)
      into cols, sets, known
      from pg_catalog.pg_attribute a
     where a.attrelid = pg_catalog.format('public.%I', t)::pg_catalog.regclass
       and a.attnum > 0 and not a.attisdropped and r ? a.attname::text;
    if sets is null or known <> (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(r)) then
      raise exception 'coluna desconhecida' using errcode = '42703';
    end if;
    execute pg_catalog.format(
      'insert into public.%1$I (%2$s) select %2$s from pg_catalog.jsonb_populate_record(null::public.%1$I, $1) on conflict (id) do update set %3$s',
      t, cols, sets
    ) using r;
    total := total + 1;
  end loop;
  return total;
end;
$$;
revoke execute on function public.mcp_put_rows(jsonb) from public, anon;
grant execute on function public.mcp_put_rows(jsonb) to authenticated;
