// Arquivos das fotos no aparelho. `pending/` guarda o que ainda não subiu (pasta de documentos: o sistema não limpa);
// `cache/` guarda o que já está na nuvem e pode ser baixado de novo. Cada plataforma só entrega um "disco" simples.
import { mediaItemSchema, type MediaItem, type MediaMime } from '@glife/domain/gallery';

import { UserFacingError } from '@/shared/lib/errorText';

import { noSpace } from './imageFile';

export type Variant = 'photo' | 'thumb';
export interface MediaPart {
  mime: MediaMime;
  bytes: number;
  /** web: o próprio arquivo; Android: caminho */
  body: Blob | string;
}
export interface PreparedPhoto {
  media: MediaItem;
  photo: MediaPart;
  thumb: MediaPart;
}

export interface MediaFiles {
  /** Grava os dois arquivos e o registro `media` ao lado; tudo ou nada. */
  savePending(p: PreparedPhoto): Promise<void>;
  /** Fotos completas esperando envio; limpa restos de gravações interrompidas. */
  pendingRecords(): Promise<MediaItem[]>;
  /** O registro de uma foto que espera envio. */
  pendingRecord(id: string): Promise<MediaItem | null>;
  pendingPart(id: string, variant: Variant): Promise<MediaPart | null>;
  /** Enviada: passa para o cache e apaga o registro. */
  settle(id: string): Promise<void>;
  uri(id: string, variant: Variant): Promise<string | null>;
  /** Baixa e guarda; devolve o endereço local (ou o próprio `url`, se o aparelho estiver cheio). */
  cache(id: string, variant: Variant, url: string): Promise<string>;
  remove(id: string): Promise<void>;
  clear(what: 'cache' | 'pending' | 'all'): Promise<void>;
}

export type DiskItem = { path: string; part: MediaPart } | { path: string; text: string };

