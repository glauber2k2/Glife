# Telas guiadas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o estado vazio de Investimentos, o "Novo ativo" e a "Nova conta ou cartão" pelos assistentes em etapas do protótipo `docs/prototipos/telas-guiadas/`.

**Architecture:** Um conjunto de peças de assistente em `features/finance/components/wizard.tsx`; regras puras de cada assistente em módulos `.ts` testados com vitest; telas que guardam a etapa no estado local e chamam as ações de gravação que já existem (`repos.investments.createAsset`, `useFinanceActions().createAccount/createCard`).

**Tech Stack:** Expo SDK 58, Expo Router, React Native, Reanimated 4.7, react-native-svg 15, vitest, `@glife/domain/finance`.

**Spec:** `docs/superpowers/specs/2026-11-29-telas-guiadas-design.md`

## Global Constraints
- Seguir AGENTS.md → "Interface e movimento" ao pé da letra: só tokens de `shared/ui/theme/tokens.ts` (criar token se faltar), sem hex/número solto, sem gradiente, `makeStyles`, `<Text variant tone>`, `<Icon>`, Lucide 1,5, pt-BR, sem emoji.
- Web: entradas animadas usam `riseIn` de `@/shared/ui` (Keyframe não aparece na web). Respeitar `useReduceMotion()`.
- Selecionar opção não muda tamanho (reserve o espaço do check/radio).
- Campos com `Input`/`MoneyField`; dinheiro em centavos; no máximo 2 campos por linha; teclado do aparelho.
- Gravações continuam tudo ou nada (como `AssetFormScreen.save` e `NewAccountScreen.finishCard` fazem hoje: copie o tratamento de erro e a mensagem com motivo).
- Rotas finas: `src/app/**` só reexporta de `@/features/finance`.
- Não commitar (o coordenador commita). Antes de terminar cada tarefa: `pnpm lint && pnpm typecheck && pnpm test` na raiz `glife/` sem erros.
- Referência visual e de texto: `docs/prototipos/telas-guiadas/s-investimentos.js` e `s-contas.js` (abrir `index.html` via servidor estático).

## Review Focus
1. Voltar do Android (botão do sistema) no meio do assistente deve voltar uma etapa, não sair da tela.
2. Tela de 360 dp com nomes longos (ex.: "Kinea Renda Imobiliária", "Banco do Brasil"): nada corta nem empurra o botão.
3. Sem nenhuma conta corrente/poupança/carteira cadastrada: cartão não pode avançar sem conta que paga (mensagem clara); ativo "Estou comprando agora" sem contas vira "Já tenho" com aviso.
4. Ativo vindo do mercado (`?symbol=&type=&name=`) começa na etapa 3 com o ativo escolhido; voltar leva à etapa 2 com ele selecionado.
5. Tocar duas vezes em salvar não cria dois registros (botão em `loading` e sem segundo envio).

---

### Task 1: Peças do assistente + regras do ativo + assistente de ativo

**Files:**
- Create: `apps/app/src/features/finance/components/wizard.tsx`
- Create: `apps/app/src/features/finance/components/assetWizard.ts`
- Create: `apps/app/tests/assetWizard.test.ts`
- Create: `apps/app/src/features/finance/screens/AssetWizardScreen.tsx`
- Modify: `apps/app/src/features/finance/index.ts` (exportar `AssetWizardScreen`)
- Modify: `apps/app/src/app/financas/investimento/novo.tsx` (reexporta `AssetWizardScreen`)
- Modify: `apps/app/src/features/finance/screens/AssetFormScreen.tsx` (só edição; sem `id` não é mais usado pela rota — manter o código de criação apenas se `editar` depender dele; caso contrário, remover o ramo "novo" e o `preset`)
- Modify (se faltar token): `apps/app/src/shared/ui/theme/tokens.ts`

