import { setIdGenerator } from '@glife/domain/core';
import { newMedia, newQueueEntry, type GalleryRepository, type MediaItem, type QueueEntry } from '@glife/domain/gallery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalGallery } from '../src/features/gallery/data/localGallery';
import { clearOwners, createMediaFilesOn, type MediaFiles, type PreparedPhoto } from '../src/features/gallery/data/mediaFilesCore';
import { createPhotoLoader } from '../src/features/gallery/data/photoLoader';
import { exitQuestion, photoState } from '../src/features/gallery/data/photoState';
import { galleryLocalTables, galleryTables } from '../src/features/gallery/data/schema';
import { openGallerySession } from '../src/features/gallery/data/session';
import { createGalleryExit } from '../src/features/gallery/data/signOut';
import type { Uploader } from '../src/features/gallery/data/uploader';

import { createFakeDisk } from './support/fakePhotoDisk';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const A = '11110000-0000-4000-8000-000000000001';
const B = '11110000-0000-4000-8000-000000000002';
const now = new Date('2026-12-29T15:00:00.000Z');
let seq = 0;
setIdGenerator(() => `a0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);
const photo = (user = A): MediaItem => newMedia({ taken_at: '2026-12-24T20:00:00.000Z', mime: 'image/webp', width: 20, height: 10, bytes: 30, thumb_bytes: 10 }, user);
const prepared = (media: MediaItem): PreparedPhoto => ({ media, photo: { mime: 'image/webp', bytes: 30, body: 'f' }, thumb: { mime: 'image/webp', bytes: 10, body: 'm' } });
const src = (uri: string) => ({ uri, width: 0, height: 0 });

let repo: GalleryRepository;
let files: MediaFiles;
let disk: ReturnType<typeof createFakeDisk>;
let log: string[];
let sendsAll: boolean;
let uploader: Uploader;
beforeEach(async () => {
  repo = createLocalGallery(await createSqliteLocalDb({ ...galleryTables, ...galleryLocalTables }), A);
  disk = createFakeDisk();
  files = createMediaFilesOn(disk, A);
  log = [];
  sendsAll = true;
  uploader = {
    kick: (r) => void log.push(`aviso ${r}`),
    progress: () => new Map(),
    subscribe: () => () => undefined,
    idle: async () => {
      if (sendsAll) for (const q of (await repo.snapshot()).queue) await repo.confirmUpload(q.id, { bytes: 1, thumb_bytes: 1 });
    },
    stop: async () => void log.push('parou'),
  };
});
const open = (over: Partial<Parameters<typeof openGallerySession>[0]> = {}) =>
  openGallerySession({
    userId: A,
    repo,
    files,
    uploader,
    prepare: async () => prepared(photo()),
    lost: async () => [],
    dropOtherOwners: async () => void log.push('limpou outros donos'),
    sweep: async () => undefined,
    ...over,
  });

describe('abertura da galeria', () => {
  it('limpa outros donos, recupera pendentes, avisa a fila e traz a foto da câmera que se perdeu', async () => {
    const m = photo();
    await files.savePending(prepared(m));
    const s = open({ lost: async () => [src('camera')] });
    await s.ready;
    const { queue } = await repo.snapshot();
    expect(queue).toHaveLength(2);
    expect(queue.map((q) => q.id)).toContain(m.id);
    expect(log.slice(0, 3)).toEqual(['limpou outros donos', 'aviso session', 'aviso foreground']);
    await s.close();
  });

  it('uma falha na limpeza não impede de enviar', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const s = open({ dropOtherOwners: async () => Promise.reject(new Error('disco')) });
    await s.ready;
    expect(log).toContain('aviso foreground');
    warn.mockRestore();
    await s.close();
  });

  it('dois pedidos de adicionar ao mesmo tempo preparam uma foto por vez', async () => {
    let busy = 0;
    let most = 0;
    const s = open({
      prepare: async () => {
        most = Math.max(most, ++busy);
        await new Promise((r) => setTimeout(r, 1));
        busy--;
        return prepared(photo());
      },
    });
    const [a, b] = await Promise.all([s.add([src('1'), src('2')]), s.add([src('3')])]);
    expect([a.added.length, b.added.length, most]).toEqual([2, 1, 1]);
    await s.close();
  });
});

describe('fechar no meio', () => {
  it('sair enquanto prepara: espera a que está em curso, não grava depois', async () => {
    let release = () => {};
    let preparing = () => {};
    const started = new Promise<void>((r) => (preparing = r));
    const s = open({
      prepare: async () => {
        preparing();
        await new Promise<void>((r) => (release = r));
        return prepared(photo());
      },
    });
    const adding = s.add([src('1'), src('2')]);
    await started;
    const closing = s.close();
    let closed = false;
    void closing.then(() => (closed = true));
    await Promise.resolve();
    expect(closed).toBe(false);
    release();
    await closing;
    expect((await adding).added).toEqual([]);
    expect((await repo.snapshot()).media).toEqual([]);
    expect(disk.paths()).toEqual([]);
  });
});

describe('sair da conta', () => {
  const exitOn = (keepPending: boolean) => createGalleryExit({ clear: (what) => clearOwners(disk, what), keepPending });
  const withPending = async () => {
    const s = open();
    await s.add([src('1')]);
    await files.cache(photo().id, 'thumb', 'https://x.test/t');
    return s;
  };
  const roots = () => [...new Set(disk.paths().map((p) => p.split('/')[0]))];

  it('sessão encerrada no Android: as pendentes ficam, o cache sai', async () => {
    const exit = exitOn(true);
    exit.opened(await withPending());
    await exit.clear();
    expect(roots()).toEqual(['pending']);
    expect(log).toContain('parou');
  });

  it('no navegador sai tudo', async () => {
    const exit = exitOn(false);
    exit.opened(await withPending());
    await exit.clear();
    expect(disk.paths()).toEqual([]);
  });

  it('"Sair e perder as fotos" apaga tudo, e só vale para essa saída', async () => {
    const exit = exitOn(true);
    exit.opened(await withPending());
    exit.discardPending(true);
    await exit.clear();
    expect(disk.paths()).toEqual([]);
    exit.opened(await withPending());
    await exit.clear();
    expect(roots()).toEqual(['pending']);
  });

  it('se apagar falhar, a escolha continua valendo na nova tentativa', async () => {
    const clear = vi.fn().mockRejectedValueOnce(new Error('disco')).mockResolvedValue(undefined);
    const exit = createGalleryExit({ clear, keepPending: true });
    exit.discardPending(true);
    await expect(exit.clear()).rejects.toThrow();
    await exit.clear();
    expect(clear.mock.calls).toEqual([['all'], ['all']]);
  });

  it('outra conta que entra não herda nada', async () => {
    await (await withPending()).close();
    const { dropOwnersExcept } = await import('../src/features/gallery/data/mediaFilesCore');
    await dropOwnersExcept(disk, B);
    expect(disk.paths()).toEqual([]);
  });

  it('enviar tudo só dá certo se a fila esvaziou', async () => {
    const s = await withPending();
    expect(await s.pending()).toBe(1);
    sendsAll = false;
    expect(await s.sendAll()).toBe(false);
    sendsAll = true;
    expect(await s.sendAll()).toBe(true);
    expect(log.filter((l) => l === 'aviso manual')).toHaveLength(2);
    await s.close();
  });

  it('fotos ainda sendo preparadas contam, e "Enviar e sair" espera por elas', async () => {
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const s = open({ prepare: async () => (await gate, prepared(photo())) });
    const adding = s.add([src('1'), src('2'), src('3')]);
    expect(await s.pending()).toBe(3);
    const sending = s.sendAll();
    release();
    expect(await sending).toBe(true);
    expect((await adding).added).toHaveLength(3);
    expect((await repo.snapshot()).media.every((m) => m.uploaded_at)).toBe(true);
    await s.close();
  });

  it('foto que não pôde ser lida deixa de contar', async () => {
    const s = open({ prepare: async () => Promise.reject(new Error('x')) });
    await s.add([src('1')]);
    expect(await s.pending()).toBe(0);
    await s.close();
  });

  it('escolheu perder as fotos mas a saída falhou: a escolha não vale para uma saída muito depois', async () => {
    let at = 0;
    const clear = vi.fn(async () => undefined);
    const exit = createGalleryExit({ clear, keepPending: true, now: () => at });
    exit.discardPending(true);
    at = 10 * 60_000;
    await exit.clear();
    expect(clear).toHaveBeenCalledWith('cache');
  });

  it('a pergunta', () => {
    expect(exitQuestion(3, 'ok')).toEqual({ title: '3 fotos ainda não subiram', canSend: true, reason: 'Se você sair agora, elas se perdem.' });
    expect(exitQuestion(1, 'offline')).toEqual({ title: '1 foto ainda não subiu', canSend: false, reason: 'Sem internet para enviar agora. Se você sair, ela se perde.' });
    expect(exitQuestion(2, 'space')).toMatchObject({ canSend: false, reason: 'Sem espaço na nuvem para enviar. Se você sair, elas se perdem.' });
    expect(exitQuestion(2, 'rejected')).toMatchObject({ canSend: true });
  });
});

describe('situação de cada foto', () => {
  const m = photo();
  const entry = (over: Partial<QueueEntry> = {}) => ({ ...newQueueEntry(m.id, now), ...over });
  it.each([
    [{ ...m, uploaded_at: now.toISOString() }, null, true, 'sent'],
    [m, entry(), true, 'sending'],
    [m, entry(), false, 'waiting'],
    [m, entry({ attempts: 2 }), true, 'waiting'],
    [m, entry({ pause: 'space' }), true, 'space'],
    [m, entry({ pause: 'rejected' }), false, 'rejected'],
    [m, entry({ pause: 'auth' }), true, 'auth'],
    [m, null, true, 'elsewhere'],
  ] as const)('%#: %s', (media, e, online, state) => {
    expect(photoState(media, e, online)).toBe(state);
  });
});

describe('ver a foto', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now }));
  afterEach(() => void vi.useRealTimers());
  const flush = async <T,>(p: Promise<T>) => {
    await vi.advanceTimersByTimeAsync(50);
    return p;
  };
  const ids = (n: number) => Array.from({ length: n }, () => photo().id);

  it('a do aparelho aparece sem pedir nada à nuvem', async () => {
    const m = photo();
    await files.savePending(prepared(m));
    const view = vi.fn();
    expect(await createPhotoLoader({ files, view }).load(m.id, 'thumb', false)).toEqual({ state: 'ready', uri: expect.any(String) });
    expect(view).not.toHaveBeenCalled();
  });

  it('junta as miniaturas em lotes de até 100', async () => {
    const view = vi.fn(async (list: string[]) => Object.fromEntries(list.map((id) => [id, `https://x.test/${id}`])));
    const loader = createPhotoLoader({ files, view });
    const all = await flush(Promise.all(ids(130).map((id) => loader.load(id, 'thumb', true))));
    expect(all.every((r) => r.state === 'ready')).toBe(true);
    expect(view.mock.calls.map(([list]) => list.length)).toEqual([100, 30]);
  });

  it('reaproveita o endereço por 9 minutos', async () => {
    const [id] = ids(1) as [string];
    disk.failDownloads = true;
    const view = vi.fn(async () => ({ [id]: 'https://x.test/a' }));
    const loader = createPhotoLoader({ files, view });
    const load = () => flush(loader.load(id, 'thumb', true));
    expect(await load()).toEqual({ state: 'offline', uri: null });
    disk.failDownloads = false;
    expect((await load()).state).toBe('ready');
    await files.remove(id);
    await load();
    expect(view).toHaveBeenCalledTimes(2);
    await files.remove(id);
    vi.setSystemTime(Date.now() + 10 * 60_000);
    await load();
    expect(view).toHaveBeenCalledTimes(3);
  });

  it('sem internet, sem arquivo na nuvem e ainda em outro aparelho', async () => {
    const [id] = ids(1) as [string];
    const offline = createPhotoLoader({ files, view: async () => Promise.reject(new Error('rede')) });
    expect((await flush(offline.load(id, 'photo', true))).state).toBe('offline');
    const empty = createPhotoLoader({ files, view: async () => ({}) });
    expect((await flush(empty.load(id, 'photo', true))).state).toBe('missing');
    expect((await flush(empty.load(id, 'photo', false))).state).toBe('missing');
  });
});
