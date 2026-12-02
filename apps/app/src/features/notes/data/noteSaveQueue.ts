import type { NotePatch, NotesRepository } from '@glife/domain/notes';
import type { LinksRepository } from '@glife/domain/links';

import { syncNoteLinks } from './noteLinks';

export type SaveState = 'saved' | 'pending' | 'error';

export class NoteSaveQueue {
  private pending: NotePatch = {};
  private writing: NotePatch = {};
  private job: Promise<boolean> | null = null;
  private closingEditors = 0;
  private listeners = new Set<() => void>();
  state: SaveState = 'saved';

  constructor(private persist: (patch: NotePatch) => Promise<void>, private release?: () => void) {}

  get draft(): NotePatch {
    return { ...this.writing, ...this.pending };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      queueMicrotask(() => this.releaseIfUnused());
    };
  };

  private releaseIfUnused() {
    if (!this.closingEditors && !this.listeners.size && this.state === 'saved') this.release?.();
  }

  private notify(state: SaveState) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }

  add(patch: NotePatch) {
    this.pending = { ...this.pending, ...patch };
    this.notify('pending');
  }

  flush(): Promise<boolean> {
    if (this.job) return this.job;
    if (!Object.keys(this.pending).length) return Promise.resolve(true);
    this.job = this.drain();
    return this.job;
  }

  async finishEditing(notes: Pick<NotesRepository, 'get' | 'remove'>, id: string, discardIfEmpty: boolean) {
    // Segura a fila no registro durante a releitura. Um editor que reabrir a
    // mesma nota nesse intervalo se inscreve nela e impede o descarte.
    this.closingEditors++;
    try {
      const saved = await this.flush();
      if (!saved || !discardIfEmpty || this.listeners.size) return;
      const note = await notes.get(id);
      if (this.listeners.size || this.state !== 'saved') return;
      if (note && !note.title.trim() && !note.body_md.trim()) await notes.remove(id);
    } finally {
      this.closingEditors--;
      this.releaseIfUnused();
    }
  }

  private async drain() {
    try {
      while (Object.keys(this.pending).length) {
        this.writing = this.pending;
        this.pending = {};
        await Promise.resolve().then(() => this.persist(this.writing));
        this.writing = {};
      }
      this.notify('saved');
      return true;
    } catch {
      this.pending = this.draft;
      this.writing = {};
      this.notify('error');
      return false;
    } finally {
      this.job = null;
      this.releaseIfUnused();
    }
  }
}

// Várias rotas podem abrir a mesma nota. Uma escrita com erro sobrevive ao fechamento
// da rota para reaparecer no próximo editor, isolada pelo repositório da conta.
const repositories = new WeakMap<NotesRepository, Map<string, NoteSaveQueue>>();

export function noteSaveQueue(notes: NotesRepository, links: LinksRepository, id: string) {
  let queues = repositories.get(notes);
  if (!queues) {
    queues = new Map();
    repositories.set(notes, queues);
  }
  let queue = queues.get(id);
  if (!queue) {
    queue = new NoteSaveQueue(async (patch) => {
      await notes.update(id, patch);
      if (patch.body_md !== undefined) await syncNoteLinks({ notes, links }, id, patch.body_md);
    }, () => {
      if (queues.get(id) === queue) queues.delete(id);
    });
    queues.set(id, queue);
  }
  return queue;
}