**Interfaces (Produces):**
```ts
// wizard.tsx
export function WizardShell(p: {
  title: string;               // "Novo ativo", "Nova conta"…
  total: number;               // etapas numeradas; 0 esconde barra e "Etapa n de N" (tela Pronto)
  current: number;             // 1-based
  stepKey: string;             // muda a cada etapa: o conteúdo entra deslizando
  direction: 1 | -1;           // 1 = avançar (entra da direita), -1 = voltar (entra da esquerda)
  onBack: () => void;          // cabeçalho e botão voltar do Android chamam isto (BackHandler enquanto focado)
  closeIcon?: boolean;         // X em vez de chevron (1ª etapa e Pronto)
  footer: ReactNode;           // vai em <Screen footer>
  children: ReactNode;
}): JSX.Element;
export function StepBar(p: { total: number; current: number }): JSX.Element; // segmentos; o atual se preenche animado
export function WizardTitle(p: { title: string; sub?: string }): JSX.Element;
export function OptionCard(p: { icon: LucideIcon; hue?: number; module?: ModuleKey; title: string; sub?: string; right?: ReactNode; selected: boolean; onPress: () => void }): JSX.Element; // linha com ModuleIcon + Radio, role radio
export function OptionTile(p: { icon: LucideIcon; hue?: number; module?: ModuleKey; title: string; sub?: string; badge?: ReactNode; selected?: boolean; onPress: () => void }): JSX.Element; // cartão para grade de 2 colunas; check no canto quando selected
export function QuoteBadge(p: { auto: boolean }): JSX.Element; // Tag "Automático" (tonal) | "Manual" (neutral)
export function WizardTip(p: { icon: LucideIcon; text: string }): JSX.Element;
export function ReviewList(p: { rows: readonly { label: string; value: string; onEdit?: () => void }[] }): JSX.Element; // Card; lápis = IconButton "Corrigir <label>"
export function SuccessBurst(p: { title: string; sub?: string }): JSX.Element; // ondas + visto (react-native-svg + Reanimated); estático com reduzir movimento
export function useWizard<S extends string>(first: S): { step: S; direction: 1 | -1; go: (next: S) => void; back: (prev: S) => void };
```
```ts
// assetWizard.ts (puro, sem React)
export type AssetStep = 'kind' | 'asset' | 'amount' | 'review' | 'done';
export type AssetMode = 'buying' | 'holding';
export interface AssetDraft { kind: AssetKind | null; symbol: string; pickedName: string | null; priceCents: number | null; name: string; institution: string; mode: AssetMode; qtyText: string; unitPriceCents: number | null; investedCents: number | null; currentCents: number | null; accountId: string | null }
export const ASSET_STEPS: readonly AssetStep[]; // ['kind','asset','amount','review']
export function isAuto(kind: AssetKind | null): boolean;            // quoteSourceOf(kind) !== null
export function totalCents(d: AssetDraft): number;                  // auto: round(qty × unit); manual: invested ?? 0
export function stepReady(step: AssetStep, d: AssetDraft): boolean; // asset: auto → símbolo válido (SYMBOL_PATTERNS) ; manual → name.trim() ≥ 2 ; amount: totalCents > 0 e, se buying, accountId !== null
export function missingMessage(step: AssetStep, d: AssetDraft): string; // 'Escolha um ativo da lista para continuar' | 'Dê um nome com pelo menos 2 letras' | 'Informe a quantidade e o preço' | 'Informe o valor' | 'Escolha a conta de onde sai o dinheiro'
export function balanceAfter(balanceCents: number, d: AssetDraft): { after: number; negative: boolean };
export function firstMovement(d: AssetDraft, today: string): { investedCents: number; quantity?: number; currentCents?: number; date: string; accountId: string | null } | undefined; // mesmo formato que AssetFormScreen passa a createAsset; holding → accountId null
```

- [ ] **Step 1: Write the failing tests** em `apps/app/tests/assetWizard.test.ts`:
  - `totalCents` auto: qty "120", unit 3588 → 430560; cripto qty "0,0123", unit 48991300 → 602593; manual invested 250000 → 250000.
  - `stepReady('asset')`: stocks com symbol 'ITSA4' → true; symbol '' → false; treasury name 'T' → false, 'Tesouro Selic 2029' → true.
  - `stepReady('amount')`: buying sem accountId → false; holding sem accountId e total > 0 → true; total 0 → false.
  - `missingMessage('amount', buying sem conta e total > 0)` === 'Escolha a conta de onde sai o dinheiro'.
  - `balanceAfter(123000, total 430560)` → `{ after: -307560, negative: true }`.
  - `firstMovement` holding → `accountId: null`; auto → `quantity` = 120 e `investedCents` = 430560.
