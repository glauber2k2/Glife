# MCP de finanças, investimentos, compras e dieta (27/12/2026)

Situação: aprovado pelo dono em 27/12/2026.

## Por quê
O dono quer mandar ao Claude o print de um extrato e ter os lançamentos registrados no Glife, e o print dos proventos
recebidos e ter cada um registrado no ativo certo. Também pediu listar, editar e excluir em finanças, investimentos,
lista de compras e dieta. O app é de uso pessoal, com um só usuário.

## Metas
- Um print vira uma gravação só: entra tudo ou não entra nada.
- Mandar o mesmo print duas vezes não duplica.
- As regras são as do app (`packages/domain`), sem cópia no servidor.

## Fora do escopo (decisão de quem desenhou)
- Criar, editar ou excluir contas, categorias, recorrências, orçamentos e metas de alocação. Contas e categorias são só lidas.
- O botão "Comprei" da lista de compras (gera gasto): continua no app.
- Apagar de vez: excluir sempre manda para a lixeira.
- Guardar o print: o Claude lê a imagem e o Glife recebe só os dados.

## Anti-metas
- Usar `service_role` no MCP, ou afrouxar o MFA para o app ou para outros clientes OAuth.

## Abordagens
- **A. Função no banco que grava o lote numa transação: escolhida pelo dono.** Pede migração; serve a todos os repositórios.
- B. Gravar linha a linha pelo PostgREST: sem migração, mas uma queda no meio deixa o extrato pela metade.
- C. Só operações de uma linha: seguro, mas não atende ao extrato.

## Banco (uma migração)
1. **`public.mcp_put_rows(rows jsonb)`**, `security invoker` e `search_path = ''`: recebe `[{table, row}]` em ordem e faz
   insert/update por `id`, tudo na mesma transação. Lista fixa de tabelas graváveis; qualquer outra é erro. Execução só
   para `authenticated`. O RLS de dono continua valendo. Limite de linhas por chamada.
2. **Acesso do conector.** O token do conector vem `aal1`, e hoje só `events` e `reminders` aceitam o cliente confiável
   (`20261207000001`). A política "exige mfa ou mcp" passa a valer também em:
   - leitura e gravação: `transactions`, `investment_assets`, `investment_movements`, `shopping_lists`, `shopping_items`,
     `meal_plans`, `meals`, `diet_goals`, `notes`, `note_folders`;
   - só leitura: `accounts` e `categories` (gravar segue exigindo `aal2`).
   - Todo o resto (conexões bancárias, IA, Bíblia, orçamentos etc.) segue exigindo `aal2`.
   - Notas entram porque as ferramentas foram publicadas sem essa liberação; em 27/12 o conector devolvia listas vazias.
     Causa provável, a confirmar depois de publicar.

**Efeito na segurança:** quem controlar a conta do Claude com o conector ligado poderá ler e alterar esses dados sem o
segundo fator. A proteção que resta é o consentimento feito com MFA e o cliente OAuth confidencial.

## Servidor
- `FinanceStore` sobre o PostgREST: `transaction(fn)` acumula os `put`, as leituras dentro dela enxergam o que já foi
  acumulado, e o lote segue no fim por `mcp_put_rows`. Erro em `fn` = nada gravado. `watch*` não existem no servidor.
- Dieta usa o `RowStore` atual.
- `handler.ts` passa a despachar por um registro de módulos, no lugar do `if` entre agenda e notas.
- Leitura paginada onde o total pode passar do limite de linhas do PostgREST (`transactions`, `investment_movements`):
  saldo não pode sair de lista cortada.

## Ferramentas
Ids são UUIDs reais, valores em centavos, objetos estritos (igual a agenda e notas).

| Módulo | Ferramentas |
|---|---|
| Finanças | `finance_accounts_list` (com saldo), `finance_categories_list`, `transactions_list`, `transactions_create` (lote até 100), `transaction_update`, `transactions_trash`, `transactions_restore` |
| Investimentos | `investments_list` (posição por ativo), `investment_asset_create`, `_update`, `_trash`, `_restore`, `investment_movements_list`, `investment_movements_create` (lote até 100), `investment_movement_update`, `_trash`, `_restore` |
| Compras | `shopping_list` (listas e itens), `shopping_list_create`, `_update`, `_trash`, `shopping_items_add` (lote), `shopping_item_update` (nome, quantidade, preço, carrinho), `shopping_item_move`, `shopping_items_trash` |
| Dieta | `diet_list` (plano, metas e registros do período), `meal_plan_create`, `_update`, `_trash`, `meal_log_create`, `_update`, `_trash`, `diet_goals_set` |

## Repetidos
- Provável repetido = mesma conta, data, valor e direção (entrou/saiu). Conta por quantidade: dois cafés iguais no mesmo
  dia entram os dois; se um já existe, só um entra.
- Lançamento previsto (`planned`) também conta: o Claude confirma o existente em vez de criar outro.
- **Extrato × proventos:** provento com conta já entra no saldo dela. O extrato traz o mesmo crédito, então a checagem
  cruza `transactions` com `investment_movements` nos dois sentidos.
- Provento sem conta compara ativo, data e valor.
- Os repetidos voltam na resposta (`duplicates`) e não são gravados; os demais entram. `allow_duplicates: true` força,
  e a descrição da ferramenta manda perguntar ao usuário antes.
- **Limite conhecido:** a fila do Open Finance não é consultada. Numa conta conectada ao banco, o que veio pelo print
  ainda pode aparecer na fila do app para lançar.

## Instruções ao Claude (no `initialize`)
Consultar contas, categorias e ativos antes de lançar; nunca inventar conta, ativo ou data ilegível (perguntar);
pagamento de fatura e movimento entre contas próprias são transferência; ao fim, dizer o que entrou e o que foi repetido.

## Testes
- Banco (PGlite): lote desfaz tudo se uma linha falha; tabela fora da lista recusada; linha de outro dono recusada;
  matriz de acesso (`aal1` sem cliente, desconhecido, confiável, `aal2`) em cada tabela liberada e nas que seguem fechadas.
- Store: leitura vê o que foi acumulado; erro não grava; paginação.
- Ferramentas: criar, listar, editar e excluir por módulo; reenvio do mesmo extrato; dois iguais no mesmo dia; provento
  que também está no extrato.

## Fica com quem constrói
Formato exato das respostas, limites de período e divisão dos arquivos.
