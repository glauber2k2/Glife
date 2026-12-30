import { setIdGenerator } from '@glife/domain/core';
import { newAlbum, newAlbumItem, newMedia, type GalleryRepository, type GallerySnapshot, type MediaItem } from '@glife/domain/gallery';
import { SEARCH_GROUPS, runSearch, type SearchSource } from '@glife/domain/search';
import { describe, expect, it } from 'vitest';

import { createGallerySearchSources } from '../src/features/gallery/data/gallerySearch';
import { SEARCH_ACTIONS } from '../src/shared/navigation/searchActions';

const A = '11110000-0000-4000-8000-000000000001';
let seq = 0;
setIdGenerator(() => `c0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);
const photo = (caption: string, day = 24): MediaItem => newMedia({ caption, taken_at: new Date(2026, 11, day, 20, 5).toISOString(), mime: 'image/webp', width: 20, height: 10, bytes: 30, thumb_bytes: 10 }, A);

const [pao, muda, fora] = [photo('Pão da ceia'), photo(''), photo('Pão velho')];
const album = newAlbum('Férias na serra', A);
const snapshot: GallerySnapshot = { media: [pao, muda], queue: [], trashed: [fora.id], trash: [fora], albums: [album], albumItems: [newAlbumItem(album.id, muda.id, A), newAlbumItem(album.id, fora.id, A)] };
const sources = (s: GallerySnapshot = snapshot) => createGallerySearchSources({ snapshot: async () => s } as GalleryRepository);
const search = async (q: string, limit = 8, s?: GallerySnapshot) => (await Promise.all(sources(s).map((x) => x.search(q, limit)))).flat();

describe('fotos e álbuns na busca do app', () => {
  it('acha pela legenda, sem acento; a da lixeira não aparece', async () => {
    expect(await search('pao')).toEqual([{ group: 'photos', id: pao.id, title: 'Pão da ceia', meta: expect.stringContaining('24 de dez') as string, href: `/galeria/foto/${pao.id}` }]);
  });
  it('foto sem legenda aparece pelo álbum, com a data no título; o álbum traz a contagem', async () => {
    expect(await search('ferias')).toEqual([
      { group: 'photos', id: muda.id, title: expect.stringContaining('24 de dez') as string, meta: '20:05', href: `/galeria/foto/${muda.id}` },
      { group: 'albums', id: album.id, title: 'Férias na serra', meta: '1 foto', href: `/galeria/album/${album.id}` },
    ]);
  });
  it('respeita o limite', async () => {
    expect(await search('ceia', 2, { ...snapshot, media: Array.from({ length: 5 }, () => photo('Ceia')) })).toHaveLength(2);
  });
  it('entram depois de ações, notas, pastas e tags', async () => {
    expect(SEARCH_GROUPS).toEqual(['actions', 'notes', 'folders', 'tags', 'photos', 'albums']);
    const other = (group: SearchSource['group']): SearchSource => ({ group, search: async () => [{ group, id: group, title: 'x', href: '/' }] });
    const sections = await runSearch([...sources(), other('tags'), other('notes'), other('folders')], [], 'ferias');
    expect(sections.map((x) => x.group)).toEqual(['notes', 'folders', 'tags', 'photos', 'albums']);
  });
  it('ações: ir para a galeria e abrir a lixeira das fotos', () => {
    const hrefs = SEARCH_ACTIONS.map((a) => [a.label(''), a.href('')]);
    expect(hrefs).toContainEqual(['Ir para Galeria', '/galeria']);
    expect(hrefs).toContainEqual(['Abrir Lixeira das fotos', '/galeria/lixeira']);
  });
});
