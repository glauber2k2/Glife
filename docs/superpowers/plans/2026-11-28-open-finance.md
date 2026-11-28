# Open Finance (MeuPluggy) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Movimentações do banco (MeuPluggy) chegam a uma fila "Para revisar", viram lançamentos pré-preenchidos, previstos compatíveis são pagos sozinhos e o celular avisa.

**Architecture:** Webhook da Pluggy → Edge Function grava `bank_imports` (service role) → PowerSync → app local-first. Regras puras em `@glife/domain/openfinance` (usadas pelo app e pelas funções). Telas em `features/finance`; Ajustes por slot.

**Tech Stack:** Expo SDK 58, Expo Router, PowerSync, Supabase (Postgres + Edge Functions Deno), Zod 4, vitest, PGlite, expo-notifications, expo-background-task.

**Spec:** `docs/superpowers/specs/2026-11-28-open-finance-design.md` · Protótipo: `docs/prototipos/open-finance/`

## Global Constraints

- Ler `AGENTS.md` antes de qualquer tarefa; todas as regras de lá valem (tokens, `makeStyles`, `ListGroup`/`Card`, Outfit, sem hex solto, sem emoji, movimento "curto e gentil", 360 dp, teclado do aparelho, tudo ou nada).
- Dinheiro em centavos inteiros; datas `IsoDate` (`YYYY-MM-DD`); textos em pt-BR.
- Toda tabela nova: `vida_apply_standard`, publicação `powersync`, consulta no `sync-streams.yaml` com `user_id = auth.user_id() AND auth.parameter('aal') = 'aal2'`, FKs compostas `(x_id, user_id)`.
- `packages/domain` sem React/Expo/Supabase/PowerSync; imports relativos com `.ts`.
- Segredos só em Deno.env das funções: `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `PLUGGY_WEBHOOK_TOKEN`, `PLUGGY_WEBHOOK_SIGNING_SECRET` (opcional), `PLUGGY_OWNER_USER_IDS` (UUIDs separados por vírgula).
- Nada de dado bancário, itemId ou corpo de webhook em log, erro ou URL. Repositório público.
- API Pluggy: base `https://api.pluggy.ai`; `POST /auth {clientId, clientSecret} → {apiKey}` (2 h); header `X-API-KEY`; `GET /accounts?itemId=`; `GET /v2/transactions?accountId=&dateFrom=|createdAtFrom=&after=` → `{results, next}`.
- Critérios de "pago automaticamente": mesma conta Glife, mesmo sentido, valor exato, |data − prevista| ≤ 5 dias, exatamente 1 candidato. Sugestão: 1 candidato com valor a ±10 % na janela, ou 2+ exatos.
- Antes de cada commit: `pnpm lint && pnpm typecheck && pnpm test` (na raiz). Commits `tipo(área): descrição`, sem co-autoria.

## Review Focus

- Webhook repetido (Pluggy reenvia até 3×) ou `transactions/updated` da mesma movimentação → nada duplica (teste em Task 5).
- Movimentação de conta do banco não ligada a conta do Glife, ou anterior a `import_from` → ignorada (teste em Task 4).
- Dois previstos iguais (mesmo valor, mesma semana) → não paga sozinho, sugere (teste em Task 2).
- Usuário do Glife fora de `PLUGGY_OWNER_USER_IDS` chamando `pluggy-sync` → 403 sem tocar a Pluggy (teste em Task 4).
- Salvar da fila falha no meio (ex.: regra de categoria) → lançamento desfeito, importação continua pendente (teste em Task 7).

---

### Task 1: Domain `openfinance` — modelos e mapeamento da Pluggy

**Files:**
- Create: `packages/domain/src/openfinance/model.ts`, `packages/domain/src/openfinance/pluggy.ts`, `packages/domain/src/openfinance/merchant.ts`, `packages/domain/src/openfinance/index.ts`
- Test: `packages/domain/src/openfinance/__tests__/pluggy.test.ts`, `__tests__/merchant.test.ts`, `__tests__/model.test.ts`

