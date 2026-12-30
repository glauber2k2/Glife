// Arquivos das fotos no Android: pendentes na pasta de documentos do app, baixadas na de cache.
import { Directory, File, Paths } from 'expo-file-system';

import { isDiskFull } from './imageFile';
import { clearOwners, createMediaFilesOn, dropOwnersExcept, type MediaFiles, type PhotoDisk } from './mediaFilesCore';

import { sharedCopies } from './sharedCopies.native';

export type { MediaFiles, MediaPart, PreparedPhoto, Variant } from './mediaFilesCore';

const FOLDER = 'galeria';
const rootOf = (path: string) => (path.startsWith('pending/') ? Paths.document : Paths.cache);
const fileOf = (path: string) => new File(rootOf(path), FOLDER, path);
const folderOf = (path: string) => new Directory(rootOf(path), FOLDER, path);
const ensureFolder = (path: string) => folderOf(path.slice(0, path.lastIndexOf('/'))).create({ intermediates: true, idempotent: true });
const erase = (file: File) => {
  if (file.exists) file.delete();
};

/** `folder` = caminho relativo sem barra no fim; entra nas pastas dos donos. */
function walk(folder: string): { path: string; bytes: number }[] {
  const dir = folderOf(folder);
  if (!dir.exists) return [];
  return dir.list().flatMap((entry) => (entry instanceof Directory ? walk(`${folder}/${entry.name}`) : [{ path: `${folder}/${entry.name}`, bytes: entry.size }]));
}

const disk: PhotoDisk = {
  async putAll(items) {
    for (const item of items) {
      ensureFolder(item.path);
      const target = fileOf(item.path);
      if ('text' in item) await target.write(item.text);
      else {
        erase(target);
        await new File(String(item.part.body)).move(target);
      }
    }
  },
  async text(path) {
    const file = fileOf(path);
    return file.exists ? file.text() : null;
  },
  async body(path) {
    const file = fileOf(path);
    return file.exists ? { body: file.uri, bytes: file.size } : null;
  },
  async move(from, to) {
    const source = fileOf(from);
    if (!source.exists) return;
    ensureFolder(to);
    const target = fileOf(to);
    erase(target);
    await source.move(target);
  },
  async uri(path) {
    const file = fileOf(path);
    return file.exists ? file.uri : null;
  },
  async download(path, url) {
    ensureFolder(path);
    // Baixa ao lado e troca no fim: arquivo pela metade nunca vira foto.
    const partial = fileOf(`${path}.part`);
    erase(partial);
    try {
      await File.downloadFileAsync(url, partial, { idempotent: true });
      const target = fileOf(path);
      erase(target);
      await partial.move(target);
    } catch (e) {
      erase(fileOf(`${path}.part`));
      throw e;
    }
  },
  async remove(paths) {
    for (const path of paths) erase(fileOf(path));
  },
  list: async (prefix) => walk(prefix.replace(/\/$/, '')),
  isFull: isDiskFull,
  // A pasta de documentos já é permanente.
  persist: async () => undefined,
};

export const createMediaFiles = (userId: string): MediaFiles => createMediaFilesOn(disk, userId);
/** Apaga pendentes e baixadas de qualquer outro usuário. */
export async function dropOtherOwners(userId: string): Promise<void> {
  // Na abertura ninguém mais está lendo as cópias do último envio.
  sharedCopies.clear();
  await dropOwnersExcept(disk, userId);
}
export async function clearAllOwners(what: 'cache' | 'all'): Promise<void> {
  sharedCopies.clear();
  await clearOwners(disk, what);
}
