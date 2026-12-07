// Canal de pedidos para a Glife IA. Quem pede (botão central, detalhe do ativo…) não conhece a feature da IA:
// deixa o pedido aqui e a conversa, montada na raiz, pega e envia. O texto nunca vai pela URL.

/** Texto extraído de um arquivo anexado (o arquivo em si não sai do aparelho). */
export interface PromptAttachment {
  name: string;
  text: string;
  /** o texto foi cortado no limite */
  truncated?: boolean;
}

export interface AiPrompt {
  text: string;
  attachments?: readonly PromptAttachment[];
  /** pedido falado (a conversa mostra "Por voz") */
  voice?: boolean;
}

export interface PromptBus {
  ask(prompt: AiPrompt): void;
  /** Pega o pedido pendente (uma vez só). */
  take(): AiPrompt | null;
  subscribe(listener: () => void): () => void;
}

export function createPromptBus(): PromptBus {
  let pending: AiPrompt | null = null;
  const listeners = new Set<() => void>();
  return {
    ask(prompt) {
      if (!prompt.text.trim() && !prompt.attachments?.length) return;
      pending = prompt;
      for (const l of listeners) l();
    },
    take() {
      const p = pending;
      pending = null;
      return p;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** O canal do app. */
export const aiPrompts = createPromptBus();

/** Sobre o que a conversa está (ex.: o capítulo aberto no leitor): vira um chip na conversa e vai junto no pedido. */
export interface AiContext {
  /** "Romanos 8" ou "Romanos 8:28–30" */
  label: string;
  /** ao lado do rótulo no chip (ex.: a sigla da tradução) */
  detail?: string;
  /** muda as sugestões da conversa */
  topic: 'bible';
  attachments: readonly PromptAttachment[];
}

export interface ContextStore {
  get(): AiContext | null;
  set(context: AiContext | null): void;
  subscribe(listener: () => void): () => void;
}

export function createContextStore(): ContextStore {
  let current: AiContext | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(context) {
      current = context;
      for (const l of listeners) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** O contexto da conversa do app. */
export const aiContext = createContextStore();
