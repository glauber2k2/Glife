import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createMediaHandler } from '../functions/media-sign/handler.ts';
import type { MediaLedger, MediaObject } from '../functions/media-sign/ledger.ts';
import { createSupabaseStore, type MediaStore } from '../functions/media-sign/store.ts';

vi.mock('@glife/domain/gallery', () => import('../../packages/domain/src/gallery/index.ts'));

const id = (n: number) => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const claims: Record<string, Record<string, unknown>> = {
  a: { sub: 'user-a', aal: 'aal2' },
  b: { sub: 'user-b', aal: 'aal2' },
  senha: { sub: 'user-a', aal: 'aal1' },
};

type Entry = MediaObject & { user: string; bytes: number; old?: boolean };

/** Livro de contas e balde em memória, com as mesmas respostas das funções SQL. */
function setup(limit = 1_000_000) {
  const book: Entry[] = [];
  const files = new Map<string, number>();
  const broken = { store: false, sweep: false };
  const find = (user: string, mediaId: string) => book.find((e) => e.user === user && e.media_id === mediaId);
  const ledger: MediaLedger = {
    async reserve(user, r) {
      const old = find(user, r.id);
      if (old?.state === 'stored') return { ...old, status: 'stored' };
      if (old && old.state !== 'reserved') return { status: 'gone' };
      const used = book.filter((e) => e.user === user && e !== old).reduce((s, e) => s + e.bytes, 0);
      if (used + r.bytes + r.thumb_bytes > limit) return { status: 'no_space' };
      const e = old ?? { user, media_id: r.id, state: 'reserved' as const, provider: 'supabase', object_key: `${user}/${r.id}.webp`, thumb_key: `${user}/${r.id}_thumb.webp`, bytes: 0 };
      e.bytes = r.bytes + r.thumb_bytes;
      if (!old) book.push(e);
      return { ...e, status: 'ok' };
    },
    async confirm(user, mediaId, bytes, thumb) {
      const e = find(user, mediaId);
      if (!e || (e.state !== 'reserved' && e.state !== 'stored')) return false;
      e.state = 'stored';
      e.bytes = bytes + thumb;
      return true;
    },
    keys: async (user, ids) => book.filter((e) => e.user === user && ids.includes(e.media_id)),
    usage: async (user) => book.filter((e) => e.user === user).reduce((s, e) => s + e.bytes, 0),
    async sweepList(user) {
      if (broken.sweep) throw new Error('banco fora');
      return book.filter((e) => e.user === user && (e.state === 'discarded' || (e.state === 'reserved' && e.old)));
    },
    async sweepDone(_user, ids) {
      for (const i of ids) book.splice(book.findIndex((e) => e.media_id === i), 1);
    },
  };
  const guard = () => {
    if (broken.store) throw new Error('falha em user-a/segredo.webp');
  };
  const store: MediaStore = {
    createUploadUrl: vi.fn(async (key: string) => (guard(), `https://envio.test/${key}`)),
    stat: async (key) => (guard(), files.has(key) ? { bytes: files.get(key)! } : null),
    createViewUrls: async (keys) => (guard(), Object.fromEntries(keys.map((k) => [k, `https://leitura.test/${k}`]))),
    remove: async (keys) => (guard(), keys.forEach((k) => files.delete(k))),
  };
  const handler = createMediaHandler({ verify: async (jwt) => claims[jwt] ?? null, ledger, stores: { supabase: store } });
  const call = async (body: unknown, token: string | null = 'a') => {
    const res = await handler(
      new Request('https://example.test/functions/v1/media-sign', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  const upload = (n: number, bytes = 300, token = 'a') => call({ action: 'upload', id: id(n), mime: 'image/webp', bytes, thumb_bytes: 40 }, token);
  const put = (n: number, bytes = 310, user = 'user-a') => files.set(`${user}/${id(n)}.webp`, bytes);
  const putThumb = (n: number, bytes = 41, user = 'user-a') => files.set(`${user}/${id(n)}_thumb.webp`, bytes);
  const entry = (n: number) => book.find((e) => e.media_id === id(n));
  return { call, upload, put, putThumb, entry, store, files, broken, handler };
}

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => log.mockRestore());

describe('quem pode pedir', () => {
  it('só POST, com sessão e segundo fator', async () => {
    const { call, handler, store } = setup();
    expect((await handler(new Request('https://example.test/x'))).status).toBe(405);
    expect((await handler(new Request('https://example.test/x', { method: 'OPTIONS' }))).status).toBe(204);
    expect((await call({ action: 'usage' }, null)).status).toBe(401);
    expect((await call({ action: 'usage' }, 'senha')).status).toBe(403);
    expect(store.createUploadUrl).not.toHaveBeenCalled();
  });

  it.each([
    ['ação desconhecida', { action: 'apagar', id: id(1) }],
    ['id que não é UUID', { action: 'confirm', id: '../outra-pasta' }],
    ['formato fora da lista', { action: 'upload', id: id(1), mime: 'image/png', bytes: 1, thumb_bytes: 1 }],
    ['arquivo acima do teto', { action: 'upload', id: id(1), mime: 'image/webp', bytes: 5_000_001, thumb_bytes: 1 }],
    ['campo a mais', { action: 'confirm', id: id(1), object_key: 'x' }],
    ['101 fotos de uma vez', { action: 'view', variant: 'thumb', ids: Array.from({ length: 101 }, (_, i) => id(i)) }],
    ['corpo que não é JSON', 'oi'],
  ])('recusa %s', async (_nome, body) => {
    expect(await setup().call(body)).toMatchObject({ status: 400, body: { code: 'invalid' } });
  });
});

describe('enviar', () => {
  it('devolve os dois endereços, e repetir o pedido funciona', async () => {
    const { upload } = setup();
    const first = await upload(1);
    expect(first).toEqual({ status: 200, body: { status: 'ok', photo_url: `https://envio.test/user-a/${id(1)}.webp`, thumb_url: `https://envio.test/user-a/${id(1)}_thumb.webp` } });
    expect(await upload(1)).toEqual(first);
  });

  it('já guardada: avisa, sem endereço novo', async () => {
    const { upload, put, putThumb, call, store } = setup();
    await upload(1);
    put(1);
    putThumb(1);
    await call({ action: 'confirm', id: id(1) });
    vi.mocked(store.createUploadUrl).mockClear();
    expect(await upload(1)).toEqual({ status: 200, body: { status: 'stored' } });
    expect(store.createUploadUrl).not.toHaveBeenCalled();
  });

  it('sem espaço: 409 e nenhum endereço criado', async () => {
    const { upload, store } = setup(339);
    expect(await upload(1)).toMatchObject({ status: 409, body: { code: 'no_space' } });
    expect(store.createUploadUrl).not.toHaveBeenCalled();
  });

  it('excluída de vez: 410', async () => {
    const { upload, entry } = setup();
    await upload(1);
    await upload(2);
    entry(1)!.state = 'removed';
    expect(await upload(1)).toMatchObject({ status: 410, body: { code: 'gone' } });
  });
});

describe('confirmar', () => {
  it('guarda o tamanho medido, não o declarado; repetir dá o mesmo', async () => {
    const { upload, put, putThumb, call } = setup();
    await upload(1, 300);
    put(1, 555);
    putThumb(1, 44);
    const done = { status: 200, body: { bytes: 555, thumb_bytes: 44 } };
    expect(await call({ action: 'confirm', id: id(1) })).toEqual(done);
    expect(await call({ action: 'confirm', id: id(1) })).toEqual(done);
    expect((await call({ action: 'usage' })).body).toEqual({ used: 599, limit: 950_000_000 });
  });

  it('com um arquivo só, com nenhum ou de outro dono: 404, sem guardar', async () => {
    const { upload, put, call, entry } = setup();
    await upload(1);
    expect(await call({ action: 'confirm', id: id(1) })).toMatchObject({ status: 404, body: { code: 'missing' } });
    put(1);
    expect((await call({ action: 'confirm', id: id(1) })).status).toBe(404);
    expect((await call({ action: 'confirm', id: id(1) }, 'b')).status).toBe(404);
    expect(entry(1)!.state).toBe('reserved');
  });

  it('excluída enquanto subia: 410', async () => {
    const { upload, put, putThumb, call, entry } = setup();
    await upload(1);
    put(1);
    putThumb(1);
    entry(1)!.state = 'discarded';
    expect((await call({ action: 'confirm', id: id(1) })).status).toBe(410);
  });
});

describe('ver', () => {
  it('só as guardadas do próprio dono; as outras ficam de fora, sem erro', async () => {
    const s = setup();
    for (const n of [1, 2]) await s.upload(n);
    await s.upload(3, 300, 'b');
    s.put(1);
    s.putThumb(1);
    s.put(3, 310, 'user-b');
    s.putThumb(3, 41, 'user-b');
    await s.call({ action: 'confirm', id: id(1) });
    await s.call({ action: 'confirm', id: id(3) }, 'b');
    const ids = [id(1), id(2), id(3)];
    expect(await s.call({ action: 'view', variant: 'thumb', ids })).toEqual({ status: 200, body: { urls: { [id(1)]: `https://leitura.test/user-a/${id(1)}_thumb.webp` }, expires_in: 600 } });
    expect((await s.call({ action: 'view', variant: 'full', ids })).body.urls).toEqual({ [id(1)]: `https://leitura.test/user-a/${id(1)}.webp` });
  });
});

describe('faxina', () => {
  it('apaga os arquivos das excluídas e libera o espaço', async () => {
    const { upload, put, putThumb, call, entry, files } = setup();
    await upload(1);
    put(1);
    putThumb(1);
    entry(1)!.state = 'discarded';
    expect((await call({ action: 'sweep' })).status).toBe(200);
    expect(files.size).toBe(0);
    expect(entry(1)).toBeUndefined();
  });

  it('reserva vencida: com os dois arquivos vira guardada; com um, espera; sem nenhum, é solta', async () => {
    const { upload, put, putThumb, call, entry, files } = setup();
    for (const n of [1, 2, 3]) await upload(n);
    for (const n of [1, 2, 3]) entry(n)!.old = true;
    put(1);
    putThumb(1);
    putThumb(2);
    await call({ action: 'sweep' });
    expect(entry(1)!.state).toBe('stored');
    expect(entry(2)!.state).toBe('reserved');
    expect(entry(3)).toBeUndefined();
    expect(files.size).toBe(3);
  });

  it('roda antes do envio, e uma falha dela não impede o envio', async () => {
    const s = setup(400);
    await s.upload(1);
    s.entry(1)!.state = 'discarded';
    expect((await s.upload(2)).status).toBe(200);
    s.broken.sweep = true;
    expect((await s.upload(2)).status).toBe(200);
  });
});

describe('falha do armazenamento', () => {
  it('responde 503 sem vazar chave, endereço ou usuário', async () => {
    const { upload, call, broken } = setup();
    await upload(1);
    broken.store = true;
    for (const body of [{ action: 'confirm', id: id(1) }, { action: 'upload', id: id(1), mime: 'image/webp', bytes: 1, thumb_bytes: 1 }]) {
      const res = await call(body);
      expect(res).toMatchObject({ status: 503, body: { code: 'unavailable' } });
      expect(JSON.stringify([res.body, log.mock.calls])).not.toMatch(/user-a|segredo|webp|https/);
    }
    expect(log).toHaveBeenCalled();
  });
});

describe('SupabaseStore', () => {
  const bucket = (over: Record<string, unknown>) => createSupabaseStore({ from: () => over } as never);

  it('arquivo que não existe é null; outra falha é erro', async () => {
    const info = (error: unknown) => bucket({ info: async () => ({ data: null, error }) }).stat('k');
    expect(await info({ status: 400, statusCode: '404', message: 'Object not found' })).toBeNull();
    expect(await info({ status: 404, message: 'not found' })).toBeNull();
    await expect(info({ status: 500, message: 'x' })).rejects.toThrow();
    expect(await bucket({ info: async () => ({ data: { size: 12 }, error: null }) }).stat('k')).toEqual({ bytes: 12 });
    await expect(bucket({ info: async () => ({ data: {}, error: null }) }).stat('k')).rejects.toThrow();
  });

  it('permite reenviar por cima e omite endereço que o provedor não deu', async () => {
    const createSignedUploadUrl = vi.fn(async () => ({ data: { signedUrl: 'https://x.test/u' }, error: null }));
    expect(await bucket({ createSignedUploadUrl }).createUploadUrl('k')).toBe('https://x.test/u');
    expect(createSignedUploadUrl).toHaveBeenCalledWith('k', { upsert: true });
    const createSignedUrls = async () => ({ data: [{ path: 'a', signedUrl: 'https://x.test/a', error: null }, { path: 'b', signedUrl: null, error: 'não existe' }], error: null });
    expect(await bucket({ createSignedUrls }).createViewUrls(['a', 'b'], 600)).toEqual({ a: 'https://x.test/a' });
  });
});
