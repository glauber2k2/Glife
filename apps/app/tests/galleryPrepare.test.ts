import { MEDIA, type GalleryRepository } from '@glife/domain/gallery';
import { setIdGenerator } from '@glife/domain/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
  os: 'web',
  /** medida real da imagem carregada; null = o aparelho não abre */
  size: { width: 4000, height: 3000 } as { width: number; height: number } | null,
  webp: true,
  bytes: (_o: { width: number; compress: number }): number => 1000,
  saves: [] as { width: number; height: number; format: string; compress: number }[],
  released: 0,
  created: 0,
  picker: {} as Record<string, unknown>,
}));
vi.mock('react-native', () => ({ Platform: { get OS() { return env.os; } } }));
vi.mock('expo-image-picker', () => new Proxy({}, { has: () => true, get: (_t, k: string) => env.picker[k] }));
vi.mock('expo-image-manipulator', () => {
  const ref = (width: number, height: number) => {
    env.created++;
    return {
      width,
      height,
      saveAsync: async ({ format, compress }: { format: string; compress: number }) => {
        if (format === 'webp' && !env.webp) throw new Error('The browser does not support encoding');
        env.saves.push({ width, height, format, compress });
        return { uri: `${format}:${env.bytes({ width, compress })}`, width, height };
      },
      release: () => void env.released++,
    };
  };
  const context = (size: { width: number; height: number } | null) => {
    let out = size;
    const c = {
      resize: (s: { width: number; height: number }) => ((out = s), c),
      renderAsync: async () => {
        if (!out) throw new Error('não abre');
        return ref(out.width, out.height);
      },
      release: () => undefined,
    };
    return c;
  };
  return { SaveFormat: { WEBP: 'webp', JPEG: 'jpeg' }, ImageManipulator: { manipulate: (s: string | { width: number; height: number }) => context(typeof s === 'string' ? env.size : s) } };
});
vi.mock('../src/features/gallery/data/savedImage', () => ({
  readSaved: async (uri: string) => ({ body: uri, bytes: Number(uri.split(':')[1]), type: `image/${uri.split(':')[0]}` }),
  discardSaved: async () => undefined,
}));

const { addPhotos } = await import('../src/features/gallery/data/addPhotos');
const { prepareImage } = await import('../src/features/gallery/data/prepareImage');
const { exifDateOf } = await import('../src/features/gallery/data/exifDate');
const { photoPicker } = await import('../src/features/gallery/data/photoPicker');
type Prepared = Awaited<ReturnType<typeof prepareImage>>;

