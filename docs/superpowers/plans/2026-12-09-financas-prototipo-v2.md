# Finanças pelo protótipo v2 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** refazer as telas de Finanças fiéis ao protótipo `docs/prototipos/financas-v2/Main.dc.html`, sobre o design system Cobalto, sem mudar regras nem banco.

**Architecture:** cada tela do protótipo (`<sc-if value="{{is.X}}">` no `Main.dc.html`; comportamento em `renderVals()`/`menuItems()` no `<script>` do mesmo arquivo) vira uma tela em `features/finance/screens/`. O que se repete vira componente em `features/finance/components/kit/`. Regra nova de apresentação (agrupar, somar, rotular) vai para funções puras em `features/finance/view/`, testadas em `apps/app/tests/`. Dados continuam vindo de `useFinance()` e das funções do domínio (`monthOverview`, `statement`, `invoiceDetail`, `upcomingDates`…); ações, de `useFinanceActions`/`useFlows`.

**Tech Stack:** Expo SDK 58, Expo Router, React Native, Reanimated, `@/shared/ui`, vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-financas-prototipo-v2-design.md`

## Global Constraints

- Só tokens de `shared/ui/theme/tokens.ts`; nada de hex/número solto (o lint barra). Falta token → criar em `tokens.ts`.
- Textos em pt-BR exatamente como no protótipo (rótulos, títulos, metas, avisos). Dados de exemplo do protótipo NÃO entram.
- Valores: `useMoneyFormat()` (respeita "Ocultar valores" = `useMoneyVisibility`). Saída "− ", entrada "+ ".
- Campos: `Input`/`MoneyField`, teclado do aparelho; no máximo 2 por linha; dinheiro em linha própria.
- Cabeçalho: `BackHeader` com `subtitle` e `right={<OverflowMenu items=… />}`; formulários de criação usam fechar (X) em `left`.
- Listas em `ListGroup` com `ListItem`/linha do kit; seções com `SectionHeader` (title, meta, action).
- Ação principal única fixa: `Screen footer`.
- Movimento: `Reveal` em cascata, `usePress`, `useCountUp` no número grande (800 ms, cubic-out como `count()` do protótipo).
- Antes de cada commit: `pnpm lint && pnpm typecheck && pnpm test` (na raiz `glife/`). Commits `tipo(financas): …`, sem co-autoria.

## Review Focus

- Sem contas/cartões/categorias (usuário novo): cada tela mostra estado vazio coerente, nada quebra com listas vazias. Teste no view model de Lançamentos e Início (listas vazias).
- "Ocultar valores" ligado: todo valor da tela vira `R$ ••••` (inclusive metas como "Esperado em…", "Disponível…"). Teste no `homeSummary` com formato oculto.
- Mês sem nada previsto / dia de hoje sem lançamento: Lançamentos mostra "Nada lançado hoje ainda"; Início mostra "Nada previsto". Teste no `timeline`.
- Textos longos e 360 dp: título de linha quebra/elipsa, valor e botão não encolhem. Conferência visual no fim de cada bloco.
- Transferências e pagamento de fatura nunca somam em entradas/saídas do dia nem no orçamento. Teste no `timeline` (soma do dia ignora `transfer`).

---

## Bloco 0 — Kit comum

### Task 1: Kit de componentes de Finanças

**Files:**
- Create: `apps/app/src/features/finance/components/kit/FinanceRow.tsx`, `HeroBalance.tsx`, `StatPair.tsx`, `MonthPill.tsx`, `InfoNote.tsx`, `BudgetRow.tsx`, `ActionSheetList.tsx`, `index.ts`
- Reuse/remove: `components/ui.tsx` (`Disc`, `MoneyRow`, `BudgetBar`, `MonthStepper`) — o kit substitui; o que ficar sem uso é apagado no bloco que o deixar sem uso.

**Interfaces (Produces):**
- `FinanceRow(p: { icon: LucideIcon; hue?: number; neutral?: boolean; title: string; tag?: { label: string; tone: TagTone }; meta?: string; value?: string; valueTone?: 'default'|'positive'|'planned'|'danger'; sub?: string; chevron?: boolean; action?: { label: string; onPress(): void }; onMore?(): void; onPress?(): void })` — linha do protótipo `r.*` (bloco de ícone 40 r12 com cor da categoria, título 15/500, tag pequena, meta 13 secundária, valor tabular à direita, sub 12 abaixo do valor, chevron/ação/⋯ opcionais). minHeight + paddingVertical ≥ `t.space[2]`.
- `HeroBalance(p: { label: string; cents: number; caption: string })` — "Saldo hoje" + número grande com `useCountUp` + linha com ícone `CalendarClock` ("Esperado em 31/12 · R$ …").
- `StatPair(p: { items: [Stat, Stat]; onPress?(): void; footer?: { text: string; value?: string } })`, `Stat = { label: string; dot: 'positive'|'neutral'; value: string; valueTone?: 'positive'|'default'; sub: string }` — grade de 2 números com divisória vertical; com `onPress`, vira botão com linha "Próximo: …" e chevron (Início).
- `MonthPill(p: { label: string; onPrev?(): void; onNext?(): void })` — pílula 44 em cartão, setas esmaecidas (opacidade de token) quando sem `onPrev`/`onNext`.
- `InfoNote({ children: string })` — ícone `Info` + texto 13 secundário (as notas "i" do rodapé das telas).
- `BudgetRow(p: { icon; hue; name: string; spent: string; of: string; over: boolean; spentRatio: number; plannedRatio: number; note: string; noteTone: 'secondary'|'warning'|'danger'; onPress?(): void })` — barra: cinza = gasto, `Stripes` = previsto, vermelho = passou.
- `ActionSheetList(p: { visible; title; subtitle?; items: { label; icon; onPress; destructive? }[]; onClose })` — a folha "list" do protótipo (`sh.is.list`).

- [ ] **Step 1:** ler `_head`/linhas do protótipo (`<sc-for list="{{home.accs}}" as="r">` no `Main.dc.html`) e extrair medidas; mapear cada medida a token existente (criar os que faltarem em `tokens.ts`).
- [ ] **Step 2:** implementar os componentes acima e exportar em `kit/index.ts`.
- [ ] **Step 3:** `pnpm lint && pnpm typecheck` → sem erros.
- [ ] **Step 4:** commit `feat(financas): kit de linhas, saldo, números e mês do protótipo v2`.

---

## Bloco 1 — Visão geral

### Task 2: View model de Lançamentos e resumo do Início

**Files:**
- Create: `apps/app/src/features/finance/view/timeline.ts`
- Test: `apps/app/tests/financeTimeline.test.ts`

**Interfaces (Produces):**
- `buildTimeline(input: { done: TimelineEntry[]; planned: TimelineEntry[]; today: IsoDate; monthEnd: IsoDate }): TimelineBlock[]`
- `TimelineEntry = { id: string; date: IsoDate; cents: number; transfer: boolean; ref: unknown }`
- `TimelineBlock = { kind: 'label'; label: 'Lançados' | string; sum?: number } | { kind: 'today'; date: IsoDate } | { kind: 'empty' } | { kind: 'day'; date: IsoDate | 'today'; sum: number; planned: boolean; entries: TimelineEntry[] }`
- `homeSummary(input: { done: TimelineEntry[]; planned: TimelineEntry[]; today: IsoDate }): { doneNet: number; doneCount: number; plannedNet: number; plannedCount: number; next: TimelineEntry | null }`

Regras (do `timeline()`/`lanSummary()` do protótipo): passados do mês em ordem de data (antigos primeiro), agrupados por dia; marcador de hoje; bloco "Lançado hoje" ou `empty`; rótulo "Previstos até DD/MM" com soma; previstos depois de hoje por dia. Soma do dia ignora transferências.

- [ ] **Step 1: testes**
```ts
it('agrupa por dia, marca hoje e soma sem transferências', () => {
  const b = buildTimeline({ today: '2026-12-04', monthEnd: '2026-12-31',
    done: [e('a','2026-12-02',-2350), e('t','2026-12-02',-50000,true), e('b','2026-12-04',-1000)],
    planned: [e('p','2026-12-10',520000)] });
  expect(b.map((x) => x.kind)).toEqual(['label','day','today','day','label','day']);
  expect(b[1]).toMatchObject({ kind: 'day', date: '2026-12-02', sum: -2350 });
  expect(b[3]).toMatchObject({ kind: 'day', date: 'today', sum: -1000 });
  expect(b[4]).toMatchObject({ kind: 'label', sum: 520000 });
});
it('sem nada hoje mostra empty', () => { expect(buildTimeline({ today:'2026-12-04', monthEnd:'2026-12-31', done:[], planned:[] }).map((x)=>x.kind)).toEqual(['label','today','empty','label']); });
it('resumo: próximo é o primeiro previsto depois de hoje', () => { expect(homeSummary({ today:'2026-12-04', done:[], planned:[e('x','2026-12-04',-1), e('y','2026-12-05',-2)] }).next?.id).toBe('y'); });
```
- [ ] **Step 2:** `pnpm --filter app exec vitest run tests/financeTimeline.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar `view/timeline.ts`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** commit `feat(financas): linha do tempo e resumo de lançamentos (regras)`.

