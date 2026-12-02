# MCP do Glife (agenda e lembretes) — design

Data: 2026-12-02 · Status: aprovado pelo usuário em 2026-12-02

## Intenção

O dono do Glife quer falar com o Claude (claude.ai no computador e o app Claude no celular) e, pela conversa,
**listar, ver, criar, editar e excluir** eventos da agenda e lembretes do Glife. É um app pessoal, de um único usuário,
fora das lojas. O MCP é dele, só para ele.

## Metas, não-metas e anti-metas

- **Metas:** servidor MCP remoto (HTTP) que funcione como conector personalizado do claude.ai e, por consequência, no app
  Claude do celular; login pela conta do Glife (senha + código TOTP); ações: listar agenda por período, ver item, criar,
  editar, excluir (lixeira) e concluir/desfazer lembrete; o que o MCP grava aparece no app pela sincronização normal.
- **Não-metas (v1):** notas, finanças e demais módulos; apagar de vez (só lixeira); repetição de eventos/lembretes além do
  que as ferramentas atuais da IA já aceitam; outros usuários ou clientes OAuth além do Claude.
- **Anti-metas (falha mesmo que "funcione"):** enfraquecer o MFA para o app; usar `service_role` no MCP; qualquer cliente
  conseguir se registrar sozinho; conteúdo da agenda em logs, erros ou URLs; ref do projeto, IDs ou segredos no repositório
  (ele é público).

## Abordagens consideradas

- **A. Edge Function no Supabase + servidor OAuth 2.1 do Supabase (escolhida pelo usuário).** O MCP roda como função
  `mcp`; o login é o OAuth do próprio Supabase Auth, com página de consentimento no Glife web. Cada chamada usa o token do
  usuário, então o RLS vale. Mais trabalho (consentimento, configuração), mas mantém MFA e não cria serviço novo.
- **B. Edge Function com link secreto (sem login).** Rápido, mas quem tiver o link acessa a agenda e o MFA deixa de valer.
  Descartada por segurança.
- **C. Servidor fora do Supabase (ex.: Cloudflare Workers) com OAuth próprio.** Segurança parecida com A, mais um serviço,
  deploy e lugar com chaves. Sem ganho para um único usuário.

## Arquitetura

```
claude.ai / app Claude ──MCP (HTTP)──▶ Edge Function `mcp` ──PostgREST (token do usuário, RLS)──▶ events / reminders
        │                                                                                    │
        └─OAuth 2.1 (PKCE)─▶ Supabase Auth ─▶ Glife web `/oauth/consent` (entrar + MFA + aprovar)   └─ PowerSync ─▶ app
```

### 1. Servidor OAuth (Supabase Auth, beta)

- Ligar o servidor OAuth 2.1 no projeto hospedado (pela Management API/painel; **não** `pnpm sb config push`). No
  `config.toml` local: `[auth.oauth_server] enabled = true`, `authorization_url_path = "/oauth/consent"`,
  `allow_dynamic_registration = false`.
- **Cadastro dinâmico desligado.** Um único cliente OAuth cadastrado à mão (Authentication → OAuth Apps), confidencial
  (com segredo), redirect `https://claude.ai/api/mcp/auth_callback`. O claude.ai recebe client id e segredo nas opções
  avançadas do conector. Id e segredo ficam em `INFRA.local.md` e nos secrets da função, nunca no repositório.
- **Site URL** do Auth passa a ser o endereço do Glife web hospedado (Vercel ou Cloudflare Pages, a escolher pelo
  usuário); a página de consentimento fica em `<Site URL>/oauth/consent`. Conferir a lista de redirects permitidos.
- Conferir se o projeto assina JWT com chave assimétrica (necessário para validar por JWKS); se ainda for HS256,
  migrar as chaves de assinatura antes (tarefa do usuário no painel, com o passo a passo).
- *Decisão do Claude:* trocar o Site URL é de baixo risco: o app não usa `redirectTo`/links de e-mail (cadastro público
  desligado, login por senha + TOTP). Mesmo assim, o plano confere a lista de redirects e o login no Android depois da troca.

### 2. MFA no token (decisão em duas etapas)

