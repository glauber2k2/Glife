# Refinamentos de uso do Glife Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Aplicar as correções de navegação, notas, captura, saldos, agenda, IA, finanças e Bíblia pedidas pelo usuário.

**Architecture:** Features mantêm seus contratos e dados. A composição de serviços persistentes fica na raiz, com caixa de entrada local e controlador de downloads drenado antes do logout. Notas preservam Markdown bruto e usam edição por intervalo de origem.

**Tech Stack:** Expo SDK 58, React Native 0.88.1, TypeScript, PowerSync local, Vitest, keyboard-controller e UI Cobalto existentes.

**Spec:** `docs/superpowers/specs/2026-12-01-refinamentos-ux-design.md`

## Global Constraints

- Usar dependências atuais; não alterar autenticação, permissões, Supabase ou sync remoto. Caixa de entrada somente local por conta.
- Seguir AGENTS.md e tokens Cobalto; shared não importa features, rotas finas, features se ligam por contratos compartilhados/links; somente today compõe várias features.
- Dinheiro em centavos. `body_md` canônico preservado literalmente fora do trecho editado. Texto bíblico somente leitura.
- Validar largura 360, temas claro/escuro, Android e web; teclado pelo keyboard-controller. Não alegar teste físico sem aparelho.
- Antes de cada commit executar `pnpm lint`, `pnpm typecheck`, `pnpm test`; durante iteração usar testes focados. Não editar STATUS.md nos commits intermediários. Não criar HANDOFF.md.
- Não fazer push/publicação, não apagar worktrees/dados alheios; preservar `.claude/launch.json`. Sem novos segredos ou dados pessoais no Git.

## Review Focus

- Texto longo/colagem/CRLF e Unicode: editar/alternar Markdown não perde bytes, cursor alcança o fim e leitura não reabre teclado (Task 2).
- Captura com gravação lenta/falha e saída imediata: rascunho preservado, entrada única e isolamento entre contas (Task 1).
- Data vizinha na virada de ano e dinheiro oculto: ação recebe data exata e nenhum valor/sinal vaza (Tasks 1 e 3).
- Seleção bíblica descontínua ou capítulo incompleto: contexto nomeado e numerado corretamente, só enviado explicitamente (Task 4).
- Logout/erro/pausa durante download concorrente: todas as escritas drenam antes da limpeza, tradução incompleta não é publicada (Task 5).

### Task 1: Navegação principal, captura real e saldo da Home

**Files:** Modify `apps/app/src/shared/navigation/TabScene.tsx`, `navigationMotion.ts` e testes associados; `features/inbox/screens/InboxCaptureScreen.tsx`, `features/inbox/index.ts`; `features/today/screens/TodayScreen.tsx`, `components/TodayInboxBlock.tsx`; `features/finance/components/charts/SummaryBlocks.tsx`; `app/_layout.tsx`. Create focused `features/inbox/data/`, `hooks/` e contrato puro em `packages/domain/src/inbox/` seguindo exports do monorepo. Tests em `apps/app/tests/inbox*.test.ts` e existentes de Home/navegação.

**Interfaces:** Produces `inboxLocalTables`, `InboxProvider({db,userId,children})`, `useInboxMaybe()` pelo index público. Repositório recebe `LocalDb` e userId e oferece consulta/assinatura, persistência de rascunho, guardar único e exclusão lógica. Tipo exato pode seguir padrões locais existentes; toda operação fica na feature, não nas telas. Consumes `monthOverview.balanceToday`, `.expected` e `useMoneyFormat` sem mudança no domínio financeiro.

- [x] Escrever teste RED para salvar rascunho bruto e reabrir, duplo guardar com uma entrada, falha mantendo texto, ordenação e isolamento de conta. Modelo local inclui id, user_id, timestamps e deleted_at; localOnly true. Testar troca de aba imediata sem fade/deslocamento/escala mantendo montagem.
- [x] Rodar teste focado e registrar falha esperada antes do código.
- [x] Implementar captura conforme spec 1,4,5: autosave serial com debounce e flush ao sair, lista pendente e remover explícito; clareza de armazenamento neste aparelho; Home contagem e oitavo módulo IA. Simplificar TabScene para contêiner estático e atualizar contratos/testes usados, preservando cenas inativas isoladas.
- [x] Substituir conteúdo do resumo Home por saldo disponível e previsto mascarados. Testar labels/valores com caixinha, cartão e mês corrente aproveitando fixtures/regras existentes; não duplicar matemática.
- [x] Rodar testes focados, lint/types/test completos; autorrevisar e commit `feat(inicio): salva capturas e simplifica navegação principal`.

