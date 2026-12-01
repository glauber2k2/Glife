// O que o balão do botão da Glife IA mostra depois de um pedido por voz, lido da conversa (que vive na raiz):
// digitando (com o texto que já chegou), resposta, "Confirmar?", ação feita (com Desfazer) ou erro.
import type { UIMessage } from 'ai';

import type { AiActionEntry } from '../executor';

export type QuickView =
  | { kind: 'waiting'; text: string }
  | { kind: 'reply'; text: string }
  | { kind: 'confirm'; summary: string }
  | { kind: 'done'; text: string; entries: AiActionEntry[] }
  | { kind: 'error'; message: string };

export interface QuickInput {
  messages: readonly UIMessage[];
  /** quantas mensagens a conversa tinha quando o pedido foi feito */
  from: number;
  busy: boolean;
  pendingSummary: string | null;
  error: string | null;
  actions: Readonly<Record<string, AiActionEntry>>;
  unmask: (text: string) => string;
}

const callIdOf = (p: UIMessage['parts'][number]) => (p.type.startsWith('tool-') ? (p as { toolCallId?: string }).toolCallId : undefined);

export function quickView({ messages, from, busy, pendingSummary, error, actions, unmask }: QuickInput): QuickView {
  if (pendingSummary) return { kind: 'confirm', summary: pendingSummary };
  // o pedido entra na conversa quando a IA fica livre: até lá, só espera
  const asked = messages.findIndex((m, i) => i >= from && m.role === 'user');
  if (asked < 0) return error ? { kind: 'error', message: error } : { kind: 'waiting', text: '' };

  const parts = messages.slice(asked + 1).filter((m) => m.role === 'assistant').flatMap((m) => m.parts);
  const text = parts
    .map((p) => (p.type === 'text' ? p.text.trim() : ''))
    .filter(Boolean)
    .join('\n\n');
  const shown = text ? unmask(text) : '';
  const entries = parts.map((p) => callIdOf(p)).flatMap((id) => (id && actions[id] ? [actions[id]] : []));

  if (busy) return { kind: 'waiting', text: shown };
  if (error && !shown && !entries.length) return { kind: 'error', message: error };
  if (entries.length) return { kind: 'done', text: shown, entries };
  return { kind: 'reply', text: shown || 'Pronto.' };
}
