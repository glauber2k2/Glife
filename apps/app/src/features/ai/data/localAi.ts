// Repositórios da Glife IA sobre o banco local (conversas, memória e ajustes); as regras são do domain.
import {
  createAiConversationsRepository,
  createAiMemoryRepository,
  createAiPreferencesRepository,
  type AiConversationRows,
  type AiConversationsRepository,
  type AiMemoryRepository,
  type AiMemoryRows,
  type AiPreferencesRepository,
} from '@glife/domain/ai';
import type { LocalDb } from '@glife/domain/core';

import { createLocalRowStore } from '@/shared/lib/localRowStore';

import { aiTables } from './syncedSchema';

export interface AiRepositories {
  conversations: AiConversationsRepository;
  memory: AiMemoryRepository;
  preferences: AiPreferencesRepository;
}

export function createLocalAi(db: LocalDb, userId: string, clock?: () => Date): AiRepositories {
  const { ai_conversations, ai_messages, ai_memories, ai_preferences } = aiTables;
  const chats = createLocalRowStore<AiConversationRows>(db, userId, { ai_conversations, ai_messages }, { booleans: ['voice'] });
  const memory = createLocalRowStore<AiMemoryRows>(db, userId, { ai_memories, ai_preferences }, { booleans: ['memory_enabled'] });
  return {
    conversations: createAiConversationsRepository(chats, userId, clock),
    memory: createAiMemoryRepository(memory, userId, clock),
    preferences: createAiPreferencesRepository(memory, userId, clock),
  };
}