### Task 2: Notas em documento com formatação automática

**Files:** Modify `features/notes/screens/NoteEditorScreen.tsx`, componentes `MarkdownView.tsx`, `LiveMarkdownText.tsx` e hooks de editor/salvamento quando necessário; create `components/documentBlocks.ts`, `components/NoteDocument.tsx` e helper de fila de salvamento focado; preserve links/autocomplete/textEdits/editorSelection existentes. Tests `apps/app/tests/noteDocument.test.ts`, `noteSaveQueue.test.ts` e testes atuais de notas.

**Interfaces:** `documentBlocks` deve expor intervalos de origem `{start,end,source}` sem reconstrução destrutiva; substituição recebe documento, intervalo e texto e preserva prefixo/sufixo. `NoteDocument` recebe texto canônico/onChange, modo fonte, callbacks necessários de seleção/links existentes. Shapes internos são do implementador, seguindo estas responsabilidades.

- [x] Escrever testes RED para round-trip intocado e substituição local com CRLF, espaços finais, listas indentadas/numeradas, fences, sintaxe desconhecida, aliases e Unicode. Adicionar prova de salvamentos serializados e reconciliação final mais recente com falha recuperável.
- [x] Rodar testes focados e registrar falha esperada.
- [x] Implementar spec 2,3: remover segmentos, documento sem moldura, bloco ativo editável com rolagem/cursor pelo keyboard-controller; botão discreto `Code` alterna fonte integral sem autoFocus de nota existente; concluir/blur/keyboard hide/drag retorna renderização, sem superfície vazia que chama foco. Fonte integral também rola até o fim. Preservar barra de ferramentas/completion e links por parser de domínio com precedência de títulos.
- [x] Serializar autosave e flush ao perder foco real da rota e desmontar. Não descartar patch em falha nem sobrepor diffs de vínculos. Manter proteção de nota nova vazia e limite de 1.000.000.
- [x] Testar longa nota e um parágrafo longo em componente real/web (root fará inspeção visual integrada); registrar limites Android. Rodar checks completos e commit `feat(notas): edita documento com markdown automático`.

### Task 3: Agenda selecionável, IA fixa e menu financeiro

**Files:** Modify `features/agenda/screens/AgendaScreen.tsx`, `AgendaMonthScreen.tsx`, helper `monthGrid`/seleção se necessário; `features/ai/screens/AiChatScreen.tsx`; `features/finance/screens/FinanceHomeScreen.tsx`; create `features/finance/components/PlanningMenu.tsx` se separar menu. Tests de mês e UI pertinentes.

**Interfaces:** Não muda contratos públicos. Menu preserva todas as sete rotas atuais e params de mês. Calendário mantém ISO exato da célula, atualiza mês e seleção juntos. Chat consome hooks existentes e mantém compositor/anexos/voz.

- [x] Escrever RED para dias vizinhos anterior/seguinte, dezembro/janeiro, Hoje e data de Novo no dia; usar helper puro se necessário para tornar mudança de estado testável. Não escrever testes de busca textual que espelham JSX.
- [x] Rodar foco RED e implementar spec 6,7,8: calendário à direita e ícone mira; todas as células habilitadas e destaque correto. Chat sem sugestões, mascote não flutuante em flex limitado, adapta teclado. Planejamento em Sheet compacto pelo hambúrguer superior, sem lista duplicada no rodapé.
- [x] Verificar fechamentos menu fora/Voltar/Escape e navegação preservando mês; manter estados vazios/carregamento finance/IA. Inspeção 360 será integrada pelo root.
- [x] Rodar foco e checks completos; autorrevisar e commit `feat(interface): refina agenda, conversa e planejamento`.

### Task 4: Bíblia em tela cheia, traduções e contexto para IA

**Files:** Modify `features/bible/screens/BibleHomeScreen.tsx`, `ReaderScreen.tsx`, `components/TranslationSheet.tsx`, `components/PassageBar.tsx`, `screens/TranslationsScreen.tsx` (layout apenas, transferência fica Task5), exports `index.ts`; create `screens/BooksScreen.tsx`, `components/BibleAiSheet.tsx`, helper puro de contexto e rota fina `app/biblia/livros.tsx`; registro raiz se precisar de proteção explícita. Preserve BooksSheet usado por planos. Tests `apps/app/tests/bibleAiContext.test.ts` e seleção de livros/rotas existentes.

