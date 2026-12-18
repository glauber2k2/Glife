// Para onde leva o toque no cartão de uma ação da Glife IA: o item que ela criou ou alterou, a lixeira de notas ou os
// ajustes da IA (memória). Ação desfeita, lixeira da agenda e o que não tem tela própria não levam a lugar nenhum.
import type { AiActionEntry } from '../executor';

export type ActionTarget =
  | { kind: 'item'; type: 'note' | 'event' | 'reminder'; id: string }
  | { kind: 'route'; href: '/lixeira' | '/ia/ajustes' };

const OPENABLE = new Set(['note', 'event', 'reminder']);

export function actionTarget(entry: AiActionEntry | null): ActionTarget | null {
  const touch = entry && entry.undone_at === null ? entry.touches[0] : undefined;
  if (!touch) return null;
  if (touch.entity === 'memory') return { kind: 'route', href: '/ia/ajustes' };
  if (touch.kind === 'trash') return touch.entity === 'note' ? { kind: 'route', href: '/lixeira' } : null;
  if (OPENABLE.has(touch.entity)) return { kind: 'item', type: touch.entity as 'note' | 'event' | 'reminder', id: touch.id };
  return null;
}
