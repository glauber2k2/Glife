import { describe, expect, it } from 'vitest';

import { MEDIA, fitSize, newMedia, pickTakenAt, type MediaDraft } from '../index.ts';

const USER = '11110000-0000-4000-8000-000000000001';
const now = new Date('2026-12-29T15:00:00.000Z');
const draft: MediaDraft = { taken_at: '2026-12-24T23:18:00.000Z', mime: 'image/webp', width: 2000, height: 1500, bytes: 300_000, thumb_bytes: 45_000 };

describe('medidas da foto', () => {
  it('reduz pelo lado maior e nunca aumenta', () => {
    expect(fitSize(4000, 3000, MEDIA.longSide)).toEqual({ width: 2000, height: 1500 });
    expect(fitSize(3000, 4000, MEDIA.longSide)).toEqual({ width: 1500, height: 2000 });
    expect(fitSize(800, 600, MEDIA.longSide)).toEqual({ width: 800, height: 600 });
  });

  it('foto finíssima nunca fica com lado zero', () => {
    expect(fitSize(10_000, 5, MEDIA.thumbSide)).toEqual({ width: 600, height: 1 });
  });
});

describe('data da foto', () => {
  const local = new Date(2026, 11, 24, 20, 18, 0).toISOString();
  const modified = Date.parse('2026-12-20T10:00:00.000Z');

  it('usa a data gravada pela câmera, no horário local', () => {
    expect(pickTakenAt({ exif: '2026:12:24 20:18:00', modified, now })).toBe(local);
  });

  it.each(['0000:00:00 00:00:00', '2027:01:01 10:00:00', '2026:13:40 10:00:00', 'lixo', ''])('ignora data inválida ou futura (%s)', (exif) => {
    expect(pickTakenAt({ exif, modified, now })).toBe('2026-12-20T10:00:00.000Z');
  });

  it('sem data da câmera usa a do arquivo; sem nenhuma, agora', () => {
    expect(pickTakenAt({ modified, now })).toBe('2026-12-20T10:00:00.000Z');
    expect(pickTakenAt({ now })).toBe(now.toISOString());
    expect(pickTakenAt({ modified: 0, now })).toBe(now.toISOString());
    expect(pickTakenAt({ modified: now.getTime() + 60_000, now })).toBe(now.toISOString());
  });
});

describe('nova foto', () => {
  it('nasce sem legenda e ainda não enviada', () => {
    expect(newMedia(draft, USER, () => now)).toMatchObject({ caption: '', uploaded_at: null, user_id: USER, deleted_at: null, created_at: now.toISOString() });
  });

  it('corta a legenda em 200 caracteres', () => {
    expect(newMedia({ ...draft, caption: 'a'.repeat(300) }, USER).caption).toHaveLength(200);
  });

  it.each([
    ['arquivo grande demais', { bytes: MEDIA.fileBytes + 1 }],
    ['miniatura grande demais', { thumb_bytes: MEDIA.fileBytes + 1 }],
    ['arquivo vazio', { bytes: 0 }],
    ['medida zero', { width: 0 }],
    ['formato fora da lista', { mime: 'image/png' as never }],
  ])('recusa %s', (_nome, over) => {
    expect(() => newMedia({ ...draft, ...over }, USER)).toThrow();
  });
});