**Interfaces:** Consumes `useBibleText`, `PassageContext`, `askGlifeAi(text, attachments)` e limites existentes de anexo. Produces página `/biblia/livros` e campo que captura referência/tradução/texto imutável ao abrir; submit só explícito. Nenhuma nova dependência entre features.

- [x] Escrever RED contexto selecionado descontínuo mantendo números reais/lacunas; capítulo inteiro com referência/sigla; limite de anexo com aviso; pergunta vazia/cancelamento sem envio. Seleção de livro e capítulo retorna ao leitor preservando aba ao voltar da etapa capítulos.
- [x] Rodar foco RED e implementar spec 9,10,11: única ação Abrir Bíblia; página lista Antigo/Novo + busca -> capítulos -> leitor; cabeçalho esquerdo com botões irmãos. Ações de traduções compactas uniformes, importação depois das opções. Ícones com labels acessíveis e alvos 44 dp.
- [x] Acrescentar IA à folha de grifo/sublinhado e ao rodapé do capítulo; pergunta + anexo de contexto via ponte existente, sem envio ao abrir/cancelar e sem texto na URL. Ações cabem em 360 dp. Contexto invalido/carregando não envia.
- [x] Rodar foco/checks completos; autorrevisar e commit `feat(biblia): organiza leitura e perguntas com contexto`.

### Task 5: Download duradouro, retomável e mais eficiente

**Files:** Modify `features/bible/data/offlineDownloads.ts`, `data/onlineText.ts` e adapters HTTP envolvidos; `hooks/BibleData.tsx`, `screens/TranslationsScreen.tsx`, exports `index.ts`, `app/_layout.tsx`; create `data/downloadController.ts`; tests `apps/app/tests/bibleOfflineDownloads.test.ts`, `bibleDownloadController.test.ts`, HTTP retry tests pertinentes.

**Interfaces:** Root cria controlador injetável pelo export público Bible; `BibleProvider` recebe controlador para assinar estado/progresso. Controlador oferece iniciar/pausar/assinar e `cancelAndDrain(): Promise<void>`. Nome/shape concreto definido nesta task, sem quebrar outros consumidores. `clearSignedOutSession` aguarda cancelAndDrain antes de `localSync.clearForSignOut`. Task4 mantém apenas layout de TranslationsScreen; esta task troca seu estado local pelo serviço.

- [x] Escrever RED para sair da tela sem cancelar trabalho, remontar com progresso, pausa/retomada sem refetch de capítulos persistidos, cancelAndDrain aguardando requisição e escrita atrasadas antes de limpeza, erro não publicando tradução parcial. Cobrir sessão trocada e callbacks antigos.
- [x] Escrever RED para cap quatro requisições, no máximo duas tentativas extras para 429/5xx/rede transitória, recuo cancelável e Retry-After válido; erro permanente não repete. Reutilizar testes de completude de 1.189 capítulos, duplicatas e transação.
- [x] Implementar spec12; iniciar somente por ação explícita, não cancelar na desmontagem da tela. Provider atualiza catálogo ao concluir sem mudar tradução atual em outra tela. Estado permite pausa e erro recuperável. HTTP suporta abort e retry delimitado. Não prometer execução após encerramento do app.
- [x] Comparar execução determinística com fonte fake atrasada, sem baixar traduções integrais reais: concorrência4 reduz ciclos de espera perante2 mantendo integridade. Registrar medida e evitar prometer ganho fixo da rede real.
- [x] Rodar foco e checks completos; autorrevisar e commit `fix(biblia): mantém downloads ao navegar com retomada segura`.

### Integração e conclusão pelo controlador

- [x] Reviews per task (self-review for3-5), independent final UX review and scoped Claude compatibility review; all findings covered by RED/GREEN regressions.
- [x] Inspecionar componentes reais em Chromium 360 nos dois temas e teclado/viewport reduzido; export web/Android, lint/typecheck/test finais quando alterações integrarem novos riscos.
- [x] Integrar os commits verificados à branch original preservando arquivos do usuário; atualizar STATUS.md somente ao concluir. Entregar resumo e limitações reais; APK novo apenas se solicitado nesta tarefa/follow-up.

## Verification record (2026-12-02)

