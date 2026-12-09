# Finanças pelo protótipo "Glife — Finanças" (v2)

**Por quê:** padronizar o módulo de Finanças com o resto do app (Cobalto) e deixar cada tela igual ao protótipo, com
telas e componentes fáceis de manter e de crescer. Protótipo salvo em `docs/prototipos/financas-v2/` (`Main.dc.html`
tem todas as telas; `canvas.json` tem as notas de regra). Investimentos fica de fora (já segue o protótipo próprio).

## Objetivos

- As 19 telas, as 10 folhas, o menu "⋯" e os avisos com "Desfazer" fiéis ao protótipo: textos, ordem dos blocos,
  ícones, rótulos, ações e estados vazios.
- Um padrão único: cabeçalho fixo (voltar · título e subtítulo · "⋯"); o "⋯" do cabeçalho abre sempre o
  `OverflowMenu`; o "⋯" de uma linha abre uma folha de ações; listas em `ListGroup`; seções com `SectionHeader`
  (título, meta e ação à direita); uma só ação principal fixa no rodapé; ações rápidas em `Sheet`.
- Peças que se repetem viram componentes da feature (linha de lançamento/conta, barra de orçamento, seletor de mês,
  bloco "saldo + esperado", linha de informação "i", grade de números), usados por todas as telas.

## Não objetivos / anti-objetivos

- Não mudar regras de negócio nem o banco: o domínio já cobre previsto, fatura, parcelas, "outra pessoa pagou",
  "pular este mês", "sempre na lista", orçamento pelo mês do pagamento. Se uma tela pedir algo que o domínio não tem,
  a regra nova vai para `packages/domain/src/finance` com teste.
- Não usar os dados de exemplo do protótipo, teclado próprio, hex ou números soltos (só tokens), nem emoji.
- Falha: tela "parecida" mas com outra hierarquia, outro texto ou ações em outro lugar; ou perder função que existe
  hoje sem ela ter lugar no protótipo.

## Abordagens consideradas

1. **Refazer as telas pelo protótipo sobre os componentes do design system, em 4 blocos** (escolhida): reaproveita
   domínio, hooks e ações; troca a camada de tela; cada bloco é entregável e conferido sozinho.
2. Ajustar só estilos das telas atuais: menos trabalho, mas a hierarquia e os fluxos do protótipo são outros
   (menu "⋯", Lançamentos, formulário de conta) e o resultado não fica padronizado.
3. Reescrever do zero com estado próprio como o protótipo: descartaria regras testadas; sem ganho.

## Mapa de telas (protótipo → rota → tela)

| Protótipo | Rota | Hoje |
|---|---|---|
| Início de Finanças | `/financas` | `FinanceHomeScreen` (refazer) |
| Lançamentos (linha do tempo) | `/financas/lancamentos` | **nova** `TimelineScreen` |
| Novo lançamento (folha) | — | `NewEntrySheet` (refazer) |
| Confirmar previsto (folha) | — | `ConfirmSheet` (refazer) |
| Extrato da conta | `/financas/conta/[id]` | `StatementScreen` |
| Revisar do banco | `/financas/revisar` | `BankReviewScreen` |
| Contas e cartões | `/financas/contas` | `AccountsScreen` |
| Nova conta / Novo cartão | `/financas/nova-conta` | formulário em 2 etapas substitui `AccountWizardScreen` |
| Fatura do cartão / Pagar fatura | `/financas/fatura/[id]` | `InvoiceScreen` + folha |
| Open Finance ("Ajustes de Finanças") | `/financas/ajustes` | `OpenFinanceSettingsScreen` (a rota antiga em Ajustes redireciona) |
| Recorrentes / Recorrência | `/financas/recorrentes`, `/financas/recorrente/[id]` | `RecurrencesScreen` |
| Orçamentos | `/financas/orcamentos` | `BudgetsScreen` |
| Categorias / Categoria | `/financas/categorias`, `/financas/categoria/[id]` | `CategoriesScreen`, `CategoryFormScreen` |
| Gráficos / Gráfico da categoria | `/financas/graficos`, `/financas/grafico/[categoria]` | `ChartsScreen`, `ChartCategoryScreen` |
| Caixinhas / Guardar (folha) / Nova caixinha | `/financas/caixinhas`, `/caixinhas/formulario` | `ReservesScreen`, `ReserveFormScreen` |
| Compras / Lista / Comprei (folha) | `/financas/compras`, `/financas/compra/[id]` | `ShoppingListsScreen`, `ShoppingListScreen` |

O menu "⋯" de cada tela segue `menuItems` do protótipo (Início: Buscar, Ocultar valores, Contas e cartões,
Recorrentes, Orçamentos, Gráficos, Caixinhas, Compras, Investimentos, Categorias, Revisar do banco, Ajustes de
Finanças). Atalhos que hoje ficam soltos no Início (Planejamento, Últimos lançamentos, linha de Investimentos) passam
para esse menu e para Lançamentos, como no protótipo.

## Blocos de entrega

1. Visão geral: Início, Lançamentos, Novo lançamento, Confirmar previsto, Extrato, Revisar.
2. Contas e cartões: Contas, Nova conta/cartão, Fatura, Pagar fatura, Ajustes de Finanças (Open Finance).
3. Planejamento: Recorrentes, Recorrência, Orçamentos (+ folha de limite e "a partir de quando"), Categorias,
   Categoria, Gráficos, Gráfico da categoria.
4. Caixinhas (+ Guardar/Resgatar, Nova caixinha) e Compras (+ Lista, item, Comprei).

Cada bloco: commit próprio, `pnpm lint && pnpm typecheck && pnpm test` verdes, conferência no web.

## Decidido com o usuário

- Seguir o protótipo fielmente, inclusive trocar o assistente guiado de nova conta/cartão pelo formulário de 2 etapas
  (09/12/2026). Em 4 blocos, nesta ordem.

## Decisões do construtor (minhas, revisáveis)

- Valores e datas digitados pelo teclado do aparelho (`MoneyField`/`Input`), como manda o `AGENTS.md`; "Outra data"
  abre o `CalendarPicker` já existente.
- "Buscar em Finanças" abre a busca global (`/busca`) já filtrada em Finanças, se a busca aceitar filtro; senão, só
  abre a busca.
- Textos fixos do protótipo que citam dados de exemplo ("Nubank · buscou há 12 min", "+ 11,8% em 12 meses") viram
  valores reais; o que não existir no app é omitido em vez de inventado.
- Componentes novos ficam em `features/finance/components/`; só vão para `shared/ui` se outra feature precisar.
- Telas antigas substituídas são apagadas no mesmo bloco (nada de código morto), com testes migrados.
