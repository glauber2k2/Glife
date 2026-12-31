# AGENTS.md — regras do projeto Glife (fonte única para Claude e Codex)

Organizador de vida pessoal: app único (Expo SDK 58 + Expo Router + TypeScript) para Android, web e futuramente iOS.
Local-first: tudo é lido/gravado no SQLite do aparelho e sincronizado com o Supabase via PowerSync.
Módulos: notas, finanças, investimentos, compras, agenda, dieta, Bíblia, galeria, caixa de entrada com IA.
O coração é o **grafo de links**: toda entidade tem UUID e endereço `glife://<tipo>/<ref>`; qualquer uma aponta para qualquer outra.
Planejamento: `../Glife — Planejamento do Projeto.md` · Design: `docs/design-system-cobalto/` (o antigo
`docs/design-system/` é histórico) · Fases: `docs/PLANO_DE_IMPLEMENTACAO.md`
· Protótipos: `docs/prototipos/` (todas as telas do redesign em `docs/prototipos/redesign-cobalto/`) · Histórico antigo: `docs/arquivo/`.

## Fluxo de trabalho entre IAs ("modo reserva")

O Claude é o agente principal; o Codex só assume quando os créditos do Claude acabam. Os dois seguem as mesmas regras.

- **Retomada:** leia apenas `AGENTS.md`, `STATUS.md`, `HANDOFF.md` (se existir) e `git log --oneline -15`.
  Não explore o projeto inteiro: leia só os arquivos necessários à tarefa. Ao retomar depois da outra IA, confira
  os commits feitos desde o "Último commit" registrado no `STATUS.md` (`git log <hash>..HEAD`, revise o diff).
- **Durante o trabalho:** não escreva nem atualize handoff a cada passo. Faça commits pequenos e descritivos no
  formato `tipo(área): descrição` (ex.: `feat(notas): …`, `fix(auth): …`, `docs(fluxo): …`; tipos feat, fix,
  refactor, test, docs, chore, style). Antes de cada commit: `pnpm lint && pnpm typecheck && pnpm test`.
- **STATUS.md:** atualize SOMENTE ao concluir uma etapa ou ao encerrar a sessão. Ele é SUBSTITUÍDO a cada vez
  (sem histórico), no máximo 10 linhas, neste formato:
  ```
  # Status: AAAA-MM-DD
  - Tarefa atual:
  - Branch:
  - Feito:
  - Falta:
  - Atenção (riscos/decisões):
  - Último commit:
  ```
- **Handoff sob demanda:** só quando o usuário escrever "preparar handoff", gere `HANDOFF.md` uma única vez, no
  máximo 40 linhas, em tópicos: objetivo, estado atual, próximos passos em ordem, arquivos-chave, decisões tomadas,
  como testar e pendências. Use o contexto da sessão, o `STATUS.md` e o `git log`; não releia o projeto inteiro.
- **Segurança é do Claude:** autenticação, permissões, pagamentos, dados sensíveis e migrações que afetem permissões
  só com pedido explícito do usuário. Ambiguidade: não improvise; registre em "Atenção" do `STATUS.md` e pare.
- **Telas novas:** antes de criar, pergunte ao usuário se ele quer enviar protótipo. Telas já previstas no plano podem
  avançar na versão básica, com a prototipagem registrada como pendente (orientação de 22/11/2026).

## Estrutura

- `apps/app/src/app/` — rotas do Expo Router, **finas**: `export { XScreen as default } from '@/features/x'`.
- `apps/app/src/features/<feature>/` — `screens/ components/ hooks/ data/ __tests__/ index.ts`.
- `apps/app/src/shared/` — `ui/` (design system), `lib/`, `hooks/`, `navigation/`.
- `packages/domain/src/<feature>/` — regras em TS puro (Zod), usadas pelo app, testes e Edge Functions.
- `apps/vigia/` — Worker agendado do antipausa, separado do site (`README.md` dele: como ligar).
- `supabase/migrations/` — SQL versionado; `supabase/powersync/sync-streams.yaml`; `supabase/functions/`.
- Dependências concretas (ex.: `ThemePreferenceStore`, repositórios) são injetadas na raiz `src/app/_layout.tsx`.

## Regras de importação (ESLint e testes barram o resto)

1. Cada feature é dona do que é dela: mexer em finanças = `features/finance` + `domain/finance`.
2. Uma feature só usa outra pelo `index.ts` dela; rotas também.
3. Features não se conhecem diretamente: ligações passam pela feature `links` (registro `glife://tipo`). Só `today` compõe várias features.
4. `shared/` nunca importa features.
5. `packages/domain` não importa React, React Native, Expo, Supabase nem PowerSync; imports relativos com extensão `.ts` (Deno).
6. `@glife/domain/testing` só em testes.

