// Conversas antigas com o Glife: lista ao vivo (mais recente primeiro) e apagar.
import { useAiData } from '../AiDataProvider';

export function useConversations() {
  const { conversations, list } = useAiData();
  return { list, remove: conversations.remove, messages: conversations.messages };
}