**Interfaces:**
- Produces (model.ts, padrão `baseEntitySchema` + `build`/`patch` de `finance/model.ts`):
  - `BANK_CONNECTION_STATUSES = ['active','error','expired','disconnected']`, `BANK_ACCOUNT_KINDS = ['checking','savings','credit_card']`, `BANK_IMPORT_STATUSES = ['pending','launched','discarded','auto_paid']`, `BANK_DIRECTIONS = ['debit','credit']`.
  - Tipos/schemas `BankConnection`, `BankAccountLink`, `BankImport`, `MerchantRule` com as colunas da spec; `newBankConnection`, `newBankAccountLink`, `newMerchantRule`, `applyBankImportPatch`.
  - `BankImportDraft = Pick<BankImport, 'provider_tx_id'|'date'|'amount_cents'|'direction'|'description_raw'|'merchant_key'|'provider_category'|'installment_index'|'installment_count'> & { provider_account_id: string }`.
- Produces (pluggy.ts): `pluggyTransactionSchema` (looseObject: `id`, `accountId`, `date` ISO datetime, `description`, `descriptionRaw?`, `amount` number, `type` 'DEBIT'|'CREDIT', `category?`, `creditCardMetadata?{installmentNumber?, totalInstallments?}`, `paymentData?{receiver?{name?}, payer?{name?}}`); `pluggyAccountSchema` (`id`, `type` 'BANK'|'CREDIT', `subtype`, `name`, `marketingName?`, `number?`); `mapPluggyTransaction(raw: unknown): BankImportDraft | null` (null se inválido ou valor 0); `mapPluggyAccount(raw: unknown): {provider_account_id, kind, name, number_hint} | null`; `pluggyPage(raw: unknown): {results: unknown[]; next: string|null}`.
- Produces (merchant.ts): `merchantKey(raw: string, receiver?: string|null): string`; `friendlyName(raw: string, receiver?: string|null): string`.

- [ ] **Step 1: Testes que falham**

```ts
// pluggy.test.ts
it('compra no cartão vira débito em centavos, data local e parcelas', () => {
  const d = mapPluggyTransaction({ id: 't1', accountId: 'a1', date: '2026-11-27T21:15:00.000Z', description: 'MAGALU*LOJA 0042', amount: 89.9, type: 'DEBIT', creditCardMetadata: { installmentNumber: 1, totalInstallments: 10 } });
  expect(d).toEqual(expect.objectContaining({ provider_tx_id: 't1', provider_account_id: 'a1', amount_cents: 8990, direction: 'debit', date: '2026-11-27', installment_index: 1, installment_count: 10 }));
});
it('valor negativo vira absoluto; CREDIT vira entrada', () => expect(mapPluggyTransaction({ id: 't2', accountId: 'a', date: '2026-11-28T10:00:00Z', description: 'PIX RECEBIDO', amount: -1200, type: 'CREDIT' })?.direction).toBe('credit'));
it('recusa formato inválido e valor zero', () => { expect(mapPluggyTransaction({ id: 1 })).toBeNull(); expect(mapPluggyTransaction({ id: 't', accountId: 'a', date: '2026-11-28T10:00:00Z', description: 'x', amount: 0, type: 'DEBIT' })).toBeNull(); });
it('parcela incompleta fica nula (check de "juntos")', () => expect(mapPluggyTransaction({ id: 't', accountId: 'a', date: '2026-11-28T10:00:00Z', description: 'x', amount: 5, type: 'DEBIT', creditCardMetadata: { installmentNumber: 2 } })?.installment_count).toBeNull());
it('conta: CREDIT → credit_card, últimos 4 dígitos', () => expect(mapPluggyAccount({ id: 'c', type: 'CREDIT', subtype: 'CREDIT_CARD', name: 'Ultravioleta', number: '5162 **** **** 4821' })).toEqual({ provider_account_id: 'c', kind: 'credit_card', name: 'Ultravioleta', number_hint: '4821' }));
// merchant.test.ts
it.each([['PAG*JOSEDASILVA', 'PAG*JOSEDASILVA'], ['UBER *TRIP HELP.UBER.COM', 'UBER'], ['MAGALU*LOJA 0042 PARC 01/10', 'MAGALU'], ['Pão de Açúcar 1234', 'PAO DE ACUCAR']])('chave de %s', (raw, key) => expect(merchantKey(raw)).toBe(key));
it('Pix usa o recebedor', () => expect(merchantKey('PIX ENVIADO MARIA S OLIVEIRA', 'Maria S Oliveira')).toBe('MARIA S OLIVEIRA'));
it('nome legível', () => { expect(friendlyName('UBER *TRIP HELP.UBER.COM')).toBe('Uber'); expect(friendlyName('PIX ENVIADO X', 'Maria S. Oliveira')).toBe('Pix para Maria S. Oliveira'); });
```

