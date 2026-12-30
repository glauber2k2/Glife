import { newMedia } from '@glife/domain/gallery';
import { setIdGenerator } from '@glife/domain/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMediaApi } from '../src/features/gallery/data/mediaApi';
import { putOutcome, uploadPart } from '../src/features/gallery/data/uploadPart';

setIdGenerator(() => '70000000-0000-4000-8000-000000000001');
const media = newMedia({ taken_at: '2026-12-24T20:00:00.000Z', mime: 'image/webp', width: 20, height: 10, bytes: 300, thumb_bytes: 40 }, '11110000-0000-4000-8000-000000000001');
const answers = (data: unknown) => {
  const invoke = vi.fn(async () => ({ data, error: null }));
  return { invoke, api: createMediaApi({ functions: { invoke } } as never) };
};
const fails = (status: number | null) =>
  createMediaApi({ functions: { invoke: async () => ({ data: null, error: status === null ? new Error('sem rede') : Object.assign(new Error('http'), { context: { status } }) }) } } as never);

describe('respostas da media-sign', () => {
  it('pede com as medidas da foto e devolve os endereços', async () => {
    const grant = { status: 'ok', photo_url: 'https://x.test/p', thumb_url: 'https://x.test/t' };
    const { api, invoke } = answers(grant);
    expect(await api.reserve(media)).toEqual(grant);
    expect(invoke).toHaveBeenCalledWith('media-sign', { body: { action: 'upload', id: media.id, mime: 'image/webp', bytes: 300, thumb_bytes: 40 } });
  });

  it.each([[null, 'retry'], [408, 'retry'], [429, 'retry'], [500, 'retry'], [503, 'retry'], [401, 'auth'], [403, 'auth'], [409, 'no_space'], [410, 'gone'], [400, 'rejected']])('código %s ao reservar vira %s', async (status, outcome) => {
    expect(await fails(status).reserve(media)).toBe(outcome);
  });

  it('arquivo ausente ao confirmar pede outro endereço', async () => {
    expect(await fails(404).confirm(media.id)).toBe('expired');
    expect(await answers({ bytes: 310, thumb_bytes: 41 }).api.confirm(media.id)).toEqual({ bytes: 310, thumb_bytes: 41 });
  });

  it('função ainda não publicada (404 ao reservar) espera, sem recusar a foto', async () => {
    expect(await fails(404).reserve(media)).toBe('retry');
  });

  it('resposta em formato inesperado tenta de novo', async () => {
    expect(await answers({ status: 'ok', photo_url: 'nada' }).api.reserve(media)).toBe('retry');
    await expect(answers('oi').api.view([media.id], 'photo')).rejects.toThrow();
  });

  it('ver a foto inteira usa a variante "full" da função', async () => {
    const { api, invoke } = answers({ urls: { [media.id]: 'https://x.test/p' }, expires_in: 600 });
    expect(await api.view([media.id], 'photo')).toEqual({ [media.id]: 'https://x.test/p' });
    expect(invoke).toHaveBeenCalledWith('media-sign', { body: { action: 'view', ids: [media.id], variant: 'full' } });
  });
});

describe('envio do arquivo', () => {
  it.each([[200, 'uploaded'], [201, 'uploaded'], [400, 'expired'], [403, 'expired'], [413, 'rejected'], [415, 'rejected'], [0, 'retry'], [408, 'retry'], [429, 'retry'], [500, 'retry']] as const)('código %i vira %s', (status, outcome) => {
    expect(putOutcome(status)).toBe(outcome);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('envia por PUT com o tipo certo, conta o progresso e para quando pedem', async () => {
    const sent: Record<string, unknown> = {};
    class FakeXhr {
      upload: { onprogress?: (e: { loaded: number }) => void } = {};
      status = 0;
      onload?: () => void;
      onerror?: () => void;
      onabort?: () => void;
      open = (method: string, url: string) => Object.assign(sent, { method, url });
      setRequestHeader = (k: string, v: string) => Object.assign(sent, { [k.toLowerCase()]: v });
      abort = () => this.onabort?.();
      send = (body: unknown) => {
        sent.body = body;
        if (sent.url === 'https://x.test/lento') return;
        this.upload.onprogress?.({ loaded: 20 });
        this.status = 200;
        this.onload?.();
      };
    }
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const blob = new Blob(['x']);
    const seen: number[] = [];
    const part = { mime: 'image/webp' as const, bytes: 40, body: blob };
    expect(await uploadPart('https://x.test/p', part, (n) => seen.push(n), new AbortController().signal)).toBe('uploaded');
    expect(sent).toMatchObject({ method: 'PUT', url: 'https://x.test/p', 'content-type': 'image/webp', body: blob });
    expect(seen).toEqual([20]);
    const stop = new AbortController();
    const slow = uploadPart('https://x.test/lento', part, () => {}, stop.signal);
    stop.abort();
    expect(await slow).toBe('retry');
  });
});