Todas as tabelas têm política restritiva que exige `aal = 'aal2'`. A documentação não diz se o token OAuth herda o
`aal2` da sessão que aprovou; o exemplo mostra `aal1`.

- **Etapa 0 (primeira tarefa do plano):** fazer o fluxo uma vez e decodificar o token emitido. Se vier `aal2`, nada muda.
  *Decisão do Claude:* rodar primeiro no Supabase local (`supabase start` com Docker, OAuth ligado no `config.toml`, um
  cliente de teste e uma página de consentimento provisória no `pnpm web`), sem esperar a hospedagem. O resultado vale
  como indício; ele é reconfirmado no hospedado no teste ponta a ponta antes de considerar pronto.
- **Etapa 0, resultado local (2026-12-02):** sessão do usuário `aal2` → token OAuth emitido com `aal = aal1`,
  `amr = [oauth_provider/authorization_code]`, `client_id` do cliente, `iss = <url>/auth/v1`, validade 3600 s, ES256.
  **Vale o Plano B** (política "MFA ou cliente MCP confiável" e `MCP_REQUIRE_AAL2=false`). Reconfirmar no hospedado.
  Dependência (revisão final): a garantia de MFA fica na página de consentimento (só aprova com aal2) **e** no cliente
  ser confidencial com cadastro dinâmico desligado — o endpoint de aprovação do Supabase não exige aal2 por si. Conferir
  no hospedado se `approveAuthorization` recusa sessão aal1; se recusar, registrar aqui.
- **`requireAal2` de `_shared/auth.ts` não muda** em nenhum cenário: as outras funções continuam exigindo aal2. O MCP tem
  validador próprio.
- **Plano B, se vier `aal1`:** nova migração que troca a política restritiva "exige mfa" **só de `events` e `reminders`**
  por: `aal = 'aal2'` **ou** `client_id` está numa tabela privada de clientes confiáveis (`private.trusted_oauth_clients`,
  preenchida à mão no hospedado, nunca por migração com o id). A garantia de MFA passa a ser a página de consentimento,
  que só aprova com sessão `aal2`. Mexe em permissão: o usuário vê a migração antes de publicar (regra do AGENTS.md).
  Testes de banco (PGlite) cobrem: aal1 sem client_id bloqueado; aal1 com cliente desconhecido bloqueado; aal1 com
  cliente confiável liberado só nas duas tabelas e só nas linhas do dono.

### 3. Página de consentimento (Glife web)

