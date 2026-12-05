// Porta compartilhada do Glife IA em `shared/`: permite que módulos como a Bíblia conversem com o Glife sem sair
// da tela e sem importar `features/ai`. Implementada pelo `AiChatProvider` na raiz.
import { createContext, useContext, type ReactNode } from 'react';

import type { PromptAttachment } from './aiPrompt';

export interface GlifeChatAction {
  id: string;
  summary: string;
  undone: boolean;
}

export interface GlifeChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions: readonly GlifeChatAction[];
}

export interface GlifePendingConfirm {
  summary: string;
  answer(yes: boolean): void;
}

export interface GlifeVoiceSession {
  finish(): Promise<string>;
  cancel(): void;
}

export interface GlifeChatPort {
  messages: readonly GlifeChatMessage[];
  status: 'ready' | 'submitted' | 'streaming' | 'error';
  error: string | null;
  pending: GlifePendingConfirm | null;
  send(text: string, attachments?: readonly PromptAttachment[]): void;
  stop(): void;
  clearError(): void;
  undo(actionId: string): Promise<{ ok: boolean; reason?: string }>;
  startVoice(
    onText: (text: string) => void,
    onFail: (message: string) => void,
  ): Promise<{ status: 'ok' | 'denied' | 'unavailable'; session?: GlifeVoiceSession }>;
}

const GlifeChatPortContext = createContext<GlifeChatPort | null>(null);

export function GlifeChatPortProvider({ port, children }: { port: GlifeChatPort | null; children: ReactNode }) {
  return <GlifeChatPortContext.Provider value={port}>{children}</GlifeChatPortContext.Provider>;
}

export function useGlifeChatPort(): GlifeChatPort | null {
  return useContext(GlifeChatPortContext);
}
