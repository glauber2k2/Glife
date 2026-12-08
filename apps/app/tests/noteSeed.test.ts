import { createInMemoryNotes } from '@glife/domain/testing';
import { expect, it } from 'vitest';

import { clearNoteSeed, noteSeed, seedNote } from '../src/features/notes/hooks/noteSeed';

const user = '11110000-0000-4000-8000-000000000001';

it('entrega ao editor a nota que a lista já tinha, só para o mesmo id', async () => {
  const { notes } = createInMemoryNotes(user);
  const a = await notes.create({ title: 'A', body_md: '# Corpo' });
  const b = await notes.create({ title: 'B' });
  seedNote(a);
  expect(noteSeed(a.id)).toEqual(a);
  expect(noteSeed(b.id)).toBeUndefined();
});

it('a semente vale para uma abertura: some depois de usada ou ao abrir outra nota', async () => {
  const { notes } = createInMemoryNotes(user);
  const a = await notes.create({ title: 'A' });
  const b = await notes.create({ title: 'B' });
  seedNote(a);
  // Ler duas vezes (React em modo estrito) não consome a semente.
  expect(noteSeed(a.id)).toEqual(a);
  expect(noteSeed(a.id)).toEqual(a);
  clearNoteSeed(a.id);
  expect(noteSeed(a.id)).toBeUndefined();
  seedNote(a);
  seedNote(b);
  expect(noteSeed(a.id)).toBeUndefined();
  // Limpar com outro id não apaga a semente atual.
  clearNoteSeed(a.id);
  expect(noteSeed(b.id)).toEqual(b);
});
