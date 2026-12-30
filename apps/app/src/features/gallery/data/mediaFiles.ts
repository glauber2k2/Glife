// Arquivos das fotos no navegador: IndexedDB (o Android usa mediaFiles.native.ts).
import { clearOwners, createMediaFilesOn, dropOwnersExcept, type DiskItem, type MediaFiles, type PhotoDisk } from './mediaFilesCore';

export type { MediaFiles, MediaPart, PreparedPhoto, Variant } from './mediaFilesCore';

const DATABASE = 'glife-galeria';
const STORE = 'files';
interface StoredFile {
  bytes: number;
  data: Blob | string;
}

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DATABASE, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      // Outra aba atualizando o banco, ou o navegador fechando: a próxima leitura abre de novo.
      req.result.onversionchange = () => req.result.close();
      req.result.onclose = () => (opening = null);
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e: unknown) => {
    opening = null;
    throw e;
  }));
}

/** Uma transação: `run` faz os pedidos e o resultado sai quando tudo foi gravado de verdade. */
async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void) => void): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    let value: T;
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
    run(tx.objectStore(STORE), (v) => (value = v));
  });
}

// Endereços `blob:` já criados: um por arquivo, para a imagem não recarregar nem vazar memória.
const urls = new Map<string, string>();
const release = (path: string) => {
  const url = urls.get(path);
  if (url) URL.revokeObjectURL(url);
  urls.delete(path);
};
const get = (path: string) =>
  withStore<StoredFile | undefined>('readonly', (store, done) => {
    const req = store.get(path) as IDBRequest<StoredFile | undefined>;
    req.onsuccess = () => done(req.result);
  });

const disk: PhotoDisk = {
  putAll: (items: DiskItem[]) =>
    withStore<void>('readwrite', (store) => {
      for (const item of items) {
        const file: StoredFile = 'text' in item ? { data: item.text, bytes: item.text.length } : { data: item.part.body, bytes: item.part.bytes };
        store.put(file, item.path);
      }
    }),
  async text(path) {
    const data = (await get(path))?.data;
    return typeof data === 'string' ? data : null;
  },
  async body(path) {
    const file = await get(path);
    return file ? { body: file.data, bytes: file.bytes } : null;
  },
  async move(from, to) {
    await withStore<void>('readwrite', (store) => {
      const req = store.get(from) as IDBRequest<StoredFile | undefined>;
      req.onsuccess = () => {
        if (!req.result) return;
        store.put(req.result, to);
        store.delete(from);
      };
    });
    // O endereço em uso continua valendo no lugar novo.
    const url = urls.get(from);
    if (url) {
      urls.delete(from);
      urls.set(to, url);
    }
  },
  async uri(path) {
    const known = urls.get(path);
    if (known) return known;
    const data = (await get(path))?.data;
    if (!(data instanceof Blob)) return null;
    const url = urls.get(path) ?? URL.createObjectURL(data);
    urls.set(path, url);
    return url;
  },
  async download(path, url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download ${res.status}`);
    const blob = await res.blob();
    await disk.putAll([{ path, part: { mime: blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', bytes: blob.size, body: blob } }]);
  },
  async remove(paths) {
    await withStore<void>('readwrite', (store) => paths.forEach((p) => store.delete(p)));
    paths.forEach(release);
  },
  list: (prefix) =>
    withStore('readonly', (store, done) => {
      const found: { path: string; bytes: number }[] = [];
      const req = store.openCursor(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return done(found);
        found.push({ path: String(cursor.key), bytes: (cursor.value as StoredFile).bytes });
        cursor.continue();
      };
    }),
  isFull: (e) => (e as { name?: unknown } | null)?.name === 'QuotaExceededError',
  persist: async () => void (await navigator.storage?.persist?.()),
};

export const createMediaFiles = (userId: string): MediaFiles => createMediaFilesOn(disk, userId);
/** Apaga pendentes e baixadas de qualquer outro usuário. */
export const dropOtherOwners = (userId: string): Promise<void> => dropOwnersExcept(disk, userId);
export const clearAllOwners = (what: 'cache' | 'all'): Promise<void> => clearOwners(disk, what);