- [ ] **Step 2:** `pnpm --filter app exec vitest run tests/assetWizard.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `assetWizard.ts` (usar `parseQuantity` de `investmentFormat`, `quoteSourceOf`, `SYMBOL_PATTERNS`).
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** Implementar `wizard.tsx` e `AssetWizardScreen.tsx` seguindo o protótipo `cadastro-ativo`:
  - Etapa Tipo: `OptionCard` para os 8 `ASSET_KINDS` na ordem `KIND_ORDER`/ícones de `AssetFormScreen` (mover essas constantes para `assetWizard.ts` ou um módulo comum e reutilizar), `QuoteBadge`, `WizardTip` explicando Automático × Manual.
  - Etapa Ativo: auto → `SymbolSearchField` (mesmas props do formulário atual) + cartão do escolhido (visto, preço do dia, "Trocar"); manual → `Input` Nome, chips de sugestão por tipo (ex.: Tesouro Selic 2029…), `Input` Instituição (opcional).
  - Etapa Quanto: `SegmentedControl` "Estou comprando agora" | "Já tenho"; auto → Cotas/Quantidade + `MoneyField` preço (pré-preenchido com o preço do dia) + link "Usar o preço de hoje" + total grande com `useCountUp`; manual → `MoneyField` valor; buying → chips das contas (não cartão, não arquivadas) + texto de `balanceAfter` (tom warning se negativo); sem contas → força holding com aviso.
  - Etapa Revisar: `ReviewList` com lápis indo à etapa; `Input` Observação e `LinkedNotesField` (opcionais); botão "Adicionar à carteira" (`haptic`, `loading`).
  - Pronto: `SuccessBurst`, linha do ativo com valor, `AIInsight` "Definir metas" (abre Investimentos), botões "Adicionar outro" (reinicia) e "Ver meu painel" (`goBackOr('/financas/investimentos')`).
  - `?symbol=&type=&name=` (de `MarketRankingCard`) → começa em `amount` com o ativo escolhido.
  - Gravar como `AssetFormScreen.save` (createAsset + linked.apply com desfazer).
- [ ] **Step 6:** Rotas/índice; `pnpm lint && pnpm typecheck && pnpm test` → tudo verde.

### Task 2: Regras da conta + assistente de nova conta/cartão

**Files:**
- Create: `apps/app/src/features/finance/components/accountWizard.ts`
- Create: `apps/app/tests/accountWizard.test.ts`
- Create: `apps/app/src/features/finance/screens/AccountWizardScreen.tsx`
- Modify: `apps/app/src/features/finance/screens/NewAccountScreen.tsx` (sem `id` → `<AccountWizardScreen />`; com `id` → formulário atual)
- Modify: `apps/app/src/features/finance/index.ts` (se precisar)

**Interfaces:** Consumes tudo de `wizard.tsx` (Task 1). Produces:
```ts
export type AccountKind = 'checking' | 'savings' | 'cash' | 'credit_card';
export type AccountStep = 'kind' | 'name' | 'balance' | 'invoice' | 'inUse' | 'review' | 'done';
export function stepsFor(kind: AccountKind): readonly AccountStep[]; // cartão: kind,name,invoice,inUse,review ; outros: kind,name,balance,review
export function nameReady(name: string): boolean;                    // trim ≥ 2
export function wrapDay(day: number, delta: 1 | -1): number;          // 1..31 circular
export function invoiceTimeline(today: string, closing: number, due: number): { closingDate: string; dueDate: string; lastPurchase: string; monthName: string }; // via currentInvoiceMonth + invoiceDates; lastPurchase = véspera do fechamento
export const BANK_SHORTCUTS: readonly string[]; // ['Nubank','Itaú','Inter','Mercado Pago','Bradesco','Caixa','Banco do Brasil','Santander']
export const CASH_SHORTCUTS: readonly string[];  // ['Carteira','Cofrinho','Dinheiro em casa']
export function pendingInstallments(parcels: readonly { index: number; count: number }[]): number; // soma de count − index + 1
```
- [ ] **Step 1: Failing tests** (`apps/app/tests/accountWizard.test.ts`): `stepsFor('credit_card')` tem 5 etapas e inclui 'inUse'; `stepsFor('cash')` tem 4 e inclui 'balance'; `wrapDay(31, 1)` = 1, `wrapDay(1, -1)` = 31; `invoiceTimeline('2026-11-26', 3, 10)` → closingDate '2026-12-03', dueDate '2026-12-10', lastPurchase '2026-12-02' (confirmar contra `invoiceDates` do domain; se o domain discordar, o domain vence e o teste segue o domain); `pendingInstallments([{index:4,count:10},{index:2,count:3}])` = 9; `nameReady(' a ')` false.
- [ ] **Step 2:** rodar → FAIL. **Step 3:** implementar. **Step 4:** rodar → PASS.
- [ ] **Step 5:** `AccountWizardScreen` seguindo o protótipo `conta-nova`:
  - Prévia no topo das etapas Nome/Saldo/Fatura/Revisar/Pronto: cartão sólido `t.colors.inverse` com `t.colors.inverseInk`, ícone do tipo, nome (placeholder esmaecido), linha de baixo "Saldo de hoje R$ …" ou "Fecha dia X · vence dia Y"; nome/valor atualizam a cada tecla.
  - Tipo: grade 2×2 de `OptionTile`; dica "comece pela conta onde o salário cai".
  - Nome: `Input` + atalhos (`BANK_SHORTCUTS`/`CASH_SHORTCUTS`) que preenchem o nome.
  - Saldo: `MoneyField` com `allowNegative` só para conta corrente, atalhos R$ 0/100/500/1.000, aviso de que não mexe no orçamento.
  - Fatura: dois `Stepper`/− + com `wrapDay`, cartão de linha do tempo (Hoje → Fecha → Vence, "Melhor dia de compra: X", texto "Compras até dd/mm entram nesta fatura"), `MoneyField` limite opcional, chips da conta que paga (obrigatória; sem contas → aviso e Continuar bloqueado com a mensagem "Cadastre antes a conta que paga a fatura").
  - Em uso: dois `OptionCard`; trazer → `MoneyField` fatura aberta + lista de parcelamentos (adicionar numa `Sheet` com descrição, valor da parcela, parcela atual e total, validando 1 ≤ atual ≤ total e total ≥ 2; remover com toast Desfazer) + resumo `pendingInstallments`; zero → texto da primeira fatura.
  - Revisar → `ReviewList`; botão "Criar conta"/"Criar cartão". Gravar com `createAccount`/`createCard` exatamente como `NewAccountScreen` (mesmos argumentos e mensagens de erro).
  - Pronto: `SuccessBurst`, prévia grande, botões "Adicionar outra" e "Ver Finanças" (`goBackOr('/financas')`).
- [ ] **Step 6:** `pnpm lint && pnpm typecheck && pnpm test` → verde.

### Task 3: Começo de Investimentos (carteira vazia)

**Files:**
- Create: `apps/app/src/features/finance/components/investmentsEmpty.tsx`
- Modify: `apps/app/src/features/finance/screens/InvestmentsScreen.tsx` (ramo `snap.assets.length === 0` usa o componente; botão fixo no `footer` do `Screen` só nesse estado)

**Interfaces:** Consumes `QuoteBadge`, `OptionTile`, `WizardTip` (Task 1). Produces `export function InvestmentsEmpty(p: { onAdd: (kind?: AssetKind) => void; onOpenMarket: (m: MarketItem) => void }): JSX.Element`. O assistente aceita `?kind=<AssetKind>` para começar na etapa Ativo (adicionar esse parâmetro no `AssetWizardScreen`).
- [ ] **Step 1:** Implementar seguindo o protótipo `investimentos-inicio`: topo (Card tonal) com `Mascot` dentro de um anel SVG de 4 arcos (cores de gráfico do tema) que se desenha em sequência e 3 `ModuleIcon` flutuando (estáticos com reduzir movimento); `Tag` "Leva 1 minuto"; título e texto; "Como funciona" (3 passos numerados com linha entre eles); "Por onde começar?" grade de `OptionTile` com Tesouro, Renda fixa, Ações, FIIs, Cripto, Fundos e previdência + `QuoteBadge` (toque → `onAdd(kind)`) e link "Outro tipo"; "Assim vai ficar seu painel" com prévia esmaecida (blocos estáticos, sem gradiente); "Em alta no mercado" com `MarketRankingCard`; aviso "não é recomendação".
- [ ] **Step 2:** `pnpm lint && pnpm typecheck && pnpm test` → verde.

### Task 4 (coordenador): verificação e entrega
- [ ] Rodar o web no Chrome e percorrer: ativo automático, ativo manual, vindo do mercado, carteira vazia, conta corrente negativa, cartão em uso com parcelamento e do zero; claro e escuro; 360 dp.
- [ ] Revisão final do branch (requesting-code-review), corrigir, commits `feat(financas): …`, STATUS.md e PENDENCIAS.md (APK/aparelho).
