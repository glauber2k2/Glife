import { describe, expect, it } from 'vitest';

import { addedText, countText, flightFrom, nearby, neighbor, photoDate, sizeText, stageBox } from '../src/features/gallery/data/photoText';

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