### Task 3: Início de Finanças

**Files:** Modify `screens/FinanceHomeScreen.tsx` (reescrever); remover do Início `PlanningMenu`, `ChartsSummaryBlock`, "Últimos lançamentos", linha de Investimentos (vão para o menu); apagar componentes que ficarem sem uso.

**Interfaces:** Consumes kit (Task 1), `homeSummary` (Task 2), `monthOverview`, `usePlannedActions`, `usePayInvoice`, `useMoneyVisibility`.

Ordem exata (protótipo `is.home`): `BackHeader title="Finanças" subtitle="Início"` + `OverflowMenu` (itens de `menuItems.home`, com separadores) → `MonthPill` (mês atual + até 12 à frente; rótulo "Dezembro 2026") → `HeroBalance` ("Saldo hoje" / "Saldo esperado em DD/MM" fora do mês atual) → `StatPair` Entradas/Saídas (mês atual: botão que abre `/financas/lancamentos`, rodapé "Próximo: {título} · {quando}") → cartão "N movimentações do banco para revisar" (`BankReviewBlock` no estilo do protótipo) → "A confirmar" (meta "N itens"; linha com tag Hoje/Atrasado, botão "Confirmar" e ⋯ que abre `ActionSheetList`: Corrigir valor, Pular este mês, Outra pessoa pagou, Editar recorrência, Excluir este previsto) → fora do mês atual: "Previstos de {mês}" com "Ver extrato" → "Cartões" (ação "Todos"; cartão por cartão: nome, "Fatura de {mês} · vence DD/MM", situação, rótulo de valor, barra do limite, "Disponível … de …", botão "Pagar R$ …") → "Orçamento de {mês}" (ação "Orçamentos"; 4 primeiras `BudgetRow`) → "Contas" (meta "R$ … no total", ação "Gerenciar") → footer `Button` "Novo lançamento" com ícone `Plus`. Avisos com "Desfazer" via `useToast` (confirmar, pular, outra pessoa).

