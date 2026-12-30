import { setIdGenerator, type LocalDb } from '@glife/domain/core';
import { newMedia, type GalleryRepository, type MediaItem } from '@glife/domain/gallery';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalGallery } from '../src/features/gallery/data/localGallery';
import { createMediaFilesOn, type MediaFiles } from '../src/features/gallery/data/mediaFilesCore';
import { recoverPending } from '../src/features/gallery/data/recover';
import { galleryLocalTables, galleryTables } from '../src/features/gallery/data/schema';

import { createFakeDisk } from './support/fakePhotoDisk';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const A = '11110000-0000-4000-8000-000000000001';
const B = '11110000-0000-4000-8000-000000000002';
const now = new Date('2026-12-29T15:00:00.000Z');
const clock = () => now;
let seq = 0;
setIdGenerator(() => `60000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);

const photo = (day = '24', user = A): MediaItem =>
  newMedia({ taken_at: `2026-12-${day}T20:00:00.000Z`, mime: 'image/webp', width: 20, height: 10, bytes: 300, thumb_bytes: 40 }, user, clock);
const part = (bytes: number) => ({ mime: 'image/webp' as const, bytes, body: 'tmp' });

let db: LocalDb;
let repo: GalleryRepository;
let disk: ReturnType<typeof createFakeDisk>;
let files: MediaFiles;
beforeEach(async () => {
  db = await createSqliteLocalDb({ ...galleryTables, ...galleryLocalTables });
  repo = createLocalGallery(db, A, clock);
  disk = createFakeDisk();
  files = createMediaFilesOn(disk, A);
});
const save = (m: MediaItem) => files.savePending({ media: m, photo: part(300), thumb: part(40) });
const count = async (table: string) => (await db.getAll(`SELECT id FROM ${table}`)).length;
const trash = (id: string) => db.execute('UPDATE media SET deleted_at = ? WHERE id = ?', [now.toISOString(), id]);

describe('fotos no banco do aparelho', () => {
  it('adicionar grava a foto e a vez dela na fila; repetir não duplica', async () => {
    const m = photo();
    await repo.add(m);
    await repo.add(m);
    const s = await repo.snapshot();
    expect(s.media).toEqual([m]);
    expect(s.queue).toEqual([{ id: m.id, step: 'upload', attempts: 0, next_at: now.toISOString(), pause: null, created_at: now.toISOString() }]);
  });

  it('se a fila não gravar, a foto também não grava', async () => {
    const broken: LocalDb = {
      ...db,
      writeTransaction: (fn) =>
        db.writeTransaction((tx) => fn({ ...tx, execute: (sql, p) => (sql.includes('media_queue') ? Promise.reject(new Error('disco')) : tx.execute(sql, p)) })),
    };
    await expect(createLocalGallery(broken, A, clock).add(photo())).rejects.toMatchObject({ code: 'unavailable' });
    expect(await count('media')).toBe(0);
  });

  it('mostra da mais nova para a mais antiga, separa a lixeira e esconde as de outro dono', async () => {
    const [old, recent, trashed] = [photo('01'), photo('28'), photo('10')];
    for (const m of [old, recent, trashed]) await repo.add(m);
    await createLocalGallery(db, B, clock).add(photo('15', B));
    await trash(trashed.id);
    const s = await repo.snapshot();
    expect(s.media.map((m) => m.id)).toEqual([recent.id, old.id]);
    expect(s.trashed).toEqual([trashed.id]);
    expect(s.queue).toHaveLength(3);
    expect(await repo.exists(trashed.id)).toBe(true);
  });

  it('não grava foto de outro dono', async () => {
    await expect(repo.add(photo('15', B))).rejects.toMatchObject({ code: 'validation' });
  });

  it('confirmar marca enviada com os tamanhos medidos e tira da fila', async () => {
    const m = photo();
    await repo.add(m);
    await repo.confirmUpload(m.id, { bytes: 310, thumb_bytes: 41 });
    const s = await repo.snapshot();
    expect(s.media[0]).toMatchObject({ uploaded_at: now.toISOString(), bytes: 310, thumb_bytes: 41 });
    expect(s.queue).toEqual([]);
  });

  it('guardar a fila nunca traz de volta uma foto que já saiu dela', async () => {
    const m = photo();
    await repo.add(m);
    const [entry] = (await repo.snapshot()).queue;
    await repo.saveQueue([{ ...entry!, attempts: 3, pause: 'space' }]);
    expect((await repo.snapshot()).queue[0]).toMatchObject({ attempts: 3, pause: 'space' });
    await repo.leaveQueue(m.id);
    await repo.saveQueue([entry!]);
    expect((await repo.snapshot()).queue).toEqual([]);
  });

  it('foto adicionada no meio da leitura nunca aparece na fila sem a foto', async () => {
    const m = photo();
    let once = true;
    const racing: LocalDb = {
      ...db,
      async getAll<T>(sql: string, p?: never) {
        const rows = await db.getAll<T>(sql, p);
        if (once) {
          once = false;
          await repo.add(m);
        }
        return rows;
      },
    };
    const s = await createLocalGallery(racing, A, clock).snapshot();
    const known = s.media.map((x) => x.id);
    expect(s.queue.filter((q) => !known.includes(q.id))).toEqual([]);
  });

  it('avisa quando a foto ou a fila muda', async () => {
    const seen: number[] = [];
    const stop = repo.watch((s) => seen.push(s.media.length * 10 + s.queue.length));
    await vi.waitFor(() => expect(seen).toContain(0));
    const m = photo();
    await repo.add(m);
    await vi.waitFor(() => expect(seen.at(-1)).toBe(11));
    await repo.leaveQueue(m.id);
    await vi.waitFor(() => expect(seen.at(-1)).toBe(10));
    stop();
  });
});

describe('recuperar na abertura', () => {
  it('o app caiu entre gravar os arquivos e a linha: a foto volta', async () => {
    const m = photo();
    await save(m);
    expect(await recoverPending(files, repo)).toBe(1);
    const s = await repo.snapshot();
    expect(s.media).toEqual([m]);
    expect(s.queue.map((q) => q.id)).toEqual([m.id]);
    expect(await recoverPending(files, repo)).toBe(0);
    expect(await count('media')).toBe(1);
  });

  it('a linha voltou pela sincronização, mas a fila não: volta para a fila', async () => {
    const m = photo();
    await save(m);
    await repo.add(m);
    await repo.leaveQueue(m.id);
    expect(await recoverPending(files, repo)).toBe(1);
    expect((await repo.snapshot()).queue).toHaveLength(1);
  });

  it('o app caiu logo depois de confirmar: só arruma os arquivos', async () => {
    const m = photo();
    await save(m);
    await repo.add(m);
    await repo.confirmUpload(m.id, { bytes: 300, thumb_bytes: 40 });
    expect(await recoverPending(files, repo)).toBe(0);
    expect((await repo.snapshot()).queue).toEqual([]);
    expect(await files.pendingRecords()).toEqual([]);
    expect(await files.uri(m.id, 'photo')).not.toBeNull();
  });

  it('na fila e sem a linha: quem decide é o envio, perguntando ao servidor; nada é apagado aqui', async () => {
    const m = photo();
    await save(m);
    await repo.add(m);
    await db.execute('DELETE FROM media WHERE id = ?', [m.id]);
    expect(await recoverPending(files, repo)).toBe(0);
    expect((await repo.snapshot()).queue).toHaveLength(1);
    expect(await files.pendingRecords()).toHaveLength(1);
  });

  it('na lixeira: continua guardada e na fila', async () => {
    const m = photo();
    await save(m);
    await repo.add(m);
    await trash(m.id);
    expect(await recoverPending(files, repo)).toBe(0);
    expect((await repo.snapshot()).queue).toHaveLength(1);
    expect(await files.pendingRecords()).toHaveLength(1);
  });
});
