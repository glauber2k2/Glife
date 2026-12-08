# Bíblia: peso da letra e espaço entre letras — plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (execução nativa, escolhida pelo usuário: "faça o recomendado").

**Goal:** folha Aa ganha "Peso da letra" (Fina→Forte) e "Espaço entre as letras" (−2% a 10%).
**Architecture:** novo campo `fontWeight` em `ReadingAdjust` (guardado/validado em `readingPrefs.ts`), traduzido em
`fontFamily` por `verseTypography`; folha reaproveita `SegmentedControl` (com fonte por opção) e o passo a passo do tamanho.
**Tech Stack:** Expo/RN, Reanimated, vitest. **Spec:** `docs/superpowers/specs/2026-12-08-biblia-peso-espaco-letras-design.md`

## Global Constraints
- Pesos 200·300·400·500·600 = Fina·Leve·Normal·Média·Forte; padrão 400. Letras −2..10 %, passo 1, padrão 0.
- Só tokens (nada de número/hex solto); textos pt-BR; 360 dp sem quebrar; dois temas.

## Review Focus
- Preferência antiga sem `fontWeight` → 400 (teste em Task 1).
- `fontWeight` inválido (350, "bold", 900) → 400 (teste em Task 1).
- Peso no número do versículo e nos links de referência: número continua DM Mono; link segue o peso escolhido? → link mantém a fonte própria (`ref`), só o texto muda.
- 5 opções em 360 dp cabem sem cortar rótulo (verificação no navegador, Task 3).
- "Restaurar padrão" volta peso e letras (já coberto por `READING_DEFAULTS`, teste em Task 1).

### Task 1: preferência `fontWeight`
**Files:** `shared/ui/theme/tokens.ts` (fonts.sans.light, `reading.fontWeights`), `bible/data/readingPrefs.ts`, `tests/bibleReadingPrefs.test.ts`
**Produces:** `ReadingAdjust.fontWeight: number`; `reading.fontWeights: readonly { label; value; font }[]`.
- [ ] Teste: `READING_DEFAULTS` inclui `fontWeight: 400`; `parseReadingPrefs('{"fontWeight":200}').fontWeight === 200`; 350/"bold"/900/ausente → 400.
- [ ] Rodar → falha. Implementar (valor aceito só se estiver em `reading.fontWeights`). Rodar → passa.

### Task 2: tipografia do versículo
**Files:** `bible/components/readerChrome.ts`, `VerseRow.tsx`, `BibleData.tsx`, `_layout.tsx` (carrega `Outfit_300Light`), `tests/bibleReader.test.ts`
**Produces:** `verseTypography(reading & { fontWeight }, base)` devolve `fontFamily` (também em `nested`).
- [ ] Teste: peso 200 → `'Outfit_200ExtraLight'`; 400 → `'Outfit_400Regular'`; `nested.fontFamily` igual. Falha → implementa → passa.

### Task 3: folha Aa
**Files:** `shared/ui/SegmentedControl.tsx` (opção `font?: string` aplicada ao rótulo), `bible/components/ReadingSheet.tsx`
- [ ] Linha "Peso da letra" (segmentado, rótulo no próprio peso) após o tamanho; linha "Espaço entre as letras" com passo a passo − N% +.
- [ ] `pnpm lint && pnpm typecheck && pnpm test`; conferir no navegador (360 dp, claro/escuro); commit `feat(biblia): peso da letra e espaço entre letras na folha Aa`.