- [ ] **Step 1:** reescrever a tela; manter `?novo=1`.
- [ ] **Step 2:** `pnpm lint && pnpm typecheck && pnpm test` verdes.
- [ ] **Step 3:** commit `feat(financas): Início de Finanças pelo protótipo v2`.

### Task 4: Tela Lançamentos

**Files:** Create `screens/TimelineScreen.tsx`, rota `apps/app/src/app/financas/lancamentos.tsx`, export em `index.ts`.

`BackHeader title="Lançamentos" subtitle="{Mês} · N lançados, M previstos"` + menu (Ver extrato da conta, Ocultar valores, Recorrentes). Blocos de `buildTimeline` com trilho vertical (ponto cinza em "Lançados", cobalto em "Previstos até…"); abre rolado no marcador de hoje (`scrollTo` após layout); botão flutuante "Hoje" aparece quando o marcador sai da tela, com a seta apontando para ele (gira ±90°). Linhas: previstos com tag "Previsto" e valor em tom de previsto; toque abre fatura ou extrato.

- [ ] **Step 1:** implementar; **Step 2:** checks verdes; **Step 3:** commit `feat(financas): tela Lançamentos (linha do tempo)`.

### Task 5: Folhas Novo lançamento e Confirmar previsto

**Files:** Modify `components/NewEntrySheet.tsx`, `components/sheets.tsx` (`ConfirmSheet`).

