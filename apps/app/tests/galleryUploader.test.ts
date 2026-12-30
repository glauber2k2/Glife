import { setIdGenerator } from '@glife/domain/core';
import { newMedia, type GalleryRepository, type MediaItem, type QueueOutcome } from '@glife/domain/gallery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalGallery } from '../src/features/gallery/data/localGallery';
import type { MediaApi } from '../src/features/gallery/data/mediaApi';
import { createMediaFilesOn, type MediaFiles } from '../src/features/gallery/data/mediaFilesCore';
import { galleryLocalTables, galleryTables } from '../src/features/gallery/data/schema';
import { createUploader, type Uploader, type UploadPart } from '../src/features/gallery/data/uploader';

import { createFakeDisk } from './support/fakePhotoDisk';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const A = '11110000-0000-4000-8000-000000000001';
let seq = 0;
setIdGenerator(() => `80000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);

let db: Awaited<ReturnType<typeof createSqliteLocalDb>>;
let repo: GalleryRepository;
let files: MediaFiles;
let uploader: Uploader;
let calls: string[];
let api: { [K in keyof MediaApi]: MediaApi[K] };
let send: UploadPart;
const short = new Map<string, string>();

async function add(name: string): Promise<MediaItem> {
  const m = newMedia({ taken_at: '2026-12-24T20:00:00.000Z', mime: 'image/webp', width: 20, height: 10, bytes: 300, thumb_bytes: 100 }, A);
  short.set(m.id, name);
  await files.savePending({ media: m, photo: { mime: 'image/webp', bytes: 300, body: 'f' }, thumb: { mime: 'image/webp', bytes: 100, body: 'm' } });
  await repo.add(m);
  vi.setSystemTime(Date.now() + 1);
  return m;
}
const queue = async () => (await repo.snapshot()).queue.map((q) => [short.get(q.id), q.step, q.pause]);
const build = (over: Partial<Parameters<typeof createUploader>[0]> = {}) =>
  createUploader({ repo, files, api: { reserve: (m) => api.reserve(m), confirm: (i) => api.confirm(i), view: (i, v) => api.view(i, v), usage: () => api.usage(), sweep: () => api.sweep() }, upload: (...a) => send(...a), exclusive: (fn) => fn(), ...over });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2026-12-29T15:00:00.000Z') });
  db = await createSqliteLocalDb({ ...galleryTables, ...galleryLocalTables });
  repo = createLocalGallery(db, A);
  files = createMediaFilesOn(createFakeDisk(), A);
  calls = [];
  api = {
    reserve: async (m) => {
      calls.push(`reservar ${short.get(m.id)}`);
      return { status: 'ok', photo_url: `${short.get(m.id)}/foto`, thumb_url: `${short.get(m.id)}/mini` };
    },
    confirm: async (id) => {
      calls.push(`confirmar ${short.get(id)}`);
      return { bytes: 310, thumb_bytes: 101 };
    },
    view: async () => ({}),
    usage: async () => ({ used: 0, limit: 1 }),
    sweep: async () => undefined,
  };
  send = async (url, part, onProgress) => {
    calls.push(`enviar ${url}`);
    onProgress(part.bytes);
    return 'uploaded';
  };
  uploader = build();
});
afterEach(async () => {
  await uploader.stop();
  vi.useRealTimers();
});
const run = async (reason: Parameters<Uploader['kick']>[0] = 'timer') => {
  uploader.kick(reason);
  await uploader.idle();
};

describe('envio', () => {
  it('manda a miniatura, a foto, confirma e guarda para ver sem internet', async () => {
    const m = await add('a');
    await run();
    expect(calls).toEqual(['reservar a', 'enviar a/mini', 'enviar a/foto', 'confirmar a']);
    const s = await repo.snapshot();
    expect(s.queue).toEqual([]);
    expect(s.media[0]).toMatchObject({ bytes: 310, thumb_bytes: 101 });
    expect(s.media[0]!.uploaded_at).not.toBeNull();
    expect(await files.pendingRecords()).toEqual([]);
    expect(await files.uri(m.id, 'photo')).not.toBeNull();
  });

  it('uma foto por vez, da mais antiga para a mais nova, mesmo com vários avisos seguidos', async () => {
    await add('a');
    await add('b');
    uploader.kick('timer');
    uploader.kick('online');
    uploader.kick('foreground');
    await uploader.idle();
    expect(calls).toEqual(['reservar a', 'enviar a/mini', 'enviar a/foto', 'confirmar a', 'reservar b', 'enviar b/mini', 'enviar b/foto', 'confirmar b']);
  });

  it('foto adicionada enquanto outra sobe também vai', async () => {
    await add('a');
    const confirm = api.confirm;
    api.confirm = async (id) => {
      if (short.get(id) === 'a') {
        await add('b');
        uploader.kick('timer');
      }
      return confirm(id);
    };
    await run();
    expect(calls).toContain('confirmar b');
  });

  it('já estava na nuvem: só confirma', async () => {
    await add('a');
    api.reserve = async () => ({ status: 'stored' });
    await run();
    expect(calls).toEqual(['confirmar a']);
  });

  it('o progresso vai de 0 a 1 somando os dois arquivos, e some no fim', async () => {
    const m = await add('a');
    const seen: (number | undefined)[] = [];
    uploader.subscribe(() => seen.push(uploader.progress().get(m.id)));
    await run();
    expect(seen).toEqual([0, 0.25, 1, undefined]);
  });
});

describe('quando algo dá errado', () => {
  it('a rede cai no meio da segunda parte: espera e reenvia, sem perder o arquivo', async () => {
    const m = await add('a');
    const ok = send;
    send = async (url, ...rest) => (url.endsWith('foto') ? 'retry' : ok(url, ...rest));
    await run();
    expect(await queue()).toEqual([['a', 'upload', null]]);
    expect(await files.pendingPart(m.id, 'photo')).not.toBeNull();
    expect(uploader.progress().size).toBe(0);
    send = ok;
    await vi.advanceTimersByTimeAsync(4_000);
    expect(await queue()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_500);
    await uploader.idle();
    expect(await queue()).toEqual([]);
  });

  it.each([['rejected', 'rejected'], ['no_space', 'space'], ['auth', 'auth']] as const)('%s pausa só essa foto; as outras seguem', async (outcome, pause) => {
    await add('a');
    await add('b');
    const reserve = api.reserve;
    api.reserve = async (m) => (short.get(m.id) === 'a' ? outcome : reserve(m));
    await run();
    expect(await queue()).toEqual([['a', 'upload', pause]]);
    expect(calls).toContain('confirmar b');
  });

  it('"Tentar de novo" envia a recusada', async () => {
    await add('a');
    const reserve = api.reserve;
    api.reserve = async () => 'rejected';
    await run();
    api.reserve = reserve;
    await run('foreground');
    expect(await queue()).toHaveLength(1);
    await run('manual');
    expect(await queue()).toEqual([]);
  });

  it('excluída de vez no servidor: sai da fila e perde os arquivos', async () => {
    const m = await add('a');
    api.reserve = async () => 'gone';
    await run();
    expect(await queue()).toEqual([]);
    expect(await files.uri(m.id, 'photo')).toBeNull();
  });

  it('a linha sumiu e o servidor diz que foi excluída: sai da fila e perde os arquivos', async () => {
    const m = await add('a');
    await db.execute('DELETE FROM media', []);
    api.reserve = async () => 'gone';
    await run();
    expect(await queue()).toEqual([]);
    expect(await files.uri(m.id, 'photo')).toBeNull();
  });

  it('a linha sumiu sem ninguém excluir (o servidor recusou a gravação): a foto volta e sobe', async () => {
    const m = await add('a');
    await db.execute('DELETE FROM media', []);
    await run();
    const s = await repo.snapshot();
    expect(s.media.map((x) => [x.id, x.uploaded_at !== null])).toEqual([[m.id, true]]);
    expect(await files.uri(m.id, 'photo')).not.toBeNull();
  });

  it('a linha sumiu e não há internet para perguntar: nada é apagado', async () => {
    const m = await add('a');
    await db.execute('DELETE FROM media', []);
    api.reserve = async () => 'retry';
    await run();
    expect(await queue()).toEqual([['a', 'upload', null]]);
    expect(await files.pendingPart(m.id, 'photo')).not.toBeNull();
  });

  it('o banco foi limpo no meio (saída da conta): os arquivos ficam', async () => {
    const m = await add('a');
    const full = await repo.snapshot();
    let n = 0;
    repo.snapshot = async () => (n++ ? { ...full, media: [], queue: [] } : { ...full, media: [] });
    await run();
    expect(await files.pendingPart(m.id, 'photo')).not.toBeNull();
  });

  it('na lixeira espera; as outras seguem', async () => {
    const m = await add('a');
    await add('b');
    const snapshot = repo.snapshot;
    repo.snapshot = async () => {
      const s = await snapshot();
      return { ...s, media: s.media.filter((x) => x.id !== m.id), trashed: [m.id] };
    };
    await run();
    expect(calls).toContain('confirmar b');
    expect(await queue()).toEqual([['a', 'upload', null]]);
    expect(await files.uri(m.id, 'photo')).not.toBeNull();
  });

  it('erro inesperado conta como falta de rede', async () => {
    await add('a');
    api.reserve = async () => {
      throw new Error('x');
    };
    await run();
    expect((await repo.snapshot()).queue[0]).toMatchObject({ attempts: 1, pause: null });
  });

  it('se a fila não grava, não vira envio em laço', async () => {
    await add('a');
    const reserve = vi.fn(async (): Promise<QueueOutcome> => 'retry');
    api.reserve = reserve;
    repo.saveQueue = async () => {
      throw new Error('disco');
    };
    await run();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(reserve).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(reserve.mock.calls.length).toBeLessThanOrEqual(5);
  });
});

describe('pedido que nunca responde', () => {
  const never = () => new Promise<never>(() => {});
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(61_000);
    await uploader.idle();
  };

  it.each(['reserve', 'confirm'] as const)('%s: desiste depois de um tempo e a fila anda', async (step) => {
    await add('a');
    const answer = api[step];
    api[step] = never;
    uploader.kick('timer');
    await settle();
    api[step] = answer as never;
    await run('manual');
    expect(await queue()).toEqual([]);
  });

  it('envio parado sem mandar nada desiste; envio lento que avança, não', async () => {
    await add('a');
    send = never;
    uploader.kick('timer');
    await settle();
    expect((await repo.snapshot()).queue[0]).toMatchObject({ step: 'upload', attempts: 1 });
    send = async (_url, part, onProgress) => {
      for (let i = 1; i <= 4; i++) {
        await new Promise((r) => setTimeout(r, 40_000));
        onProgress((part.bytes * i) / 4);
      }
      return 'uploaded';
    };
    uploader.kick('manual');
    await vi.advanceTimersByTimeAsync(400_000);
    await uploader.idle();
    expect(await queue()).toEqual([]);
  });

  it('parar não espera a resposta', async () => {
    await add('a');
    api.reserve = never;
    uploader.kick('timer');
    await vi.advanceTimersByTimeAsync(10);
    await expect(uploader.stop()).resolves.toBeUndefined();
  });
});

describe('parar', () => {
  it('interrompe o envio e não grava mais nada', async () => {
    await add('a');
    let started = () => {};
    const sending = new Promise<void>((r) => (started = r));
    send = (_url, _part, _p, signal) =>
      new Promise((resolve) => {
        signal.addEventListener('abort', () => resolve('retry'));
        started();
      });
    const saved = vi.spyOn(repo, 'saveQueue');
    uploader.kick('timer');
    await sending;
    saved.mockClear();
    await uploader.stop();
    expect(saved).not.toHaveBeenCalled();
    uploader.kick('manual');
    await uploader.idle();
    expect((await repo.snapshot()).queue[0]!.attempts).toBe(0);
  });

  it('não fica preso esperando a vez de outra aba', async () => {
    await uploader.stop();
    uploader = build({ exclusive: () => new Promise(() => {}) });
    await add('a');
    uploader.kick('timer');
    await expect(uploader.stop()).resolves.toBeUndefined();
  });
});