`model.test.ts`: `newBankConnection` recusa `status` fora da lista e `item_id` vazio; `applyBankImportPatch` recusa `installment_index` sem `installment_count`.

- [ ] **Step 2:** `pnpm --filter @glife/domain test -- openfinance` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar. Data: parte local `America/Sao_Paulo` do `date` (usar o helper de data local existente em `finance/calendar.ts`/`time` se houver; senão `Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo'})`). `merchantKey`: NFD sem acentos, maiúsculas; Pix → recebedor; corta em `*` para prefixos de adquirente conhecidos (`UBER`, `MAGALU`, `IFD`, `MP`, `PG`, `EBN`, `HTM`) mantendo `PAG*NOME` inteiro; remove `PARC nn/nn`, domínios, sequências de dígitos ≥ 3; colapsa espaços; ≤ 80. `friendlyName`: Title Case da chave (Pix → `Pix para <recebedor>`/`Pix de <pagador>`).
- [ ] **Step 4:** Rodar de novo → PASS.
- [ ] **Step 5:** `git commit -m "feat(openfinance): modelos e mapeamento da Pluggy no domain"`

### Task 2: Domain `openfinance` — sugestão, pré-preenchimento e casamento com previstos

**Files:**
- Create: `packages/domain/src/openfinance/rules.ts` (export no `index.ts`)
- Test: `packages/domain/src/openfinance/__tests__/rules.test.ts`

**Interfaces:**
- Consumes: Task 1; de `../finance/overview.ts` o tipo `PlannedItem`; de `../finance/model.ts` `Account`, `Category`, `TxType`.
- Produces:
  - `suggestCategory(imp: Pick<BankImport,'merchant_key'|'provider_category'|'direction'>, rules: readonly MerchantRule[], categories: readonly Category[]): { categoryId: string|null; source: 'learned'|'bank'|null }` — mapa fixo `PLUGGY_CATEGORY_HINTS` (nome da categoria Pluggy em inglês → nome de categoria padrão do Glife, casando por nome sem acento; ex. `Groceries→Mercado`, `Restaurants→Restaurantes`, `Taxi and ride-hailing→Transporte`, `Pharmacy→Saúde`, `Electronics→Casa`); só categorias vivas, não arquivadas e do tipo certo.
  - `prefillFromImport(imp: BankImport, link: BankAccountLink|null, rules, categories): EntryPrefill` com `EntryPrefill = { type: 'expense'|'income'; cents: number; description: string; categoryId: string|null; categorySource: 'learned'|'bank'|null; accountId: string|null; date: IsoDate; installments: number; raw: string; merchantKey: string }` (installments = `installment_count` quando `installment_index === 1`, senão 1; descrição = regra aprendida > `friendlyName`).
  - `matchPlanned(imp: BankImport, accountId: string, planned: readonly PlannedItem[], invoices: readonly {cardId: string; month: Month; remaining: number; paymentAccountId: string|null}[]): PlannedMatch` com `PlannedMatch = {kind:'auto'; item: PlannedItem} | {kind:'invoice'; cardId: string; month: Month} | {kind:'suggest'; item: PlannedItem} | {kind:'none'}`.

- [ ] **Step 1: Testes que falham** (em `rules.test.ts`, com fábricas locais de `PlannedItem`)

```ts
it('valor exato, mesma conta, 3 dias depois → auto', () => expect(matchPlanned(imp({ amount_cents: 2190, date: '2026-11-28' }), 'nu', [planned({ amount_cents: 2190, date: '2026-11-25', account_id: 'nu', type: 'expense' })], []).kind).toBe('auto'));
it('6 dias de distância → none', ...);                 // janela 5
it('dois previstos exatos → suggest (nunca auto)', ...);
it('R$ 3 a mais em R$ 119,90 → suggest', ...);        // ±10 %
it('outra conta ou sentido oposto → none', ...);
it('débito na conta pagadora igual ao restante de uma fatura → invoice', () => expect(matchPlanned(imp({ amount_cents: 178110 }), 'nu', [], [{ cardId: 'card', month: '2026-12', remaining: 178110, paymentAccountId: 'nu' }])).toEqual({ kind: 'invoice', cardId: 'card', month: '2026-12' }));
it('regra aprendida vence a sugestão do banco', ...);
it('categoria arquivada ou de receita num gasto não é sugerida', ...);
it('prefill: parcela 1 de 10 vira 10 parcelas; parcela 3 vira 1', ...);
```