Novo: `SegmentedControl` Gasto · Receita · Transferência → Valor (`MoneyField`) → Descrição → (não transferência) chips Categoria + linha de orçamento ("Mercado: R$ … de R$ … em dezembro" / "· conta quando a fatura for paga" / "… não tem orçamento") → chips Conta ou cartão → (cartão) chips Parcelas `à vista, 2×, 3×, 4×, 5×, 6×, 10×, 12×` + `InfoNote` com a fatura da 1ª parcela → (transferência) "Sai de" / "Vai para" (inclui caixinhas) + nota "Transferência não conta no orçamento." → chips Data `Ontem, Hoje, Amanhã, Outra data` → switch "É previsto" ("Confirma no dia: o saldo só muda quando você confirmar") → chips Repetir `Não se repete, Semanal, Mensal, Anual` → botão: "Agendar previsto" / "Salvar transferência" / "Salvar receita" / "Salvar gasto". Escolher "Amanhã" liga "É previsto".
Confirmar: cabeçalho com ícone, título e meta; campo de valor (rótulo do protótipo `sh.cf.label`) com dica; chips "Quando foi pago"; botões Confirmar · Pular este mês · Outra pessoa pagou.

- [ ] Steps: implementar → checks → commit `feat(financas): folhas de novo lançamento e confirmar pelo protótipo v2`.

### Task 6: Extrato da conta e Revisar do banco

**Files:** Modify `screens/StatementScreen.tsx`, `screens/BankReviewScreen.tsx`.

Extrato: título = nome da conta, subtítulo = tipo; `HeroBalance` ("Saldo hoje", "Projetado em DD/MM · R$ …"); botões tonais "Transferir" (abre Novo lançamento em Transferência com a conta) e "Ajustar saldo"; busca "Buscar no extrato"; chips Todas · Gastos · Receitas · Transferências; dias em ordem decrescente com rótulo ("Hoje · sex, 04/12", "Previsto · …") e saldo do fim do dia à direita ("Saldo R$ …"/"Previsto R$ …"); vazio "Nada encontrado."; menu: Editar conta, Ajustar saldo, Ocultar valores, Arquivar conta, Excluir conta.
Revisar: subtítulo "{banco} · buscou há N min"; "Tudo revisado / Quando o banco mandar algo novo, eu aviso."; seções "Parece um previsto" (meta "igual ao valor"; botões confirmar e "Não é"), "Para revisar" (dica da categoria, "Descartar"), "Pagos automaticamente · 7 dias" (meta "Desfazer em ⋯"); footer com o lançar em lote; menu: Buscar agora, Ajustes do Open Finance.

- [ ] Steps: implementar → checks → commit `feat(financas): extrato e revisar do banco pelo protótipo v2`.
- [ ] **Fim do bloco:** conferir no web (Chrome) claro/escuro e 360 dp; atualizar `STATUS.md`.

---

## Bloco 2 — Contas e cartões

### Task 7: Contas e cartões + Nova conta/cartão

