# Editor de notas sem símbolos (CodeMirror) — plano de implementação

> **Para agentes:** SUB-SKILL: superpowers:executing-plans (escolhido: execução nativa nesta sessão; o usuário disse "pode seguir").
> Passos com checkbox (`- [ ]`).

**Objetivo:** trocar o corpo da nota por um editor CodeMirror 6 que esconde as marcações, com tamanhos de texto,
código, marca-texto colorido, links `[[tipo:ref]]` com título e autocomplete de todos os módulos.

**Arquitetura:** regras puras em `packages/domain/src/links/livePreview.ts` (análise de marcações, texto limpo) e
`wikilinks.ts` (formato e conversão); o editor é um componente DOM (`'use dom'`) em `features/notes/editor/` que
só desenha e avisa o app; a tela `NoteEditorScreen` continua dona do salvamento, das sugestões e da barra.

**Stack:** Expo SDK 58 DOM components (`@expo/dom-webview`, `matchContents`, `useDOMImperativeHandle`), CodeMirror 6,
vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-editor-notas-codemirror-design.md`

## Restrições globais

- Markdown salvo é exatamente o digitado: o editor nunca reescreve o texto ao abrir/salvar.
- Links novos em inglês: `[[note:<uuid>]]`, `[[bible:<abreviação> <cap>:<v>]]`, `[[<tipo>:<uuid>]]` (tipos de `ENTITY_TYPES`).
- Cores: `yellow green blue pink orange` (`HIGHLIGHT_COLORS` da Bíblia); `==x==` = amarelo; `=={cor}x==` = demais.
- Só tokens do tema (cores passadas ao DOM vêm de `t.colors`); textos em pt-BR; antes de cada commit
  `pnpm lint && pnpm typecheck && pnpm test`; commits `tipo(área): …` sem co-autoria, direto na `main`.

## Foco da revisão

1. Teclado cobrindo a linha do cursor no Android (webview dentro da rolagem nativa) → a tela rola para mostrar o cursor.
2. Nota trocada por sync enquanto o editor está aberto → o editor só aceita texto de fora quando não está focado.
3. Marcações aninhadas/abertas (`**a *b** c*`, `*` solto, `==` sem fechar) → mostram o texto cru, sem sumir letras.
4. Link para item apagado/sem título → chip "Item não encontrado", tocar abre a tela de não encontrado.
5. Conversão de links rodando de novo (outro aparelho) → idempotente, não duplica nem quebra.

---

### Tarefa 1: regras puras do preview (domain)

**Arquivos:** criar `packages/domain/src/links/livePreview.ts`, testes `packages/domain/src/links/livePreview.test.ts`;
exportar em `links/index.ts`.

**Interfaces (produz):**
- `type PreviewPiece = { from: number; to: number; kind: 'hide' | 'style' | 'link' | 'line' | 'bullet'; style?: PreviewStyle; level?: 1|2|3; color?: HighlightColor; link?: { type: string; ref: string; label?: string } }`
- `type PreviewStyle = 'bold'|'italic'|'underline'|'strike'|'highlight'|'code'|'h1'|'h2'|'h3'|'quote'|'codeblock'`
- `previewPieces(markdown: string): PreviewPiece[]` (documento inteiro, posições absolutas; cerca de código esconde a
  linha ```` ``` ```` e marca as linhas internas `codeblock`; nada é analisado dentro de código).
- `markdownToPlain(markdown: string, titleOf: (type: string, ref: string) => string | undefined): string`.

- [ ] Testes: `**a**` → hide[0,2] style bold[2,3] hide[3,5]; `*tal coisa` (aberto) → nenhum piece;
  `=={green}x==` → hide cobre `=={green}`, style highlight com `color: 'green'`; `# T` → line h1 + hide `# `;
  `[[note:<uuid>]]` → um piece link (atômico); bloco ```` ```js\na*b*\n``` ```` → sem itálico dentro;
  `markdownToPlain('**a** [[note:x]] =={pink}b==', () => 'Nota')` = `'a Nota b'`.
- [ ] Implementar, testes verdes, commit `feat(links): regras do preview sem marcações`.

### Tarefa 2: formato e conversão de links (domain)

**Arquivos:** modificar `packages/domain/src/links/wikilinks.ts` (+ testes existentes).

**Interfaces (produz):** `formatWikilink` passa a gerar `[[bible:Mt 14:9]]` (ref legível via `formatBibleRefShort`) e
`[[note:<uuid>]]`; `convertLegacyWikilinks(markdown: string, noteIdByTitle: (title: string) => string | null): string`
(`[[Título]]` → `[[note:id]]` quando achar; `[[Jo 3:16]]` → `[[bible:Jo 3:16]]`; links tipados e de código intocados; idempotente).

