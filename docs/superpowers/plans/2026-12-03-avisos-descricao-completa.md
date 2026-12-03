# Avisos com a descrição completa e limpa — plano

> Execução nativa nesta sessão (o usuário pediu para implementar direto). Passos com `- [ ]`.

**Goal:** aviso de lembrete/refeição mostra a descrição inteira, em texto limpo, expansível no Android.
**Architecture:** função pura `noticeText` no domínio; `agendaNotices` e `dietNotices` passam a usá-la no `body`.
**Tech Stack:** TypeScript, vitest. **Spec:** `docs/superpowers/specs/2026-12-03-avisos-descricao-completa-design.md`

## Global Constraints
- Limite: 1.000 caracteres, cortado com "…". Domínio sem React/Expo; imports relativos com `.ts`.

## Review Focus
- Texto dentro de bloco de código (` ``` `) não perde `*`/`_` nem vira lista.
- `snake_case` e `2 * 3` não perdem caracteres (ênfase só em pares).
- Descrição vazia ou só com espaços → corpo vazio (o agendador já omite `body` vazio).
- Quebra `\r\n` (web no Windows) não deixa linhas em branco duplas.
- Corte não termina com espaço antes do "…".

### Task 1: `noticeText` + uso nos avisos
**Files:** Create `packages/domain/src/notifications/text.ts`; Modify `notifications/index.ts`, `agenda/schedule.ts:166`,
`diet/schedule.ts:65`; Test `notifications/__tests__/text.test.ts`, `agenda/__tests__/notifications.test.ts`, `diet/__tests__/diet.test.ts`.
**Produces:** `NOTICE_TEXT_MAX = 1000`; `noticeText(markdown: string, max = NOTICE_TEXT_MAX): string`.

- [ ] Testes de `noticeText` (cada regra do spec + Review Focus) e dos corpos com várias linhas; rodar e ver falhar.
- [ ] Implementar `noticeText` (wikilinks via `parseWikilinks`, depois linha a linha com estado de bloco de código).
- [ ] Trocar os `split('\n')[0]` de `agendaNotices`/`dietNotices` por `noticeText`.
- [ ] `pnpm lint && pnpm typecheck && pnpm test` verdes; commit `fix(notificacoes): …`; STATUS.md.
