import { describe, expect, it } from 'vitest';

import { createLatestRunner } from '../src/features/finance/hooks/latestRunner';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('executor que não perde lote', () => {
  it('pedido que chega durante uma execução roda logo depois, com a chave mais nova', async () => {
    const ran: string[] = [];
    let release!: () => void;
    const runner = createLatestRunner(async (key) => {
      ran.push(key);
      if (key === 'a') await new Promise<void>((r) => { release = r; });
    });
    runner.request('a');
    runner.request('b');
    runner.request('c');
    await tick();
    expect(ran).toEqual(['a']);
    release();
    await tick();
    await tick();
    expect(ran).toEqual(['a', 'c']);
  });

  it('mesma chave de novo depois de terminar roda de novo; erro não trava', async () => {
    const ran: string[] = [];
    const runner = createLatestRunner(async (key) => {
      ran.push(key);
      if (key === 'x') throw new Error('falha');
    });
    runner.request('x');
    await tick();
    runner.request('y');
    await tick();
    expect(ran).toEqual(['x', 'y']);
  });
});
