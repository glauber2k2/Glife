# Open Finance (MeuPluggy) — design

Data: 28/11/2026 · Protótipo aprovado: `docs/prototipos/open-finance/` (telas `of-aviso`, `of-entrada`, `of-revisar`, `of-config`).

## Intenção

O usuário quer parar de lançar gastos à mão. Cada movimentação do banco (Nubank agora; Mercado Pago e Inter depois)
chega sozinha ao Glife, gera um aviso no celular e vira um lançamento com a data e a conta certas: o que o Glife
identificar vem preenchido e o usuário só ajusta e completa. Quando a movimentação bate com algo já previsto (conta
fixa, recorrente, fatura), o Glife marca como pago sozinho.

Fonte: MeuPluggy (gratuito para uso pessoal, até 5 conexões, atualização a cada 24 h, autorização de 1 ano,
itens não listáveis pela API: o itemId é colado à mão). Endpoint de transações: `GET /v2/transactions`
(o `/transactions` antigo some em 31/12/2026).

## Objetivos

- Fila **Para revisar**: tudo que vem do banco entra numa fila separada; nada mexe em saldo, fatura ou orçamento
  até o usuário confirmar. A mesma movimentação nunca entra duas vezes.
- **Novo lançamento pré-preenchido** a partir da fila (valor, tipo, conta/cartão, data da compra, descrição
  entendida, categoria sugerida, parcelas informadas pelo banco), com selos "do banco"/"editado".
- **Aprender categoria** por estabelecimento (chave normalizada do texto do banco).
- **Pago automaticamente**: valor exato + um único previsto compatível na mesma conta, data a até 5 dias → confirma
  o previsto com a data real; pagamento de fatura com valor igual ao que falta de uma única fatura fechada → registra
  o pagamento. Quase igual (±10 % ou mais de um candidato) → vai para a fila com sugestão "Parece …". Tudo com Desfazer.
- **Avisos** locais: aviso imediato quando a fila cresce ou algo é pago sozinho; conferência em segundo plano
  (Android decide o intervalo, ≥ 15 min) para avisar com o app fechado.
- **Ajustes → Open Finance**: conectar (colar itemId → buscar contas → ligar cada conta do banco a uma conta do
  Glife → data inicial, padrão hoje), ver estado, renovar, desconectar, escolhas do que o Glife faz sozinho.

## Não objetivos

- Push de servidor/Firebase. Leitura das notificações do Android (fica para uma fase futura, alimentando a mesma fila).
- Forçar atualização no banco (o MeuPluggy recusa). Importar histórico antigo por padrão.
- iOS. Pagamentos/Pix iniciados pelo Glife.

## Antiobjetivos (falha mesmo funcionando)

- Lançamento duplicado ou saldo alterado sem confirmação (exceto o "pago automaticamente" estrito, sempre desfazível).
- Client secret, itemId de outra pessoa ou dados bancários em repositório, logs, URLs ou mensagens de erro.
- Qualquer usuário do Glife conseguir ler dados bancários do dono das credenciais da Pluggy.

## Abordagens consideradas

- **A) Fila de revisão (escolhida pelo usuário).** Webhook → Edge Function grava `bank_imports` → PowerSync → app.
- B) Lançar direto como previsto: "previsto" já significa conta futura; poluiria saldo esperado. Recusada.
- C) Buscar só ao abrir o app: não avisa com o app fechado. Recusada.
- Aviso: conferência em segundo plano + aviso local (escolhido) × push via Firebase (custo de configuração sem ganho,
  já que o banco atualiza 1×/dia).

## Desenho

### Banco (migração nova)

Todas com o padrão do projeto (`vida_apply_standard`, publicação `powersync`, consulta no `sync-streams.yaml`,
FKs compostas, centavos inteiros, `deleted_at`).

- `bank_connections`: `provider` ('pluggy'), `item_id` (texto, único por usuário entre vivos), `bank_name`,
  `import_from date`, `status` ('active' | 'error' | 'expired' | 'disconnected'), `status_detail` (texto curto, sem
  dado sensível), `consent_expires_at`, `last_sync_at`.
- `bank_account_links`: `connection_id` (FK composta, cascade), `provider_account_id` (único por usuário entre vivos),
  `kind` ('checking' | 'savings' | 'credit_card'), `name`, `number_hint` (≤ 8, ex. "4821"), `account_id`
  (FK composta para `accounts`, `on delete set null`).
- `bank_imports`: `connection_id`, `link_id` (FK composta, set null), `provider_tx_id` (único por usuário),
  `date`, `amount_cents > 0`, `direction` ('debit' | 'credit'), `description_raw` (≤ 300), `merchant_key` (≤ 80),
  `provider_category` (≤ 80, nulo), `installment_index`/`installment_count` (juntos ou nulos, ≤ 120),
  `status` ('pending' | 'launched' | 'discarded' | 'auto_paid'), `transaction_id` (referência leve, sem FK),
  `resolved_at`. Índice `(user_id, status, date)`.
- `merchant_rules`: `merchant_key` (único por usuário entre vivos), `category_id` (FK composta, set null),
  `description` (≤ 200).

