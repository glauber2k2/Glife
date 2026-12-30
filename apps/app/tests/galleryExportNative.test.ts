// Enviar e baixar no Android, com o disco e o módulo nativo de mentira.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { clearAllOwners } from '../src/features/gallery/data/mediaFiles.native';
import { saveFiles, shareFiles } from '../src/features/gallery/data/savePhoto.native';

const fake = vi.hoisted(() => ({ files: new Set<string>(), folders: new Set<string>(), pictures: [] as string[], shared: [] as string[][], failAt: 0, saves: 0 }));
vi.mock('expo-file-system', () => {
  const join = (parts: unknown[]) => parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return fake.files.has(this.uri);
    }
    get contentUri() {
      return `content://${this.uri}`;
    }
    async copy(to: File) {
      fake.files.add(to.uri);
    }
    delete() {
      fake.files.delete(this.uri);
    }
  }
  class Directory extends File {
    override get exists() {
      return fake.folders.has(this.uri);
    }
    create() {
      fake.folders.add(this.uri);
    }
    override delete() {
      fake.folders.delete(this.uri);
      for (const f of [...fake.files]) if (f.startsWith(this.uri)) fake.files.delete(f);
    }
    list() {
      return [];
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'cache' }, document: { uri: 'doc' } } };
});
vi.mock('../modules/photo-export', () => ({
  canSaveToPictures: true,
  shareImages: async (uris: string[]) => void fake.shared.push(uris),
  saveToPictures: async (_uri: string, name: string) => {
    if (++fake.saves === fake.failAt) throw new Error('disco');
    fake.pictures.push(name);
    return name;
  },
  discardPictures: async (saved: string[]) => void (fake.pictures = fake.pictures.filter((p) => !saved.includes(p))),
}));

const files = ['a', 'b', 'c', 'd'].map((n) => ({ uri: `file://${n}`, name: `${n}.webp`, mime: 'image/webp' as const }));
beforeEach(() => {
  fake.files.clear();
  fake.folders.clear();
  Object.assign(fake, { pictures: [], shared: [], failAt: 0, saves: 0 });
});

describe('baixar no aparelho', () => {
  it('falhou na terceira: não sobra nenhuma, e tentar de novo não repete', async () => {
    fake.failAt = 3;
    await expect(saveFiles(files)).rejects.toThrow('disco');
    expect(fake.pictures).toEqual([]);
    expect(await saveFiles(files)).toBe('saved');
    expect(fake.pictures).toEqual(['a.webp', 'b.webp', 'c.webp', 'd.webp']);
  });
  it('cancelar no meio desfaz as que já tinham entrado', async () => {
    const stop = new AbortController();
    const p = saveFiles(files, stop.signal);
    stop.abort();
    expect(await p).toBe('cancelled');
    expect(fake.pictures).toEqual([]);
  });
});

describe('enviar do aparelho', () => {
  it('cancelar não abre o compartilhar', async () => {
    const stop = new AbortController();
    const p = shareFiles(files, { signal: stop.signal });
    stop.abort();
    expect(await p).toBe('cancelled');
    expect(fake.shared).toEqual([]);
  });
  it('sair da conta apaga as cópias com o nome das legendas', async () => {
    expect(await shareFiles(files)).toBe('shared');
    expect(fake.files.size).toBe(4);
    await clearAllOwners('cache');
    expect([...fake.files]).toEqual([]);
  });
});