## Dados e banco

- **Dinheiro sempre em centavos** (inteiro). Exclusão lógica (`deleted_at`) com lixeira. **Texto da Bíblia é somente leitura**
  (marcações e anotações em camadas separadas). Arquivos nunca passam pelo sync — só metadados.
- Toda tabela: `id uuid`, `user_id`, `created_at`, `updated_at`, `deleted_at` e RLS via
  `select public.vida_apply_standard('public.<tabela>')` (cria RLS forçado, políticas de dono, política **restritiva
  de MFA aal2** e `unique (id, user_id)`); adicione à publicação `powersync` e ao `sync-streams.yaml`
  (filtro `auth.user_id()` + `aal2`; o PowerSync lê com BYPASSRLS).
- **FK entre tabelas do usuário é sempre composta**: `foreign key (x_id, user_id) references public.x (id, user_id)`,
  com `on delete set null (x_id)` quando opcional.
- Funções SQL: `set search_path = ''`, nomes qualificados; função de migração leva `revoke execute ... from public, anon, authenticated`.
- Migração já commitada **nunca** é editada: crie outra. Telas não conhecem o banco: dados via interface de repositório
  (domain) implementada em `features/<f>/data`.

## Segurança

- Segredos (service_role, IA, R2) só nos secrets das Edge Functions; o app conhece apenas `EXPO_PUBLIC_*`.
- **Repositório público:** nada de ref do Supabase, URL do PowerSync, e-mail, IDs de usuário ou senhas em arquivos
  versionados (vão em `INFRA.local.md` ou `.env*.local`, ignorados). Commits com o e-mail noreply do GitHub, sem co-autoria.
- Valide toda entrada externa; não exponha dados pessoais em logs, mensagens de erro ou URLs.

## Interface e movimento

- Direção **Glife Cobalto v1.0** (`docs/design-system-cobalto/`, desde 26/11/2026; o Glaciar foi aposentado na Fase R):
  Outfit em tudo, menos o texto bíblico (leitor e versículos), que usa Literata (usuário, 08/12/2026; DM Mono em rótulos técnicos), fundo cinza `#F1F3F6`, cartões brancos
  r24 sem borda nem sombra, cobalto `#2D5BFF` só em ações e itens ativos, tonal para ação secundária, cor por módulo só
  em blocos de ícone (`ModuleIcon`, `moduleColors`), sombra **só no que flutua** (barra de abas, folha, diálogo, aviso,
  CTA). Margem 20 (24 no web), 24 entre blocos. Tela nova segue a ficha da tela no protótipo `docs/prototipos/redesign-cobalto/`.
- **Tamanhos de tela ("folha", aprovado em 29/12/2026; limites em `frame`, medidas em `t.pane`):** abaixo de 600 é celular (barra de
  abas e cartões). De 600 em diante, menu à esquerda (`SideNav`: trilho; com nomes a partir de 1360) e cada página é **uma
  folha branca** (`Pane`): título à esquerda com o subtítulo acima, ações e CTA tonal no cabeçalho, sem cartão dentro de cartão,
  linhas que dividem a sobra de altura (`Block`, `ListGroup`; `still` quando a linha tem botões dentro). `Columns` = principal +
  lateral a partir de 860 de folha (`useColumns` só funciona dentro do `Screen`; `InColumns` mostra conteúdo só numa das formas).
  Lista e item aberto lado a lado a partir de 760 (`Split`, em `splits.tsx` da feature). Criação e edição abrem em janela
  central (`WindowFooter`: Cancelar + ação). Acesso e bloqueio usam `FocusLayout`. A partir de 1500 tudo cresce junto.
  Nunca preencha espaço com bloco inventado.
- Só tokens de `shared/ui/theme/tokens.ts` (`t.space`, `t.colors`, `t.size`, `t.layout`, `t.radius`, `t.easing`…): **nada
  de hex ou número solto** — crie um token. Sem NativeWind nem gradientes. Listas vão num `ListGroup` (cartão com divisórias
  recuadas); blocos num `Card`. Modo escuro de primeira classe. Sem emoji; Lucide só contorno 1,5. Textos em pt-BR.
