// Conversa com o Glife IA: useChat (AI SDK) com o transporte seguro; as ferramentas que o modelo pede são
// executadas aqui no aparelho (executor + política), e o resultado volta ao modelo automaticamente. Cada conversa
// tem seu livro de apelidos (ids e dados pessoais nunca saem do aparelho). A conversa é gravada (sincronizada) a cada
// resposta concluída e pode ser reaberta das "Conversas antigas"; o perfil (jeito, contexto, memórias) vai em cada pedido.
import { useChat } from '@ai-sdk/react';
import { AiToolError, attachmentPart, createAliasBook, parseDisplays, type AiAsk, type AiDisplay, type AiProfile } from '@glife/domain/ai';
import { newId } from '@glife/domain/core';
import { localNow } from '@glife/domain/time';
import type { UIMessage } from 'ai';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { aiContext, type PromptAttachment } from '@/shared/lib/aiPrompt';
import { LatestBox } from '@/shared/lib/latestBox';

import { useAiDataMaybe } from '../AiDataProvider';
import { useAiTools } from '../AiToolsProvider';
import { createTurnGate, createWriteCounter, shouldAutoSend, toolCallsExceeded } from '../conversation';
import { agentConnection } from '../data/agentConnection';
import { createAgentTransport } from '../data/agentTransport';
import type { QuickCard } from '../components/quickReply';
import { canRedo } from '../data/redoPolicy';
import { chatRecord } from '../data/chatRecord';
import { buildProfile } from '../data/profile';
import { executeToolCall, type AiActionEntry } from '../executor';

export interface PendingConfirm {
  summary: string;
  /** Pergunta própria da ferramenta (ex.: "Guardar na memória?"); sem ela, "Confirmar?". */
  ask?: AiAsk;
  answer: (yes: boolean) => void;
}

/** Ao reabrir, só as últimas mensagens voltam para a conversa (o resto fica nas "Conversas antigas"). */
export const REOPEN_MESSAGES_MAX = 40;

/** A Edge Function responde erros como JSON `{ error }`; o transporte os entrega como texto da mensagem. */
export function agentErrorText(error: Error | undefined): string | null {
  if (!error) return null;
  try {
    const parsed = JSON.parse(error.message) as { error?: unknown };
    if (typeof parsed.error === 'string') return parsed.error;
  } catch {
    // não é JSON: mensagem do próprio app ou do provedor
  }
  return error.message || 'O Glife IA não respondeu. Tente de novo.';
}

/** Conversa aberta: id (o mesmo da linha gravada e do registro de ações) e as mensagens com que ela começou. */
interface Opened {
  id: string;
  initial: UIMessage[];
  /** cartões salvos das mensagens reabertas, por id da mensagem */
  savedCards: Record<string, AiDisplay[]>;
  /** já existe no banco (reaberta ou já gravada uma vez) */
  stored: boolean;
  /** mensagens do usuário que vieram da voz */
  voice: readonly string[];
}

const fresh = (): Opened => ({ id: newId(), initial: [], savedCards: {}, stored: false, voice: [] });

/** O que já foi gravado desta conversa (fora da renderização: só o efeito de gravar lê e escreve). */
class SaveState {
  readonly saved = new Set<string>();
  readonly voice = new Set<string>();
  private chain: Promise<unknown> = Promise.resolve();
  constructor(
    readonly id: string,
    private stored: boolean,
    initial: readonly UIMessage[],
    voice: readonly string[],
  ) {
    for (const m of initial) this.saved.add(m.id);
    for (const id of voice) this.voice.add(id);
  }
  get isNew(): boolean {
    return !this.stored;
  }
  markVoice(id: string): void {
    this.voice.add(id);
  }
  /** Grava em fila (uma gravação por vez); se falhar, as mensagens voltam a ser "novas" e entram na próxima. */
  enqueue(ids: readonly string[], write: (() => Promise<unknown>) | null): void {
    for (const id of ids) this.saved.add(id);
    if (!write) return;
    this.chain = this.chain.then(async () => {
      try {
        await write();
        this.stored = true;
      } catch (e) {
        for (const id of ids) this.saved.delete(id);
        console.warn('Falha ao gravar a conversa do Glife', e);
      }
    });
  }
}

