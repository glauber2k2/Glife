import { setIdGenerator, type LocalDb } from '@glife/domain/core';
import { albumViews, newMedia, type GalleryRepository, type MediaItem } from '@glife/domain/gallery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalGallery } from '../src/features/gallery/data/localGallery';
import { galleryLocalTables, galleryTables } from '../src/features/gallery/data/schema';

import { createSqliteLocalDb } from './support/sqliteLocalDb';

const A = '11110000-0000-4000-8000-000000000001';
const B = '11110000-0000-4000-8000-000000000002';
let now = new Date('2026-12-29T15:00:00.000Z');
const clock = () => now;
let seq = 0;
setIdGenerator(() => `60000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);

let db: LocalDb;
let repo: GalleryRepository;
beforeEach(async () => {
  now = new Date('2026-12-29T15:00:00.000Z');
  db = await createSqliteLocalDb({ ...galleryTables, ...galleryLocalTables });
  repo = createLocalGallery(db, A, clock);
});
const add = async (day: string, user = A): Promise<MediaItem> => {
  const m = newMedia({ taken_at: `2026-12-${day}T20:00:00.000Z`, mime: 'image/webp', width: 20, height: 10, bytes: 300, thumb_bytes: 40 }, user, clock);
  await createLocalGallery(db, user, clock).add(m);
  return m;
};
const rows = (table: string) => db.getAll<{ id: string; deleted_at: string | null }>(`SELECT id, deleted_at FROM ${table} ORDER BY id`);
const views = async () => {
  const s = await repo.snapshot();
  return albumViews(s.albums, s.albumItems, s.media).map((a) => [a.name, a.photos.map((p) => p.id)]);
};

describe('legenda', () => {
  it('aparada e no limite; a vez na fila não muda', async () => {
    const m = await add('24');
    const { queue } = await repo.snapshot();
    await repo.setCaption(m.id, `  ${'a'.repeat(250)}`);
    const s = await repo.snapshot();
    expect(s.media[0]!.caption).toBe('a'.repeat(200));
    expect(s.queue).toEqual(queue);
    await repo.setCaption(m.id, '  ');
    expect((await repo.snapshot()).media[0]!.caption).toBe('');
  });

  it('a de outro dono não muda, e a que não existe avisa', async () => {
    const other = await add('24', B);
    await expect(repo.setCaption(other.id, 'x')).rejects.toMatchObject({ code: 'not_found' });
    expect((await createLocalGallery(db, B, clock).snapshot()).media[0]!.caption).toBe('');
  });

  it('com o relógio atrasado a tela ainda fica sabendo da mudança', async () => {
    now = new Date('2027-05-01T00:00:00.000Z');
    await add('20');
    now = new Date('2026-12-29T15:00:00.000Z');
    const m = await add('24');
    const seen: string[] = [];
    const stop = repo.watch((s) => seen.push(s.media.find((x) => x.id === m.id)?.caption ?? '?'));
    await vi.waitFor(() => expect(seen).toContain(''));
    now = new Date('2026-12-29T14:00:00.000Z');
    await repo.setCaption(m.id, 'Ceia');
    await vi.waitFor(() => expect(seen.at(-1)).toBe('Ceia'));
    stop();
  });
});

describe('lixeira', () => {
  it('vai e volta sem mudar a lista', async () => {
    const photos = [await add('20'), await add('21'), await add('22')];
    const before = (await repo.snapshot()).media.map((m) => m.id);
    await repo.trash(photos.map((m) => m.id));
    const s = await repo.snapshot();
    expect(s.media).toEqual([]);
    expect(s.trash).toHaveLength(3);
    expect([...s.trashed].sort()).toEqual([...before].sort());
    await repo.restore(before);
    expect((await repo.snapshot()).media.map((m) => m.id)).toEqual(before);
  });

  it('a última excluída vem primeiro; mandar de novo não renova o prazo', async () => {
    const [a, b] = [await add('20'), await add('21')];
    await repo.trash([b.id]);
    now = new Date('2026-12-30T15:00:00.000Z');
    await repo.trash([a.id, b.id]);
    const { trash } = await repo.snapshot();
    expect(trash.map((m) => m.id)).toEqual([a.id, b.id]);
    expect(trash[1]!.deleted_at).toBe('2026-12-29T15:00:00.000Z');
  });

  it('apagar de vez leva a linha, a vez na fila e os itens de álbum, e só do que está na lixeira', async () => {
    const [gone, alive] = [await add('20'), await add('21')];
    const album = await repo.createAlbum('Serra', [gone.id, alive.id]);
    await repo.trash([gone.id]);
    expect(await repo.deleteForever([gone.id, alive.id])).toEqual([gone.id]);
    const s = await repo.snapshot();
    expect(s.media.map((m) => m.id)).toEqual([alive.id]);
    expect(s.queue.map((q) => q.id)).toEqual([alive.id]);
    expect((await rows('album_items')).length).toBe(1);
    expect(s.albums.map((a) => a.id)).toEqual([album]);
  });

  it('só vence depois do prazo, seja qual for o formato da data que veio da sincronização', async () => {
    const [d31, d29, synced] = [await add('01'), await add('02'), await add('03')];
    await repo.trash([d31.id, d29.id, synced.id]);
    const set = (id: string, at: string) => db.execute('UPDATE media SET deleted_at = ? WHERE id = ?', [at, id]);
    await set(d31.id, '2026-11-28T15:00:00.000Z');
    await set(d29.id, '2026-11-30T15:00:00.000Z');
    await set(synced.id, '2026-11-29 16:00:00Z');
    expect(await repo.expired('2026-11-29T15:00:00.000Z')).toEqual([d31.id]);
  });
});

describe('álbuns', () => {
  it('criar põe as fotos; pôr de novo não duplica e diz quais entraram', async () => {
    const [a, b] = [await add('20'), await add('21')];
    const id = await repo.createAlbum(' Serra ', [a.id]);
    expect(await repo.addToAlbum(id, [a.id, b.id])).toEqual([b.id]);
    expect(await repo.addToAlbum(id, [a.id, b.id])).toEqual([]);
    expect(await views()).toEqual([['Serra', [b.id, a.id]]]);
    expect(await rows('album_items')).toHaveLength(2);
  });

  it('tirar e pôr de novo usa a mesma linha', async () => {
    const a = await add('20');
    const id = await repo.createAlbum('Serra', [a.id]);
    const [before] = await rows('album_items');
    await repo.removeFromAlbum(id, [a.id]);
    expect(await views()).toEqual([['Serra', []]]);
    expect(await repo.addToAlbum(id, [a.id])).toEqual([a.id]);
    expect(await rows('album_items')).toEqual([before]);
  });

  it('se uma foto não gravar, nem o álbum fica', async () => {
    const a = await add('20');
    const broken: LocalDb = {
      ...db,
      writeTransaction: (fn) =>
        db.writeTransaction((tx) => fn({ ...tx, execute: (sql, p) => (sql.includes('album_items') ? Promise.reject(new Error('disco')) : tx.execute(sql, p)) })),
    };
    await expect(createLocalGallery(broken, A, clock).createAlbum('Serra', [a.id])).rejects.toMatchObject({ code: 'unavailable' });
    expect(await rows('albums')).toEqual([]);
  });

  it('foto de outro dono, ou que não existe mais, não entra', async () => {
    const [mine, other] = [await add('20'), await add('21', B)];
    const id = await repo.createAlbum('Serra', [mine.id, other.id, '70000000-0000-4000-8000-000000000001']);
    expect((await repo.snapshot()).albumItems.map((i) => i.media_id)).toEqual([mine.id]);
    await expect(createLocalGallery(db, B, clock).addToAlbum(id, [other.id])).rejects.toMatchObject({ code: 'not_found' });
  });

  it('excluir e restaurar devolve as mesmas fotos, e as fotos nunca saem da galeria', async () => {
    const a = await add('20');
    const id = await repo.createAlbum('Serra', [a.id]);
    await repo.trashAlbum(id);
    expect(await views()).toEqual([]);
    expect((await repo.snapshot()).media).toHaveLength(1);
    await repo.restoreAlbum(id);
    expect(await views()).toEqual([['Serra', [a.id]]]);
  });

  it('mudar o nome: vazio é recusado e o nome antigo fica', async () => {
    const id = await repo.createAlbum('Serra', []);
    await repo.renameAlbum(id, ' Praia ');
    await expect(repo.renameAlbum(id, '  ')).rejects.toMatchObject({ code: 'validation' });
    expect(await views()).toEqual([['Praia', []]]);
  });

  it('álbum excluído há mais de 30 dias some com os itens; os outros ficam', async () => {
    const a = await add('20');
    const [old, kept] = [await repo.createAlbum('Velho', [a.id]), await repo.createAlbum('Fica', [a.id])];
    await repo.trashAlbum(old);
    await repo.purgeAlbums('2026-12-29T15:00:00.000Z');
    expect(await rows('albums')).toHaveLength(2);
    await repo.purgeAlbums('2026-12-29T15:00:00.001Z');
    expect((await rows('albums')).map((r) => r.id)).toEqual([kept]);
    expect(await rows('album_items')).toHaveLength(1);
  });

  it('avisa quando um álbum ou uma foto dele muda', async () => {
    const a = await add('20');
    const seen: string[] = [];
    const stop = repo.watch((s) => seen.push(`${s.albums.map((x) => x.name).join()}:${s.albumItems.length}`));
    await vi.waitFor(() => expect(seen).toContain(':0'));
    const id = await repo.createAlbum('Serra', []);
    await vi.waitFor(() => expect(seen.at(-1)).toBe('Serra:0'));
    await repo.addToAlbum(id, [a.id]);
    await vi.waitFor(() => expect(seen.at(-1)).toBe('Serra:1'));
    await repo.removeFromAlbum(id, [a.id]);
    await vi.waitFor(() => expect(seen.at(-1)).toBe('Serra:0'));
    stop();
  });
});

describe('foto que outro aparelho pôs e tirou do álbum', () => {
  it('o envio leva o `deleted_at` vazio: o PowerSync omite NULL numa linha nova, mas não numa mudança', async () => {
    const m = await add('24');
    const album = await repo.createAlbum('Ceia', []);
    // Fila de envio como a do PowerSync, aplicada sobre a linha já excluída no servidor.
    await db.execute("CREATE TEMP TABLE server (id TEXT PRIMARY KEY, deleted_at TEXT)");
    await db.execute("CREATE TEMP TRIGGER up_i AFTER INSERT ON ps_data__album_items BEGIN INSERT INTO server VALUES (NEW.id, coalesce(json_extract(NEW.data, '$.deleted_at'), '2026-12-01')); END");
    await db.execute("CREATE TEMP TRIGGER up_u AFTER UPDATE ON ps_data__album_items WHEN json_extract(OLD.data, '$.deleted_at') IS NOT json_extract(NEW.data, '$.deleted_at') BEGIN UPDATE server SET deleted_at = json_extract(NEW.data, '$.deleted_at') WHERE id = NEW.id; END");
    await repo.addToAlbum(album, [m.id]);
    expect(await db.getAll('SELECT deleted_at FROM server')).toEqual([{ deleted_at: null }]);
    expect((await views())[0]).toEqual(['Ceia', [m.id]]);
  });
});
