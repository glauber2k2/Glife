-- A fila do PowerSync envia listas como texto JSON. Planos por grupos mantêm ranges nulo.
alter table public.bible_plans add column ranges text;
alter table public.bible_plans alter column groups set default '[]';

-- Verifica o formato dos pares de capítulos. A contagem, os limites do livro e a ordem
-- usam o cânon do domínio (packages/domain/src/bible/plans.ts).
create function public.bible_plan_ranges_ok(v jsonb) returns boolean
  language sql immutable set search_path = ''
  as $$
    select case when pg_catalog.jsonb_typeof(v) = 'array' then
      pg_catalog.jsonb_array_length(v) between 1 and 1189
      and not exists (
        select 1 from pg_catalog.jsonb_array_elements(v) as e(item)
        where (
          pg_catalog.jsonb_typeof(item -> 'from') = 'string'
          and pg_catalog.jsonb_typeof(item -> 'to') = 'string'
          and (item ->> 'from') ~ '^[1-3]?[A-Z]{2,3}\.[1-9][0-9]{0,2}$'
          and (item ->> 'to') ~ '^[1-3]?[A-Z]{2,3}\.[1-9][0-9]{0,2}$'
        ) is not true
      )
    else false end
  $$;
revoke execute on function public.bible_plan_ranges_ok(jsonb) from public, anon;

alter table public.bible_plans
  drop constraint bible_plans_groups_check,
  drop constraint bible_plans_days_check,
  add constraint bible_plans_source_check check (
    char_length(groups) <= 200 and case when ranges is null then
      public.bible_json_set_ok(groups, '["pent","hist","poet","prof","evan","atos","paulo","gerais","apoc"]'::jsonb, 1, 9)
    else
      groups::jsonb = '[]'::jsonb and char_length(ranges) <= 64000 and public.bible_plan_ranges_ok(ranges::jsonb)
    end
  ),
  add constraint bible_plans_days_check check (days between 1 and 1189);
