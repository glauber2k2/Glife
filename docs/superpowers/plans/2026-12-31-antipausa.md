# Antipausa: plano de implementação

> Execução nesta sessão, na `main`, com superpowers:executing-plans e TDD.

**Meta:** o Supabase e o PowerSync do plano grátis recebem uso real quatro vezes por dia, e o app mostra se isso está acontecendo.
**Desenho:** `docs/superpowers/specs/2026-12-31-senhas-design.md` (seção "Antipausa", etapa 0). **Protótipo:** tela "Servidores ativos".
**Arquitetura:** um Worker agendado (`apps/vigia`) entra com uma conta-robô, abre uma conexão curta no PowerSync e grava o sinal pela função
SQL `keep_alive`. O app lê os sinais por `server_signals` e calcula o estado com funções puras em `domain/servers`.

## Regras que valem em todas as tarefas
- Nada é aplicado ou publicado em servidor sem o ok do dono: migração, Worker, conta-robô, segredos e site.
- Repositório público: nenhum endereço, e-mail ou id. Segredos só no Worker; o id da conta-robô entra à mão no banco.
- A conta-robô é `aal1`: não lê nem grava tabela nenhuma. `server_signals` exige `aal2`.
- O Worker registra só etapa e código HTTP, nunca resposta, token ou e-mail.
- Agenda `0 */6 * * *`; falta de sinal conta a partir de 48 h; mudanças no banco são só acréscimos.

## Foco de revisão
1. PowerSync fora e Supabase no ar: o sinal do Supabase é gravado mesmo assim, com `powersync_ok = false`.
2. Função ainda não existe no servidor (app novo, banco antigo): a tela diz que o vigia não está ligado, sem erro nem aviso.
3. Celular sem internet por dias: não avisa que o servidor parou.
4. Conta-robô repetindo a chamada: não enche a tabela.
5. Conexão do PowerSync que nunca responde: o Worker desiste no prazo.

## Tarefa 1: banco
Arquivos: `supabase/migrations/20261231000001_antipausa.sql`, `supabase/tests/keepAlive.test.ts`.
Produz: `public.keep_alive(powersync_ok boolean) returns void` e
`public.server_signals() returns table (at timestamptz, powersync_ok boolean)`.
- [x] Testes: robô grava; outro usuário e robô sem cadastro recebem 42501; `anon` não executa; duas chamadas em 10 min viram uma linha;
  linhas com mais de 60 dias somem; dono lê com `aal2`; `aal1` recebe 42501; ninguém lê as tabelas direto.
- [x] Migração; `pnpm --filter @glife/supabase test`; commit.

## Tarefa 2: vigia
Arquivos: `apps/vigia/{package.json,tsconfig.json,wrangler.jsonc,README.md,src/index.ts,src/watch.ts,tests/watch.test.ts}`.
Produz: `watch(env: WatchEnv, deps?: WatchDeps): Promise<WatchResult>`, com `WatchResult = { supabase: boolean; powersync: boolean; problems: string[] }`.
Ordem: entrar, PowerSync, `keep_alive`, sair. Só rota `scheduled`, sem endereço público.
- [x] Testes: caminho feliz (URLs, cabeçalhos, corpo); PowerSync 401 e prazo estourado gravam `false`; login recusado para tudo;
  `keep_alive` recusado; fecha a conexão; nenhum segredo nos problemas.
- [x] Código; testes e typecheck; commit.

## Tarefa 3: regras do app
Arquivos: `packages/domain/src/servers/{index,model}.ts` e `__tests__/servers.test.ts`.
Produz: `parseSignals(raw: unknown): Signal[]`, `serverHealth(signals, now): ServerHealth`, `signalGrid(signals, now): GridDay[]`,
`signalText(at, now): string`, `serverNotifications(signals, now): AppNotification[]`.
- [x] Testes com os limites de 48 h, sem sinal nenhum, só o PowerSync parado, quadro de 7 dias × 4; commit.

## Tarefa 4: tela Servidores
Arquivos: `features/settings/{data/serverSignals.ts,hooks/ServersData.tsx,screens/ServersScreen.tsx}`, rota `ajustes/servidores.tsx`,
linha em `SettingsScreen`, fonte `servers` em `NotificationsData`, provedor em `_layout.tsx`, `routeMotion`.
- [x] Testes: leitura, função ausente, sem internet, servidor fora, cópia local, preferência de aviso; movimento da rota.
- [x] Tela conferida em celular e computador, claro e escuro; commit.

## Tarefa 5: fechamento
- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, revisão do conjunto, `PENDENCIAS.md`, `STATUS.md`; commit.
- [ ] Pedir ao dono: criar a conta-robô e autorizar banco, Worker e versão nova do app.
