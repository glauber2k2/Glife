import type { BaseEntity, Unsubscribe } from '../core/index.ts';

/** Uma captura pendente contém o texto literal, antes de qualquer processamento. */
export interface InboxEntry extends BaseEntity {
  text: string;
}

/** Identidade estável do rascunho enquanto é editado e quando vira entrada. */
export interface InboxDraft {
  id: string;
  text: string;
}

export interface InboxRepository {
  getDraft(): Promise<InboxDraft | null>;
  writeDraft(draft: InboxDraft): Promise<void>;
  keep(draft: InboxDraft): Promise<void>;
  list(): Promise<InboxEntry[]>;
  watch(onEntries: (entries: InboxEntry[]) => void, onError?: (error: unknown) => void): Unsubscribe;
  remove(id: string): Promise<void>;
}
