import { setIdGenerator } from '@glife/domain/core';
import { newAlbum, newAlbumItem, newMedia, type GallerySnapshot, type MediaItem } from '@glife/domain/gallery';
import { describe, expect, it } from 'vitest';

import { addedText, albumCountText, countText, flightFrom, nearby, neighbor, periodText, photoDate, photoHeading, photoList, sizeText, stageBox, trashText } from '../src/features/gallery/data/photoText';

const ids = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('textos da galeria', () => {
  it('contagem no singular, no plural e vazia', () => {
    expect([0, 1, 15, 1200].map(countText)).toEqual(['Nenhuma foto', '1 foto', '15 fotos', '1.200 fotos']);
  });
  it('aviso de adicionar', () => {
    expect([1, 3].map(addedText)).toEqual(['Foto adicionada', '3 fotos adicionadas']);
  });
  it('data da foto no fuso do aparelho; o ano só aparece quando não é este', () => {
    const now = new Date(2026, 11, 29);
    expect(photoDate(new Date(2026, 11, 24, 20, 5).toISOString(), now)).toEqual({ day: 'Quinta, 24 de dezembro', short: 'Qui, 24 de dez', time: '20:05' });
    expect(photoDate(new Date(2025, 0, 1, 9, 0).toISOString(), now)).toMatchObject({ day: 'Quarta, 1 de janeiro de 2025', short: '1 de jan de 2025' });
  });
  it('tamanho', () => {
    expect([900, 340_000, 1_240_000].map(sizeText)).toEqual(['1 KB', '340 KB', '1,2 MB']);
  });
});

describe('passar de foto', () => {
  it('vizinha no início e no fim da lista é nula', () => {
    expect(neighbor(ids, 'a', -1)).toBeNull();
    expect(neighbor(ids, 'f', 1)).toBeNull();
    expect(neighbor(ids, 'b', 1)).toBe('c');
    expect(neighbor(ids, 'sumiu', 1)).toBeNull();
  });
  it('as próximas ficam em volta da aberta, sem passar das pontas', () => {
    expect(nearby(ids, 'a', 5)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(nearby(ids, 'd', 5)).toEqual(['b', 'c', 'd', 'e', 'f']);
    expect(nearby(ids, 'f', 5)).toEqual(['b', 'c', 'd', 'e', 'f']);
    expect(nearby(['a'], 'a', 5)).toEqual(['a']);
  });
});

describe('foto aberta', () => {
  it('cabe inteira na área, centrada, sem mudar a proporção', () => {
    expect(stageBox({ width: 400, height: 300 }, 2)).toEqual({ x: 0, y: 50, w: 400, h: 200 });
    expect(stageBox({ width: 400, height: 300 }, 0.5)).toEqual({ x: 125, y: 0, w: 150, h: 300 });
  });
  it('voo: parte do lugar e do tamanho da miniatura', () => {
    expect(flightFrom({ x: 10, y: 20, w: 100, h: 50 }, { x: 0, y: 100, w: 400, h: 200 })).toEqual({ dx: -140, dy: -155, sx: 0.25, sy: 0.25 });
  });
});

const A = '11110000-0000-4000-8000-000000000001';
let seq = 0;
setIdGenerator(() => `c0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`);
const photo = (day: Date, caption = ''): MediaItem => newMedia({ caption, taken_at: day.toISOString(), mime: 'image/webp', width: 20, height: 10, bytes: 30, thumb_bytes: 10 }, A);
const now = new Date(2026, 11, 29);

describe('álbuns', () => {
  it('contagem', () => {
    expect([0, 1, 5].map(albumCountText)).toEqual(['Nenhum álbum', '1 álbum', '5 álbuns']);
  });
  it('período, do mais antigo ao mais novo; o ano só aparece quando algum não é este', () => {
    const [a, b, c] = [photo(new Date(2026, 11, 24, 23, 30)), photo(new Date(2026, 11, 22)), photo(new Date(2025, 0, 2))];
    expect(periodText([a, b], now)).toBe('22/12 a 24/12');
    expect(periodText([a, a], now)).toBe('24/12');
    expect(periodText([a, c], now)).toBe('02/01/2025 a 24/12/2026');
    expect(periodText([c], now)).toBe('02/01/2025');
    expect(periodText([], now)).toBe('');
  });
});

describe('título da foto aberta', () => {
  it('a legenda com a data embaixo; sem legenda, a data com a hora', () => {
    expect(photoHeading(photo(new Date(2026, 11, 24, 20, 5), 'Mesa da ceia'), now)).toEqual({ title: 'Mesa da ceia', subtitle: 'Qui, 24 de dez · 20:05' });
    expect(photoHeading(photo(new Date(2026, 11, 24, 20, 5)), now)).toEqual({ title: 'Qui, 24 de dez', subtitle: '20:05' });
  });
});

describe('vizinhas da foto aberta', () => {
  const media = [photo(new Date(2026, 11, 24), 'Ceia'), photo(new Date(2026, 11, 23), 'Praia'), photo(new Date(2026, 11, 22), 'Pão da ceia')];
  const album = newAlbum('Serra', A);
  const data: GallerySnapshot = { media, queue: [], trashed: [], trash: [], albums: [album], albumItems: [media[1]!, media[2]!].map((m) => newAlbumItem(album.id, m.id, A)) };
  it('seguem o álbum ou a busca de onde a foto foi aberta', () => {
    expect(photoList(data, media[1]!.id, { album: album.id })).toEqual([media[1], media[2]]);
    expect(photoList(data, media[2]!.id, { busca: 'ceia' })).toEqual([media[0], media[2]]);
  });
  it('sem a foto aberta nessa lista, são as da galeria', () => {
    expect(photoList(data, media[0]!.id, {})).toEqual(media);
    expect(photoList(data, media[0]!.id, { album: album.id })).toEqual(media);
    expect(photoList(data, media[1]!.id, { album: 'sumiu' })).toEqual(media);
    expect(photoList(data, media[1]!.id, { busca: 'ceia' })).toEqual(media);
  });
});

describe('lixeira', () => {
  it('diz quantas vão embora e quantas nunca subiram', () => {
    const sent = { ...photo(now), uploaded_at: now.toISOString() };
    expect(trashText([sent])).toBe('1 foto será apagada de vez, neste e nos outros aparelhos. Não dá para desfazer.');
    expect(trashText([sent, sent, sent, sent])).toBe('4 fotos serão apagadas de vez, neste e nos outros aparelhos. Não dá para desfazer.');
    expect(trashText([sent, photo(now)])).toBe('2 fotos serão apagadas de vez, neste e nos outros aparelhos. Não dá para desfazer. 1 delas ainda não subiu.');
    expect(trashText([photo(now), photo(now)])).toBe('2 fotos serão apagadas de vez, neste e nos outros aparelhos. Não dá para desfazer. 2 delas ainda não subiram.');
    expect(trashText([photo(now)])).toBe('1 foto será apagada de vez, neste e nos outros aparelhos. Não dá para desfazer. Ela ainda não subiu.');
  });
});