- [ ] **Step 2:** `pnpm --filter @glife/domain test -- rules` → FAIL.
- [ ] **Step 3:** Implementar (usar `compareDates`/`addDays` de `finance/calendar.ts`).
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** `git commit -m "feat(openfinance): sugestão de categoria, pré-preenchimento e casamento com previstos"`

### Task 3: Migração, sync streams e testes de banco

**Files:**
- Create: `supabase/migrations/20261204000001_open_finance.sql`, `supabase/tests/openFinance.test.ts`
- Modify: `supabase/powersync/sync-streams.yaml` (+4 consultas)

**Interfaces:**
- Produces: tabelas `bank_connections`, `bank_account_links`, `bank_imports`, `merchant_rules` com as colunas/checks da spec; índices únicos parciais `(user_id, item_id)`, `(user_id, provider_account_id)`, `(user_id, merchant_key)` `where deleted_at is null`; único total `(user_id, provider_tx_id)` em `bank_imports` (é o alvo do `on conflict`); índice `(user_id, status, date)`.

- [ ] **Step 1: Testes que falham** (molde `investmentsV2.test.ts`, `asUser`, `asService`):
  - A grava e lê as quatro tabelas; B não enxerga nada de A.
  - `bank_imports`: `amount_cents = 0` recusado; `direction='x'` recusado; parcela incompleta recusada; segundo insert com o mesmo `provider_tx_id` do mesmo usuário falha e `on conflict (user_id, provider_tx_id) do nothing` não duplica (como service role).
  - `bank_account_links.account_id` de conta de B recusado (FK composta); apagar a conta de A zera `account_id`.
  - `aal1` não lê (política restritiva).
- [ ] **Step 2:** `pnpm --filter @glife/supabase test -- openFinance` → FAIL.
- [ ] **Step 3:** Escrever a migração e as 4 consultas do `sync-streams.yaml`.
- [ ] **Step 4:** `pnpm --filter @glife/supabase test` → PASS (inclui `syncStreams.test.ts`).
- [ ] **Step 5:** `git commit -m "feat(openfinance): tabelas da fila do banco, contas ligadas e regras de categoria"`

### Task 4: Cliente Pluggy compartilhado e função `pluggy-sync`

**Files:**
- Create: `supabase/functions/_shared/pluggy.ts`, `supabase/functions/_shared/bankImports.ts`, `supabase/functions/pluggy-sync/{index.ts,handler.ts,request.ts}`
- Modify: `supabase/functions/deno.json` (entrada `@glife/domain/openfinance` → `../../packages/domain/src/openfinance/index.ts`)
- Test: `supabase/tests/pluggySync.test.ts`

**Interfaces:**
- Produces (`_shared/pluggy.ts`): `createPluggyClient({clientId, clientSecret, fetch}): PluggyClient` com `accounts(itemId): Promise<unknown[]>` e `transactions(accountId, from: {dateFrom: IsoDate} | {createdAtFrom: string}): Promise<unknown[]>` (segue `next` até o fim, máx. 20 páginas; apiKey em cache por 100 min; erro HTTP → `PluggyError(status)` sem corpo).
- Produces (`_shared/bankImports.ts`): `insertImports(db: AdminLike, conn: {id, user_id, import_from}, links: readonly {id, provider_account_id, account_id}[], drafts: readonly BankImportDraft[]): Promise<number>` — filtra conta não ligada e data < `import_from`, preenche `merchant_key`, `insert … on conflict do nothing` (`upsert` com `ignoreDuplicates: true, onConflict: 'user_id,provider_tx_id'`), devolve quantas entraram.
- Produces (`pluggy-sync/handler.ts`): `createHandler({verify, owners: ReadonlySet<string>, pluggy: PluggyClient, db: AdminLike, now: () => Date})`; corpo Zod discriminado por `action`: `accounts {itemId}` → `{accounts: mapPluggyAccount[]}`; `connect {itemId, bankName, importFrom, links[]}` → `{connectionId, imported}`; `pull {connectionId}` → `{imported}`. 403 para usuário fora de `owners`; 404 para conexão de outro usuário; 502 com mensagem genérica em `PluggyError`.