- [ ] Testes de conversão (inclui segunda passada igual à primeira e `[[Título|rótulo]]` preservando rótulo), implementar, commit.

### Tarefa 3: editor DOM

**Arquivos:** criar `apps/app/src/features/notes/editor/NoteBodyEditor.tsx` (`'use dom'`), `editor/extensions.ts`
(decorações a partir de `previewPieces`, apagar inteligente, comandos), `editor/commands.ts`; remover `spike/`.

**Interfaces (produz):**
- props: `{ initial: string; raw: boolean; titles: Record<string, string>; colors: EditorColors; fonts: EditorFonts; onChange(md: string): Promise<void>; onFocusChange(focused: boolean): Promise<void>; onLinkQuery(q: { query: string; from: number; to: number } | null): Promise<void>; onOpenLink(type: string, ref: string): Promise<void>; onCaret(top: number, bottom: number): Promise<void>; dom?: DOMProps }`
- ref (`useDOMImperativeHandle`): `run(command: EditorCommand)`, `insertLink(from: number, to: number, text: string)`,
  `replaceAll(markdown: string)`, `focus()`, `blur()`.
- `type EditorCommand = 'bold'|'italic'|'underline'|'strike'|'code'|'h1'|'h2'|'h3'|'list'|'quote'|`highlight:${HighlightColor}`|'unhighlight'`
  (`code`: seleção dentro de uma linha → `` ` ``; vazia ou várias linhas → bloco ```` ``` ````).

- [ ] Montar com `matchContents`, Outfit por `@font-face`, chips de link, cópia limpa (`clipboardOutputFilter` + `markdownToPlain`).
- [ ] Conferir na web: digitar `*x*`, apagar, `[[`, cores, código, títulos; commit `feat(notas): editor sem marcações`.

### Tarefa 4: integrar na tela de nota

**Arquivos:** modificar `screens/NoteEditorScreen.tsx`; remover uso de `NoteDocument`, `documentBlocks`, `editorSelection`
no editor (apagar arquivos que ficarem sem uso e seus testes).

- [ ] Corpo = `NoteBodyEditor`; `onChange` → `schedule({ body_md })`; título "Enter" foca o editor; "Markdown integral" = `raw`.
- [ ] Barra de formatação: Título, Subtítulo, Seção, Negrito, Itálico, Sublinhado, Tachado, Código, Marca-texto (abre
  fileira de 5 cores + remover, ícones `highlightSwatch`), Lista, Citação, `[[ ]]`, fechar teclado.
- [ ] `onCaret` → rolar a `KeyboardAwareScrollView` para manter o cursor acima da barra.
- [ ] "…": **Copiar texto** (`markdownToPlain`) e **Copiar com markdown** (corpo cru), com aviso "Copiado.".
- [ ] Sync de fora: `replaceAll` só quando o editor não está focado e o texto difere. Commit.

### Tarefa 5: sugestões de todos os módulos

**Arquivos:** `features/links/data/targets.ts` (`TargetSource.search?(query: string, limit: number): Promise<{ id: string; title: string; meta?: string }[]>`),
`useNotesTargetSource`, `useAgendaTargetSources`, `useFinanceTargetSource`, `useDietTargetSource`; novo hook
`features/links/hooks/useLinkSuggestions.ts` → `useLinkSuggestions(query: string | null, excludeNoteId: string): LinkSuggestion[]`
(`{ type, ref, title, kindLabel }`, Bíblia via `parseBibleRef` primeiro, depois até 3 por módulo); `useLinkTitles(body)`
→ `Record<'tipo:ref', string>`.

- [ ] Teste do agrupamento/ordem em `features/links/__tests__/linkSuggestions.test.ts`; cartão "Ligar a" mostra ícone do
  módulo + título + tipo; "Nova nota: …" continua. Commit.

### Tarefa 6: conversão única dos links antigos + notas que citam o item

- [ ] `features/notes/hooks/useLegacyLinkMigration.ts`: uma vez por aparelho (`AsyncStorage` `notes.links.v2`), percorre as
  notas e grava só as que mudaram (`convertLegacyWikilinks`). Chamado no `NotesProvider`.
- [ ] `LinkedNotesField`: abaixo das vinculadas, "Citada em" com as notas cujo markdown aponta para o item (links `origin='markdown'`,
  só leitura). Teste em `links/__tests__`. Commit.

### Tarefa 7: verificação e entrega

- [ ] `pnpm lint && pnpm typecheck && pnpm test`; web no Chrome (360 dp, dois temas); revisão do branch (requesting-code-review).
- [ ] APK novo (versão 0.20.0), STATUS.md, PENDENCIAS.md (conferir no aparelho).
