import { newMedia, type MediaItem } from '@glife/domain/gallery';
import { setIdGenerator } from '@glife/domain/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { PHOTO_CACHE_BYTES, createMediaFilesOn, dropOwnersExcept, type PreparedPhoto } from '../src/features/gallery/data/mediaFilesCore';
import { UserFacingError } from '../src/shared/lib/errorText';

import { createFakeDisk } from './support/fakePhotoDisk';

const A = '11110000-0000-4000-8000-000000000001';
const B = '11110000-0000-4000-8000-000000000002';
let seq = 0;
setIdGenerator(() => `50000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);

const prepared = (user = A, bytes = 300): PreparedPhoto => {
  const media = newMedia({ taken_at: '2026-12-24T20:00:00.000Z', mime: 'image/webp', width: 20, height: 10, bytes, thumb_bytes: 40 }, user);
  return { media, photo: { mime: 'image/webp', bytes, body: 'tmp/foto' }, thumb: { mime: 'image/webp', bytes: 40, body: 'tmp/mini' } };
};
const ids = (list: MediaItem[]) => list.map((m) => m.id);

let disk: ReturnType<typeof createFakeDisk>;
let files: ReturnType<typeof createMediaFilesOn>;
beforeEach(() => {
  disk = createFakeDisk();
  files = createMediaFilesOn(disk, A);
});

describe('fotos esperando envio', () => {
  it('guarda os dois arquivos e o registro, e os devolve para enviar', async () => {
    const p = prepared();
    await files.savePending(p);
    expect(await files.pendingRecords()).toEqual([p.media]);
    expect(await files.pendingPart(p.media.id, 'photo')).toMatchObject({ mime: 'image/webp', bytes: 300 });
    expect(await files.pendingPart(p.media.id, 'thumb')).toMatchObject({ mime: 'image/webp', bytes: 40 });
    expect(await files.uri(p.media.id, 'thumb')).toContain(p.media.id);
    expect(disk.persisted).toBe(1);
  });

  it.each([1, 2])('sem espaço na gravação %i: nada fica pela metade e o aviso diz o motivo', async (failAt) => {
    disk.failAt = failAt;
    disk.full = true;
    const saving = files.savePending(prepared());
    await expect(saving).rejects.toBeInstanceOf(UserFacingError);
    await expect(saving).rejects.toThrow('Seu aparelho está sem espaço para guardar esta foto.');
    expect(disk.paths()).toEqual([]);
  });

  it('outra falha ao gravar também não deixa sobras', async () => {
    disk.failAt = 1;
    await expect(files.savePending(prepared())).rejects.toThrow('Não deu para guardar esta foto no aparelho.');
    expect(disk.paths()).toEqual([]);
  });

  it('registro sem os arquivos, arquivo sem registro e registro ilegível são ignorados e limpos', async () => {
    const ok = prepared();
    const semFoto = prepared();
    const semRegistro = prepared();
    const ruim = prepared();
    for (const p of [ok, semFoto, semRegistro, ruim]) await files.savePending(p);
    disk.drop(`pending/${A}/${semFoto.media.id}.photo`);
    disk.drop(`pending/${A}/${semRegistro.media.id}.json`);
    disk.set(`pending/${A}/${ruim.media.id}.json`, '{quebrado');
    expect(ids(await files.pendingRecords())).toEqual([ok.media.id]);
    expect(disk.paths().filter((p) => !p.includes(ok.media.id))).toEqual([]);
  });

  it('não limpa a foto que ainda está sendo gravada', async () => {
    const p = prepared();
    const release = disk.hold();
    const saving = files.savePending(p);
    await files.pendingRecords();
    // Outra abertura da galeria no mesmo aparelho também não pode limpar.
    await createMediaFilesOn(disk, A).pendingRecords();
    release();
    await saving;
    expect(ids(await files.pendingRecords())).toEqual([p.media.id]);
  });
});

describe('depois de enviada', () => {
  it('continua abrindo sem internet e deixa de contar como pendente', async () => {
    const p = prepared();
    await files.savePending(p);
    await files.settle(p.media.id);
    expect(await files.pendingRecords()).toEqual([]);
    expect(await files.uri(p.media.id, 'photo')).not.toBeNull();
    expect(await files.uri(p.media.id, 'thumb')).not.toBeNull();
    await expect(files.settle(p.media.id)).resolves.toBeUndefined();
  });

  it('limpar as baixadas não toca nas que esperam envio', async () => {
    const waiting = prepared();
    const sent = prepared();
    await files.savePending(waiting);
    await files.savePending(sent);
    await files.settle(sent.media.id);
    await files.clear('cache');
    expect(await files.uri(sent.media.id, 'thumb')).toBeNull();
    expect(ids(await files.pendingRecords())).toEqual([waiting.media.id]);
  });

  it('excluir some com tudo da foto', async () => {
    const p = prepared();
    await files.savePending(p);
    await files.remove(p.media.id);
    expect(disk.paths()).toEqual([]);
  });
});

describe('fotos baixadas', () => {
  it('baixa uma vez só, mesmo pedida por duas telas ao mesmo tempo', async () => {
    const [a, b] = await Promise.all([files.cache('x', 'thumb', 'https://x.test/1'), files.cache('x', 'thumb', 'https://x.test/1')]);
    expect(a).toBe(b);
    expect(disk.downloads).toBe(1);
    expect(await files.uri('x', 'thumb')).toBe(a);
  });

  it('acima de 150 MB sai a foto menos vista; miniaturas não contam', async () => {
    const third = PHOTO_CACHE_BYTES / 3;
    disk.downloadBytes = PHOTO_CACHE_BYTES;
    await files.cache('mini', 'thumb', 'https://x.test/m');
    disk.downloadBytes = third;
    for (const id of ['1', '2', '3']) await files.cache(id, 'photo', `https://x.test/${id}`);
    await files.uri('1', 'photo');
    await files.cache('4', 'photo', 'https://x.test/4');
    expect(await Promise.all(['1', '2', '3', '4'].map(async (id) => !!(await files.uri(id, 'photo'))))).toEqual([true, false, true, true]);
    expect(await files.uri('mini', 'thumb')).not.toBeNull();
  });

  it('aparelho cheio: mostra pelo endereço, sem guardar', async () => {
    disk.failAt = 1;
    disk.full = true;
    expect(await files.cache('x', 'photo', 'https://x.test/1')).toBe('https://x.test/1');
  });

  it('download que falha é erro e pode ser tentado de novo', async () => {
    disk.failAt = 1;
    await expect(files.cache('x', 'photo', 'https://x.test/1')).rejects.toThrow();
    expect(await files.cache('x', 'photo', 'https://x.test/1')).toContain('x.photo');
  });
});

describe('troca de conta', () => {
  it('apaga as de outro dono e mantém as do dono', async () => {
    const mine = prepared();
    await files.savePending(mine);
    const other = createMediaFilesOn(disk, B);
    await other.savePending(prepared(B));
    await other.cache('x', 'thumb', 'https://x.test/1');
    await dropOwnersExcept(disk, A);
    expect(disk.paths().every((p) => p.includes(`/${A}/`))).toBe(true);
    expect(ids(await files.pendingRecords())).toEqual([mine.media.id]);
  });
});