/** O que cada plataforma implementa. Caminhos sempre `pending/<dono>/<arquivo>` ou `cache/<dono>/<arquivo>`. */
export interface PhotoDisk {
  /** grava na ordem; no web, tudo numa transação */
  putAll(items: DiskItem[]): Promise<void>;
  text(path: string): Promise<string | null>;
  body(path: string): Promise<{ body: Blob | string; bytes: number } | null>;
  /** sem o arquivo de origem, não faz nada */
  move(from: string, to: string): Promise<void>;
  uri(path: string): Promise<string | null>;
  download(path: string, url: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  list(prefix: string): Promise<{ path: string; bytes: number }[]>;
  isFull(error: unknown): boolean;
  /** pede ao navegador para não descartar os arquivos sozinho */
  persist(): Promise<void>;
}

/** Fotos inteiras já vistas que ficam guardadas; as menos vistas saem primeiro. */
export const PHOTO_CACHE_BYTES = 150_000_000;

/** Sendo gravadas agora, por qualquer abertura da galeria: não são restos. */
const saving = new Set<string>();

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

export function createMediaFilesOn(disk: PhotoDisk, userId: string): MediaFiles {
  const path = (root: 'pending' | 'cache', id: string, ext: Variant | 'json') => `${root}/${userId}/${id}.${ext}`;
  const allOf = (root: 'pending' | 'cache', id: string) => (['photo', 'thumb', 'json'] as const).map((ext) => path(root, id, ext));
  const downloads = new Map<string, Promise<string>>();
  let askedToPersist = false;

  // Quando cada foto inteira foi vista pela última vez (ordem, não hora).
  const seenPath = `cache/${userId}/seen.json`;
  let seen: Promise<Record<string, number>> | null = null;
  const loadSeen = () =>
    (seen ??= disk
      .text(seenPath)
      .then((t): Record<string, number> => (t ? (JSON.parse(t) as Record<string, number>) : {}))
      .catch((): Record<string, number> => ({})));
  const touch = async (id: string) => {
    const map = await loadSeen();
    map[id] = Math.max(0, ...Object.values(map)) + 1;
    await disk.putAll([{ path: seenPath, text: JSON.stringify(map) }]).catch(() => undefined);
  };

  async function trimPhotos(keep: string): Promise<void> {
    const map = await loadSeen();
    const photos = (await disk.list(`cache/${userId}/`)).filter((f) => f.path.endsWith('.photo'));
    const idOf = (p: string) => nameOf(p).replace('.photo', '');
    let total = photos.reduce((sum, f) => sum + f.bytes, 0);
    const oldest = photos.filter((f) => idOf(f.path) !== keep).sort((a, b) => (map[idOf(a.path)] ?? 0) - (map[idOf(b.path)] ?? 0));
    for (const f of oldest) {
      if (total <= PHOTO_CACHE_BYTES) return;
      await disk.remove([f.path]);
      delete map[idOf(f.path)];
      total -= f.bytes;
    }
  }

  const files: MediaFiles = {
    async savePending({ media, photo, thumb }) {
      if (!askedToPersist) {
        askedToPersist = true;
        await disk.persist().catch(() => undefined);
      }
      saving.add(media.id);
      try {
        // O registro por último: sem ele, a foto não conta como guardada.
        await disk.putAll([
          { path: path('pending', media.id, 'photo'), part: photo },
          { path: path('pending', media.id, 'thumb'), part: thumb },
          { path: path('pending', media.id, 'json'), text: JSON.stringify(media) },
        ]);
      } catch (e) {
        await disk.remove(allOf('pending', media.id)).catch(() => undefined);
        throw disk.isFull(e) ? noSpace() : new UserFacingError('Não deu para guardar esta foto no aparelho.');
      } finally {
        saving.delete(media.id);
      }
    },

    async pendingRecords() {
      const byId = new Map<string, Set<string>>();
      for (const f of await disk.list(`pending/${userId}/`)) {
        const [id, ext] = nameOf(f.path).split('.') as [string, string];
        byId.set(id, (byId.get(id) ?? new Set()).add(ext));
      }
      const records: MediaItem[] = [];
      for (const [id, parts] of byId) {
        if (saving.has(id)) continue;
        const record = parts.has('photo') && parts.has('thumb') ? parseRecord(await disk.text(path('pending', id, 'json'))) : null;
        if (record?.id === id && record.user_id === userId) records.push(record);
        else await disk.remove(allOf('pending', id));
      }
      return records;
    },

    pendingRecord: async (id) => parseRecord(await disk.text(path('pending', id, 'json'))),

    async pendingPart(id, variant) {
      const [file, record] = await Promise.all([disk.body(path('pending', id, variant)), disk.text(path('pending', id, 'json'))]);
      const media = parseRecord(record);
      return file && media ? { ...file, mime: media.mime } : null;
    },

    async settle(id) {
      await disk.move(path('pending', id, 'thumb'), path('cache', id, 'thumb'));
      await disk.move(path('pending', id, 'photo'), path('cache', id, 'photo'));
      await disk.remove([path('pending', id, 'json')]);
      await touch(id);
      await trimPhotos(id);
    },

    async uri(id, variant) {
      const found = (await disk.uri(path('pending', id, variant))) ?? (await disk.uri(path('cache', id, variant)));
      if (found && variant === 'photo') await touch(id);
      return found;
    },

    cache(id, variant, url) {
      const target = path('cache', id, variant);
      const running = downloads.get(target);
      if (running) return running;
      const job = (async () => {
        const have = await disk.uri(target);
        if (have) return have;
        try {
          await disk.download(target, url);
        } catch (e) {
          if (disk.isFull(e)) return url;
          throw e;
        }
        if (variant === 'photo') {
          await touch(id);
          await trimPhotos(id);
        }
        return (await disk.uri(target)) ?? url;
      })().finally(() => downloads.delete(target));
      downloads.set(target, job);
      return job;
    },

    remove: (id) => disk.remove([...allOf('pending', id), ...allOf('cache', id)]),

    async clear(what) {
      for (const root of ['pending', 'cache'] as const) {
        if (what !== 'all' && what !== root) continue;
        await disk.remove((await disk.list(`${root}/${userId}/`)).map((f) => f.path));
        if (root === 'cache') seen = null;
      }
    },
  };
  return files;
}

/** Apaga tudo o que não é deste usuário (outra conta usou este aparelho). */
export async function dropOwnersExcept(disk: PhotoDisk, userId: string): Promise<void> {
  const all = [...(await disk.list('pending/')), ...(await disk.list('cache/'))];
  await disk.remove(all.map((f) => f.path).filter((p) => p.split('/')[1] !== userId));
}

/** Saída da conta: de todos os donos, porque a sessão pode ter acabado antes de a galeria abrir. */
export async function clearOwners(disk: PhotoDisk, what: 'cache' | 'all'): Promise<void> {
  const all = [...(await disk.list('cache/')), ...(what === 'all' ? await disk.list('pending/') : [])];
  await disk.remove(all.map((f) => f.path));
}

function parseRecord(text: string | null): MediaItem | null {
  if (!text) return null;
  try {
    return mediaItemSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}
