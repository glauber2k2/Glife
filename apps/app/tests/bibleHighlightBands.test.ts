import { describe, expect, it } from 'vitest';

import { highlightBands, underlineStrokes, webBandBox } from '../src/features/bible/components/highlightBands';

const near = (v: number, want: number) => expect(v).toBeCloseTo(want, 2);

describe('faixas do marca-texto por linha (respiro entre linhas)', () => {
  it('19 px com entrelinhas 36,1: faixa de 28,12 centrada, sobrando 0,14 em de cada lado', () => {
    const [b] = highlightBands([{ x: 0, y: 0, width: 200, height: 36.1 }], 19, 36.1);
    near(b!.height, 28.12);
    near(b!.y, 3.99);
    near(b!.x, -2.66);
    near(b!.width, 205.32);
  });

  it('15 px com linha de 24: tira 6,3 px de respiro', () => {
    const [b] = highlightBands([{ x: 10, y: 48, width: 100, height: 24 }], 15, 24);
    near(b!.height, 17.7);
    near(b!.y, 48 + 3.15);
  });

  it('o respiro nunca é menor que 4 px', () => {
    const [b] = highlightBands([{ x: 0, y: 0, width: 50, height: 16 }], 8, 16);
    near(b!.height, 12);
  });

  it('linha vazia (largura 0) não ganha faixa', () => {
    expect(highlightBands([{ x: 0, y: 0, width: 0, height: 36 }], 19, 36)).toEqual([]);
  });

  it('entre a faixa de uma linha e a da seguinte sobra exatamente o respiro', () => {
    const [a, b] = highlightBands(
      [
        { x: 0, y: 0, width: 200, height: 36.1 },
        { x: 0, y: 36.1, width: 120, height: 36.1 },
      ],
      19,
      36.1,
    );
    near(b!.y - (a!.y + a!.height), 7.98);
  });

  it('quando o aparelho escala a altura real da linha, as faixas seguem a linha medida e nunca se sobrepõem', () => {
    const [a, b] = highlightBands(
      [
        { x: 0, y: 0, width: 200, height: 26 },
        { x: 0, y: 26, width: 180, height: 26 },
      ],
      18,
      32,
    );
    near(a!.height, 26 - 7.56);
    near(b!.y - (a!.y + a!.height), 7.56);
  });
});

describe('traço do sublinhado por linha (Android)', () => {
  it('fica abaixo da linha de base, com a espessura pedida, e ignora linhas vazias', () => {
    const strokes = underlineStrokes(
      [
        { x: 4, y: 0, width: 200, height: 36 },
        { x: 0, y: 36, width: 0, height: 36 },
      ],
      20,
      2.75,
    );
    expect(strokes).toHaveLength(1);
    near(strokes[0]!.y, 18 + (0.435 + 0.16) * 20 - 1.375); // linha de base da Literata
    expect(strokes[0]!.height).toBe(2.75);
    expect(strokes[0]!.x).toBe(4);
  });
});

describe('faixa do marca-texto no web', () => {
  it('a faixa tem a altura da linha menos o respiro, mesmo com a caixa da letra maior que isso', () => {
    // Literata 18 px no preset Compacto: caixa da letra 26,7 px, linha 28 px, respiro 7,56 px
    const compact = webBandBox(18, 28);
    expect(compact.padding).toBe(0);
    expect(compact.height).toBeCloseTo(28 - 7.56, 5);
    // linha ampla: a caixa cresce com padding até a mesma altura
    const wide = webBandBox(18, 48);
    expect(wide.height).toBeCloseTo(48 - 7.56, 5);
    expect(wide.padding).toBeCloseTo((48 - 7.56 - 1.485 * 18) / 2, 5);
  });
});
