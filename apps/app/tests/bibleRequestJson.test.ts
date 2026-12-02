import { afterEach, describe, expect, it, vi } from 'vitest';

import { requestJson } from '../src/features/bible/data/requestJson';

afterEach(() => vi.useRealTimers());
const ok = () => new Response('{"ok":true}');

describe('requisição bíblica com retomada limitada', () => {
  it.each([429, 500, 503])('repete HTTP %i no máximo duas vezes e depois retorna o erro', async (status) => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => new Response('', { status }));
    const result = requestJson(fetcher, 'https://test.invalid').catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    expect(await result).toBeInstanceOf(Error);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it.each(['2', new Date(3000).toUTCString()])('respeita Retry-After %s antes de tentar novamente', async (after) => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': after } })).mockImplementation(async () => ok());
    const result = requestJson(fetcher, 'https://test.invalid');
    await vi.advanceTimersByTimeAsync(1999); expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1001); expect((await result).data).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('recupera falha de rede e timeout próprio, sem repetir erro permanente ou JSON inválido', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('Timeout'))))).mockImplementation(async () => ok());
    const result = requestJson(fetcher, 'https://test.invalid');
    await vi.runAllTimersAsync(); expect((await result).data).toEqual({ ok: true }); expect(fetcher).toHaveBeenCalledTimes(3);
    for (const response of [new Response('', { status: 401 }), new Response('inválido')]) {
      const permanent = vi.fn<typeof fetch>().mockResolvedValue(response);
      await expect(requestJson(permanent, 'https://test.invalid')).rejects.toThrow();
      expect(permanent).toHaveBeenCalledTimes(1);
    }
  });
  it('cancela durante backoff sem outra requisição ou timer pendente', async () => {
    vi.useFakeTimers();
    const abort = new AbortController();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 503 }));
    const result = requestJson(fetcher, 'https://test.invalid', { signal: abort.signal }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(0); abort.abort(); await result;
    await vi.runAllTimersAsync(); expect(fetcher).toHaveBeenCalledTimes(1); expect(vi.getTimerCount()).toBe(0);
  });
  it('cancelamento externo durante fetch não é confundido com timeout', async () => {
    vi.useFakeTimers(); const abort = new AbortController();
    const fetcher = vi.fn<typeof fetch>().mockImplementation((_url, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new TypeError('abort')))));
    const result = requestJson(fetcher, 'https://test.invalid', { signal: abort.signal }).catch((e: unknown) => e);
    abort.abort(); expect(await result).toBeInstanceOf(Error); await vi.runAllTimersAsync(); expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
