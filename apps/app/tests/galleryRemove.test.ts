import { setIdGenerator, type LocalDb } from '@glife/domain/core';
import { newMedia, type GalleryRepository, type MediaItem } from '@glife/domain/gallery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalGallery } from '../src/features/gallery/data/localGallery';
import { createMediaFilesOn, type MediaFiles, type PreparedPhoto } from '../src/features/gallery/data/mediaFilesCore';
import { galleryLocalTables, galleryTables } from '../src/features/gallery/data/schema';
import { SWEEP_WAIT_MS, openGallerySession } from '../src/features/gallery/data/session';

import { createFakeDisk } from './support/fakePhotoDisk';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const A = '11110000-0000-4000-8000-000000000001';
let seq = 0;
setIdGenerator(() => `b0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);
const photo = (): MediaItem => newMedia({ taken_at: '2026-12-24T20:00:00.000Z', mime: 'image/webp', width: 20, height: 10, bytes: 30, thumb_bytes: 10 }, A);
const prepared = (media: MediaItem): PreparedPhoto => ({ media, photo: { mime: 'image/webp', bytes: 30, body: 'f' }, thumb: { mime: 'image/webp', bytes: 10, body: 'm' } });
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

let db: LocalDb;
let repo: GalleryRepository;
let files: MediaFiles;
let disk: ReturnType<typeof createFakeDisk>;
let sweeps: number;
beforeEach(async () => {
  db = await createSqliteLocalDb({ ...galleryTables, ...galleryLocalTables });
  repo = createLocalGallery(db, A);
  disk = createFakeDisk();
  files = createMediaFilesOn(disk, A);
  sweeps = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const open = (over: Partial<Parameters<typeof openGallerySession>[0]> = {}) =>
  openGallerySession({
    userId: A,
    repo,
    files,
    uploader: { kick: () => undefined, progress: () => new Map(), subscribe: () => () => undefined, idle: async () => undefined, stop: async () => undefined },
    prepare: async () => prepared(photo()),
    lost: async () => [],
    dropOtherOwners: async () => undefined,
    sweep: async () => void sweeps++,
    ...over,
  });
const pending = async () => {
  const m = photo();
  await files.savePending(prepared(m));
  await repo.add(m);
  return m;
};

describe('apagar de vez', () => {
  it('foto que ainda não subiu: somem os arquivos, a linha e a vez na fila', async () => {
    const m = await pending();
    const s = open();
    await s.ready;
    await repo.trash([m.id]);
    expect(await s.remove([m.id])).toBe(1);
    expect(disk.paths()).toEqual([]);
    expect(await repo.snapshot()).toMatchObject({ media: [], trash: [], queue: [] });
    await s.close();
  });

  it('o app cai entre os arquivos e a linha: a foto não ressuscita e segue na lixeira', async () => {
    const m = await pending();
    await repo.trash([m.id]);
    const s = open({ repo: { ...repo, deleteForever: async () => Promise.reject(new Error('caiu')) } });
    await s.ready;
    await expect(s.remove([m.id])).rejects.toThrow();
    await s.close();
    const again = open();
    await again.ready;
    expect(await repo.snapshot()).toMatchObject({ media: [], trashed: [m.id] });
    expect(await again.remove([m.id])).toBe(1);
    await again.close();
  });

  it('foto fora da lixeira não perde nada', async () => {
    const m = await pending();
    const s = open();
    await s.ready;
    expect(await s.remove([m.id])).toBe(0);
    expect(disk.paths()).toHaveLength(3);
    expect((await repo.snapshot()).media).toHaveLength(1);
    await s.close();
  });
});

describe('limpeza dos 30 dias', () => {
  it('foto restaurada em outro aparelho não é apagada: só limpa depois de receber o que há na nuvem', async () => {
    const m = await pending();
    await repo.trash([m.id]);
    await db.execute('UPDATE media SET deleted_at = ? WHERE id = ?', [daysAgo(31), m.id]);
    const album = await repo.createAlbum('Velho', []);
    await repo.trashAlbum(album);
    await db.execute('UPDATE albums SET deleted_at = ?', [daysAgo(31)]);
    const s = open();
    await s.ready;
    expect((await repo.snapshot()).trashed).toEqual([m.id]);
    // A sincronização traz as duas restauradas.
    await db.execute('UPDATE media SET deleted_at = NULL');
    await db.execute('UPDATE albums SET deleted_at = NULL');
    await s.purge();
    const now = await repo.snapshot();
    expect([now.media.length, now.albums.length]).toEqual([1, 1]);
    expect(disk.paths()).toHaveLength(3);
    await s.close();
  });
  it('apaga o que passou de 30 dias, foto e álbum, e deixa o resto', async () => {
    const [d31, d29] = [await pending(), await pending()];
    await repo.trash([d31.id, d29.id]);
    const album = await repo.createAlbum('Velho', []);
    await repo.trashAlbum(album);
    await db.execute('UPDATE media SET deleted_at = ? WHERE id = ?', [daysAgo(31), d31.id]);
    await db.execute('UPDATE media SET deleted_at = ? WHERE id = ?', [daysAgo(29), d29.id]);
    await db.execute('UPDATE albums SET deleted_at = ?', [daysAgo(31)]);
    const s = open();
    await s.purge();
    expect((await repo.snapshot()).trashed).toEqual([d29.id]);
    expect(disk.paths().every((p) => p.includes(d29.id))).toBe(true);
    expect(await db.getAll('SELECT id FROM albums')).toEqual([]);
    await s.close();
  });
});

describe('limpeza na nuvem', () => {
  it('uma vez na abertura e outra um tempo depois de apagar, juntando pedidos seguidos', async () => {
    const [a, b] = [await pending(), await pending()];
    await repo.trash([a.id, b.id]);
    const s = open();
    await s.ready;
    expect(sweeps).toBe(1);
    vi.useFakeTimers();
    await s.remove([a.id]);
    await s.remove([b.id]);
    expect(sweeps).toBe(1);
    await vi.advanceTimersByTimeAsync(SWEEP_WAIT_MS);
    expect(sweeps).toBe(2);
    await s.close();
  });

  it('esvaziar uma lixeira grande pede limpezas até acabar (o servidor apaga 100 por vez)', async () => {
    const many = Array.from({ length: 250 }, photo);
    for (const m of many) await repo.add(m);
    await repo.trash(many.map((m) => m.id));
    const s = open();
    await s.ready;
    sweeps = 0;
    vi.useFakeTimers();
    await s.remove(many.map((m) => m.id));
    await vi.advanceTimersByTimeAsync(SWEEP_WAIT_MS);
    expect(sweeps).toBe(3);
    await s.close();
  });

  it('sem internet nada para, e depois de sair nada mais roda', async () => {
    const m = await pending();
    await repo.trash([m.id]);
    const s = open({ sweep: async () => (sweeps++, Promise.reject(new Error('rede'))) });
    await s.ready;
    vi.useFakeTimers();
    expect(await s.remove([m.id])).toBe(1);
    await s.close();
    await vi.advanceTimersByTimeAsync(SWEEP_WAIT_MS * 2);
    expect(sweeps).toBe(1);
    expect(await s.remove([m.id])).toBe(0);
  });
});
