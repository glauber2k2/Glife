# Código do ativo como título — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`).

**Goal:** mostrar o código do ativo (PETR4, MXRF11, BTC) como título em todas as telas de investimentos; sem código, o nome.

**Architecture:** duas funções puras em `investmentFormat.ts` (`assetCode`, `assetTitle`) usadas por todas as telas
que hoje exibem `asset.name`. Nada muda no banco nem no formulário.

**Tech Stack:** Expo/React Native, TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-14-codigo-do-ativo-design.md`

## Global Constraints

- Textos em pt-BR; só tokens do tema; regras do `AGENTS.md`.
- Antes de cada commit: `pnpm lint && pnpm typecheck && pnpm test` (na raiz `glife/`). Commits direto na `main`.

## Review Focus

- Cripto fora da lista de siglas (ex.: `pepe`): título = nome, nunca o id cru da fonte.
- `quote_symbol` em minúsculas ou com espaço: código sai em maiúsculas, aparado.
- Ativo sem código: subtítulo da lista não repete o nome.
- Busca de vínculo: digitar o código (`petr4`) acha o ativo, além do nome.
- Texto longo (nome + quantidade) no subtítulo em 360 dp: quebra sem empurrar valor da direita.

---

### Task 1: funções de exibição

**Files:** Modify `apps/app/src/features/finance/components/investmentFormat.ts`; Test `apps/app/tests/investmentFormat.test.ts`

**Interfaces — Produces:**
- `assetCode(asset: { kind: AssetKind; quote_symbol: string | null }): string | null` — `stocks`/`reits`: `quote_symbol` aparado em maiúsculas (vazio → null); `crypto`: `coinTicker(quote_symbol) || null`; demais tipos: null.
- `assetTitle(asset: { kind; quote_symbol; name: string }): string` — `assetCode(asset) ?? asset.name`.

- [ ] Teste `código do ativo`: `{kind:'stocks', quote_symbol:' petr4 '}` → `'PETR4'`; reits `'MXRF11'` → `'MXRF11'`; crypto `'bitcoin'` → `'BTC'`; crypto `'pepe'` → null; `fixed_income` com symbol `'X'` → null; stocks com `null` → null.
- [ ] Teste `título do ativo`: stocks PETR4/"Petrobras PN" → `'PETR4'`; crypto `'pepe'`/"Pepe" → `'Pepe'`; treasury/"Tesouro Selic 2029" → `'Tesouro Selic 2029'`.
- [ ] Rodar `pnpm --filter app exec vitest run tests/investmentFormat.test.ts` → falha; implementar; passa.
- [ ] Commit `feat(investimentos): funções de código e título do ativo`.

### Task 2: lista, visão geral e ranking

**Files:** `screens/InvestmentsScreen.tsx`, `components/investmentCards.tsx`, `components/investmentOverview.tsx`

**Consumes:** `assetCode`, `assetTitle`.

- [ ] Linhas abertas (`HoldingRow`) e encerradas (`AssetRow`): `name={assetTitle(x.asset)}`.
- [ ] `subOf`: quando `assetCode` existe, prefixa `asset.name` às partes normais (`"Petrobras PN · 100 cotas"`); avisos "código não encontrado"/"sem cotação" também ganham o nome à frente. Encerrados: mesmo prefixo antes de instituição/data.
- [ ] Lembretes: `Provento ${ofName(assetTitle(asset))}` e `Vencimento ${ofName(assetTitle(m.asset))}`.
- [ ] Ranking `title: assetTitle(r.asset)`; overview `NavRow label={assetTitle(asset)}`.
- [ ] Gate + commit `feat(investimentos): código como título na lista`.

### Task 3: tela do ativo, folhas e vínculos

**Files:** `screens/InvestmentAssetScreen.tsx`, `components/MovementSheet.tsx`, `hooks/useFinanceTargetSource.ts`

- [ ] `const title = assetTitle(asset)`: `BackHeader title`, hero `Seu saldo em ${title}`, sheet de painéis `subtitle`, `assetName` do painel de leitura, menu `title`, `assetHeadline({ name: title, … })`.
- [ ] Eyebrow: com código, insere `asset.name` logo após o tipo (`"Ações · Petrobras PN · B3"`).
- [ ] `MovementSheet` subtitle `assetTitle(p.asset)`.
- [ ] Alvo de vínculo: `title` e resultado da busca usam `assetTitle(a)`; busca casa por `` `${a.name} ${assetCode(a) ?? ''}` ``.
- [ ] Gate + commit `feat(investimentos): código do ativo no detalhe, folhas e vínculos`.

### Task 4: verificação no app

- [ ] `pnpm web`, abrir Investimentos e um ativo em 360 dp, temas claro e escuro; conferir lista, detalhe e menu.