**Files:** Modify `screens/AccountsScreen.tsx`, `screens/NewAccountScreen.tsx`; Delete `screens/AccountWizardScreen.tsx` e o que só ele usa (`components/wizard.tsx` se ninguém mais usar — conferir `AssetWizardScreen`); migrar testes de `tests/accountWizard.test.ts` que validam regras ainda usadas (nome, dias, parcelas) para o formulário novo.

Contas: `StatPair` Em contas / Faturas a pagar; seções Contas, Cartões ("Fecha dia X · vence dia Y", valor e "fatura de {mês}"), Arquivadas (meta "extrato guardado", ação "Reativar"); ⋯ de linha → Ver extrato, Editar conta, Ajustar saldo, Arquivar conta; `InfoNote` "Arquivar tira a conta das escolhas e do saldo, mas guarda o extrato e as faturas. Excluir apaga tudo e vai para a lixeira."; footer "Nova conta".
Nova conta (passo 1): X à esquerda, título "Nova conta"/subtítulo "Contas e cartões"; "Que tipo de conta?" com 4 opções (Conta corrente/Dia a dia, Poupança/Dinheiro guardado, Carteira/Dinheiro vivo, Cartão de crédito/Fatura e parcelas) com anel cobalto e check sem mexer no layout; conta: Nome, "Saldo de hoje", chips "Começar com R$ 0, R$ 100, R$ 500, R$ 1.000", nota do saldo; cartão: Nome, "Fecha no dia"+"Vence no dia" na mesma linha, linha "Melhor dia de compra: …", Limite (opcional, só para mostrar), chips "Conta que paga a fatura". Passo 2 (cartão, subtítulo "Passo 2 de 2"): "Este cartão já está em uso?" com "Trazer o que já existe"/"Começar do zero"; trazendo: "Fatura atual sem as parcelas", "Parcelamentos em andamento" (meta "faltam R$ …"), "Adicionar parcelamento". CTA: Continuar / Criar cartão / Criar conta. Gravação tudo-ou-nada (reusar a ação de criação do assistente atual).

- [ ] Steps: implementar → migrar testes → checks → commit `feat(financas): contas e formulário de nova conta/cartão pelo protótipo v2`.

### Task 8: Fatura e Pagar fatura

**Files:** Modify `screens/InvoiceScreen.tsx`, `components/sheets.tsx` (`PaySheet`).

Fatura: título = cartão, subtítulo "Cartão de crédito"; `MonthPill` "Fatura de {mês}"; total grande ("Fatura de {mês}"), `Tag` da situação + meta (`stMeta` do protótipo por situação); grade Fechamento · Vencimento · Pago · Restante/Previstos; "Limite do cartão" com barra e "Disponível … · inclui as parcelas futuras"; seções "Compras e estornos" (tag de parcela "3/10", "Estorno"), "Previstos nesta fatura", "Pagamentos"; `InfoNote` da regra de fechamento; footer "Pagar fatura · R$ …" ou "Pagar antes do fechamento". Menu: Editar cartão, Pagar antes do fechamento, Ocultar valores, Arquivar cartão, Excluir cartão.
Pagar: "Valor do pagamento", chips rápidos, "Pagar com", nota "… Pagar a fatura é uma transferência: não entra no orçamento."

- [ ] Steps: implementar → checks → commit `feat(financas): fatura e pagamento pelo protótipo v2`.

### Task 9: Ajustes de Finanças (Open Finance)

**Files:** Create rota `apps/app/src/app/financas/ajustes.tsx`; Modify `screens/OpenFinanceSettingsScreen.tsx`; `apps/app/src/app/ajustes/open-finance.tsx` vira `Redirect` para `/financas/ajustes`.

Título "Open Finance", subtítulo "Ajustes de Finanças"; "Bancos" (tag Ligado/Com problema); "Adicionar outro banco"; "O que o Glife faz sozinho" com 3 switches (textos do protótipo); `InfoNote` "A conexão é só de leitura…"; "Remover integração" (vermelho, pede confirmação). Menu: Buscar agora.

