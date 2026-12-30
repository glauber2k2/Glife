import { beforeEach, describe, expect, it } from 'vitest';

import { setIdGenerator } from '../../core/index.ts';
import { ALBUM_NAME_MAX, albumViews, findPhotos, newAlbum, newAlbumItem, newMedia, type Album, type MediaItem } from '../index.ts';

const USER = '11110000-0000-4000-8000-000000000001';
let seq = 0;
beforeEach(() => setIdGenerator(() => `60000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`));
const at = (iso: string) => () => new Date(iso);

const photo = (caption: string, day: string): MediaItem =>
  newMedia({ caption, taken_at: `2026-12-${day}T12:00:00.000Z`, mime: 'image/webp', width: 10, height: 10, bytes: 9, thumb_bytes: 3 }, USER);
const album = (name: string, created = '2026-12-01T00:00:00.000Z'): Album => newAlbum(name, USER, at(created));
const put = (a: Album, ...photos: MediaItem[]) => photos.map((m) => newAlbumItem(a.id, m.id, USER));

describe('álbum', () => {
  it('a mesma foto no mesmo álbum tem sempre o mesmo id, em qualquer aparelho', () => {
    const [a, x, y] = [album('Serra'), photo('', '01'), photo('', '02')];
    const ids = [put(a, x), put(a, x), put(a, y)].map(([i]) => i!.id);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
    expect(newAlbumItem(x.id, a.id, USER).id).not.toBe(ids[0]);
  });

  it('nome aparado, cortado no limite e nunca vazio', () => {
    expect(album('  Serra ').name).toBe('Serra');
    expect(album('a'.repeat(ALBUM_NAME_MAX + 1)).name).toHaveLength(80);
    expect(() => album('   ')).toThrowError(expect.objectContaining({ code: 'validation' }));
  });

  it('o corte do nome não parte um emoji nem deixa espaço no fim', () => {
    expect(album(`${'a'.repeat(79)}🎄🎄`).name).toBe('a'.repeat(79));
    expect(album(`${'a'.repeat(79)} bcd`).name).toBe('a'.repeat(79));
  });

  it('último criado primeiro, com as fotos vivas da mais nova para a mais antiga', () => {
    const [old, recent, empty] = [album('Velho'), album('Novo', '2026-12-05T00:00:00.000Z'), album('Vazio', '2026-11-01T00:00:00.000Z')];
    const [a, b, gone] = [photo('a', '10'), photo('b', '20'), photo('sumiu', '15')];
    const views = albumViews([old, recent, empty], [...put(old, a, b, gone), ...put(recent, a)], [b, a]);
    expect(views.map((v) => [v.name, v.photos.map((p) => p.caption)])).toEqual([
      ['Novo', ['a']],
      ['Velho', ['b', 'a']],
      ['Vazio', []],
    ]);
  });
});

describe('busca de fotos', () => {
  const [cafe, ceia, sem] = [photo('Café da pausa', '28'), photo('Mesa da ceia', '24'), photo('', '20')];
  const natal = album('Natal em família');
  const views = albumViews([natal], put(natal, ceia, sem), [cafe, ceia, sem]);
  const find = (q: string) => {
    const r = findPhotos([cafe, ceia, sem], views, q);
    return [r.photos.map((p) => p.id), r.albums.map((a) => a.name)];
  };

  it('acha pela legenda, sem acento', () => expect(find('cafe')).toEqual([[cafe.id], []]));
  it('acha pelo nome do álbum, e o álbum junto', () => expect(find('natal')).toEqual([[ceia.id, sem.id], ['Natal em família']]));
  it('todas as palavras precisam casar, na legenda ou no álbum', () => {
    expect(find('ceia natal')[0]).toEqual([ceia.id]);
    expect(find('ceia praia')[0]).toEqual([]);
  });
  it('vazia devolve todas as fotos e nenhum álbum', () => expect(find('  ')).toEqual([[cafe.id, ceia.id, sem.id], []]));
});