- [ ] **Step 1: Testes que falham** (molde `extractText.test.ts`; `fetch` e `db` falsos):
  - `token-aal1` → 403; usuário fora de `owners` → 403 e `fetch` não chamado.
  - `accounts` devolve contas mapeadas.
  - `connect` grava conexão + links e insere só transações de conta ligada e a partir de `importFrom` (2 de 4 no fixture).
  - `pull` em conexão de outro usuário → 404.
  - corpo > 16 KB ou `action` desconhecida → 400.
- [ ] **Step 2:** `pnpm --filter @glife/supabase test -- pluggySync` → FAIL.
- [ ] **Step 3:** Implementar (`index.ts` compõe com env e `admin` como nas outras funções; `owners` de `PLUGGY_OWNER_USER_IDS`).
- [ ] **Step 4:** PASS + `deno check --config supabase/functions/deno.json supabase/functions/pluggy-sync/index.ts`.
- [ ] **Step 5:** `git commit -m "feat(openfinance): função pluggy-sync (contas, conectar, buscar)"`

### Task 5: Função `pluggy-webhook`

**Files:**
- Create: `supabase/functions/pluggy-webhook/{index.ts,handler.ts,signature.ts}`
- Modify: `supabase/config.toml` (`[functions.pluggy-webhook] verify_jwt = false`)
- Test: `supabase/tests/pluggyWebhook.test.ts`

**Interfaces:**
- Consumes: Task 4 (`PluggyClient`, `insertImports`).
- Produces: `createWebhookHandler({token, signingSecret: string|null, pluggy, db, now, defer: (p: Promise<unknown>) => void})`; `verifySignature(header: string|null, rawBody: string, secret: string, now: Date): Promise<boolean>` (`t=<unix>,v1=<hex>`, HMAC-SHA256 de `` `${t}.${rawBody}` ``, |agora − t| ≤ 300 s, comparação em tempo constante).

- [ ] **Step 1: Testes que falham:**
  - sem `x-glife-webhook-token` ou errado → 401; com `signingSecret` e assinatura inválida/velha (6 min) → 401; GET → 405; corpo > 64 KB → 413.
  - `transactions/created` com `itemId` conhecido → 200 imediato e, após `defer`, chama `transactions(accountId, {createdAtFrom})` e `insertImports`.
  - mesmo evento duas vezes → `insertImports` chamado duas vezes e o banco falso termina com as mesmas linhas (sem duplicar).
  - `transactions/deleted` → pendentes com esses ids viram `discarded`; já lançadas não mudam.
  - `item/error` → `status='error'`; `item/deleted` → `status='disconnected'`; item desconhecido → 200 sem efeito.
  - nunca usa URL vinda do corpo (`createdTransactionsLinkV2` apontando para outro host é ignorado).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar (`index.ts`: `defer = p => EdgeRuntime.waitUntil(p)`). **Step 4:** PASS + `deno check`.
- [ ] **Step 5:** `git commit -m "feat(openfinance): webhook da Pluggy com token, assinatura e processamento adiado"`

### Task 6: App — tabelas locais e repositório

**Files:**
- Create: `packages/domain/src/openfinance/repository.ts` (+ export), `packages/domain/src/testing/openFinanceMemory.ts`, `apps/app/src/features/finance/data/openFinanceSchema.ts`, `apps/app/src/features/finance/data/localOpenFinance.ts`
- Modify: `apps/app/src/features/finance/data/schema.ts` (espalhar as tabelas e rótulos), `apps/app/tests/localSchema.test.ts`
- Test: `apps/app/tests/localOpenFinance.test.ts` (com `tests/support/sqliteLocalDb.ts`)

