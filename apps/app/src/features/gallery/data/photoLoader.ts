// De onde vem a imagem: do aparelho ou, se ele não tem, da nuvem (e fica guardada para a próxima vez).
import type { MediaFiles, Variant } from './mediaFilesCore';

/** `missing`: a nuvem não tem o arquivo (ou a foto ainda está só em outro aparelho). */
export type LoadedPhoto = { state: 'ready'; uri: string } | { state: 'offline' | 'missing'; uri: null };

const BATCH = 100;
const BATCH_WAIT_MS = 16;
/** O endereço vale 10 min; sobra um para baixar. */
const ADDRESS_MS = 9 * 60_000;

type View = (ids: string[], variant: Variant) => Promise<Record<string, string>>;

export interface PhotoLoader {
  load(id: string, variant: Variant, uploaded: boolean): Promise<LoadedPhoto>;
}

export function createPhotoLoader({ files, view }: { files: MediaFiles; view: View }): PhotoLoader {
  const known = new Map<string, { url: string; until: number }>();
  type Waiting = { id: string; resolve: (url: string | null) => void; reject: (e: unknown) => void };
  const waiting: Record<Variant, Waiting[]> = { thumb: [], photo: [] };

  const flush = (variant: Variant) => {
    const all = waiting[variant].splice(0);
    for (let i = 0; i < all.length; i += BATCH) {
      const batch = all.slice(i, i + BATCH);
      view([...new Set(batch.map((w) => w.id))], variant).then(
        (urls) => {
          for (const w of batch) {
            const url = urls[w.id];
            if (url) known.set(`${variant}/${w.id}`, { url, until: Date.now() + ADDRESS_MS });
            w.resolve(url ?? null);
          }
        },
        (e: unknown) => batch.forEach((w) => w.reject(e)),
      );
    }
  };
  /** As miniaturas da tela pedem juntas. */
  const address = (id: string, variant: Variant): Promise<string | null> => {
    const have = known.get(`${variant}/${id}`);
    if (have && have.until > Date.now()) return Promise.resolve(have.url);
    return new Promise((resolve, reject) => {
      waiting[variant].push({ id, resolve, reject });
      if (waiting[variant].length === 1) setTimeout(() => flush(variant), BATCH_WAIT_MS);
    });
  };

  return {
    async load(id, variant, uploaded) {
      try {
        const local = await files.uri(id, variant);
        if (local) return { state: 'ready', uri: local };
        if (!uploaded) return { state: 'missing', uri: null };
        const url = await address(id, variant);
        if (!url) return { state: 'missing', uri: null };
        try {
          return { state: 'ready', uri: await files.cache(id, variant, url) };
        } catch (e) {
          known.delete(`${variant}/${id}`); // pode ter vencido: pede outro
          throw e;
        }
      } catch {
        return { state: 'offline', uri: null };
      }
    },
  };
}
