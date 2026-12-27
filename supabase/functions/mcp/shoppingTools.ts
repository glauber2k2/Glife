// Executores da lista de compras no MCP. O "Comprei" (que gera o gasto) fica só no app.
import { listSummary, type ShoppingItemPatch, type ShoppingListDraft, type ShoppingListPatch, type ShoppingRepository } from '@glife/domain/finance';
import { RepositoryError } from '@glife/domain/core';

import { publicRow, renamed, type McpExecutor } from './toolKit.ts';

const COLUMNS = { category: 'category_id' };

export function createShoppingMcpTools(shopping: ShoppingRepository): Record<string, McpExecutor> {
  return {
    async shopping_list(input) {
      const { list } = input as { list?: string };
      const { lists, items } = await shopping.snapshot();
      const wanted = lists.filter((l) => !list || l.id === list);
      if (list && !wanted.length) throw new RepositoryError('not_found');
      return {
        lists: wanted.map((l) => {
          const own = items.filter((i) => i.list_id === l.id);
          const { pending, totalCents, approx } = listSummary(own);
          return { ...publicRow(l), pending, total_cents: totalCents, total_is_partial: approx, items: own.map(publicRow) };
        }),
      };
    },
    async shopping_list_create(input) {
      return publicRow(await shopping.createList(renamed(input as object, COLUMNS) as unknown as ShoppingListDraft));
    },
    async shopping_list_update(input) {
      const { list, ...patch } = input as { list: string };
      return publicRow(await shopping.updateList(list, renamed(patch, COLUMNS) as ShoppingListPatch));
    },
    async shopping_list_trash(input) {
      await shopping.removeList((input as { list: string }).list);
      return { ok: true };
    },
    async shopping_items_add(input) {
      const { list, items } = input as { list: string; items: { name: string }[] };
      return { items: (await shopping.addItems(list, items)).map(publicRow) };
    },
    async shopping_item_update(input) {
      const { item, ...patch } = input as { item: string };
      return publicRow(await shopping.updateItem(item, renamed(patch, {}) as ShoppingItemPatch));
    },
    async shopping_item_move(input) {
      const { item, list } = input as { item: string; list: string };
      return publicRow(await shopping.moveItem(item, list));
    },
    async shopping_items_trash(input) {
      await shopping.removeItems([...new Set((input as { items: string[] }).items)]);
      return { ok: true };
    },
  };
}
