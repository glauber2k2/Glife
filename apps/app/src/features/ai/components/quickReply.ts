// O que o balão do botão da Glife IA mostra depois de um pedido por voz, lido da conversa (que vive na raiz):
// pensando (com o texto que já chegou), pergunta ("Confirmar?" ou a da ferramenta, como "Guardar na memória?"),
// resposta com os cartões (ação feita com Desfazer/Refazer, número ou lista) ou erro.
import type { AiAsk, AiDisplay } from '@glife/domain/ai';
import type { UIMessage } from 'ai';

import type { AiActionEntry } from '../executor';

/** Um cartão da resposta e, se for uma ação gravada aqui, o registro dela (para Desfazer/Refazer). */
export interface QuickCard {
  display: AiDisplay;
  entry: AiActionEntry | null;
  /** false em cartão de conversa reaberta: só "Desfazer" (ver redoPolicy) */
  redoable?: boolean;
}

export type QuickView =
  | { kind: 'waiting'; text: string }
  | { kind: 'reply'; text: string; cards: QuickCard[] }
  | { kind: 'confirm'; summary: string; ask: AiAsk | null }
  | { kind: 'error'; message: string };

export interface QuickInput {
  messages: readonly UIMessage[];
  /** quantas mensagens a conversa tinha quando o pedido foi feito */
  from: number;
  busy: boolean;
  pending: { summary: string; ask?: AiAsk } | null;
  error: string | null;
  cardsOf: (message: UIMessage) => QuickCard[];
  unmask: (text: string) => string;
}

export function quickView({ messages, from, busy, pending, error, cardsOf, unmask }: QuickInput): QuickView {
  if (pending) return { kind: 'confirm', summary: pending.summary, ask: pending.ask ?? null };
  // o pedido entra na conversa quando a IA fica livre: até lá, só espera
  const asked = messages.findIndex((m, i) => i >= from && m.role === 'user');
  if (asked < 0) return error ? { kind: 'error', message: error } : { kind: 'waiting', text: '' };

  const replies = messages.slice(asked + 1).filter((m) => m.role === 'assistant');
  const text = replies
    .flatMap((m) => m.parts)
    .map((p) => (p.type === 'text' ? p.text.trim() : ''))
    .filter(Boolean)
    .join('\n\n');
  const shown = text ? unmask(text) : '';
  const cards = replies.flatMap(cardsOf);

  if (busy) return { kind: 'waiting', text: shown };
  if (error && !shown && !cards.length) return { kind: 'error', message: error };
  return { kind: 'reply', text: shown || 'Pronto.', cards };
}
