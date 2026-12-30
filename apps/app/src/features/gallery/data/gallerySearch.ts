// Fotos e álbuns na busca do app.
import { albumViews, findPhotos, type GalleryRepository } from '@glife/domain/gallery';
import type { SearchSource } from '@glife/domain/search';

import { countText, photoDate, photoHeading } from './photoText';

export function createGallerySearchSources(repo: Pick<GalleryRepository, 'snapshot'>): SearchSource[] {
  const find = async (query: string) => {
    const { media, albums, albumItems } = await repo.snapshot();
    return findPhotos(media, albumViews(albums, albumItems, media), query);
  };
  return [
    {
      group: 'photos',
      search: async (query, limit) =>
        (await find(query)).photos.slice(0, limit).map((m) => ({
          group: 'photos',
          id: m.id,
          title: photoHeading(m).title,
          meta: m.caption ? photoDate(m.taken_at).short : photoDate(m.taken_at).time,
          href: `/galeria/foto/${m.id}`,
        })),
    },
    {
      group: 'albums',
      search: async (query, limit) =>
        (await find(query)).albums.slice(0, limit).map((a) => ({ group: 'albums', id: a.id, title: a.name, meta: countText(a.photos.length), href: `/galeria/album/${a.id}` })),
    },
  ];
}
