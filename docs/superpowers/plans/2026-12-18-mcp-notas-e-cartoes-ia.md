# MCP de notas e pastas + cartões da Glife IA que abrem o item — Plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o conector MCP passa a criar, listar, editar e mandar para a lixeira notas e pastas; o cartão de ação da Glife IA abre o item ao ser tocado.

**Architecture:** definições Zod das ferramentas em `packages/domain/src/notes/mcp-tools.ts` (como `agenda/mcp-tools.ts`); executores em
`supabase/functions/mcp/notesTools.ts` sobre um `RowStore<NotesRows>` (memória nos testes, PostgREST com o token do usuário na função).
O handler junta as duas listas. No app, função pura `actionTarget(entry)` decide o destino; `AiCard` usa `useOpenTarget`/`router.push`.

**Tech Stack:** Deno Edge Function, Zod 4, vitest, Expo Router, `@/features/links`.

**Spec:** `docs/superpowers/specs/2026-12-18-mcp-notas-e-cartoes-ia-design.md`

## Global Constraints
- UUIDs reais, `z.strictObject`, linha devolvida sem `user_id`; excluir = lixeira (sem apagar de vez).
- Nunca service_role; logs sem título/texto. Textos em pt-BR.
- `pnpm lint && pnpm typecheck && pnpm test` antes de cada commit; commits `tipo(área): descrição`, direto na `main`.

## Review Focus
- Pasta destino inexistente ou na lixeira ao criar/mover nota → `not_found`, nada gravado.
- Mover pasta para dentro dela mesma ou de uma subpasta → `validation` "A pasta não pode ir para dentro dela mesma."
- Excluir pasta com subpastas e notas → elas sobem para a pasta de cima; a pasta some de `note_folders_list`.
- Busca com acento/maiúscula ("cafe" acha "Café") e sem corpo no resultado.
- Cartão desfeito ou de lixeira de evento/lembrete → não navega.

---

### Task 1: Ferramentas MCP de notas e pastas

**Files:**
- Create: `packages/domain/src/notes/mcp-tools.ts`; Modify: `packages/domain/src/notes/index.ts` (exporta `NOTES_MCP_TOOLS`, `NOTES_TABLES`, `type NotesRows`)
- Create: `supabase/functions/mcp/notesTools.ts`
- Test: `supabase/tests/mcpNotesTools.test.ts`

**Interfaces:**
- Produces: `NOTES_TABLES = ['notes', 'note_folders'] as const`; `type NotesRows = { notes: Note; note_folders: NoteFolder }`;
  `NOTES_MCP_TOOLS: readonly McpToolDefinition[]` (tipo importado de `../agenda/mcp-tools.ts`);
  `createNotesMcpTools(store: RowStore<NotesRows>, userId: string, clock?: () => Date): Record<string, McpExecutor>`.
- Ferramentas: `notes_search {query?, folder?: uuid|null, pinned?, limit 1–50 = 20}` → `{ notes: {id,title,folder_id,pinned,updated_at,excerpt}[] }`
  (ordem `updated_at` desc; `excerpt` = 160 primeiros caracteres do corpo; busca sem acento/maiúscula no título e corpo);
  `notes_get {note}`; `notes_create {title, body_md?, folder?: uuid|null, pinned?}`; `notes_update {note, title?, body_md?, folder?, pinned?}` (refine "Diga o que muda.");
  `notes_trash {note}` (destructive) → `{ok:true}`; `notes_restore {note}` → nota;
  `note_folders_list {}` → `{ folders: {id,name,parent_id,notes}[] }`; `note_folder_create {name, parent?: uuid|null}`;
  `note_folder_update {folder, name?, parent?: uuid|null}` (refine); `note_folder_trash {folder}` (destructive) → `{ok:true}`.

- [ ] **Step 1: testes** em `mcpNotesTools.test.ts` (memória `createMemoryRowStore<NotesRows>(NOTES_TABLES, USER)`):
  um executor por ferramenta; criar/ler/alterar nota sem `user_id`; busca "cafe" acha "Café com Ana" e não traz `body_md`;
  criar nota em pasta inexistente → `not_found`; trash some da busca e `notes_get` → `not_found`; restore volta;
  pasta: criar, renomear, mover para dentro de subpasta → `validation`; `note_folder_trash` com subpasta e nota → ambas com `parent_id`/`folder_id` = pai, pasta fora da lista; `note_folders_list` conta notas vivas.
- [ ] **Step 2:** `pnpm --filter supabase test mcpNotesTools` (ou `pnpm test`) → FAIL.
- [ ] **Step 3:** implementar definições e executores com `newNote`, `applyNotePatch`, `newNoteFolder`, `folderNameSchema`, `softDelete`, `restore`, `aliveRow`, `wouldCreateFolderCycle`, `FOLDER_CYCLE_MESSAGE`.
  Excluir pasta grava na ordem filhos → notas → pasta (sem transação no PostgREST: repetir termina o serviço sem duplicar).
- [ ] **Step 4:** testes passam.
- [ ] **Step 5:** commit `feat(mcp): ferramentas de notas e pastas`.

### Task 2: Ligar no handler e no PostgREST

**Files:** Modify `supabase/functions/mcp/handler.ts`, `rowStore.ts`, `index.ts`; Test `supabase/tests/mcpHandler.test.ts`

**Interfaces:**
- `McpDeps` ganha `notesFor(jwt: string, userId: string): RowStore<NotesRows>`.
- `createPostgrestRowStore<R extends RowMap>(db, userId, tables: readonly string[]): RowStore<R>`; `index.ts` cria um para agenda e outro para notas.
- `TOOL_LIST`/`TOOL_BY_NAME` = agenda + notas; executor escolhido pela lista de origem. `instructions` passa a citar notas e pastas.
  `toolError` diz "Dados inválidos." com o motivo do `RepositoryError.message` quando for o de ciclo.

- [ ] **Step 1:** testes no handler: `tools/list` inclui `notes_create` e `note_folder_trash` com `destructiveHint`; `tools/call notes_create` cria via `notesFor`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm test` + `deno check --config supabase/functions/deno.json supabase/functions/mcp/index.ts`.
- [ ] **Step 5:** commit `feat(mcp): notas e pastas no conector`.

### Task 3: Cartão de ação abre o item

**Files:** Create `apps/app/src/features/ai/components/actionTarget.ts`; Modify `AiCards.tsx`; Test `apps/app/tests/aiActionTarget.test.ts`

**Interfaces:**
- `actionTarget(entry: AiActionEntry | null): { kind: 'item'; type: 'note' | 'event' | 'reminder'; id: string } | { kind: 'route'; href: '/lixeira' | '/ia/ajustes' } | null`
  — desfeito/sem entry → null; `touches[0]` create/update de note/event/reminder → item; trash de note → `/lixeira`; memory → `/ia/ajustes`; resto → null.

- [ ] **Step 1:** testes dos casos acima. **Step 2:** FAIL. **Step 3:** implementar; no `ActionCard`, a área do ícone+texto vira `Pressable`
  (`usePress`, `accessibilityRole="button"`, rótulo "Abrir …") só quando há destino; item → `useOpenTarget()(type, id)`, rota → `router.push`.
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm test`. **Step 5:** commit `feat(ia): tocar no cartão da ação abre o item`.

### Task 4: Fechamento
- [ ] Atualizar `STATUS.md`; anotar em `PENDENCIAS.md` o deploy `pnpm sb functions deploy mcp --import-map supabase/functions/deno.json` e conferir o cartão no aparelho. Commit `docs(status): …`.
