import type { NotePatch } from '@glife/domain/notes';
import { createInMemoryNotes, createInMemoryLinks } from '@glife/domain/testing';
import { expect, it } from 'vitest';

import { syncNoteLinks } from '../src/features/notes/data/noteLinks';
import { NoteSaveQueue, noteSaveQueue } from '../src/features/notes/data/noteSaveQueue';

it('aguarda gravação e reconciliação anteriores antes de aplicar a última edição', async () => {
  const user = '11110000-0000-4000-8000-000000000001';
  const { notes } = createInMemoryNotes(user);
  const links = createInMemoryLinks(user);
  const note = await notes.create({ title: 'Origem' });
  let unblock!: () => void;
  const barrier = new Promise<void>((r) => { unblock = r; });
  const bodies: string[] = [];
  const queue = new NoteSaveQueue(async (patch) => {
    await notes.update(note.id, patch);
    const body = patch.body_md!;
    bodies.push(body);
    if (bodies.length === 1) await barrier;
    await syncNoteLinks({ notes, links }, note.id, body);
  });
  queue.add({ body_md: '[[Jo 3:16]]' });
  const first = queue.flush();
  queue.add({ body_md: '[[Ap 12]]' });
  const last = queue.flush();
  await new Promise((r) => setTimeout(r, 0));
  expect(bodies).toEqual(['[[Jo 3:16]]']);
  unblock();
  await Promise.all([first, last]);
  expect((await notes.get(note.id))?.body_md).toBe('[[Ap 12]]');
  expect(await links.outgoing({ type: 'note', id: note.id })).toMatchObject([{ target_ref: 'REV.12' }]);
});

it('preserva o patch depois da falha e mescla valores mais recentes na nova tentativa', async () => {
  const writes: NotePatch[] = [];
  const queue = new NoteSaveQueue(async (patch) => {
    writes.push(patch);
    if (writes.length === 1) throw new Error('armazenamento indisponível');
  });
  queue.add({ title: 'manter', body_md: 'antigo' });
  const first = queue.flush();
  queue.add({ body_md: 'novo' });
  expect(await first).toBe(false);
  expect(queue.draft).toEqual({ title: 'manter', body_md: 'novo' });
  expect(await queue.flush()).toBe(true);
  expect(writes).toEqual([{ title: 'manter', body_md: 'antigo' }, { title: 'manter', body_md: 'novo' }]);
  expect(queue.draft).toEqual({});
});

it('dois editores compartilham a escrita em voo depois de reassinar a mesma rota', async () => {
  const user = '11110000-0000-4000-8000-000000000001';
  const { notes } = createInMemoryNotes(user);
  const links = createInMemoryLinks(user);
  const note = await notes.create({ title: 'Origem' });
  const first = noteSaveQueue(notes, links, note.id);
  const detach = first.subscribe(() => {});
  detach();
  const leave = first.subscribe(() => {});
  first.add({ body_md: 'rascunho' });
  await Promise.resolve();
  const second = noteSaveQueue(notes, links, note.id);
  expect(second.draft).toEqual({ body_md: 'rascunho' });
  expect(await second.flush()).toBe(true);
  expect((await notes.get(note.id))?.body_md).toBe('rascunho');
  leave();
});

it.each([['', '', true], ['Título', '', false], ['', 'Corpo', false]] as const)(
  'verifica a nota nova persistida ao sair durante a primeira leitura (%s, %s)',
  async (title, body_md, empty) => {
    const user = '11110000-0000-4000-8000-000000000001';
    const { notes } = createInMemoryNotes(user);
    const note = await notes.create({ title, body_md });
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const delayed = { ...notes, get: async (id: string) => { await gate; return notes.get(id); } };
    const initial = delayed.get(note.id);
    const queue = noteSaveQueue(delayed, createInMemoryLinks(user), note.id);
    const exit = queue.finishEditing(delayed, note.id, true);
    release();
    await Promise.all([initial, exit]);
    expect(await notes.countTrash()).toBe(empty ? 1 : 0);
  },
);

it('preserva a nota nova quando a gravação final falha ou o editor já voltou', async () => {
  const user = '11110000-0000-4000-8000-000000000001';
  const { notes } = createInMemoryNotes(user);
  const note = await notes.create({});
  const queue = new NoteSaveQueue(async () => { throw new Error('disco indisponível'); });
  queue.add({ body_md: 'rascunho ainda em memória' });
  await queue.finishEditing(notes, note.id, true);
  expect(queue.draft.body_md).toBe('rascunho ainda em memória');
  expect(await notes.countTrash()).toBe(0);
  const fresh = noteSaveQueue(notes, createInMemoryLinks(user), note.id);
  const closing = fresh.finishEditing(notes, note.id, true);
  const detach = fresh.subscribe(() => {});
  await closing;
  expect(await notes.countTrash()).toBe(0);
  detach();
});
