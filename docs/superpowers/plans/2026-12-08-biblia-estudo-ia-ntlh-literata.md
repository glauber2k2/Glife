# Bíblia: Glife de estudo, comandos "/", Literata e NTLH: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dar ao chat da Bíblia um contexto fixo de estudo e devocional com comandos "/", tirar os envios
automáticos, ler com Literata e oferecer a NTLH.

**Architecture:**
- Um catálogo de comandos em `@glife/domain/ai`, compartilhado entre o app e a Edge Function.
- O app manda `topic: 'bible'`. O servidor junta um bloco fixo de instruções de estudo, que já traz os comandos.
- A lista de sugestões fica sobre o compositor.
- A Literata entra como `fonts.serif` nos pesos da leitura.
- A NTLH vem do bolls.life, no mesmo padrão da NVI e da BKJ em `onlineText.ts`.

**Tech Stack:** Expo SDK 58, TypeScript, Zod, vitest, Supabase Edge Function (Deno, AI SDK).

**Spec:** `docs/superpowers/specs/2026-12-08-biblia-estudo-ia-ntlh-literata-design.md`

## Global Constraints
- Comandos, nesta ordem:
  - `/explicar`: estudo completo
  - `/resumir`: resumo curto e objetivo
  - `/contexto`: época, autor e lugar no livro
  - `/cristo`: como aponta para Jesus
  - `/aplicar`: aplicações práticas
  - `/devocional`: reflexão curta com oração
  - `/palavras`: termos-chave do original
  - `/perguntas`: para meditar ou para um grupo
- No máximo **5** sugestões. Primeiro os comandos cujo nome começa com o texto, depois os que contêm o texto no nome
  ou na descrição (sem diferenciar acento nem maiúscula).
- `topic` é opcional e validado com `z.enum(['bible'])`. Sem ele, o comportamento é o de hoje.
- No tópico Bíblia o teto de saída é 4000 tokens; fora dele continua 2000.
- Crédito da NTLH: `Nova Tradução na Linguagem de Hoje · © Sociedade Bíblica do Brasil · Texto: bolls.life`.
- Ids da NTLH: `online-ntlh` e `offline-ntlh`.
- Só tokens de `tokens.ts`, textos em pt-BR, commits `tipo(área): descrição` sem co-autoria, e
  `pnpm lint && pnpm typecheck && pnpm test` antes de cada commit.

## Review Focus
- "/" sozinho mostra os 5 primeiros comandos; "/xyz" sem correspondência não mostra lista. Teste na Tarefa 1.
- O texto "/explicar Romanos 8" (comando com espaço e pedido) esconde a lista. Teste na Tarefa 1.
- Chat sem chip da Bíblia (ou com o chip tirado pelo X) não manda `topic`, e "/" não abre lista. Testes nas Tarefas 3 e 4.
- `topic` inválido (`"finance"`) responde 400 e não chama o modelo. Teste na Tarefa 2.
- Texto da NTLH com `<br>` ou `<mark>` vira texto limpo, e um capítulo com versículo faltando é recusado. Teste na Tarefa 6.

---

### Task 1: Catálogo e filtro dos comandos

**Files:**
- Create: `packages/domain/src/ai/bibleCommands.ts`
- Modify: `packages/domain/src/ai/index.ts` (exportar)
- Test: `packages/domain/src/ai/__tests__/bibleCommands.test.ts`

**Interfaces:**
- Produces:
  - `interface BibleCommand { name: string /* sem "/" */; description: string; instruction: string }`
  - `BIBLE_COMMANDS: readonly BibleCommand[]` (8 comandos, na ordem acima)
  - `matchBibleCommands(text: string, limit = 5): BibleCommand[]`: lista vazia se o texto não começa com "/" ou já
    tem espaço
  - `BIBLE_STUDY_INSTRUCTIONS: string`: o bloco de estudo e devocional do spec (objetivo 1) mais
    `"/<nome>: <instruction>"` de cada comando. Diz que, se a mensagem começar com um comando, ele segue a instrução e
    trata o resto como pedido extra.

- [ ] **Step 1: Write the failing tests**
  - `matchBibleCommands('/')` devolve 5 nomes: `['explicar','resumir','contexto','cristo','aplicar']`.
  - `'/c'` devolve `contexto` e `cristo` primeiro; o resto são os que contêm "c" (o limite de 5 vale).
  - `'/RES'` dá `['resumir']`.
  - `'/oracao'` encontra `devocional` pela descrição, sem acento.
  - `'/xyz'`, `'explicar'`, `'/explicar Rm 8'` e `''` dão `[]`.
  - `BIBLE_STUDY_INSTRUCTIONS` contém `/explicar` e `/perguntas` e menciona Cristo.