/** `sessionKey` = usuário da sessão: ao trocar de conta (ou sair), a conversa e os apelidos recomeçam do zero. */
export function useAgentChat(sessionKey: string | null = null) {
  const { kit, log } = useAiTools();
  const data = useAiDataMaybe();
  const [opened, setOpened] = useState<Opened>(fresh);
  const conversationId = opened.id;
  const aliases = useMemo(() => createAliasBook(), [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [actions, setActions] = useState<Record<string, AiActionEntry>>({});
  /** cartões sem ação gravada (número, lista), por chamada de ferramenta */
  const [displays, setDisplays] = useState<Record<string, AiDisplay>>({});
  /** ações das conversas reabertas, por id da ação (Desfazer/Refazer só no aparelho que fez) */
  const [savedActions, setSavedActions] = useState<Record<string, AiActionEntry>>({});
  /** quando a conversa começou (etiqueta de data); null até a 1ª mensagem */
  const [startedAt, setStartedAt] = useState<string | null>(null);
  // troca de conta: estado derivado (ajustado no render, sem efeito), como manda o React
  const [seenSession, setSeenSession] = useState(sessionKey);
  if (seenSession !== sessionKey) {
    setSeenSession(sessionKey);
    setActions({});
    setDisplays({});
    setSavedActions({});
    setPending(null);
    setStartedAt(null);
    setOpened(fresh());
  }
  const today = () => localNow().date;
  // "Nova conversa" e "Parar" invalidam a vez: saída de ferramenta que chegar depois é descartada.
  const [gate] = useState(createTurnGate);
  // Gravações diretas desta vez (zera a cada mensagem do usuário): muitas em sequência pedem confirmação.
  const [turn] = useState(createWriteCounter);

  // Perfil mais recente, lido na hora de cada pedido.
  const [profileBox] = useState(() => new LatestBox<AiProfile | null>(null));
  const settings = data?.settings ?? null;
  const memories = data?.memories ?? null;
  const profile = useMemo(() => (settings && memories ? buildProfile(settings, memories) : null), [settings, memories]);
  useEffect(() => profileBox.set(profile), [profileBox, profile]);

  const transport = useMemo(() => createAgentTransport({ ...agentConnection(), aliases, today, getProfile: profileBox.get, getTopic: () => aiContext.get()?.topic ?? null }), [aliases, profileBox]);

  // Estado de gravação preso à conversa aberta.
  const save = useMemo(() => new SaveState(opened.id, opened.stored, opened.initial, opened.voice), [opened]);

  const confirm = useCallback(
    (summary: string, ask?: AiAsk) =>
      new Promise<boolean>((resolve) => {
        setPending({
          summary,
          ask,
          answer: (yes) => {
            setPending(null);
            resolve(yes);
          },
        });
      }),
    [],
  );

  const chat = useChat({
    id: conversationId,
    messages: opened.initial,
    transport,
    experimental_throttle: 50,
    sendAutomaticallyWhen: shouldAutoSend,
    async onToolCall({ toolCall }) {
      const myTurn = gate.begin();
      const output = await executeToolCall(
        { toolName: toolCall.toolName, input: toolCall.input },
        {
          kit,
          ctx: { aliases, today: today() },
          confirm,
          log: log ?? { record: async () => Promise.reject(new Error('Sem sessão.')) },
          conversationId,
          onAction: (entry) => setActions((a) => ({ ...a, [toolCall.toolCallId]: entry })),
          onDisplay: (display) => setDisplays((d) => ({ ...d, [toolCall.toolCallId]: display })),
          turn,
        },
      );
      if (!gate.isCurrent(myTurn)) return;
      // Chamado depois do retorno do useChat: `chat` já existe.
      void chat.addToolOutput({ tool: toolCall.toolName, toolCallId: toolCall.toolCallId, output } as Parameters<typeof chat.addToolOutput>[0]);
    },
  });

  const cardOf = useCallback(
    (callId: string): AiDisplay | null => {
      const entry = actions[callId];
      if (entry) {
        // ação sem cartão próprio (ex.: lixeira de notas): o resumo vira o cartão
        const display: AiDisplay = entry.display ?? { kind: 'action', module: 'chat', title: entry.summary, meta: 'Feito pelo Glife', undone: 'Desfeito' };
        return display.kind === 'action' ? { ...display, action: entry.id } : display;
      }
      return displays[callId] ?? null;
    },
    [actions, displays],
  );

  // Grava as mensagens concluídas: resposta pronta (ou com erro), sem pergunta aberta e sem reenvio automático a caminho.
  const repo = data?.conversations ?? null;
  const { messages, status } = chat;
  useEffect(() => {
    if (!repo || pending) return;
    if (status !== 'ready' && status !== 'error') return;
    if (shouldAutoSend({ messages })) return;
    const record = chatRecord({ messages, saved: save.saved, isNew: save.isNew, unmask: aliases.unmask, cardOf, voice: save.voice });
    if (!record) return;
    const write = () => repo.append({ conversationId: save.id, title: record.title, icon: record.icon, preview: record.preview, messages: record.messages });
    save.enqueue(record.ids, record.messages.length ? write : null);
  }, [repo, pending, status, messages, save, aliases, cardOf]);

  const markUndone = (entry: AiActionEntry, undone: boolean) => {
    const undone_at = undone ? new Date().toISOString() : null;
    setActions((a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v.id === entry.id ? { ...v, undone_at } : v])));
    setSavedActions((a) => (a[entry.id] ? { ...a, [entry.id]: { ...a[entry.id]!, undone_at } } : a));
  };

  const undo = useCallback(
    async (entry: AiActionEntry) => {
      if (!log) return { ok: false as const, reason: 'Sem sessão.' };
      const r = await log.undo(entry.id, kit);
      if (r.ok) markUndone(entry, true);
      return r;
    },
    [log, kit],
  );

  /** "Refazer": roda a mesma ferramenta com a entrada guardada (apelidos desta conversa). */
  const redo = useCallback(
    async (entry: AiActionEntry) => {
      if (!log) return { ok: false as const, reason: 'Sem sessão.' };
      if (!canRedo(entry.id, actions)) return { ok: false as const, reason: 'Esta ação é de outra conversa. Peça de novo ao Glife.' };
      const r = await log.redo(entry.id, async (tool, input) => {
        const run = kit.executors[tool];
        if (!run) throw new AiToolError('Não sei refazer esta ação.');
        return run(input, { aliases, today: today() });
      });
      if (r.ok) markUndone(entry, false);
      return r;
    },
    [log, kit, aliases, actions],
  );

  const reset = useCallback(() => {
    gate.invalidate();
    pending?.answer(false);
    void chat.stop();
    setActions({});
    setDisplays({});
    setSavedActions({});
    turn.reset();
  }, [gate, pending, chat, turn]);

  const newConversation = useCallback(() => {
    reset();
    setStartedAt(null);
    setOpened(fresh());
  }, [reset]);

  /** Reabre uma conversa antiga: as últimas mensagens voltam ao chat; os cartões voltam com Desfazer só aqui. */
  const open = useCallback(
    async (id: string) => {
      if (!repo) return;
      const rows = (await repo.messages(id)).slice(-REOPEN_MESSAGES_MAX);
      const initial: UIMessage[] = [];
      const savedCards: Record<string, AiDisplay[]> = {};
      for (const r of rows) {
        let parts: UIMessage['parts'] = [];
        try {
          parts = (JSON.parse(r.parts) as UIMessage['parts']).filter((p) => p.type === 'text');
        } catch {
          parts = [];
        }
        initial.push({ id: r.id, role: r.role, parts });
        const cards = parseDisplays(r.cards);
        if (cards.length) savedCards[r.id] = cards;
      }
      reset();
      const entries = log ? (await log.list(500)).filter((e) => e.conversation_id === id) : [];
      setSavedActions(Object.fromEntries(entries.map((e) => [e.id, e])));
      setStartedAt(rows[0]?.created_at ?? null);
      setOpened({ id, initial, savedCards, stored: true, voice: rows.filter((r) => r.voice).map((r) => r.id) });
    },
    [repo, log, reset],
  );

  const stop = useCallback(() => {
    gate.invalidate();
    pending?.answer(false);
    void chat.stop();
  }, [gate, pending, chat]);

  /** "Gerar outra": refaz a última resposta do Glife. */
  const regenerate = useCallback(() => {
    turn.reset();
    return chat.regenerate();
  }, [chat, turn]);

  // Anexos vão como partes de texto marcadas "[Anexo: nome]" (passam pela mesma máscara do texto do usuário).
  const send = useCallback(
    (text: string, attachments: readonly PromptAttachment[] = [], opts: { voice?: boolean } = {}) => {
      turn.reset();
      setStartedAt((at) => at ?? new Date().toISOString());
      const id = newId();
      if (opts.voice) save.markVoice(id);
      if (!attachments.length) return chat.sendMessage({ id, role: 'user', parts: [{ type: 'text', text }] });
      const ask = text.trim() || (attachments.length === 1 ? 'Leia o anexo.' : 'Leia os anexos.');
      return chat.sendMessage({
        id,
        role: 'user',
        parts: [{ type: 'text', text: ask }, ...attachments.map((a) => ({ type: 'text' as const, text: attachmentPart(a.name, a.text) }))],
      });
    },
    [chat, turn, save],
  );

  /** Cartões de uma mensagem: os da resposta ao vivo (pelas ferramentas) ou os salvos (conversa reaberta). */
  const cardsOf = useCallback(
    (message: UIMessage): QuickCard[] => {
      const saved = opened.savedCards[message.id];
      if (saved) return saved.map((display) => ({ display, entry: display.kind === 'action' && display.action ? (savedActions[display.action] ?? null) : null, redoable: false }));
      return message.parts.flatMap((p) => {
        const callId = (p as { toolCallId?: string }).toolCallId;
        if (!callId) return [];
        const display = cardOf(callId);
        return display ? [{ display, entry: actions[callId] ?? null }] : [];
      });
    },
    [opened.savedCards, savedActions, cardOf, actions],
  );

  /** a mensagem do usuário veio da voz ("Por voz") */
  const voiceOf = useCallback((id: string) => save.voice.has(id), [save]);

  return {
    conversationId,
    startedAt,
    voiceOf,
    messages,
    status,
    error: agentErrorText(chat.error),
    send,
    stop,
    regenerate,
    /** A resposta chegou ao limite de ferramentas seguidas: o laço parou e a tela avisa. */
    limitReached: status === 'ready' && toolCallsExceeded(messages),
    clearError: chat.clearError,
    unmask: aliases.unmask,
    pending,
    actions,
    cardsOf,
    undo,
    redo,
    open,
    newConversation,
  };
}
