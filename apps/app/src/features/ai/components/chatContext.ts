// Contexto da conversa (protótipo Bíblia, 06/12/2026): o chip no topo diz sobre o que é a conversa e o trecho
// anexado vai junto só uma vez por conversa.
import { matchBibleCommands, parseAttachmentPart, type BibleCommand } from '@glife/domain/ai';

import type { AiContext, PromptAttachment } from '@/shared/lib/aiPrompt';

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

/** Comandos "/" sugeridos para o texto do campo: só na conversa da Bíblia. */
export function chatCommands(context: AiContext | null, text: string): BibleCommand[] {
  return context?.topic === 'bible' ? matchBibleCommands(text) : [];
}