- [ ] **Step 2:** `pnpm --filter @glife/domain test bibleCommands`. Esperado: FAIL (módulo não existe).
- [ ] **Step 3:** implementar. Para comparar sem acento, normalizar com `normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()`.
- [ ] **Step 4:** rodar de novo. Esperado: PASS.
- [ ] **Step 5:** commit `feat(ia): comandos de estudo da Bíblia`.

### Task 2: Servidor usa o tópico Bíblia

**Files:**
- Modify: `supabase/functions/ai-agent/request.ts` (`topic: z.enum(['bible']).optional()`)
- Modify: `supabase/functions/ai-agent/handler.ts`
- Test: `supabase/tests/aiAgent.test.ts` (novo `describe('ai-agent: estudo da Bíblia')`)

**Interfaces:**
- Consumes: `BIBLE_STUDY_INSTRUCTIONS` da Tarefa 1.
- Produces: o corpo do pedido aceita `topic?: 'bible'`.

- [ ] **Step 1: Write the failing tests** (no mesmo estilo de modelo falso dos testes de perfil):
  - Com `topic:'bible'`, o modelo recebe uma mensagem de sistema que contém `BIBLE_STUDY_INSTRUCTIONS`, e
    `maxOutputTokens` vale 4000.
  - Sem `topic`, nenhuma mensagem tem esse bloco e o teto continua 2000.
  - Com `topic:'finance'`, a resposta é 400 e o modelo não é chamado.
- [ ] **Step 2:** `pnpm --filter supabase test aiAgent` (ou o filtro que o pacote usa). Esperado: FAIL.
- [ ] **Step 3:** no handler:
  - Com `topic === 'bible'`, fazer `messages.push({ role:'system', content: BIBLE_STUDY_INSTRUCTIONS })` antes do perfil.
  - `const maxOut = topic === 'bible' ? 4000 : MAX_OUTPUT_TOKENS`, usado na estimativa e no `streamText`.
  - O `SYSTEM_PROMPT` fica igual, por causa do cache.
- [ ] **Step 4:** testes PASS, mais `deno check --config supabase/functions/deno.json supabase/functions/ai-agent/index.ts`.
- [ ] **Step 5:** commit `feat(ia): instruções de estudo bíblico no ai-agent`.

### Task 3: O app manda o tópico

**Files:**
- Modify: `apps/app/src/features/ai/data/agentTransport.ts` (opção `getTopic?: () => 'bible' | null`; vai no corpo só quando não é null)
- Modify: `apps/app/src/features/ai/hooks/useAgentChat.ts` (`getTopic: () => aiContext.get()?.topic ?? null`)
- Test: `apps/app/tests/aiAgentTransport.test.ts`

- [ ] **Step 1:** testes. Com `getTopic` devolvendo `'bible'`, o corpo tem `topic:'bible'`. Com null, ou sem a
  opção, o corpo não tem a chave `topic`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** commit `feat(ia): conversa da Bíblia avisa o tópico`.

### Task 4: Sugestões "/" no chat e fim dos envios automáticos

**Files:**
- Create: `apps/app/src/features/ai/components/CommandSuggestions.tsx`
  - Props: `items: readonly BibleCommand[]` e `onPick(name: string)`.
  - Mostra um `ListGroup` compacto com "/nome" e a descrição; cada linha tem `usePress`, aparece com `riseIn` e
    tem `accessibilityLabel` "Usar /nome".
- Modify: `apps/app/src/features/ai/screens/AiChatScreen.tsx`
  - `const commands = context?.topic === 'bible' ? matchBibleCommands(text) : []`
  - Renderizar a lista no `footer`, acima de `AttachmentChips`.
  - `onPick` faz `setText('/' + name + ' ')`.
- Modify: `apps/app/src/features/bible/screens/ReaderScreen.tsx` (`askAboutPassage`)
  - Faz `aiContext.set(c)` e `router.navigate('/ia')`, sem `askGlifeAi`.
- Modify: `apps/app/src/features/bible/screens/PlanDetailScreen.tsx:89-90` e `apps/app/src/features/bible/screens/PlansScreen.tsx:66-67`
  - Mesma troca: só abrem o chat.
  - Tirar os imports que sobrarem.
- Test: `apps/app/tests/aiChatContext.test.ts`
  - Função pura `chatCommands(context, text)` em `chatContext.ts`.
  - Sem contexto, ou com outro tópico, dá `[]`.
  - Com Bíblia e "/", dá 5 comandos.

