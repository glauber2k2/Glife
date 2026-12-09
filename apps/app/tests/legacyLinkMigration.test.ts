import { createInMemoryNotes } from '@glife/domain/testing';
import { describe, expect, it } from 'vitest';

import { migrateLegacyLinks } from '@/features/notes/data/legacyLinkMigration';

const USER = 'aaaa0000-0000-4000-8000-00000000aaaa';

describe('migrateLegacyLinks', () => {
  it('converte [[Título]] e [[Jo 3:16]] e só grava as notas que mudaram', async () => {
    const { notes } = createInMemoryNotes(USER);
    const alvo = await notes.create({ title: 'Reunião com pastor' });
    const antiga = await notes.create({ title: 'Diário', body_md: 'ver [[reunião com pastor]] e [[Jo 3:16]]' });
    const intacta = await notes.create({ title: 'Outra', body_md: 'sem links' });

    expect(await migrateLegacyLinks(notes)).toEqual({ scanned: 3, changed: 1 });

    expect((await notes.get(antiga.id))!.body_md).toBe(`ver [[note:${alvo.id}]] e [[bible:Jo 3:16]]`);
    expect((await notes.get(intacta.id))!.updated_at).toBe(intacta.updated_at);
  });

  it('percorre todas as páginas e é idempotente', async () => {
    const { notes } = createInMemoryNotes(USER);
    const alvo = await notes.create({ title: 'Alvo' });
    for (let i = 0; i < 7; i++) await notes.create({ title: `n${i}`, body_md: '[[Alvo]]' });

    expect((await migrateLegacyLinks(notes, 3)).changed).toBe(7);
    expect((await migrateLegacyLinks(notes, 3)).changed).toBe(0);
    const page = await notes.list({ search: alvo.id });
    expect(page.items).toHaveLength(7);
  });

  it('banco ainda vazio (antes do primeiro sync): nada lido, para quem chama não dar como feito', async () => {
    const { notes } = createInMemoryNotes(USER);
    expect(await migrateLegacyLinks(notes)).toEqual({ scanned: 0, changed: 0 });
  });

  it('converte o corpo atual, não o da leitura da lista (edição feita no meio não se perde)', async () => {
    const { notes } = createInMemoryNotes(USER);
    await notes.create({ title: 'Alvo' });
    const n = await notes.create({ title: 'n', body_md: '[[Alvo]]' });
    const stale = { ...notes, list: notes.list.bind(notes), get: notes.get.bind(notes) };
    stale.list = async (q, p) => {
      const page = await notes.list(q, p);
      await notes.update(n.id, { body_md: '[[Alvo]] e mais texto' });
      return page;
    };
    await migrateLegacyLinks(stale);
    expect((await notes.get(n.id))!.body_md).toMatch(/^\[\[note:[0-9a-f-]+\]\] e mais texto$/);
  });
});
