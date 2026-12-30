import { setIdGenerator } from '@glife/domain/core';
import { newMedia, type MediaItem } from '@glife/domain/gallery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EXPORT_MAX, collectPhotos, exportProblem, fileName, savedText, type ExportFile } from '../src/features/gallery/data/exportPhotos';
import { saveFiles, shareFiles } from '../src/features/gallery/data/savePhoto';

const A = '11110000-0000-4000-8000-000000000001';
let seq = 0;
setIdGenerator(() => `c0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);
const photo = (caption = '', mime: MediaItem['mime'] = 'image/webp'): MediaItem => ({
  ...newMedia({ caption, taken_at: new Date(2026, 11, 24, 20, 18).toISOString(), mime, width: 20, height: 10, bytes: 30, thumb_bytes: 10 }, A),
  uploaded_at: '2026-12-25T00:00:00.000Z',
});
const none = new Set<string>();
const never = new AbortController().signal;

describe('nome do arquivo', () => {
  it('é a legenda, ou o dia e a hora em que foi tirada', () => {
    expect(fileName(photo('Mesa da ceia'), none)).toBe('Mesa da ceia.webp');
    expect(fileName(photo('', 'image/jpeg'), none)).toBe('Foto 2026-12-24 20h18.jpg');
  });
  it('sem o que o Windows e o Android recusam, e nunca vazio', () => {
    expect(fileName(photo('Pão / café: "10/10"?\n.'), none)).toBe('Pão café 10 10.webp');
    expect(fileName(photo('???'), none)).toBe('Foto 2026-12-24 20h18.webp');
    expect(fileName(photo('a'.repeat(200)), none)).toBe(`${'a'.repeat(80)}.webp`);
  });
  it('repetido ganha número, sem diferenciar maiúscula', () => {
    expect(fileName(photo('Ceia'), new Set(['ceia.webp', 'ceia 2.webp']))).toBe('Ceia 3.webp');
  });
});

describe('juntar as fotos', () => {
  it('uma por vez, com nomes diferentes, contando as que faltam', async () => {
    let busy = 0;
    let most = 0;
    const steps: number[] = [];
    const list = [photo('a'), photo('a'), photo('b')];
    const r = await collectPhotos(
      list,
      async (id) => {
        most = Math.max(most, ++busy);
        await Promise.resolve();
        busy--;
        return id === list[2]!.id ? { state: 'offline', uri: null } : { state: 'ready', uri: `file://${id}` };
      },
      (n) => steps.push(n),
      never,
    );
    expect(most).toBe(1);
    expect(r).toEqual({ files: [{ uri: `file://${list[0]!.id}`, name: 'a.webp', mime: 'image/webp' }, { uri: `file://${list[1]!.id}`, name: 'a 2.webp', mime: 'image/webp' }], missing: 1 });
    expect(steps).toEqual([1, 2, 3]);
  });

  it('cancelar para na hora', async () => {
    const stop = new AbortController();
    let loads = 0;
    const r = await collectPhotos([photo(), photo(), photo()], async () => (loads++, stop.abort(), { state: 'ready', uri: 'x' }), () => undefined, stop.signal);
    expect(loads).toBe(1);
    expect(r.files).toEqual([]);
  });

  it('avisos: algumas, todas, demais; e o que foi salvo', () => {
    expect(exportProblem({ asked: 5, missing: 0 })).toBeNull();
    expect(exportProblem({ asked: 5, missing: 1 })).toBe('1 foto não está neste aparelho e precisa de internet.');
    expect(exportProblem({ asked: 5, missing: 2 })).toBe('2 fotos não estão neste aparelho e precisam de internet.');
    expect(exportProblem({ asked: EXPORT_MAX + 1, missing: 0 })).toBe('Escolha até 100 fotos por vez.');
    expect([savedText(1, true), savedText(3, true), savedText(1, false), savedText(3, false)]).toEqual(['Foto salva em Imagens, na pasta Glife', '3 fotos salvas em Imagens, na pasta Glife', 'Foto baixada', '3 fotos baixadas']);
  });
});

