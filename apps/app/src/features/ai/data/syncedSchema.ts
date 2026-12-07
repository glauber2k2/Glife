// Tabelas sincronizadas da Glife IA (conversas, mensagens, memória e preferências). Espelham a migração
// 20261210000001 (conferido em tests/localSchema.test.ts). O registro de ações (`ai_actions`) é só local: ver schema.ts.
import { Table, column } from '@powersync/common';

import type { SyncTableLabel } from '@/shared/lib/powersync';

const base = { user_id: column.text, created_at: column.text, updated_at: column.text, deleted_at: column.text };

export const aiTables = {
  ai_conversations: new Table(
    { ...base, title: column.text, icon: column.text, preview: column.text, last_message_at: column.text },
    { indexes: { by_last: ['user_id', 'last_message_at'] } },
  ),
  // parts e cards chegam como texto JSON
  ai_messages: new Table(
    { ...base, conversation_id: column.text, seq: column.integer, role: column.text, parts: column.text, voice: column.integer, cards: column.text },
    { indexes: { by_conversation: ['user_id', 'conversation_id', 'seq'] } },
  ),
  ai_memories: new Table({ ...base, text: column.text, source: column.text }),
  ai_preferences: new Table({ ...base, memory_enabled: column.integer, style: column.text, custom_style: column.text, context: column.text }),
};

/** Nome de cada tabela na fila de envio e nas contagens de Ajustes › Sincronização (nunca o conteúdo). */
export const aiTableLabels: Record<keyof typeof aiTables, SyncTableLabel> = {
  ai_conversations: { noun: 'Conversa com o Glife', gender: 'f' },
  ai_messages: { noun: 'Mensagem do Glife', gender: 'f' },
  ai_memories: { noun: 'Memória do Glife', gender: 'f' },
  ai_preferences: { noun: 'Ajuste do Glife', gender: 'm' },
};
