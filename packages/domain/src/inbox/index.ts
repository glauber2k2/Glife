import type { BaseEntity, Unsubscribe } from '../core/index.ts';

/** Uma captura pendente contém o texto literal, antes de qualquer processamento. */
export interface InboxEntry extends BaseEntity {
  text: string;
}

/** Versão imutável do texto, com identidade preservada ao virar entrada. */
export interface InboxDraft {
  id: string;
  text: string;
}

export interface InboxRepository {
  getDraft(): Promise<InboxDraft | null>;
  writeDraft(draft: InboxDraft, baseId: string | null): Promise<void>;
  keep(draft: InboxDraft, baseId: string | null): Promise<void>;
  list(): Promise<InboxEntry[]>;
  watch(onEntries: (entries: InboxEntry[]) => void, onError?: (error: unknown) => void): Unsubscribe;
  remove(id: string): Promise<void>;
}
