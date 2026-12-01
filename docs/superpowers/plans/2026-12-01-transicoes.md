# Transições de navegação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Aplicar Screen Transitions à navegação do Glife, com movimentos adequados ao contexto em todas as telas.

**Architecture:** BlankStack na raiz do Expo Router com política pura por rota e interpoladores Reanimated. As abas mantêm estado e recebem ajuste de movimento; cards de notas passam a expandir a tela real.

**Tech Stack:** Expo 58, TypeScript, react-native-screen-transitions 4.2.0, Reanimated 4.7, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-transicoes-design.md`

## Global Constraints

- Preservar guardas e provedores de autenticação, dados e teclado; não alterar regras de negócio.
- Todas as rotas passam pela política raiz; fallback hierárquico para rotas futuras.
- Reduzir movimento: somente opacidade em 160 ms, sem deslocamento, escala, expansão ou gestos que movimentem a tela.
- `inactiveBehavior: 'keep'` no Android e web, com isolamento de foco por cena; tokens Cobalto e host temático estável.
- Navegação por URL sem origem medida usa transição de detalhe segura; `volta=1` mantém sentido inverso.

## Review Focus

- Replace para capítulo anterior e voltar sem histórico: direção correta e destino visível, inclusive com trocas rápidas.
- Formulários e editores: conteúdo/teclado preservados, sem gesto que descarte alterações por acidente.
- Notas repetidas em abas montadas: origem de zoom distinta e fallback seguro quando não medida.
- Android voltar e histórico web: rotas removidas fecham sem deixar telas inativas interativas ou visíveis à acessibilidade.
- Troca de tema e reduzir movimento durante a sessão: sem fundo branco, zoom residual ou animações simultâneas.

## Task 1: Política e integração central

**Files:** criar `apps/app/src/shared/navigation/routeMotion.ts`, `screenTransitions.ts`, `apps/app/tests/routeMotion.test.ts`, `screenTransitions.test.ts`; modificar `apps/app/src/app/_layout.tsx`, `apps/app/src/shared/ui/theme/tokens.ts`, dependências e lock.

**Interfaces:** produz `getRouteMotion(name: string, params?: object): RouteMotion`, `navigationFrame(profile, progress, width, height, direction, reduceMotion)` worklet puro e `createScreenTransitions(theme, reduceMotion)` resolvendo opções por rota. Consumir o `isBackParams` existente.

- [x] Escrever testes de classificação: busca→overlay, IA→conversation, capítulo→reader, formulário/nota nova→form, nota com origem→zoom, ajustes/rotas futuras→detail, login→fade. Inventário físico de rotas deve passar pela política.
- [x] Escrever testes de geometria: tela ativa em progresso 1 é opaca/identidade; 360/1440 preservam proporção; inversão de sentido espelha deslocamento; reduzir movimento elimina transformações; progresso extrapolado é limitado.
- [x] Rodar `pnpm --filter app test -- tests/routeMotion.test.ts`; confirmar falha pela ausência da política.
- [x] Instalar `react-native-screen-transitions@4.2.0` pelo Expo; implementar política, tokens e adaptador. Testar seleção de opções reais com mock apenas da fronteira nativa necessária para carregar a biblioteca no Vitest.
- [x] Trocar Stack raiz por BlankStack, mantendo os grupos Protected e declarando as mesmas telas sem overrides nativos repetidos; política no screenOptions central, retenção e fundo explícitos.
- [x] Rodar testes focados, lint, typecheck e suíte completa. Corrigir incompatibilidades constatadas, registrar decisões e commitar `feat(navegacao): integra transições por contexto em todas as rotas`.

## Task 2: Expansão real das notas e refinamento das abas

**Files:** modificar `TodayNotesBlock.tsx`, `PinnedNoteCard.tsx`, `useNoteActions.ts`, `TabScene.tsx`, `navigationMotion.ts`, seus testes e raiz; remover a ligação com ExpandProvider antigo.

**Interfaces:** consumir `RouteMotion` e o adaptador da Task 1. Origem `today-note-<id>` é medida por `Transition.Boundary` e enviada na navegação; o interpolador solicita `bounds(id).navigation.zoom()` antes de consultar o link ou usar fallback. `tabSceneEnterFrom` continua respeitando a preferência e a direção.

- [x] Escrever teste para origem segura e fallback de nota sem origem; testar opção de zoom com fronteira medida/ausente e redução de movimento sem invocar zoom.
- [x] Ajustar teste de primeira aba para identidade, com escala sutil (0,99) somente na troca real de aba; rodar testes focados e observar falha antes da alteração.
- [x] Substituir expansão artificial por Boundary nas notas do Início, sem espera/timers; remover ExpandProvider da raiz e conservar o helper antigo apenas se outro consumidor exigir.
- [x] Ajustar abas: primeira aba em identidade; ao retornar de um detalhe, não repetir a animação de troca de abas quando o índice não mudou. Cancelar animações anteriores antes de reiniciar.
- [x] Rodar testes focados, lint, typecheck e suíte completa; commitar `feat(navegacao): expande cards de notas e refina movimento das abas`.

## Task 3: Verificação, revisão e aplicação local

**Files:** atualizar spec/plano com resultados e `STATUS.md` ao encerrar.

**Interfaces:** consome a navegação final e os testes anteriores; produz código integrado ao checkout de uso e evidência de builds.

- [x] Executar `pnpm build:web` e exportação Android do Expo para verificar resolução Metro e worklets reais; testar em runtime se houver navegador/aparelho disponível.
- [x] Fazer revisão independente do diff com foco nas cinco condições da seção Review Focus; resolver problemas importantes e testar cada correção.
- [x] Conferir diff, dependências, versão nativa necessária e git status; atualizar resultado e limites da validação.
- [x] Rodar lint, typecheck e suíte completa antes do commit final. Integrar localmente a branch por fast-forward preservando arquivos locais alheios; instalar lock atualizado no checkout de uso. Não publicar nem enviar ao remoto.
