# Finanças v2 — protótipo implementado (09/12/2026)

Protótipo: `docs/prototipos/financas-v2/Main.dc.html` (artefato do Claude Design). Plano:
`docs/superpowers/plans/2026-12-09-financas-prototipo-v2.md`. Kit comum em `features/finance/components/kit`
(`FinanceRow`, `HeroBalance`, `StatPair`, `MonthPill`, `InfoNote`, `BudgetRow`, `ActionSheetList`, `PendingRow`).

Telas: Início, Lançamentos, Novo lançamento, Confirmar previsto, Extrato, Revisar do banco, Contas, Nova conta/cartão,
Fatura, Pagar fatura, Ajustes de Finanças (`/financas/ajustes`), Recorrentes e editor, Orçamentos, Categorias e
categoria, Gráficos e gráfico da categoria, Caixinhas (folha Guardar/Resgatar/Rendimento) e Nova caixinha, Compras,
Lista e Comprei.

Diferenças deliberadas do protótipo:
- Teclado do aparelho em todo valor (regra do projeto); datas livres onde o protótipo só tem Hoje/Ontem.
- Orçamentos: tocar na categoria abre "Mudar limite"/"Ver gráfico" (o protótipo não diz onde mudar o limite).
- Arquivar categoria/caixinha fica no menu ⋯; Compras sem "Ordenar listas" (listas por nome).
- Gráficos: o topo mostra o resultado do período inteiro; a barra tocada mostra o próprio valor.