- [ ] Steps: implementar → checks → commit `feat(financas): ajustes de Finanças (Open Finance) pelo protótipo v2`.
- [ ] **Fim do bloco:** conferência web + `STATUS.md`.

---

## Bloco 3 — Planejamento

### Task 10: Textos de recorrência e orçamento (regras)

**Files:** Create `apps/app/src/features/finance/view/planning.ts`; Test `apps/app/tests/financePlanning.test.ts`.

**Interfaces (Produces):**
- `frequencyText(f: 'weekly'|'monthly'|'yearly', n: number, opts?: { day?: number; next?: IsoDate }): string` — "Mensal · dia 10", "A cada 2 semanas", "Anual · 15/02".
- `perMonth(cents: number, f, n): number` — semanal ×52/12/n, anual /12/n.
- `budgetNote(p: { spent: number; planned: number; limit: number }, fmt: (c: number) => string): { text: string; tone: 'secondary'|'warning'|'danger' }` — "Passou R$ X do limite" / "Com os previstos passa R$ X" / "R$ P previstos · sobram R$ S" / "Sobram R$ S".

- [ ] **Step 1: testes** com os valores do protótipo: `frequencyText('monthly',1,{day:10})==='Mensal · dia 10'`; `frequencyText('weekly',2)==='A cada 2 semanas'`; `budgetNote({spent:48690,planned:0,limit:40000},brl)` → `{text:'Passou R$ 86,90 do limite', tone:'danger'}`; `budgetNote({spent:81240,planned:0,limit:100000},brl).text==='Sobram R$ 187,60'`.
- [ ] Steps 2–5: falha → implementar → passa → commit `feat(financas): textos de frequência e orçamento (regras)`.

### Task 11: Recorrentes e Recorrência

**Files:** Modify `screens/RecurrencesScreen.tsx` (separar `RecurrenceScreen` em arquivo próprio).

Recorrentes: `StatPair` Entram por mês / Saem por mês; seções Entradas (meta "R$ …/mês") e Saídas (meta "anuais e semanais na média"); linha: frequência · conta, valor, "próx. DD/MM" ou tag Hoje/Atrasado; `InfoNote` do protótipo; footer "Nova recorrência" (abre Novo lançamento com Repetir). Menu: Mostrar encerradas.
Recorrência: título = descrição, subtítulo "Recorrência"; cabeçalho com ícone, valor e "… · desde DD/MM/AAAA"; Valor, Descrição, chips Categoria, chips Conta ou cartão; Frequência (Segmented Semanal/Mensal/Anual), Intervalo (−/+, "A cada N …"), Quando termina (Nunca/Em data/Após N vezes); "Próximas ocorrências" (4, de `upcomingDates`); footer "Salvar alterações" → folha "aplicar" (Deste mês em diante / …, textos de `sh.ap.opts`). Menu: Pular a próxima, Encerrar recorrência, Excluir recorrência.

- [ ] Steps: implementar → checks → commit `feat(financas): recorrentes e recorrência pelo protótipo v2`.

### Task 12: Orçamentos, Categorias e Categoria

**Files:** Modify `screens/BudgetsScreen.tsx`, `screens/CategoriesScreen.tsx`, `screens/CategoryFormScreen.tsx`.

Orçamentos: `MonthPill`; total ("Gasto em dezembro até hoje" / "Gasto em novembro · mês fechado" / "Previsto para janeiro"), "de R$ … orçados · R$ … ainda previstos", barra única com legenda Gasto · Previsto · Passou do limite; "Por categoria" (meta "N passou do limite"/"tudo dentro") com `BudgetRow`; "Sem orçamento" com ação "Definir" → folha "Limite por mês"; `InfoNote`. Menu: Copiar do mês anterior, Categorias.
Categorias: Segmented Gastos/Receitas; lista; "Arquivadas"; `InfoNote`; footer "Nova categoria". Menu: Ordenar categorias.
Categoria: X, título, subtítulo "Categoria"; prévia; Nome; Tipo (Segmented); "Cor" (8 bolinhas com check); "Ícone" (grade); "Orçamento mensal" (gasto) + "Opcional, vale a partir deste mês. Zero tira a categoria do orçamento."; footer "Salvar". Menu: Ver gráfico, Arquivar categoria.

