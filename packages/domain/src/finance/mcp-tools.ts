// Ferramentas de finanças, investimentos e compras para o servidor MCP (conector do Claude). Ids são os UUIDs reais,
// dinheiro em centavos e objetos estritos. "Excluir" manda para a lixeira. Contas e categorias são só leitura.
import { z } from 'zod';

import { mcpLine as line, mcpPatch, mcpTool as tool, type McpToolDefinition } from '../ai/mcp.ts';
import { daysBetween } from '../time/index.ts';
import { isoDateSchema, monthSchema } from './calendar.ts';
import { ASSET_INSTITUTION_MAX, ASSET_KINDS, ASSET_NAME_MAX, ASSET_NOTES_MAX, ASSET_RATE_MAX, LIQUIDITIES, MOVEMENT_KINDS, MOVEMENT_NOTES_MAX, QTY_SCALE } from './investments.ts';
import { TX_DESCRIPTION_MAX, TX_STATUSES, TX_TYPES, positiveCents } from './model.ts';
import { centsSchema } from './money.ts';
import { SHOPPING_ITEM_NAME_MAX, SHOPPING_LIST_NAME_MAX, SHOPPING_QUANTITY_MAX } from './shopping.ts';

export const MCP_BATCH_MAX = 100;
export const MCP_RANGE_MAX_DAYS = 366;

const id = z.uuid();
const ids = z.array(id).min(1).max(MCP_BATCH_MAX);
const limit = z.number().int().min(1).max(200).default(100);
const allowDuplicates = z.boolean().default(false);
const READ = { readOnly: true };
const TRASH = { destructive: true };

const range = <T extends z.ZodType<{ from: string; to: string }>>(schema: T) =>
  schema
    .refine((r) => daysBetween(r.from, r.to) >= 0, 'O início é depois do fim.')
    .refine((r) => daysBetween(r.from, r.to) <= MCP_RANGE_MAX_DAYS, `No máximo ${MCP_RANGE_MAX_DAYS} dias.`);

const DUPLICATES =
  'Prováveis repetidos (mesma conta, data, valor e direção de algo já registrado, inclusive proventos e previstos) NÃO são gravados e voltam em "duplicates": mostre ao usuário. ' +
  'Só use allow_duplicates depois que ele confirmar que não são repetidos, reenviando apenas esses itens.';

// ---------- Finanças ----------

const transactionFields = {
  type: z.enum(TX_TYPES),
  amount_cents: positiveCents,
  date: isoDateSchema,
  account: id,
  to_account: id.nullable(),
  category: id.nullable(),
  description: line(TX_DESCRIPTION_MAX),
  status: z.enum(TX_STATUSES),
  invoice_month: monthSchema.nullable(),
};
const newTransactionInput = z.strictObject({
  ...transactionFields,
  to_account: transactionFields.to_account.optional(),
  category: transactionFields.category.optional(),
  description: transactionFields.description.default(''),
  status: z.enum(['confirmed', 'planned']).default('confirmed'),
  invoice_month: transactionFields.invoice_month.optional(),
});