As preferências "avisar", "pagar sozinho" e "lembrar categoria" ficam no aparelho (AsyncStorage, como tema e
visibilidade do dinheiro), porque quem executa é o aparelho.

### Servidor (Edge Functions)

Secrets: `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `PLUGGY_WEBHOOK_TOKEN` (header próprio),
`PLUGGY_WEBHOOK_SIGNING_SECRET` (opcional; quando presente, `X-Pluggy-Signature` é obrigatório),
`PLUGGY_OWNER_USER_IDS` (lista de UUIDs autorizados a usar as funções; ninguém mais usa as credenciais do dono).

- `pluggy-sync` (JWT do usuário, aal2, usuário na lista do dono). Ações (Zod):
  - `accounts {itemId}` → lista contas do item (id, tipo, nome, últimos dígitos). Sem gravar nada.
  - `connect {itemId, bankName, importFrom, links: [{providerAccountId, kind, name, numberHint, accountId|null}]}` →
    cria/reativa `bank_connections` + `bank_account_links` e puxa as transações desde `importFrom`.
  - `pull {connectionId}` → relê da Pluggy desde `max(import_from, last_sync_at − 3 dias)` e insere o que faltar
    (rede de segurança se um webhook falhar; não força atualização no banco).
- `pluggy-webhook` (`verify_jwt = false`): só POST; confere `x-glife-webhook-token` em tempo constante e, se
  configurada, a assinatura (`t.corpo`, HMAC-SHA256, |agora − t| ≤ 5 min). Responde 2XX rápido e processa em
  `EdgeRuntime.waitUntil`. Eventos: `transactions/created|updated` → busca pela API por `accountId` +
  `createdAtFrom` (a URL é montada pelo servidor, nunca seguida do corpo) e insere; `transactions/deleted` → marca
  como descartadas as importações ainda pendentes; `item/error|updated|deleted` → atualiza estado e `last_sync_at`.
  Item desconhecido → 200 sem efeito. Nada do corpo vai para log.
- Gravação: service role, `insert … on conflict (user_id, provider_tx_id) do nothing`; ignora movimentação anterior
  a `import_from` e contas não ligadas.
- Domain compartilhado (`@glife/domain/finance`, entrada nova no import map): `mapPluggyTransaction` (Zod do formato
  da Pluggy → rascunho de importação; tipo DEBIT = saída, CREDIT = entrada; valor absoluto em centavos;
  parcelas de `creditCardMetadata`), `merchantKey(raw)`.

### Regras puras (domain `finance/bankImport.ts`)

- `merchantKey`: maiúsculas, sem acento, remove prefixos de adquirente/Pix/parcela/números longos, colapsa espaços,
  ≤ 80; Pix usa o nome do recebedor.
- `friendlyName(raw)`: nome legível para a descrição sugerida.
- `suggestCategory(import, rules, categories)`: regra aprendida > mapa da categoria da Pluggy > nada; devolve a origem.
- `prefillFromImport(import, link, rules, categories, accounts)` → valores iniciais do Novo lançamento.
- `matchPlanned(import, link, plannedItems, invoices)` → `{kind:'auto', item}` | `{kind:'invoice', cardId, month}` |
  `{kind:'suggest', item}` | `{kind:'none'}` com os critérios dos objetivos.

### App

- `features/finance/data`: tabelas no schema local + rótulos; repositório local das quatro tabelas.
- Tela **Para revisar** (`/financas/revisar`) e bloco de entrada em Finanças e no Hoje (somem com a fila vazia).
- `NewEntrySheet`: `NewEntryPreset` ganha os campos de pré-preenchimento e selos; ao salvar a partir da fila, marca a
  importação como `launched` com o `transaction_id` e grava/atualiza a `merchant_rules` (se "Lembrar" ligado), tudo
  ou nada.
- Executor de "pago automaticamente" no aparelho (ao chegar importação pendente com dados carregados), idempotente:
  confirma via `settlePlanned`/`payInvoice` e marca `auto_paid`; Desfazer reverte os dois.
- Avisos: `NoticeScheduler.showNow` (nativo; web no-op); `/financas/revisar` entra nas rotas seguras.
  Conferência em segundo plano com `expo-background-task` + `expo-task-manager` (lib nativa → APK novo): lê a
  contagem de pendentes criadas depois do último aviso direto no Supabase com a sessão guardada e mostra um aviso.
- **Ajustes → Open Finance** (`/ajustes/open-finance`), injetada como slot na tela de Ajustes.

### Segurança

Funções exigem aal2 e usuário na lista do dono; webhook com token + assinatura; corpo validado por Zod; limites de
tamanho; nenhum dado bancário em log ou erro; secrets só nas Edge Functions; o app nunca vê o client secret.

## Ficou para o construtor

Nomes internos, divisão de arquivos, textos finos de UI conforme o protótipo, mapa de categorias da Pluggy → categorias
padrão do Glife, e os testes (domain, banco PGlite, handlers das funções, schema local, rotas de aviso).

## Publicação (com o ok do usuário)

`db push`, deploy das duas funções (com `--import-map`), secrets, sync-config do PowerSync, cadastro do webhook no
painel da Pluggy e APK novo (lib nativa).
