// Faixas do marca-texto desenhadas por trás de cada linha do versículo. Centradas na linha e mais baixas que ela,
// para sobrar um respiro de max(0,42 em, 4 px) entre a faixa de uma linha e a da seguinte (no Android o fundo do
// texto ocupa a linha inteira e as faixas se tocariam; por isso o leitor desenha as faixas ele mesmo).
import { reading } from '@/shared/ui/theme/tokens';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function highlightBands(
  lines: readonly Rect[],
  fontSize: number,
  lineHeightPx: number,
  gapEm: number = reading.highlightGapEm,
  gapMin: number = reading.highlightGapMin,
): Rect[] {
  const gap = Math.max(gapEm * fontSize, gapMin);
  const overhang = reading.bandOverhangEm * fontSize;
  return lines
    .filter((l) => l.width > 0)
    .map((l) => {
      const box = l.height > 0 ? l.height : lineHeightPx;
      const height = Math.max(0, Math.min(box, box - gap));
      return { x: l.x - overhang, y: l.y + (l.height - height) / 2, width: l.width + overhang * 2, height };
    });
}

/**
 * Traços do sublinhado, um por linha (Android: o sublinhado nativo tem 1 px e não aceita espessura).
 * Ficam logo abaixo da linha de base da Literata, que no Android fica centrada na altura da linha.
 */
export function underlineStrokes(lines: readonly Rect[], fontSize: number, thickness: number): Rect[] {
  const drop = (reading.baselineBelowMidEm + reading.underlineDropEm) * fontSize;
  return lines
    .filter((l) => l.width > 0)
    .map((l) => ({ x: l.x, y: l.y + l.height / 2 + drop - thickness / 2, width: l.width, height: thickness }));
}

/**
 * Web: a faixa é um fundo do texto com a altura da linha menos o respiro, centrado na linha. Quando a caixa da letra é
 * menor que isso, o padding a estende; quando é maior (Literata em linhas apertadas), o fundo é recortado no tamanho.
 */
export function webBandBox(fontSize: number, lineHeight: number): { height: number; padding: number } {
  const gap = Math.max(reading.highlightGapEm * fontSize, reading.highlightGapMin);
  const height = Math.max(0, lineHeight - gap);
  return { height, padding: Math.max(0, (height - reading.contentBoxEm * fontSize) / 2) };
}
