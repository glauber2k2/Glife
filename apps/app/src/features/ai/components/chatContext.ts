// Contexto da conversa (protótipo Bíblia, 06/12/2026): o chip no topo diz sobre o que é a conversa, as sugestões
// de "Experimente pedir" mudam com ele, e o trecho anexado vai junto só uma vez por conversa.
import { parseAttachmentPart } from '@glife/domain/ai';

import type { AiContext, PromptAttachment } from '@/shared/lib/aiPrompt';

export type SuggestionIcon = 'idea' | 'compass' | 'heart' | 'link' | 'scroll' | 'target' | 'calendar' | 'note' | 'bell';

export interface Suggestion {
  label: string;
  icon: SuggestionIcon;
}

const PASSAGE: Suggestion[] = [
  { label: 'Explique em palavras simples', icon: 'idea' },
  { label: 'Qual é o contexto?', icon: 'compass' },
  { label: 'Como aplicar hoje?', icon: 'heart' },
  { label: 'Onde mais a Bíblia fala disso?', icon: 'link' },
];
const BIBLE: Suggestion[] = [
  { label: 'O que é graça?', icon: 'idea' },
  { label: 'Resuma o livro de Romanos', icon: 'scroll' },
  { label: 'Versículos para ansiedade', icon: 'heart' },
  { label: 'Monte um plano de leitura para mim', icon: 'target' },
];
const GENERAL: Suggestion[] = [
  { label: 'O que tenho na agenda hoje?', icon: 'calendar' },
  { label: 'Crie uma nota com as ideias de hoje', icon: 'note' },
  { label: 'Me lembre de beber água às 15h', icon: 'bell' },
];

export function contextSuggestions(context: AiContext | null): Suggestion[] {
  if (!context) return GENERAL;
  return context.attachments.length ? PASSAGE : BIBLE;
}

export function contextChipLabel(context: AiContext): string {
  return context.detail ? `${context.label} · ${context.detail}` : context.label;
}

type MessageLike = { role: string; parts: readonly { type: string; text?: string }[] };

/** Anexos do contexto que esta conversa ainda não recebeu (pelo nome do anexo). */
export function pendingContextAttachments(context: AiContext | null, messages: readonly MessageLike[]): PromptAttachment[] {
  if (!context?.attachments.length) return [];
  const sent = new Set<string>();
  for (const m of messages) {
    if (m.role !== 'user') continue;
    for (const p of m.parts) {
      const a = p.type === 'text' && p.text ? parseAttachmentPart(p.text) : null;
      if (a) sent.add(a.name);
    }
  }
  return context.attachments.filter((a) => !sent.has(a.name));
}
