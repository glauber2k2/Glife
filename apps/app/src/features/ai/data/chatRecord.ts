// O que gravar da conversa do Glife (puro, sem banco): as mensagens concluídas que ainda não foram salvas, só com o
// texto (o do Glife desmascarado: o livro de apelidos não sobrevive à conversa) e os cartões mostrados. Conversa nova
// ganha título (1ª pergunta) e ícone (módulo do 1º cartão).
import { AI_MESSAGE_CARDS_MAX, AI_MESSAGE_PARTS_MAX, clampDisplay, conversationTitle, parseAttachmentPart, type AiDisplay, type AiIcon, type NewAiMessage } from '@glife/domain/ai';
import type { UIMessage } from 'ai';

export interface ChatRecordInput {
  messages: readonly UIMessage[];
  /** ids das mensagens já gravadas */
  saved: ReadonlySet<string>;
  isNew: boolean;
  unmask: (text: string) => string;
  /** cartão mostrado para a chamada de ferramenta (ação, número ou lista), se houver */
  cardOf: (toolCallId: string) => AiDisplay | null;
  /** ids das mensagens do usuário que vieram da voz */
  voice: ReadonlySet<string>;
}

export interface ChatRecord {
  ids: string[];
  messages: NewAiMessage[];
  title?: string;
  icon?: AiIcon;
  preview: string;
}

type Part = UIMessage['parts'][number];
const isTool = (p: Part) => p.type.startsWith('tool-') || p.type === 'dynamic-tool';
const DONE = new Set(['output-available', 'output-error', 'output-denied']);
const settled = (m: UIMessage) => m.parts.every((p) => !isTool(p) || DONE.has((p as { state?: string }).state ?? ''));

const textOf = (m: UIMessage, unmask: (t: string) => string): string =>
  m.parts
    .map((p) => (p.type === 'text' ? (m.role === 'assistant' ? unmask(p.text) : p.text) : ''))
    .join('')
    .trim();

type TextPart = { type: 'text'; text: string };

/** Corta o texto para o JSON das partes caber no limite (senão a gravação falha e a conversa nunca mais salva). */
function fitParts(parts: TextPart[]): TextPart[] {
  if (JSON.stringify(parts).length <= AI_MESSAGE_PARTS_MAX) return parts;
  const out: TextPart[] = [];
  // folga para aspas, chaves e escapes do JSON
  let room = AI_MESSAGE_PARTS_MAX - 1000;
  for (const p of parts) {
    if (room <= 0) break;
    const text = p.text.length * 2 > room ? p.text.slice(0, Math.floor(room / 2)) : p.text;
    room -= JSON.stringify(text).length + 32;
    out.push({ type: 'text', text });
  }
  return out;
}

/** Cartões com textos no limite e só os que cabem no JSON da mensagem (os primeiros ficam). */
function fitCards(cards: AiDisplay[]): AiDisplay[] {
  const out: AiDisplay[] = [];
  for (const c of cards.map(clampDisplay)) {
    if (JSON.stringify([...out, c]).length > AI_MESSAGE_CARDS_MAX) break;
    out.push(c);
  }
  return out;
}

const iconOf = (card: AiDisplay): AiIcon => (card.kind === 'list' ? (card.rows[0]?.module ?? 'calendar') : card.module);

export function chatRecord(input: ChatRecordInput): ChatRecord | null {
  const fresh = input.messages.filter((m) => (m.role === 'user' || m.role === 'assistant') && !input.saved.has(m.id) && settled(m));
  if (!fresh.length) return null;
  const ids: string[] = [];
  const messages: NewAiMessage[] = [];
  for (const m of fresh) {
    const parts = fitParts(m.parts.flatMap((p) => (p.type === 'text' ? [{ type: 'text' as const, text: m.role === 'assistant' ? input.unmask(p.text) : p.text }] : [])));
    const cards = fitCards(m.role === 'assistant' ? m.parts.flatMap((p) => (isTool(p) ? [input.cardOf((p as { toolCallId: string }).toolCallId)].filter((c): c is AiDisplay => c !== null) : [])) : []);
    ids.push(m.id);
    if (!parts.some((p) => p.text.trim()) && !cards.length) continue;
    messages.push({ role: m.role as 'user' | 'assistant', parts, voice: m.role === 'user' && input.voice.has(m.id), cards });
  }
  const last = [...fresh].reverse().find((m) => textOf(m, input.unmask));
  const preview = last ? textOf(last, input.unmask) : '';
  if (!input.isNew) return { ids, messages, preview };
  const firstUser = input.messages.find((m) => m.role === 'user');
  const question = firstUser
    ? firstUser.parts
        .map((p) => (p.type === 'text' && !parseAttachmentPart(p.text) ? p.text : ''))
        .join(' ')
        .trim()
    : '';
  const firstCard = messages.flatMap((m) => m.cards)[0];
  return { ids, messages, preview, title: conversationTitle(question), icon: firstCard ? iconOf(firstCard) : 'chat' };
}
