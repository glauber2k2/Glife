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

    expect(await migrateLegacyLinks(notes)).toBe(1);

    expect((await notes.get(antiga.id))!.body_md).toBe(`ver [[note:${alvo.id}]] e [[bible:Jo 3:16]]`);
    expect((await notes.get(intacta.id))!.updated_at).toBe(intacta.updated_at);
  });

  it('percorre todas as páginas e é idempotente', async () => {
    const { notes } = createInMemoryNotes(USER);
    const alvo = await notes.create({ title: 'Alvo' });
    for (let i = 0; i < 7; i++) await notes.create({ title: `n${i}`, body_md: '[[Alvo]]' });

    expect(await migrateLegacyLinks(notes, 3)).toBe(7);
    expect(await migrateLegacyLinks(notes, 3)).toBe(0);
    const page = await notes.list({ search: alvo.id });
    expect(page.items).toHaveLength(7);
  });
});