**Interfaces:**
- Produces: `OpenFinanceRepository { connections(): Promise<BankConnection[]>; links(): Promise<BankAccountLink[]>; pending(): Promise<BankImport[]>; recentAuto(sinceIso: string): Promise<BankImport[]>; rules(): Promise<MerchantRule[]>; watch(listener: () => void, onError?): () => void; resolve(id, status: 'launched'|'discarded'|'auto_paid', transactionId: string|null): Promise<void>; reopen(id): Promise<void>; upsertRule(key, categoryId, description): Promise<MerchantRule>; removeRule(id): Promise<void>; disconnect(connectionId): Promise<void> }`; `createLocalOpenFinance(db: LocalDb, userId, clock?)`.
- [ ] Steps: teste falha (resolve marca status + `resolved_at`; `reopen` volta a `pending`; `upsertRule` atualiza a existente da mesma chave; `pending` ordena por data desc e ignora apagadas) → implementar → PASS → `git commit -m "feat(openfinance): tabelas locais e repositório da fila"`.

### Task 7: App — dados, ações e Novo lançamento pré-preenchido

**Files:**
- Create: `apps/app/src/features/finance/hooks/OpenFinanceData.tsx` (provider + `useOpenFinance()`), `apps/app/src/features/finance/hooks/useBankImportActions.ts`, `apps/app/src/features/finance/data/edgeOpenFinanceClient.ts`
- Modify: `apps/app/src/features/finance/components/NewEntrySheet.tsx`, `apps/app/src/app/_layout.tsx` (injeção do repositório e do cliente)
- Test: `apps/app/tests/bankImportActions.test.ts`

**Interfaces:**
- Produces: `useOpenFinance(): { connections; links; pending: BankImport[]; recentAuto: BankImport[]; rules; repo } | null`; `useBankImportActions(): { launch(imp, form: EntryForm, remember: boolean): Promise<Undo>; discard(imp): Promise<Undo>; prefill(imp): EntryPrefill }`; `NewEntryPreset` ganha `prefill?: EntryPrefill; onSaved?: (created: CreatedEntry, form: EntryForm, remember: boolean) => Promise<void>`; a folha mostra selos "do banco"/"Editado" (componente `AutoBadge` em `components/ui`), a origem do texto do banco e o interruptor "Lembrar a categoria".
- `OpenFinanceClient { accounts(itemId); connect(input); pull(connectionId) }` via `supabase.functions.invoke('pluggy-sync')`.
- [ ] Steps: teste falha — `launch` cria o lançamento com os valores do formulário, marca `launched` com o id criado e grava a regra; se `upsertRule` lançar, o lançamento é removido e a importação segue `pending` (Review Focus); `discard` + Desfazer reabre → implementar → PASS → commit `feat(openfinance): lançar e descartar da fila com formulário pré-preenchido`.

### Task 8: App — tela "Para revisar" e blocos de entrada

**Files:**
- Create: `apps/app/src/features/finance/screens/BankReviewScreen.tsx`, `apps/app/src/features/finance/components/BankReviewBlock.tsx`, `apps/app/src/app/financas/revisar.tsx`
- Modify: `FinanceHomeScreen.tsx` (bloco antes de "A confirmar"), `features/finance/index.ts`, `features/today/screens/TodayScreen.tsx` (`TodayBankReviewBlock`)

**Interfaces:** consome `useOpenFinance`, `useBankImportActions`, `matchPlanned` (suggest), `NewEntrySheet` com `preset.prefill`.
- Seguir a ficha da tela `of-revisar` e `of-entrada` do protótipo: cartão escuro com contador e barra, "Lançar as N com sugestão" (tudo ou nada: desfaz as já criadas se uma falhar), seção "Parece um previsto" (Confirmar via `settle` com o valor do banco + `resolve('auto_paid')`), grupos Hoje/Ontem/data, "Pagos automaticamente · 7 dias" com Desfazer, estado vazio com mascote.
- [ ] Steps: teste de render estático (`renderToStaticMarkup`) do bloco: some com fila vazia; mostra "N do <banco> para revisar" → implementar → conferir no web (`pnpm web`, Chrome) nos dois temas e em 360 dp → commit `feat(openfinance): tela Para revisar e blocos em Finanças e no Hoje`.

### Task 9: App — Ajustes → Open Finance