- Rota `/oauth/consent` no próprio app (Expo Router, rota fina → `features/auth`), só na web; no Android mostra aviso.
- Fluxo: lê `authorization_id`; sem sessão `aal2` → vai para Entrar/Verificação e **volta** à rota com o mesmo
  `authorization_id`; com sessão → `supabase.auth.oauth.getAuthorizationDetails(id)`; se já consentido, segue o
  `redirect_url`; senão mostra o nome do cliente e o que ele poderá fazer ("ver, criar, editar e excluir eventos e
  lembretes") com **Permitir** / **Negar** (`approveAuthorization` / `denyAuthorization`) e redireciona.
- Tela nova: versão básica no design Cobalto (`AuthLayout`, `Card`, `Button`), **prototipagem registrada como
  pendente** (regra de telas novas).
- **Ajustes → Segurança → Conexões:** lista `getUserGrants()` e permite **Revogar** (`revokeGrant(clientId)`). Pequena
  seção numa tela existente, para cortar o acesso do Claude a qualquer momento.

### 4. Edge Function `mcp`

- Deno, **sem estado** (Streamable HTTP, uma requisição por chamada, sem sessão no servidor). `verify_jwt = false` no
  `config.toml` para a função (o desafio 401 e os metadados precisam responder sem token); a função valida o token ela
  mesma.
- **Validação do token** em toda chamada de ferramenta: assinatura pelo JWKS do projeto, `iss` =
  `https://<ref>.supabase.co/auth/v1`, `aud = authenticated`, `exp`, `client_id` = cliente do MCP (secret
  `MCP_OAUTH_CLIENT_ID`), e `aal` conforme o resultado da Etapa 0. Falha → 401 com `WWW-Authenticate` apontando para os
  metadados do recurso.
- **Metadados de recurso protegido** (RFC 9728) servidos pela própria função e citados no `WWW-Authenticate`, apontando
  o servidor de autorização do Supabase. Preferir `withOAuthProtectedResource()` + `withSupabase({ auth: 'user' })` de
  `@supabase/server` se funcionarem no Deno do Supabase; senão implementar à mão (é pouco código).
- **Acesso aos dados:** `supabase-js` com o token do usuário no `Authorization` (PostgREST + RLS). **Nunca** `service_role`.
- **Ferramentas = as da IA do Glife.** Reaproveitar `AGENDA_AI_TOOLS` de `@glife/domain/agenda` (nomes, descrições e
  esquemas Zod): `agenda_list`, `event_create`, `event_update`, `event_trash`, `reminder_create`, `reminder_update`,
  `reminder_complete`, `reminder_trash`. Diferença: o app usa apelidos (`e1`, `r1`) por conversa; o MCP não guarda
  estado, então usa os UUIDs (o builder adapta o campo de id ou cria uma variante dos esquemas no domínio). Acrescentar
  `event_get` e `reminder_get` se o `agenda_list` não devolver os campos completos. Validar e montar as linhas com as
  regras do domínio (`newEvent`, `applyEventPatch`, `newReminder`, `applyReminderPatch`, `completeReminder`,
  `uncompleteReminder`, `agendaBetween`), iguais às do app.
- **Desfazer conclusão (decisão do usuário, 2026-12-02):** nova ferramenta `reminder_uncomplete` `{reminder, date, time?}`
  em `AGENDA_AI_TOOLS`, valendo **para a Glife IA do app e para o MCP**. O app ganha o executor correspondente em
  `features/agenda/ai` (usa `uncompleteReminder`), com testes, como as demais.
- **Sem máscara (decisão do usuário, 2026-12-02):** o MCP devolve UUIDs e o texto real (títulos, locais, notas). A regra
  de apelidos/mascaramento de `ai/aliases.ts` continua valendo para a IA do app (DeepSeek), não para o MCP. Os logs
  continuam sem conteúdo.
- **Excluir = lixeira:** `deleted_at = now()`; o item some da agenda e pode ser restaurado na Lixeira do app. Ferramentas
  de exclusão marcadas como destrutivas nas anotações MCP, para o Claude pedir confirmação.
- **Datas e fuso:** o domínio trabalha com datas de calendário e horas 'HH:MM' de parede; "hoje" calculado em
  `America/Sao_Paulo` (o mesmo critério da `ai-agent`).
- **Logs:** só código/motivo (padrão da `ai-agent`), nunca título, notas ou datas. Limite de tamanho do corpo e de
  itens devolvidos.

### 5. Sincronização

O MCP grava direto no Postgres; o PowerSync entrega ao app. Se o app tiver uma edição pendente offline do mesmo item,
vale a última gravação (mesmo comportamento de dois aparelhos). Aceito para v1.

## Tarefas do usuário (vão para `PENDENCIAS.md`)

1. Hospedar o Glife web (Vercel ou Cloudflare Pages) e informar o endereço.
2. Ligar o servidor OAuth e cadastrar o cliente (com o passo a passo), conferir chaves assimétricas.
3. Publicar a função e os secrets (comandos prontos) e, se o Plano B valer, aprovar a migração.
4. Adicionar o conector no claude.ai (URL da função + client id/segredo), autorizar e testar no celular.

## Testes

- Domínio: esquemas/variante com UUID (vitest).
- Função: testes Deno/vitest do validador de token (assinatura, iss, aud, exp, client_id, aal), do 401 com
  `WWW-Authenticate`, e de cada ferramenta com um cliente PostgREST falso.
- Banco (se Plano B): testes PGlite das políticas, listados acima.
- Consentimento: testes da lógica (sem sessão → volta com o id; já consentido → segue; negar → redirect com erro).
- Ponta a ponta manual: conector no claude.ai, criar/editar/concluir/excluir e ver no app.

## Deixado ao construtor

Biblioteca MCP para Deno (SDK oficial com transporte web padrão, ou alternativa leve), organização dos arquivos da
função, forma exata da variante de esquemas com UUID, textos da tela de consentimento, nome da branch.