const USER = '11110000-0000-4000-8000-000000000001';
const now = new Date('2026-12-29T15:00:00.000Z');
let seq = 0;
setIdGenerator(() => `90000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);
const source = (uri = 'foto') => ({ uri, width: 0, height: 0 });

beforeEach(() => {
  Object.assign(env, { os: 'web', size: { width: 4000, height: 3000 }, webp: true, bytes: () => 1000, saves: [], released: 0, created: 0, picker: {} });
});

describe('reduzir a foto', () => {
  it('gera a foto e a miniatura em WebP, com as medidas do desenho, e solta a memória', async () => {
    const p = await prepareImage({ ...source(), exifDate: '2026:12:24 20:18:00' }, USER, now);
    expect(env.saves).toEqual([
      { width: 2000, height: 1500, format: 'webp', compress: 0.8 },
      { width: 600, height: 450, format: 'webp', compress: 0.8 },
    ]);
    expect(p.media).toMatchObject({ width: 2000, height: 1500, mime: 'image/webp', bytes: 1000, thumb_bytes: 1000, taken_at: new Date(2026, 11, 24, 20, 18).toISOString() });
    expect(env.released).toBe(env.created);
  });

  it('usa a medida real, já girada, e não a que o seletor informou', async () => {
    env.size = { width: 3000, height: 4000 };
    expect((await prepareImage({ ...source(), width: 4000, height: 3000 }, USER, now)).media).toMatchObject({ width: 1500, height: 2000 });
  });

  it('navegador que não grava WebP usa JPEG nos dois arquivos', async () => {
    env.webp = false;
    const p = await prepareImage(source(), USER, now);
    expect([p.media.mime, p.photo.mime, p.thumb.mime]).toEqual(['image/jpeg', 'image/jpeg', 'image/jpeg']);
  });

  it('acima de 5 MB refaz com qualidade menor', async () => {
    env.bytes = ({ width, compress }) => (width === 2000 && compress > 0.6 ? MEDIA.fileBytes + 1 : 1000);
    await prepareImage(source(), USER, now);
    expect(env.saves.map((s) => s.compress)).toEqual([0.8, 0.6, 0.8]);
  });

  it.each([['web', 'Este navegador não abre esta foto. Envie em JPG ou PNG.'], ['android', 'Não deu para ler uma das fotos.']])('foto que não abre (%s)', async (os, message) => {
    env.os = os;
    env.size = null;
    await expect(prepareImage(source(), USER, now)).rejects.toThrow(message);
  });
});

describe('adicionar várias', () => {
  const setup = () => {
    const removed: string[] = [];
    const added: string[] = [];
    const files = { savePending: vi.fn(async () => undefined), remove: async (id: string) => void removed.push(id) };
    const repo = { add: vi.fn(async () => undefined) };
    let busy = 0;
    let most = 0;
    const prepare = async (s: { uri: string }): Promise<Prepared> => {
      most = Math.max(most, ++busy);
      await Promise.resolve();
      busy--;
      if (s.uri === 'ruim') env.size = null;
      else env.size = { width: 100, height: 100 };
      return prepareImage(source(s.uri), USER, now);
    };
    const run = (uris: string[]) =>
      addPhotos(uris.map(source), { userId: USER, files: files as never, repo: repo as unknown as GalleryRepository, prepare, onAdded: (id) => added.push(id) });
    return { run, files, repo, removed, added, most: () => most };
  };

  it('30 fotos com uma ilegível: entram 29, uma por vez, com um aviso só', async () => {
    const s = setup();
    const uris = Array.from({ length: 30 }, (_, i) => (i === 7 ? 'ruim' : `f${i}`));
    const r = await s.run(uris);
    expect(r.added).toHaveLength(29);
    expect(s.added).toEqual(r.added);
    expect(r.notices).toEqual(['Este navegador não abre esta foto. Envie em JPG ou PNG.']);
    expect(s.most()).toBe(1);
  });

  it('se o banco falhar, os arquivos saem e a foto vira aviso', async () => {
    const s = setup();
    s.repo.add.mockRejectedValueOnce(new Error('disco'));
    const r = await s.run(['a', 'b']);
    expect(r.added).toHaveLength(1);
    expect(r.notices).toEqual(['Não deu para gravar no aparelho. Tente de novo.']);
    expect(s.removed).toHaveLength(1);
  });

  it('sem espaço para de tentar as próximas', async () => {
    const { UserFacingError } = await import('../src/shared/lib/errorText');
    const s = setup();
    s.files.savePending.mockRejectedValue(new UserFacingError('Seu aparelho está sem espaço para guardar esta foto.'));
    expect((await s.run(['a', 'b', 'c'])).notices).toEqual(['Seu aparelho está sem espaço para guardar esta foto.']);
  });
});

describe('câmera e seletor', () => {
  const asset = { uri: 'file://a.jpg', width: 10, height: 20, exif: { DateTimeOriginal: '2026:12:24 20:18:00' } };

  it('escolher várias, com a data da câmera; cancelar não traz nada', async () => {
    env.os = 'android';
    env.picker.launchImageLibraryAsync = vi.fn(async () => ({ canceled: false, assets: [asset, { ...asset, exif: null }] }));
    const list = await photoPicker.library();
    expect(list.map((s) => s.exifDate)).toEqual(['2026:12:24 20:18:00', null]);
    expect(env.picker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'], allowsMultipleSelection: true, exif: true }));
    env.picker.launchImageLibraryAsync = async () => ({ canceled: true, assets: null });
    expect(await photoPicker.library()).toEqual([]);
  });

  it('câmera negada avisa, sem erro e sem abrir', async () => {
    env.picker.requestCameraPermissionsAsync = async () => ({ granted: false });
    env.picker.launchCameraAsync = vi.fn();
    expect(await photoPicker.camera()).toBe('denied');
    expect(env.picker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('o Android fechou o app com a câmera aberta: a foto volta na abertura', async () => {
    env.os = 'android';
    const pending = vi.fn().mockResolvedValueOnce({ canceled: false, assets: [asset] }).mockResolvedValue(null);
    env.picker.getPendingResultAsync = pending;
    expect(await photoPicker.lost()).toHaveLength(1);
    expect(await photoPicker.lost()).toEqual([]);
    env.picker.getPendingResultAsync = async () => ({ code: 'E', message: 'x' });
    expect(await photoPicker.lost()).toEqual([]);
    env.os = 'web';
    env.picker.getPendingResultAsync = undefined;
    expect(await photoPicker.lost()).toEqual([]);
  });
});

describe('data gravada no JPEG (navegador)', () => {
  /** JPEG mínimo com EXIF: IFD0 → Exif IFD → DateTimeOriginal. */
  const jpeg = (little: boolean) => {
    const tiff = new DataView(new ArrayBuffer(70));
    const w16 = (o: number, v: number) => tiff.setUint16(o, v, little);
    const w32 = (o: number, v: number) => tiff.setUint32(o, v, little);
    w16(0, little ? 0x4949 : 0x4d4d);
    w16(2, 42);
    w32(4, 8);
    w16(8, 1);
    w16(10, 0x8769);
    w16(12, 4);
    w32(14, 1);
    w32(18, 26);
    w16(26, 1);
    w16(28, 0x9003);
    w16(30, 2);
    w32(32, 20);
    w32(36, 44);
    [...'2026:12:24 20:18:00\0'].forEach((c, i) => tiff.setUint8(44 + i, c.charCodeAt(0)));
    const body = [...new TextEncoder().encode('Exif\0\0'), ...new Uint8Array(tiff.buffer)];
    return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255, ...body, 0xff, 0xda]);
  };
  it('lê nas duas ordens de bytes', () => {
    expect(exifDateOf(jpeg(true))).toBe('2026:12:24 20:18:00');
    expect(exifDateOf(jpeg(false))).toBe('2026:12:24 20:18:00');
  });
  it('arquivo sem data, cortado ou de outro formato não quebra', () => {
    expect(exifDateOf(new Uint8Array([1, 2, 3]))).toBeNull();
    const full = jpeg(true);
    for (let n = 0; n < full.length - 20; n++) expect(exifDateOf(full.slice(0, n))).toBeNull();
    const loop = jpeg(true);
    loop[33] = 255;
    expect(() => exifDateOf(loop)).not.toThrow();
  });
});
