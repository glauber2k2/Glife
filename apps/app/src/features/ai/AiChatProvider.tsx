// A conversa da Glife IA vive na raiz: sair da tela /ia não perde a conversa, e os pedidos deixados no canal
// (botão central, detalhe do ativo…) são enviados aqui assim que a IA está livre.
import { parseAttachmentPart } from '@glife/domain/ai';
import type { UIMessage } from 'ai';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { aiPrompts } from '@/shared/lib/aiPrompt';
import { GlifeChatPortProvider, type GlifeChatAction, type GlifeChatMessage, type GlifeChatPort } from '@/shared/lib/glifeChatPort';

import { voice } from './data/speech';
import { useAgentChat } from './hooks/useAgentChat';

export type AiChat = ReturnType<typeof useAgentChat>;

const Ctx = createContext<AiChat | null>(null);

export function AiChatProvider({ sessionKey, children }: { sessionKey: string | null; children: ReactNode }) {
  const chat = useAgentChat(sessionKey);
  // pedido deixado por outra conta não vale para esta
  useEffect(() => () => void aiPrompts.take(), [sessionKey]);
  const [asked, setAsked] = useState(0);
  useEffect(() => aiPrompts.subscribe(() => setAsked((n) => n + 1)), []);

  const busy = chat.status === 'submitted' || chat.status === 'streaming' || chat.pending !== null;
  const { send, clearError } = chat;
  useEffect(() => {
    if (busy) return;
    const prompt = aiPrompts.take();
    if (!prompt) return;
    clearError();
    void send(prompt.text, prompt.attachments, { voice: prompt.voice });
  }, [asked, busy, send, clearError]);

  const port = useMemo<GlifeChatPort>(() => {
    const messages: GlifeChatMessage[] = chat.messages.map((m) => {
      const parts = m.parts as readonly UIMessage['parts'][number][];
      if (m.role === 'user') {
        const text = parts
          .map((p) => (p.type === 'text' && !parseAttachmentPart(p.text) ? p.text : ''))
          .join('')
          .trim();
        return { id: m.id, role: 'user', text, actions: [] };
      }
      const text = parts
        .map((p) => (p.type === 'text' ? chat.unmask(p.text) : ''))
        .join('')
        .trim();
      const actions: GlifeChatAction[] = [];
      for (const p of parts) {
        if (!p.type.startsWith('tool-')) continue;
        const callId = (p as { toolCallId?: string }).toolCallId;
        const entry = callId ? chat.actions[callId] : undefined;
        if (entry) actions.push({ id: entry.id, summary: entry.summary, undone: entry.undone_at !== null });
      }
      return { id: m.id, role: 'assistant', text, actions };
    });

    return {
      messages,
      status: chat.status,
      error: chat.error,
      pending: chat.pending,
      send: (text, attachments) => {
        chat.clearError();
        void chat.send(text, attachments);
      },
      stop: chat.stop,
      clearError: chat.clearError,
      undo: async (actionId) => {
        const entry = Object.values(chat.actions).find((a) => a.id === actionId);
        if (!entry) return { ok: false, reason: 'Ação não encontrada.' };
        return chat.undo(entry);
      },
      startVoice: (onText, onFail) => voice.start(onText, onFail),
    };
  }, [chat]);

  return (
    <Ctx.Provider value={chat}>
      <GlifeChatPortProvider port={port}>{children}</GlifeChatPortProvider>
    </Ctx.Provider>
  );
}

export function useAiChat(): AiChat {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAiChat fora do AiChatProvider');
  return v;
}