- UX reviewed at59ab655..3760ffb; five findings fixed in89bc661/5b128ea with RED/GREEN regressions. No open findings.
- Claude integration: master fb9a545 merged in the isolated worktree; OAuth/MCP preserved. Independent scoped review found unavailable-session consent routing; regression RED then GREEN25; final full suite2184 PASS (875 domain,1006 app,303 database), lint/typecheck PASS.
- Browser: actual Router books/history/Testament state, real BibleProvider+reading hook stability, Home after31min, long note reading/editing, CRLF selections, capture, masked balances, calendar, initial AI layout, finance menu and Bible AI context. Light/dark360, compact viewport; fixtures identified in ignored QA records.
- Final web/Android exports PASS with a temporary copy of the existing0.14.5 config/notification icon. Real exported web app boot/login, invalid OAuth request and pending authorization redirect PASS; no account authenticated or authorization granted.
- Deterministic download source:595 waiting rounds at2 workers,298 at4; no full real translation downloaded or fixed network-speed promise.
- Limits: no physical Android keyboard/device test, no full authenticated PowerSync session, no fresh APK or remote deployment. Existing MCP deployment/permissions remain unchanged.
- Original Claude app config/icon/launch unchanged. His CHANGELOG received an external APK-validation update during checks; latest content preserved. Main pending files are not committed by this work. The pre-existing0.14.5 APK is not overwritten.
- Owned worktree and ignored evidence retained for native validation; no older worktrees removed.

## Execution rulings (including costs)

- Ruling: Use isolated workspace without another permission question — user delegates implementation and higher developer authorizes reversible worktree setup — costs a disposable checkout if preference differs.

- Ruling: Native create_worktree attempted once, failed before creating any paths because task host cwd is parent of repo (not a git repository); native list had no attachments. Use ignored manual Git worktree fallback — native cannot target repo with its arguments — costs unmanaged cleanup; never delete old residual transicoes worktree.

- Ruling: Primary navigation means main tabs only, keep detail/sheet transitions — direct wording names navegação principal — costs later removal of remaining transitions if broader intent.

- Ruling: Inbox localOnly by account, no backend migration — capture needs durability but user did not request multi-device sync; reuse local SQLite precedent — costs no cross-device inbox until separate requested sync.

- Ruling: Persist draft as well as explicit pending captures — user wants everything typed retained — costs debounce/flush queue complexity.

- Ruling: Notes native block editor, preserve raw intervals; full source toggle for cross-block editing — avoids new native rich editor/conversion and addresses scrolling surface — costs cursor granularity per active block.

- Ruling: Finance hamburger opens existing Sheet — acceptable menu option, consistent modal dismissal/accessibility — costs an extra sheet rather than anchored popover.

- Ruling: Download continues across screens, not force-closed OS process; four bounded workers with retry — requirement removes screen waiting, no OS service required — costs resuming after app restart.

- Ruling: Add explicit passthrough backdrop for root fullscreen routes to Task1 — real web click regression reproduced and controlled experiment resolves; NavigationScene already isolates inactive routes, sheets retain own modals — cost if wrong is reliance on scene isolation for covered content, checked by browser inert and native pointerEvents contract.

- Ruling: Delegated round2 re-review again failed workspace credits; root reviewed the entire 2d1ffb3..9316226 diff directly as non-author instead of stalling for another user turn — available root tools/model can verify shared fence classifier, equal-length runs, offsets and regressions — cost is no fresh delegated seat for this fix; retain whole-branch independent review attempt at finish.

- Ruling: After Task2 fix gate, execute Tasks3–5 inline with Superpowers executing-plans, focused RED/GREEN/self-review per task and one fresh whole-branch review — repeated subagent workspace-credit interruptions stalled progress despite available root execution; existing plan explicitly permits either skill and shares ledger — cost is fewer fresh per-task reviewer seats; preserve independent final review and all checks/browser evidence.

- Final: Ruling: Grade Home reentry replay Important because it animates/remounts the entire primary tab on return, directly violating the requested static navigation; grade post-commit Pause Important because a fully installed translation remains unavailable in the current catalog until another action, violating reliable completion. Include both in the same RED/GREEN fix pass. Cost is two additional focused regressions rather than shipping known requested-behavior gaps.

- Final: Ruling: Integrate verified commits by local fast-forward into known base telas-guiadas — the approved implementation plan includes integration and higher developer authorizes reversible local steps without another permission menu — cost is advancing the local source branch; no push or publication.

- Final: Ruling: Preserve this owned worktree and ignored QA proofs for pending physical-keyboard validation instead of deleting the evidence immediately — future native validation must be able to reproduce current browser probes and compare artifacts — cost is local disk use. Leave all earlier worktrees and the user launch config untouched.