- [ ] Steps: implementar → checks → commit `feat(financas): orçamentos e categorias pelo protótipo v2`.

### Task 13: Gráficos e Gráfico da categoria

**Files:** Modify `screens/ChartsScreen.tsx`, `screens/ChartCategoryScreen.tsx`, componentes em `components/charts/` que mudarem.

Gráficos: Segmented de período (`gr.pers`); resultado do período; barras por mês tocáveis ("Toque numa barra") com legenda Entradas · Saídas · Previsto; "Para onde foi" (ranking com %); "Saldo das contas" (meta "real e previsto", Hoje e Esperado, linha); "Patrimônio investido" → Investimentos. Menu: Orçamentos, Categorias.
Gráfico da categoria: subtítulo "Categoria · 6 meses"; total + comparação "vs. 6 meses anteriores"; "Orçamento de {mês}"; "Por mês" (meta "média …"); "Lançamentos". Menu: Editar categoria.

- [ ] Steps: implementar → checks → commit `feat(financas): gráficos pelo protótipo v2`.
- [ ] **Fim do bloco:** conferência web + `STATUS.md`.

---

## Bloco 4 — Caixinhas e Compras

### Task 14: Caixinhas, Guardar/Resgatar e Nova caixinha

**Files:** Modify `screens/ReservesScreen.tsx`, `screens/ReserveFormScreen.tsx`, `components/MovementSheet.tsx`.

Caixinhas: "Guardado nas caixinhas" + estimativa com `TrendingUp`; cartão por caixinha (ícone, nome, meta, ⋯, valor, estimativa, botões "Guardar"/"Resgatar"); "Arquivadas"; `InfoNote`; footer "Criar caixinha". Guardar (folha): Segmented Guardar/Resgatar, valor, conta de origem/destino, nota, CTA. Nova caixinha: Nome, Valor inicial (+ ajuda), Taxa anual (%) (+ ajuda), prévia "estimativa bruta em 12 meses", footer "Criar caixinha".

- [ ] Steps: implementar → checks → commit `feat(financas): caixinhas pelo protótipo v2`.

### Task 15: Compras, Lista e Comprei

**Files:** Modify `screens/ShoppingListsScreen.tsx`, `screens/ShoppingListScreen.tsx`, `components/shoppingSheets.tsx`, `components/PurchaseSheet.tsx`, `components/shoppingRows.tsx`.

Compras: lista de listas; `InfoNote` "Ao comprar, a lista vira um gasto com um toque…"; footer "Nova lista" (folha "Nome da lista" + "Com o nome de uma categoria, o gasto já vai para ela."). Lista: campo "Adicionar item…" + botão +; "Falta comprar" / "No carrinho" com `Checkbox` redondo; folha do item (Item, Quantidade + Preço por unidade, "Sempre na lista", Excluir/Salvar); footer com carrinho (`li.cta`). Comprei: Valor pago + estimativa, "De onde saiu o dinheiro", Parcelas (cartão), Categoria + orçamento, Data, "O que acontece com os itens comprados" (Segmented), "Registrar compra". Menu da lista: Renomear lista, Categoria do gasto, Desmarcar tudo, Excluir lista.

- [ ] Steps: implementar → checks → commit `feat(financas): compras pelo protótipo v2`.

### Task 16: Fechamento

- [ ] Apagar código sem uso (`ui.tsx` antigos, `PlanningMenu`, etc.); `pnpm lint && pnpm typecheck && pnpm test`.
- [ ] Conferência web completa (Chrome) claro/escuro, 360 dp; revisão final (superpowers:requesting-code-review).
- [ ] `STATUS.md`, `PENDENCIAS.md` (conferir no aparelho), `docs/prototipos/financas-v2.md` curto; commit `docs(financas): registra protótipo v2`.
