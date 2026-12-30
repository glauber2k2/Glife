import { setIdGenerator } from '@glife/domain/core';
import { newMedia, type MediaItem } from '@glife/domain/gallery';
import { describe, expect, it } from 'vitest';

import { present, selectionTitle, toggle } from '../src/features/gallery/data/selection';

const A = '11110000-0000-4000-8000-000000000001';
let seq = 0;
setIdGenerator(() => `c0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);
const photo = (): MediaItem => newMedia({ caption: '', taken_at: '2026-12-24T20:18:00.000Z', mime: 'image/webp', width: 20, height: 10, bytes: 30, thumb_bytes: 10 }, A);

describe('seleção de fotos', () => {
  it('tocar marca e desmarca, sem mexer no conjunto anterior', () => {
    const before = new Set(['a']);
    expect([...toggle(before, 'b')]).toEqual(['a', 'b']);
    expect([...toggle(before, 'a')]).toEqual([]);
    expect([...before]).toEqual(['a']);
  });
  it('na ordem da tela; a que outro aparelho excluiu não conta mais', () => {
    const [a, b, c] = [photo(), photo(), photo()];
    const selected = new Set([c.id, b.id, a.id]);
    expect(present(selected, [a, b, c])).toEqual([a, b, c]);
    expect(present(selected, [a, c])).toEqual([a, c]);
    expect(present(new Set(), [a])).toEqual([]);
  });
  it('título', () => {
    expect([0, 1, 3].map(selectionTitle)).toEqual(['Toque nas fotos', '1 selecionada', '3 selecionadas']);
  });
});