**Files:**
- Create: `apps/app/src/features/finance/screens/OpenFinanceSettingsScreen.tsx`, `apps/app/src/features/finance/components/OpenFinanceSettingsRow.tsx`, `apps/app/src/shared/lib/openFinancePrefsStore.ts`, `apps/app/src/app/ajustes/open-finance.tsx`
- Modify: `apps/app/src/features/settings/screens/SettingsScreen.tsx` (novo slot `openFinance?: ReactNode` na seção Dados), `apps/app/src/app/ajustes.tsx`, `_layout.tsx` (store de preferências)

**Interfaces:** `OpenFinancePrefs = { notify: boolean; autoPay: boolean; learn: boolean }` (padrão tudo `true`), `createOpenFinancePrefsStore(storage)` no molde de `moneyVisibilityStore.ts`.
- Estados da ficha `of-config`: primeira conexão (3 passos, campo itemId com Colar via `expo-clipboard`, "Buscar contas" → `client.accounts`, ligar cada conta a uma conta do Glife ou "Criar nova", data inicial Hoje/1º do mês/Outra → `client.connect`), conectado (estado, 1 de 5, bancos, escolhas, importar a partir de, desconectar com confirmação), autorização vencendo (≤ 15 dias de `consent_expires_at`).
- [ ] Steps: teste da store (padrões e persistência) → implementar → conferir no web → commit `feat(openfinance): Ajustes do Open Finance`.

### Task 10: Pago automaticamente e aviso imediato

**Files:**
- Create: `apps/app/src/features/finance/hooks/useBankAutoSettle.ts`
- Modify: `apps/app/src/shared/lib/notices/{types.ts,scheduler.native.ts,scheduler.ts}` (`showNow(notice: {key, title, body, url}): Promise<void>`), `SAFE_NOTICE_ROUTES` (+ `^/financas/revisar$`), `apps/app/tests/noticeRoutes.test.ts` (aceita `/financas/revisar`, segue recusando `/financas`), `apps/app/tests/noticeScheduler.test.ts`
- Test: `apps/app/tests/bankAutoSettle.test.ts`

**Interfaces:** `runAutoSettle(deps: {pending, links, data, occurrences, settle, payInvoice, resolve, notify}): Promise<{paid: number; queued: number}>` (função pura-ish exportada para teste; o hook só a dispara quando `pending` muda, `prefs.autoPay` ligado e `data` carregado; trava por id em memória para não rodar duas vezes).
- [ ] Steps: testes — paga um previsto exato e marca `auto_paid` com o id; dois candidatos → não paga; fatura → chama `payInvoice` com `month`; `showNow` chamado uma vez por lote ("Marcado como pago: …" / "N movimentações do <banco> para revisar") e nunca com a preferência desligada → implementar → PASS → commit `feat(openfinance): pago automaticamente e aviso imediato`.

### Task 11: Conferência em segundo plano

**Files:**
- Create: `apps/app/src/features/finance/data/bankBackgroundCheck.ts`
- Modify: `apps/app/package.json` (`npx expo install expo-background-task expo-task-manager`), `apps/app/app.json` (plugin, se exigido), `_layout.tsx` (registro no nível do módulo)

**Interfaces:** `checkPendingBankImports({supabase, lastSeenIso, notify}): Promise<{count: number; latestIso: string|null}>` (consulta `bank_imports` `status='pending'` e `created_at > lastSeenIso`, só contagem e o nome do banco; guarda `latestIso` no AsyncStorage); tarefa `glife-bank-check` com intervalo mínimo de 30 min.
- [ ] Steps: teste com cliente falso (conta só as novas; sem novas não avisa; sem sessão não faz nada) → implementar → PASS → commit `feat(openfinance): conferência em segundo plano`. Registrar em `STATUS.md` que exige APK novo (`prebuild --clean`).

### Task 12: Fechamento

- [ ] `pnpm lint && pnpm typecheck && pnpm test` verdes.
- [ ] Revisão de segurança (skill do projeto `revisao-seguranca`).
- [ ] `STATUS.md` (formato do AGENTS.md) com o que falta publicar: `pnpm sb db push --remote`, `pnpm sb functions deploy pluggy-sync --import-map supabase/functions/deno.json` e `pluggy-webhook`, `pnpm sb secrets set …`, sync-config (`pnpm ps validate` → `deploy` → `--yes` com ok), webhook no painel da Pluggy (URL da função + header `x-glife-webhook-token` + Signing), APK novo.
- [ ] `git commit -m "docs(fluxo): status do Open Finance"`
