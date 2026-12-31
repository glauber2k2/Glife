// Leva ao banco o que foi tocado nos widgets. Puro: as ações chegam prontas de cada feature.
import { isRepositoryError } from '@glife/domain/core';

import type { QueuedAction } from '@/shared/widgets';

export interface WidgetActions {
  completeReminder: (id: string, date: string, time?: string) => Promise<void>;
  eatMeal: (id: string, date: string, time: string) => Promise<void>;
  markRead: (planId: string, refs: readonly string[], on: string) => Promise<void>;
  addItem: (listId: string, id: string, name: string) => Promise<void>;
  capture: (id: string, text: string) => Promise<void>;
  setInCart: (id: string, on: boolean) => Promise<void>;
  uncheckAll: (listId: string) => Promise<void>;
}

function run({ action: a }: QueuedAction, on: WidgetActions): Promise<void> {
  switch (a.type) {
    case 'reminder':
      return on.completeReminder(a.id, a.date, a.time);
    case 'meal':
      return on.eatMeal(a.id, a.date, a.time);
    case 'plan':
      return on.markRead(a.planId, a.refs, a.date);
    case 'add':
      return on.addItem(a.listId, a.id, a.name);
    case 'capture':
      return on.capture(a.id, a.text);
    case 'item':
      return on.setInCart(a.id, a.on);
    case 'uncheck':
      return on.uncheckAll(a.listId);
  }
}

/** true = saiu da fila. Banco ocupado: tenta depois. Item excluído ou regra recusada: descarta e avisa. */
export async function deliver(q: QueuedAction, on: WidgetActions, failed: (e: unknown) => void): Promise<boolean> {
  try {
    await run(q, on);
    return true;
  } catch (e) {
    if (isRepositoryError(e) && e.code === 'unavailable') return false;
    failed(e);
    return true;
  }
}
