// A amostra do widget desenha um quadro por vez e termina sempre no último pedido.
import { describe, expect, it, vi } from 'vitest';

import { newestOnly } from '@/shared/lib/newestOnly';

const flush = () => new Promise((r) => setTimeout(r));

function slowJob() {
  const waiting: { value: number; done: (ok?: boolean) => void }[] = [];
  const run = vi.fn((value: number) => new Promise<void>((resolve, reject) => waiting.push({ value, done: (ok = true) => (ok ? resolve() : reject(new Error('falhou'))) })));
  return { run, waiting };
}

describe('newestOnly', () => {
  it('não começa outro enquanto um está em curso e pula os intermediários', async () => {
    const { run, waiting } = slowJob();
    const push = newestOnly(run);
    [100, 95, 90, 85].forEach(push);
    expect(run.mock.calls).toEqual([[100]]);
    waiting[0].done();
    await flush();
    expect(run.mock.calls).toEqual([[100], [85]]);
    waiting[1].done();
    await flush();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('continua depois de uma falha', async () => {
    const { run, waiting } = slowJob();
    const push = newestOnly(run);
    push(1);
    push(2);
    waiting[0].done(false);
    await flush();
    expect(run.mock.calls).toEqual([[1], [2]]);
    waiting[1].done();
    await flush();
    push(3);
    expect(run).toHaveBeenLastCalledWith(3);
  });
});
