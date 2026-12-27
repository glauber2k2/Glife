# MCP de finanças, investimentos, compras e dieta: plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa.

**Objetivo:** o conector do Claude lista, cria, edita e exclui lançamentos, investimentos, compras e dieta, e registra
prints de extrato e de proventos num lote só.

**Arquitetura:** os repositórios do `domain` rodam sobre um `FinanceStore` no PostgREST que acumula os `put` e grava por
`public.mcp_put_rows`. O `handler.ts` despacha por um registro de módulos.

**Spec:** `docs/superpowers/specs/2026-12-27-mcp-financas-investimentos-compras-dieta-design.md`

## Regras gerais
- Nada de `service_role`; tudo com o token do usuário. Centavos inteiros. Erros e logs sem dados pessoais.
- Objetos de entrada estritos; excluir = lixeira. Commits direto na `main`, sem co-autoria; antes de cada um, lint, tipos e testes.

## Foco da revisão (cada item tem teste)
1. Mesmo extrato enviado duas vezes: nada duplica.
2. Dois lançamentos idênticos legítimos no mesmo print: entram os dois.
3. Provento já registrado aparece no extrato (e o contrário): conta uma vez.
4. Mais de 1000 lançamentos: o saldo sai certo (paginação).
5. Uma linha inválida no meio do lote: nada é gravado, e o erro diz o motivo.

## Tarefa 1: migração
- Criar `supabase/migrations/20261227000001_mcp_financas_compras_dieta.sql`; teste `supabase/tests/mcpPutRows.test.ts`;
  ajustar `supabase/tests/mcpPolicy.test.ts`.
- Produz: `public.mcp_put_rows(rows jsonb) returns integer`, com `rows = [{table, row}]`, até 5000 linhas.
- [ ] Testes: lote desfeito quando uma linha falha; tabela ou coluna desconhecida recusada; linha de outro dono recusada;
  `accounts` recusada; matriz de acesso por tabela. Ver falhar, implementar, ver passar, commit.

## Tarefa 2: armazenamento
- Criar `supabase/functions/mcp/financeStore.ts`; teste `supabase/tests/mcpFinanceStore.test.ts`.
- Produz: `createPostgrestFinanceStore(db: SupabaseClient, userId: string): FinanceStore`.
- [ ] Testes: leitura dentro da transação vê o acumulado; erro não chama o RPC; um RPC por transação, na ordem; paginação
  de 1000 em 1000. Commit.

## Tarefa 3: finanças e investimentos
- `packages/domain/src/finance/investmentsRepository.ts`: `addMovements(drafts): Promise<InvestmentMovement[]>` (tudo ou nada).
- Criar `packages/domain/src/finance/duplicates.ts`: `splitDuplicateTransactions` e `splitDuplicateMovements`.
- Criar `packages/domain/src/finance/mcp-tools.ts` (`FINANCE_MCP_TOOLS`, `INVESTMENT_MCP_TOOLS`, `SHOPPING_MCP_TOOLS`).
- Criar `supabase/functions/mcp/financeTools.ts` e `investmentTools.ts`; testes em `supabase/tests/mcpFinanceTools.test.ts`.
- [ ] Testes do foco 1, 2, 3 e 5, mais criar, listar, editar, excluir e restaurar. Commit.

## Tarefa 4: compras, dieta e despacho
- Criar `packages/domain/src/diet/mcp-tools.ts` (`DIET_MCP_TOOLS`), `supabase/functions/mcp/shoppingTools.ts` e `dietTools.ts`.
- `handler.ts` (registro de módulos, erro `conflict`, instruções), `index.ts` e `deno.json` (imports de finanças e dieta).
- [ ] Testes de ida e volta por módulo e de que toda ferramenta listada tem executor. Commit.

## Tarefa 5: publicar
- [ ] Prévia e `db push` só desta migração; `functions deploy mcp`; conferir pelo conector só com leitura; `STATUS.md`.
