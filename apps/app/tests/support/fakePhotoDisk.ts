// Disco em memória para os testes da galeria: falha na gravação pedida, conta downloads e pode segurar uma gravação.
import type { PhotoDisk } from '../../src/features/gallery/data/mediaFilesCore';

export function createFakeDisk() {
  const files = new Map<string, { text: string; bytes: number }>();
  let gate: Promise<void> | null = null;
  const fake = {
    /** a n-ésima gravação daqui para a frente falha */
    failAt: 0,
    full: false,
    persisted: 0,
    downloads: 0,
    failDownloads: false,
    downloadBytes: 10,
    paths: () => [...files.keys()],
    drop: (path: string) => void files.delete(path),
    set: (path: string, text: string) => void files.set(path, { text, bytes: text.length }),
    hold() {
      let open = () => {};
      gate = new Promise<void>((resolve) => (open = resolve));
      return () => {
        gate = null;
        open();
      };
    },
  };
  const step = () => {
    if (fake.failAt > 0 && --fake.failAt === 0) throw new Error('disco');
  };
  const disk: PhotoDisk = {
    async putAll(items) {
      for (const [i, item] of items.entries()) {
        step();
        if ('text' in item) files.set(item.path, { text: item.text, bytes: item.text.length });
        else files.set(item.path, { text: String(item.part.body), bytes: item.part.bytes });
        if (i === 0 && gate) await gate;
      }
    },
    text: async (path) => files.get(path)?.text ?? null,
    body: async (path) => (files.has(path) ? { body: `disco:${path}`, bytes: files.get(path)!.bytes } : null),
    async move(from, to) {
      const f = files.get(from);
      if (!f) return;
      files.delete(from);
      files.set(to, f);
    },
    uri: async (path) => (files.has(path) ? `file://${path}` : null),
    async download(path) {
      fake.downloads++;
      if (fake.failDownloads) throw new Error('rede');
      step();
      files.set(path, { text: 'baixada', bytes: fake.downloadBytes });
    },
    remove: async (paths) => paths.forEach((p) => files.delete(p)),
    list: async (prefix) => [...files].filter(([p]) => p.startsWith(prefix)).map(([path, f]) => ({ path, bytes: f.bytes })),
    isFull: () => fake.full,
    persist: async () => void fake.persisted++,
  };
  return Object.assign(fake, disk);
}