export const FINANCE_MCP_TOOLS: readonly McpToolDefinition[] = [
  tool('finance_accounts_list', 'Lista contas, caixinhas e cartões com id e saldo em centavos (no cartão, balance_cents é a dívida). Use antes de lançar, para achar a conta certa.', z.strictObject({ include_archived: z.boolean().default(false) }), READ),
  tool('finance_categories_list', 'Lista as categorias de despesa e receita com id. Use antes de lançar, para escolher a categoria.', z.strictObject({ include_archived: z.boolean().default(false) }), READ),
  tool(
    'transactions_list',
    `Lista lançamentos entre duas datas (até ${MCP_RANGE_MAX_DAYS} dias), do mais novo ao mais antigo. "query" procura na descrição. "total" diz quantos existem além do limite.`,
    range(z.strictObject({ from: isoDateSchema, to: isoDateSchema, account: id.optional(), category: id.optional(), type: z.enum(TX_TYPES).optional(), query: z.string().trim().max(100).optional(), limit })),
    READ,
  ),
  tool(
    'transactions_create',
    `Registra de 1 a ${MCP_BATCH_MAX} lançamentos de uma vez (ex.: um extrato): se um for inválido, nenhum entra. amount_cents é sempre positivo, em centavos; o sentido vem de "type". ` +
      'expense e income levam "category" (opcional); transfer (entre contas próprias, inclusive caixinha) leva "to_account". Pagamento de fatura é transfer para o cartão, com invoice_month (AAAA-MM). ' +
      `Compra no cartão: account é o cartão, e a fatura é calculada pela data se invoice_month faltar. ${DUPLICATES}`,
    z.strictObject({ transactions: z.array(newTransactionInput).min(1).max(MCP_BATCH_MAX), allow_duplicates: allowDuplicates }),
  ),
  tool('transaction_update', 'Altera um lançamento pelo id. Mande só o que muda. Para confirmar um previsto, status "confirmed".', mcpPatch('transaction', transactionFields)),
  tool('transactions_trash', 'Manda lançamentos para a lixeira do Glife (todos ou nenhum). Desfaz com transactions_restore.', z.strictObject({ transactions: ids }), TRASH),
  tool('transactions_restore', 'Tira lançamentos da lixeira. Parcelas da mesma compra voltam juntas: mande todos os ids.', z.strictObject({ transactions: ids })),
];

// ---------- Investimentos ----------

const quantity = z
  .number()
  .positive()
  .refine((q) => Number.isSafeInteger(Math.round(q * QTY_SCALE)) && Math.round(q * QTY_SCALE) > 0, 'Quantidade inválida.');
const assetFields = {
  name: line(ASSET_NAME_MAX).min(1),
  kind: z.enum(ASSET_KINDS),
  institution: line(ASSET_INSTITUTION_MAX),
  notes: z.string().trim().max(ASSET_NOTES_MAX),
  /** código na bolsa ou id da moeda */
  quote_symbol: z.string().trim().max(60).nullable(),
  maturity_date: isoDateSchema.nullable(),
  rate_label: line(ASSET_RATE_MAX).min(1).nullable(),
  liquidity: z.enum(LIQUIDITIES).nullable(),
};
const movementFields = {
  kind: z.enum(MOVEMENT_KINDS),
  amount_cents: centsSchema,
  quantity: quantity.nullable(),
  date: isoDateSchema,
  account: id.nullable(),
  notes: line(MOVEMENT_NOTES_MAX),
};