describe('no navegador', () => {
  let downloads: string[];
  let shared: File[][];
  let fetched: number;
  let share: (data: { files: File[] }) => Promise<void>;
  let files: ExportFile[];
  const forty = () => Array.from({ length: 40 }, (_, i) => ({ uri: `blob:${i}`, name: `f${i}.webp`, mime: 'image/webp' as const }));
  beforeEach(() => {
    vi.useFakeTimers();
    files = forty();
    [downloads, shared, fetched] = [[], [], 0];
    share = async (d) => void shared.push(d.files);
    vi.stubGlobal('fetch', async () => (fetched++, new Response(new Blob(['x']))));
    vi.stubGlobal('navigator', { canShare: () => true, share: (d: { files: File[] }) => share(d) });
    vi.stubGlobal('document', { body: { appendChild: () => undefined }, createElement: () => ({ href: '', download: '', click() { downloads.push(this.download); }, remove: () => undefined }) });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  /** Ler a foto leva tempo de verdade: o relógio falso anda até a promessa terminar. */
  const run = async <T>(p: Promise<T>) => {
    let done = false;
    const end = () => void (done = true);
    p.then(end, end);
    while (!done) await vi.advanceTimersByTimeAsync(200);
    return p;
  };

  it('compartilha todas de uma vez, com nome e tipo', async () => {
    expect(await run(shareFiles(files))).toBe('shared');
    expect(shared[0]).toHaveLength(40);
    expect(shared[0]![0]).toMatchObject({ name: 'f0.webp', type: 'image/webp' });
  });
  it('sem compartilhar, baixa uma por uma', async () => {
    vi.stubGlobal('navigator', {});
    expect(await run(shareFiles(files))).toBe('saved');
    expect(downloads).toEqual(files.map((f) => f.name));
    downloads = [];
    await run(saveFiles(files.slice(0, 2)));
    expect(downloads).toEqual(['f0.webp', 'f1.webp']);
  });
  it('a permissão do clique venceu: pede outro toque e não baixa as fotos de novo', async () => {
    const works = share;
    share = async () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' }));
    expect(await run(shareFiles(files))).toBe('needs_tap');
    share = works;
    expect(await run(shareFiles(files, { tapped: true }))).toBe('shared');
    expect(fetched).toBe(40);
  });
  it('o navegador recusa mesmo depois do toque (fotos demais): baixa, sem ficar pedindo toque', async () => {
    share = async () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' }));
    expect(await run(shareFiles(files, { tapped: true }))).toBe('saved');
    expect(downloads).toHaveLength(40);
  });
  it('cancelar no meio para os downloads', async () => {
    const stop = new AbortController();
    const p = saveFiles(files, stop.signal);
    while (downloads.length < 2) await vi.advanceTimersByTimeAsync(50);
    stop.abort();
    expect(await run(p)).toBe('cancelled');
    expect(downloads).toHaveLength(2);
  });
  it('cancelar enquanto lê as fotos não abre o compartilhar', async () => {
    const stop = new AbortController();
    const p = shareFiles(files, { signal: stop.signal });
    stop.abort();
    expect(await run(p)).toBe('cancelled');
    expect([shared, downloads]).toEqual([[], []]);
  });
  it('uma foto que não abre: nenhuma é baixada', async () => {
    vi.stubGlobal('fetch', async (uri: string) => (uri === 'blob:2' ? Promise.reject(new TypeError('sumiu')) : new Response(new Blob(['x']))));
    await expect(run(saveFiles(files))).rejects.toThrow();
    expect(downloads).toEqual([]);
  });
  it('compartilhar já aberto (clique duplo) não vira download', async () => {
    share = async () => Promise.reject(Object.assign(new Error(), { name: 'InvalidStateError' }));
    expect(await run(shareFiles(files, { tapped: true }))).toBe('cancelled');
    expect(downloads).toEqual([]);
  });
  it('fechar a janela de compartilhar não é erro', async () => {
    share = async () => Promise.reject(Object.assign(new Error(), { name: 'AbortError' }));
    expect(await run(shareFiles(files))).toBe('cancelled');
  });
});