- Estilos via `makeStyles((t) => ({...}))`; textos via `<Text variant tone>`; ícones via `<Icon>`. Componentes de
  `@/shared/ui`: `Screen` (`header`, `tabBar`, `footer`), `BackHeader`/`TopBar`, `Section`, `SectionHeader`, `Card`,
  `ListGroup`, `ListItem`, `NavRow`, `ModuleIcon`, `ModuleTile`, `Button` (52/44/36), `IconButton` (42), `Input`, `Chip`,
  `SegmentedControl`, `Switch`, `Checkbox`, `Radio`, `Tag`, `Alert`, `ProgressBar`, `ProgressRing`, `StatValue`,
  `AIInsight`, `EmptyState` (com `Mascot`), `Sheet`, `Dialog`, `Reveal`. Campos e chips trocam o preenchimento sozinhos
  dentro de cartões/folhas (`SurfaceProvider`).
- **Movimento "curto e gentil"** (Reanimated): toda mudança de estado anima; toque afunda 0,96 em 90 ms e volta com mola
  (`usePress`); durações 90–500 ms com as curvas de `t.easing`; listas em cascata de 70 ms até o 6º item (`Reveal`); folha
  sobe em 400 e desce em 240 ms; troca de aba desliza do lado da aba escolhida (esmaece e cresce de leve);
  navegação usa `react-native-screen-transitions` (BlankStack): política em `shared/navigation/routeMotion.ts`, detalhes
  laterais com profundidade, criação por baixo, leitura com deslocamento curto e cards de notas do Início com zoom real;
  `NavigationScene` isola foco/toque/acessibilidade e o host mantém o fundo do tema. `inactiveBehavior: 'keep'` preserva
  efeitos/rascunhos (o `hide` da biblioteca dispara cleanup de editores). Mantenha o patch versionado de compatibilidade
  4.2.0 no `pnpm-workspace.yaml`. Troca que significa voltar
  (capítulo anterior, voltar sem histórico) usa `replaceBack`/`goBackOr` para animar como voltar; respeite "reduzir movimento" (vira esmaecer de
  160 ms); haptics leve nas ações importantes.
- Conferir toda tela nos dois temas (Ajustes → Aparência) e no Android e web.
- **Teclado nunca cobre o campo:** tela com campos usa `Screen` (rola até o campo focado) ou `Sheet`; tela própria usa
  `KeyboardAvoidingView`/`KeyboardAwareScrollView` de `react-native-keyboard-controller`, **nunca** o `KeyboardAvoidingView`
  do React Native (no Android edge-to-edge ele não faz nada).
- **Sem teclado personalizado:** valores e números usam o teclado do aparelho (`MoneyField`/`Input` com
  `keyboardType="number-pad"`), mesmo que o protótipo desenhe um teclado próprio.
- **Campos:** sempre `Input` (texto centrado, rótulo de uma linha). No máximo 2 campos por linha; valor em dinheiro em
  linha própria. Telas estreitas (360 dp) são o caso de teste.
- **Respiro e alinhamento:** nada encosta em borda, linha divisória ou outro elemento. Linha de lista com divisória tem
  `minHeight` **e** `paddingVertical` (≥ `t.space[2]`). Botão numa linha com texto ou ícone usa `selfAlign="center"`
  (o padrão `start` gruda no topo da linha); o botão não encolhe nem quebra o rótulo (o texto ao lado é que quebra).
  Antes de entregar, confira a tela em 360 dp com textos longos.
- **Marcar/selecionar não mexe no layout:** chip, opção ou linha selecionável mantém a mesma largura e altura nos dois
  estados (reserve o espaço do check; esconda com opacidade). Nada de quebra de linha nova ao tocar.
- **Ação que grava várias coisas é tudo ou nada:** se uma parte falhar, desfaça a anterior (nada pela metade, nada
  duplicado ao tentar de novo) e o aviso de erro diz o motivo, não só "Não foi possível…".

## Decisões tomadas (não mudar sem motivo)

- Monorepo pnpm: `apps/app`, `packages/domain`, `supabase/`. Testes vitest em todos os pacotes; banco em Postgres real via PGlite.
- Bloqueio do app: o app **não** se esconde na lista de recentes e prints ficam liberados (usuário, 24/11/2026).
  Pendência futura opcional: esconder o conteúdo nos recentes (protótipo "Glife Bloqueio", seção 05).
- **Tags só pelo usuário** (27/11/2026): o app não cria tags nem mostra chips de tag no filtro das notas; para achar,
  busca-se `#nome` no campo de busca.
- **Nota é só nota** (usuário, 27/11/2026): sem tipos (devocional, diário); quem quiser põe uma tag à mão (`#devocional`).
  Nada de módulo, tela, modelo SOAP ou opção própria para devocional. A coluna `notes.kind` saiu na migração `20261130000001`.
