// Transporte da conversa com a Edge Function `ai-agent`. Antes de sair do aparelho, o texto da conversa e o perfil têm
// telefone, e-mail, link e número longo trocados por marcadores ([tel1]…) e ids crus removidos; vai junto a data
// local de hoje e o perfil (jeito, contexto, memórias). Sem sessão, nada é enviado. O token é o da sessão (aal2), lido a cada pedido.
import { compactAttachmentHistory, type AiProfile, type AliasBook } from '@glife/domain/ai';
import type { IsoDate } from '@glife/domain/time';
import { DefaultChatTransport, type UIMessage } from 'ai';

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

export interface AgentTransportOptions {
  url: string;
  apikey: string;
  getToken: () => Promise<string | null>;
  aliases: AliasBook;
  today: () => IsoDate;
  /** Perfil atual (Ajustes do Glife); null enquanto não carregou. */
  getProfile?: () => AiProfile | null;
  /** Assunto da conversa (ex.: aberta da Bíblia): o servidor junta as instruções de estudo. */
  getTopic?: () => 'bible' | null;
  fetch?: typeof fetch;
}

const maskText = (text: string, aliases: AliasBook) => aliases.mask(text).replace(UUID, '[id]');

/** Partes de texto do usuário e do Glife (a conversa reaberta guarda o texto já desmascarado); as de ferramenta já saem mascaradas pelos kits. */
function maskMessages(messages: UIMessage[], aliases: AliasBook): UIMessage[] {
  return messages.map((m) => ({ ...m, parts: m.parts.map((p) => (p.type === 'text' ? { ...p, text: maskText(p.text, aliases) } : p)) }));
}

function maskProfile(p: AiProfile, aliases: AliasBook): AiProfile {
  return {
    ...p,
    customStyle: maskText(p.customStyle, aliases),
    context: maskText(p.context, aliases),
    memories: p.memories.map((m) => maskText(m, aliases)),
  };
}

export function createAgentTransport(opts: AgentTransportOptions) {
  return new DefaultChatTransport<UIMessage>({
    api: opts.url,
    fetch: opts.fetch,
    prepareSendMessagesRequest: async ({ messages }) => {
      const token = await opts.getToken();
      if (!token) throw new Error('Entre de novo: a sessão terminou.');
      const profile = opts.getProfile?.() ?? null;
      const topic = opts.getTopic?.() ?? null;
      return {
        headers: { Authorization: `Bearer ${token}`, apikey: opts.apikey },
        body: {
          messages: maskMessages(compactAttachmentHistory(messages), opts.aliases),
          today: opts.today(),
          ...(profile ? { profile: maskProfile(profile, opts.aliases) } : {}),
          ...(topic ? { topic } : {}),
        },
      };
    },
  });
}