- [ ] **Step 1:** teste de `chatCommands`. **Step 2:** FAIL. **Step 3:** implementar a função, o componente e as telas.
- [ ] **Step 4:** PASS. Conferir também com `grep -n "askGlifeAi(" apps/app/src/features/bible`: deve sobrar só a
  busca (BibleSearchScreen, que envia o que a pessoa digitou).
- [ ] **Step 5:** conferir no navegador (`pnpm web`, Chrome):
  - leitor → Perguntar abre o chat vazio com o chip;
  - digitar "/" mostra 5 sugestões, "/de" mostra `/devocional`, e tocar preenche o campo;
  - nos dois temas e em 360 dp.
- [ ] **Step 6:** commit `feat(biblia): comandos "/" no chat e sem perguntas automáticas`.

### Task 5: Fonte Literata na leitura

**Files:**
- Instalar: `cd apps/app && npx expo install @expo-google-fonts/literata`
- Modify: `apps/app/src/shared/ui/theme/tokens.ts`
  - `fonts.serif = { extraLight:'Literata_200ExtraLight', light:'Literata_300Light', regular:'Literata_400Regular', medium:'Literata_500Medium', semibold:'Literata_600SemiBold' }`
  - `reading.fontWeights` passa a usar `fonts.serif.*`.
  - Comentário "(Literata)".
  - `contentBoxEm` passa a ser a caixa da Literata: medir no web e ajustar o valor e o teste.
- Modify: `apps/app/src/app/_layout.tsx` (carregar os 5 pesos no `useFonts`)
- Modify: `AGENTS.md` (Interface: "Outfit em tudo; texto bíblico em Literata (usuário, 08/12/2026)")
- Test: `apps/app/tests/themeTokens.test.ts`
  - `reading.fontWeights.map(w=>w.font)` igual aos 5 nomes Literata.
  - Os números dos versículos (`t.type.chip.font`) continuam Outfit.

- [ ] **Step 1:** teste. **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** conferir no web um capítulo com grifo:
  - a faixa não encosta na linha vizinha;
  - a folha Aa troca o peso.
- [ ] **Step 6:** commit `feat(biblia): texto bíblico em Literata`.

### Task 6: Tradução NTLH

**Files:**
- Modify: `apps/app/src/features/bible/data/translationCatalog.ts`
  - Nova entrada `{ id:'offline-ntlh', upstreamId:'online-ntlh', abbr:'NTLH', name:'Nova Tradução na Linguagem de Hoje', credit }`.
- Modify: `apps/app/src/features/bible/data/onlineText.ts`
  - `const BOLLS_API = 'https://bolls.life'`.
  - O número do livro é a posição em `BIBLE_BOOKS` + 1 (conferir que são 66, em ordem protestante).
  - Capítulo: `GET /get-text/NTLH/<n>/<cap>/` devolve `[{pk,verse,text}]`. Montar o vetor por `verse`, recusar
    número repetido ou fora da faixa, e recusar vazio. Uma lacuna fica como `''`, como na NVI.
  - Busca: `GET /v2/find/NTLH?search=<termo>&match_case=false&match_whole=false&page=1&limit=200` devolve
    `{results:[{book,chapter,verse,text}]}`. Recusar livro fora de 1–66 e filtrar pelo `scope`.
  - `plainText` já tira tags. O `<mark>` some e o `<br>` vira espaço.
- Test: `apps/app/tests/bibleOnlineText.test.ts`
  - Atualizar "oferece as duas traduções" para três.
  - Novo: a NTLH de João 3 chama `https://bolls.life/get-text/NTLH/43/3/` e limpa `<br>`.
  - Novo: versículo repetido é recusado.
  - Novo: a busca devolve a referência certa, `<mark>` tirado.
  - Novo: livro 67 é recusado.
- Teste de downloads (`bibleOfflineDownloads.test.ts`): ajustar contagens, se houver.

- [ ] **Step 1:** testes. **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** no web, abrir Traduções → NTLH, ler João 3 e buscar "Nicodemos".
- [ ] **Step 6:** commit `feat(biblia): tradução NTLH`.

### Task 7: Fechamento
- [ ] `pnpm lint && pnpm typecheck && pnpm test`, tudo verde.
- [ ] Anotar em `PENDENCIAS.md`:
  - publicar a função: `pnpm sb functions deploy ai-agent --import-map supabase/functions/deno.json`;
  - gerar um APK novo (a Literata é fonte nova, mas não é lib nativa).
- [ ] Substituir `STATUS.md` e fazer commit `docs(status): estudo bíblico no Glife, Literata e NTLH`.