export const INVESTMENT_MCP_TOOLS: readonly McpToolDefinition[] = [
  tool('investments_list', 'Lista os ativos com id, código e posição (investido, valor atual, cotas, rendimentos). Use antes de registrar proventos, para achar o ativo certo.', z.strictObject({ include_closed: z.boolean().default(true) }), READ),
  tool(
    'investment_asset_create',
    'Cadastra um ativo. stocks, reits (FIIs) e crypto exigem quote_symbol (ex.: PETR4, HGLG11, bitcoin). "opening" registra o que o usuário já tem: vira o primeiro aporte (quantity obrigatória em ações, FIIs e cripto).',
    z.strictObject({
      ...assetFields,
      institution: assetFields.institution.optional(),
      notes: assetFields.notes.optional(),
      quote_symbol: assetFields.quote_symbol.optional(),
      maturity_date: assetFields.maturity_date.optional(),
      rate_label: assetFields.rate_label.optional(),
      liquidity: assetFields.liquidity.optional(),
      opening: z.strictObject({ invested_cents: positiveCents, current_cents: positiveCents.optional(), quantity: quantity.optional(), date: isoDateSchema, account: id.nullable().optional() }).optional(),
    }),
  ),
  tool('investment_asset_update', 'Altera um ativo pelo id. Mande só o que muda.', mcpPatch('asset', assetFields)),
  tool('investment_asset_trash', 'Manda um ativo e todos os movimentos dele para a lixeira. Devolve movement_ids, necessários para restaurar.', z.strictObject({ asset: id }), TRASH),
  tool('investment_asset_restore', 'Tira um ativo da lixeira, com os movimentos indicados (movement_ids devolvidos ao excluir).', z.strictObject({ asset: id, movement_ids: z.array(id).max(4000).default([]) })),
  tool(
    'investment_movements_list',
    `Lista movimentos (contribution = aporte, withdrawal = resgate, income = provento ou rendimento, quote = valor atual informado) entre duas datas (até ${MCP_RANGE_MAX_DAYS} dias), do mais novo ao mais antigo.`,
    range(z.strictObject({ from: isoDateSchema, to: isoDateSchema, asset: id.optional(), kind: z.enum(MOVEMENT_KINDS).optional(), limit })),
    READ,
  ),
  tool(
    'investment_movements_create',
    `Registra de 1 a ${MCP_BATCH_MAX} movimentos de uma vez (ex.: proventos de um print): se um for inválido, nenhum entra. Dividendo, JCP ou rendimento de FII recebido = income, com o valor líquido, a data do pagamento e "account" = conta onde caiu (soma no saldo dela; NÃO lance também como receita). ` +
      'income sem conta = rendimento que ficou dentro do ativo. Aporte e resgate de ações, FIIs e cripto exigem quantity (cotas). ' +
      `${DUPLICATES} Se o repetido for um lançamento comum (existing.kind = "transaction"), ofereça trocar: excluir o lançamento e registrar o provento no ativo.`,
    z.strictObject({
      movements: z
        .array(z.strictObject({ asset: id, ...movementFields, quantity: movementFields.quantity.optional(), account: movementFields.account.optional(), notes: movementFields.notes.optional() }))
        .min(1)
        .max(MCP_BATCH_MAX),
      allow_duplicates: allowDuplicates,
    }),
  ),
  tool('investment_movement_update', 'Altera um movimento pelo id. Mande só o que muda. Para trocar de ativo, exclua e registre de novo.', mcpPatch('movement', movementFields)),
  tool('investment_movement_trash', 'Manda um movimento para a lixeira.', z.strictObject({ movement: id }), TRASH),
  tool('investment_movement_restore', 'Tira um movimento da lixeira.', z.strictObject({ movement: id })),
];

// ---------- Compras ----------

const itemFields = {
  name: line(SHOPPING_ITEM_NAME_MAX).min(1),
  quantity: z.number().int().min(1).max(SHOPPING_QUANTITY_MAX),
  unit_price_cents: positiveCents.nullable(),
  /** já no carrinho (marcado) */
  in_cart: z.boolean(),
  /** volta à lista depois de cada compra */
  always: z.boolean(),
};

export const SHOPPING_MCP_TOOLS: readonly McpToolDefinition[] = [
  tool('shopping_list', 'Mostra as listas de compras com os itens (quantidade, preço, se está no carrinho).', z.strictObject({ list: id.optional() }), READ),
  tool('shopping_list_create', 'Cria uma lista de compras. "category" é a categoria de despesa do gasto (opcional).', z.strictObject({ name: line(SHOPPING_LIST_NAME_MAX).min(1), category: id.nullable().optional() })),
  tool('shopping_list_update', 'Renomeia uma lista ou troca a categoria dela.', mcpPatch('list', { name: line(SHOPPING_LIST_NAME_MAX).min(1), category: id.nullable() })),
  tool('shopping_list_trash', 'Manda uma lista e os itens dela para a lixeira.', z.strictObject({ list: id }), TRASH),
  tool(
    'shopping_items_add',
    `Põe de 1 a ${MCP_BATCH_MAX} itens numa lista: entram todos ou nenhum.`,
    z.strictObject({
      list: id,
      items: z
        .array(z.strictObject({ name: itemFields.name, quantity: itemFields.quantity.optional(), unit_price_cents: itemFields.unit_price_cents.optional(), always: itemFields.always.optional() }))
        .min(1)
        .max(MCP_BATCH_MAX),
    }),
  ),
  tool('shopping_item_update', 'Altera um item pelo id. Mande só o que muda. in_cart true marca como pego. Para mudar de lista use shopping_item_move.', mcpPatch('item', itemFields)),
  tool('shopping_item_move', 'Leva um item para outra lista (volta a pendente).', z.strictObject({ item: id, list: id })),
  tool('shopping_items_trash', 'Manda itens para a lixeira: todos ou nenhum.', z.strictObject({ items: ids }), TRASH),
];