- Hashes de commit citados antes de 23/11/2026 em `docs/arquivo/` são do histórico antigo (reescrito antes da publicação).

## Armadilhas conhecidas

- Expo muda a cada SDK: consulte https://docs.expo.dev/versions/v58.0.0/ e instale libs com `cd apps/app && npx expo install <pkg>`.
- Widgets Android: o primeiro toque num widget recém-colocado só acerta o tamanho (é do pacote; não executa a ação). No emulador,
  abra a janela de escrita com `input tap`: depois de `input keyevent` o aparelho sai do modo de toque e o teclado não abre.
- Reanimated 4.7 na web não registra entradas personalizadas (`Keyframe`, `withInitialValues`): o item fica invisível.
  Use `riseIn` de `@/shared/ui` (esmaece na web, sobe no Android).
- CLI do Supabase: `pnpm sb … --remote` (sem `--remote`, `db push` mira o Docker local). **Não** rode `pnpm sb config push`
  (o `config.toml` é de desenvolvimento); Auth do hospedado muda pela Management API, campo a campo. Contas de Auth: criar
  no projeto **GLIFE** (o usuário tem vários).
- Edge Functions que usam o import map (`@glife/domain/*`, `ai`, `zod`): publique com `pnpm sb functions deploy <nome> --import-map supabase/functions/deno.json` (sem a flag, o bundle falha com "Relative import path").
- QR do MFA do Supabase vem como data URL SVG sem viewBox: `svgFromDataUrl` trata.
- Arquivo de plataforma tem a mesma extensão do comum (`x.native.tsx` com `x.tsx`): o Metro acha `x.ts` antes de
  `x.native.tsx` e o Android fica com a versão da web, sem aviso (`tests/platformFiles.test.ts`).
- `prebuild` com lib nativa nova recria `android/`: reponha `local.properties` e o `buildStagingDirectory` (skill release-android).
- PowerSync web: o worker vem de `public/@powersync` (`pnpm --filter app powersync:assets`, roda no postinstall).
  `op-sqlite` fixo em ~18.2. No navegador embutido do app Claude o banco local não abre ("Client has already been
  closed": lá o shared worker não cria worker aninhado); teste o web no Chrome.
- Mudou o `sync-streams.yaml`? Republique pela CLI: `pnpm ps validate`, depois `pnpm ps deploy sync-config` (sem `--yes` é só prévia, mostra o que muda) e, **com o ok do dono do projeto**,
  `pnpm ps deploy sync-config --yes`. `pnpm ps destroy` é bloqueado; `stop`/`compact` exigem `--yes`. Sem token, use o
  painel (Glife → Production → Sync Streams; Validate → Deploy; cole, não digite).
- Toast: a ação é um `Text` com `onPress` (o `Pressable` não recebia o toque no web); some em 4 s nos testes pelo navegador.
- Telas de notas usam `goBack()`. Servidor estático simples dá 404 ao recarregar rotas: navegue a partir de `/`.
- Screenshots logo após trocar de aba pegam a transição: espere ~1 s.
- Testes de banco aplicam todas as migrações num PGlite novo: SQL incompatível quebra `pnpm test`.
- Windows: comandos na raiz `glife/`; avisos "LF will be replaced by CRLF" são inofensivos.
- Lib nativa nova (ex.: keyboard-controller): reinicie o dev server (o antigo não a encontra) e gere APK novo com
  `prebuild --clean`. Ao editar `build.gradle` pelo PowerShell, grave **sem BOM** (o Gradle recusa o arquivo).

## Comandos (na raiz `glife/`)

```bash
pnpm install          # dependências
pnpm web              # app no navegador
pnpm android          # app no Android (dev build)
pnpm lint             # ESLint + fronteiras + hex solto
pnpm typecheck        # tsc em todos os pacotes
pnpm test             # vitest: domain, app e banco (PGlite)
pnpm build:web        # export web (apps/app/dist)
pnpm sb <comando>     # CLI do Supabase com credenciais só deste projeto (.env.supabase.local)
pnpm ps <comando>     # CLI do PowerSync (pacote `powersync` fixo) com token e ids só deste projeto (.env.powersync.local)
pnpm ps fetch config  # lê a configuração publicada (ex.: comparar com supabase/powersync/sync-streams.yaml)
pnpm codex            # abre o Codex já no fluxo de retomada
cd apps/app && npx expo run:android --variant release   # APK local (receita do Windows na skill release-android)
deno check --config supabase/functions/deno.json supabase/functions/hello/index.ts
```
