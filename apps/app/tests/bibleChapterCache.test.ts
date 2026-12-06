import type { BibleTextSource } from '@glife/domain/bible';
import { describe, expect, it, vi } from 'vitest';

import { createChapterCache } from '../src/features/bible/data/chapterCache';

function makeSource(fn: BibleTextSource['chapter']): BibleTextSource {
  return {
    translations: async () => [],
    chapter: fn,
  };
}

describe('cache síncrono de capítulos', () => {
  it('devolve undefined antes de carregar e responde na hora pelo peek depois', async () => {
    const chapter = vi.fn(async (_t: string, _b: string, c: number) => [`v${c}`]);
    const cache = createChapterCache(makeSource(chapter));
    expect(cache.peek('blivre', 'ROM', 8)).toBeUndefined();
    expect(await cache.get('blivre', 'ROM', 8)).toEqual(['v8']);
    expect(cache.peek('blivre', 'ROM', 8)).toEqual(['v8']);
    expect(await cache.get('blivre', 'ROM', 8)).toEqual(['v8']);
    expect(chapter).toHaveBeenCalledTimes(1);
  });

  it('reaproveita a leitura em andamento e não guarda falhas', async () => {
    let fail = true;
    const chapter = vi.fn(async () => {
      if (fail) throw new Error('falhou');
      return ['ok'];
    });
    const cache = createChapterCache(makeSource(chapter));
    await expect(Promise.all([cache.get('blivre', 'ROM', 8), cache.get('blivre', 'ROM', 8)])).rejects.toThrow('falhou');
    expect(chapter).toHaveBeenCalledTimes(1);
    expect(cache.peek('blivre', 'ROM', 8)).toBeUndefined();

    fail = false;
    expect(await cache.get('blivre', 'ROM', 8)).toEqual(['ok']);
    expect(chapter).toHaveBeenCalledTimes(2);
  });

  it('respeita o limite LRU e limpa só a tradução pedida no drop', async () => {
    const chapter = vi.fn(async (t: string, b: string, c: number) => [`${t}.${b}.${c}`]);
    const cache = createChapterCache(makeSource(chapter), 2);
    await cache.get('blivre', 'ROM', 1);
    await cache.get('blivre', 'ROM', 2);
    // toca o 1 para virar mais recente; o 2 deve sair quando o 3 entrar
    expect(cache.peek('blivre', 'ROM', 1)).toEqual(['blivre.ROM.1']);
    await cache.get('bpm', 'ROM', 3);
    expect(cache.peek('blivre', 'ROM', 2)).toBeUndefined();
    expect(cache.peek('blivre', 'ROM', 1)).toEqual(['blivre.ROM.1']);

    cache.drop('blivre');
    expect(cache.peek('blivre', 'ROM', 1)).toBeUndefined();
    expect(cache.peek('bpm', 'ROM', 3)).toEqual(['bpm.ROM.3']);
  });

  it('prefetch dispara sem propagar erro e não duplica o que já está no cache', async () => {
    const chapter = vi.fn(async (_t: string, _b: string, c: number) => {
      if (c === 2) throw new Error('offline');
      return [`v${c}`];
    });
    const cache = createChapterCache(makeSource(chapter));
    cache.prefetch('blivre', 'ROM', 1);
    cache.prefetch('blivre', 'ROM', 2);
    await Promise.resolve();
    await Promise.resolve();
    expect(cache.peek('blivre', 'ROM', 1)).toEqual(['v1']);
    expect(cache.peek('blivre', 'ROM', 2)).toBeUndefined();
    cache.prefetch('blivre', 'ROM', 1);
    expect(chapter).toHaveBeenCalledTimes(2);
  });
});
