// Conversas com o Glife salvas e sincronizadas (protótipo de 04/12/2026, "Conversas antigas"). Uma conversa nasce na
// primeira mensagem; cada vez da conversa grava as mensagens novas de uma vez (tudo ou nada).
import { z } from 'zod';

import { guardRules, newId, nowIso, parseOrThrow, repositoryErrorOf, softDelete, stampUpdate, type BaseEntity, type ErrorListener, type Listener, type RowStore, type Unsubscribe } from '../core/index.ts';
import { addDays, daysBetween, localNow, type IsoDate } from '../time/index.ts';
import { AI_ICONS, type AiDisplay, type AiIcon } from './display.ts';

export const CONVERSATION_TITLE_MAX = 60;
export const PREVIEW_MAX = 200;
const FALLBACK_TITLE = 'Conversa com o Glife';

export interface AiConversation extends BaseEntity {
  title: string;
  icon: AiIcon;
  preview: string;
  last_message_at: string;
}

export interface AiMessageRow extends BaseEntity {
  conversation_id: string;
  seq: number;
  role: 'user' | 'assistant';
  /** JSON das partes (AI SDK), com o texto já desmascarado */
  parts: string;
  voice: boolean;
  /** JSON dos cartões mostrados */
  cards: string;
}

export type AiConversationRows = { ai_conversations: AiConversation; ai_messages: AiMessageRow };
export const AI_CONVERSATION_TABLES = ['ai_conversations', 'ai_messages'] as const;

export interface NewAiMessage {
  role: 'user' | 'assistant';
  parts: readonly unknown[];
  voice: boolean;
  cards: readonly AiDisplay[];
}

export interface AppendInput {
  /** null = conversa nova */
  conversationId: string | null;
  title?: string;
  icon?: AiIcon;
  preview: string;
  messages: readonly NewAiMessage[];
}

const conversationFields = z.object({ title: z.string().trim().min(1).max(120), icon: z.enum(AI_ICONS), preview: z.string().max(PREVIEW_MAX) });
/** Limites de uma mensagem gravada (JSON das partes e dos cartões); o app corta antes de gravar. */
export const AI_MESSAGE_PARTS_MAX = 200_000;
export const AI_MESSAGE_CARDS_MAX = 20_000;

const messageFields = z.object({ role: z.enum(['user', 'assistant']), parts: z.string().max(AI_MESSAGE_PARTS_MAX), cards: z.string().max(AI_MESSAGE_CARDS_MAX) });

export interface AiConversationsRepository {
  /** Vivas, da mais recente para a mais antiga. */
  list(): Promise<AiConversation[]>;
  messages(conversationId: string): Promise<AiMessageRow[]>;
  /** Grava as mensagens (e cria a conversa se preciso) numa transação; devolve o id da conversa. */
  append(input: AppendInput): Promise<string>;
  remove(conversationId: string): Promise<void>;
  watch(listener: Listener<AiConversation[]>, onError?: ErrorListener): Unsubscribe;
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
export const previewOf = (text: string) => oneLine(text).slice(0, PREVIEW_MAX);

/** A primeira pergunta numa linha, cortada na palavra (com "…") até 60 letras. */
export function conversationTitle(text: string): string {
  const line = oneLine(text);
  if (!line) return FALLBACK_TITLE;
  if (line.length <= CONVERSATION_TITLE_MAX) return line;
  const cut = line.slice(0, CONVERSATION_TITLE_MAX - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 20 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?-]+$/, '')}…`;
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const localDate = (iso: string): IsoDate => localNow(new Date(iso)).date;

/** Grupos da lista: Hoje, Ontem, Esta semana (últimos 7 dias) e depois por mês ("Novembro", "Novembro de 2025"). */
export function groupConversations(list: readonly AiConversation[], today: IsoDate, dateOf: (iso: string) => IsoDate = localDate): { label: string; items: AiConversation[] }[] {
  const groups: { label: string; items: AiConversation[] }[] = [];
  const yesterday = addDays(today, -1);
  for (const c of list) {
    const d = dateOf(c.last_message_at);
    const label =
      d === today
        ? 'Hoje'
        : d === yesterday
          ? 'Ontem'
          : daysBetween(d, today) < 7 && d < today
            ? 'Esta semana'
            : `${MONTHS[Number(d.slice(5, 7)) - 1]}${d.slice(0, 4) === today.slice(0, 4) ? '' : ` de ${d.slice(0, 4)}`}`;
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(c);
    else groups.push({ label, items: [c] });
  }
  return groups;
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function searchConversations(list: readonly AiConversation[], query: string): AiConversation[] {
  const q = fold(query.trim());
  if (!q) return [...list];
  return list.filter((c) => fold(`${c.title} ${c.preview}`).includes(q));
}

const byRecent = (a: AiConversation, b: AiConversation) => (a.last_message_at < b.last_message_at ? 1 : a.last_message_at > b.last_message_at ? -1 : 0);

export function createAiConversationsRepository(store: RowStore<AiConversationRows>, userId: string, clock?: () => Date): AiConversationsRepository {
  const list = async () => (await store.listAlive('ai_conversations')).sort(byRecent);
  const messages = async (id: string) => (await store.listAliveBy('ai_messages', 'conversation_id', id)).sort((a, b) => a.seq - b.seq);

  return {
    list,
    messages,
    append: (input) =>
      guardRules(async () => {
        const now = nowIso(clock);
        return store.transaction(async (tx) => {
          let conversation = input.conversationId ? await tx.get('ai_conversations', input.conversationId) : null;
          if (input.conversationId && (!conversation || conversation.deleted_at !== null)) conversation = null;
          const preview = previewOf(input.preview);
          if (conversation) {
            conversation = stampUpdate(conversation, { preview: preview || conversation.preview, last_message_at: now }, clock);
          } else {
            const fields = parseOrThrow(conversationFields, { title: input.title ?? FALLBACK_TITLE, icon: input.icon ?? 'chat', preview });
            conversation = { ...fields, id: input.conversationId ?? newId(), user_id: userId, last_message_at: now, created_at: now, updated_at: now, deleted_at: null };
          }
          await tx.put('ai_conversations', conversation);
          const id = conversation.id;
          const existing = await tx.listAliveBy('ai_messages', 'conversation_id', id);
          let seq = existing.reduce((max, m) => Math.max(max, m.seq), 0);
          for (const m of input.messages) {
            const fields = parseOrThrow(messageFields, { role: m.role, parts: JSON.stringify(m.parts), cards: JSON.stringify(m.cards) });
            seq += 1;
            await tx.put('ai_messages', { ...fields, conversation_id: id, seq, voice: m.voice, id: newId(), user_id: userId, created_at: now, updated_at: now, deleted_at: null });
          }
          return id;
        });
      }),
    remove: (id) =>
      guardRules(async () => {
        await store.transaction(async (tx) => {
          const c = await tx.get('ai_conversations', id);
          if (!c || c.deleted_at !== null) return;
          await tx.put('ai_conversations', softDelete(c, clock));
          for (const m of await tx.listAliveBy('ai_messages', 'conversation_id', id)) await tx.put('ai_messages', softDelete(m, clock));
        });
      }),
    watch: (listener, onError) =>
      store.watch(
        () => void list().then(listener, (e) => onError?.(repositoryErrorOf(e))),
        (e) => onError?.(repositoryErrorOf(e)),
      ),
  };
}
