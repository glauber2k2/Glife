import { newId } from '@glife/domain/core';
import type { InboxDraft, InboxRepository } from '@glife/domain/inbox';

const DRAFT_DEBOUNCE_MS = 350;

interface InboxComposer {
  text: string | null;
  saving: boolean;
  error: 'load' | 'draft' | 'keep' | null;
}

/** O compositor vive durante a sessão e serializa todo acesso de escrita da caixa de entrada. */
export function createInboxSession(repository: InboxRepository) {
  const listeners = new Set<() => void>();
  let state: InboxComposer = { text: null, saving: false, error: null };
  let draft: InboxDraft | null = null;
  let persisted: InboxDraft | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue = Promise.resolve();
  let keeping: Promise<boolean> | undefined;
  let stopped = false;

  function update(patch: Partial<InboxComposer>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  function enqueue(job: () => Promise<boolean>) {
    const result = queue.then(() => (stopped ? false : job()));
    queue = result.then(() => undefined, () => undefined);
    return result;
  }

  function flush() {
    clearTimeout(timer);
    return enqueue(async () => {
      const current = draft;
      if (!current || current === persisted) return true;
      try {
        await repository.writeDraft(current, persisted?.id ?? null);
        persisted = current;
        if (state.error === 'draft') update({ error: null });
        return true;
      } catch {
        if (state.error !== 'keep') update({ error: 'draft' });
        return false;
      }
    });
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    load: () => enqueue(async () => {
      // Ao voltar com o compositor vazio, pode haver outra versão guardada por uma aba paralela.
      if (draft && (draft.text !== '' || draft !== persisted)) return true;
      const beforeRead = draft;
      try {
        const stored = await repository.getDraft();
        if (draft !== beforeRead) return true;
        persisted = draft = stored;
        update({ text: draft?.text ?? '', error: null });
        return true;
      } catch {
        if (draft !== beforeRead) return true;
        update({ error: 'load' });
        return false;
      }
    }),
    edit(text: string) {
      if (stopped || state.saving || state.text === null || state.text === text) return;
      draft = { id: newId(), text };
      update({ text, error: null });
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), DRAFT_DEBOUNCE_MS);
    },
    flush,
    keep() {
      if (keeping) return keeping;
      const current = draft;
      if (stopped || !current?.text.trim()) return Promise.resolve(false);
      update({ saving: true, error: null });
      keeping = enqueue(async () => {
        try {
          await repository.keep(current, persisted?.id ?? null);
          persisted = draft = null;
          update({ text: '' });
          return true;
        } catch {
          update({ error: 'keep' });
          return false;
        }
      }).finally(() => {
        keeping = undefined;
        update({ saving: false });
      });
      return keeping;
    },
    /** Texto escrito fora do compositor (widget): não mexe no rascunho aberto. */
    capture: (entry: InboxDraft) => enqueue(async () => {
      try {
        await repository.keep(entry, null);
        return true;
      } catch {
        return false;
      }
    }),
    remove: (id: string) => enqueue(async () => {
      try {
        await repository.remove(id);
        return true;
      } catch {
        return false;
      }
    }),
    stop() {
      stopped = true;
      clearTimeout(timer);
      return queue;
    },
  };
}
