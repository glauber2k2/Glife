// Contas puras do leitor: as medidas do texto.
import { reading as readingTokens } from '@/shared/ui/theme/tokens';

/** Espaço entre letras guardado em % do tamanho da letra, em px. */
export function letterSpacingPx(fontSize: number, percent: number): number {
  return percent === 0 ? 0 : (fontSize * percent) / 100;
}

const WORDS_PER_MINUTE = 190;

export function readMinutes(verses: readonly string[]): number {
  const words = verses.join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** O espaçamento escolhido na folha Aa: o mais perto do valor guardado. */
export function lineHeightPreset(value: number, presets: readonly { label: string; value: number }[]): string {
  let best = presets[0]!;
  for (const p of presets) if (Math.abs(p.value - value) < Math.abs(best.value - value)) best = p;
  return best.label;
}

export interface VerseTypography {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  /** Família da Outfit no peso escolhido. */
  fontFamily: string;
  /** Altura de linha do número do versículo: precisa igualar a do parágrafo para o Android não esmagar o texto. */
  numberLineHeight: number;
  /** Medidas herdadas por spans aninhados (links de referência e faixas no web), sem cair no padrão `body` (16/24). */
  nested: { fontSize: number; lineHeight: number; letterSpacing: number; fontFamily: string };
}

/**
 * Medidas tipográficas de um versículo no leitor (protótipo 06/12/2026). Mantém o tracking base (-0,1 px) quando o
 * ajuste de letras está em 0% e garante que nenhum `<Text>` filho imponha `lineHeight` ou `fontSize` menores.
 */
export function verseTypography(
  reading: { fontSize: number; lineHeight: number; letterSpacing: number; fontWeight: number },
  baseLetterSpacing: number,
): VerseTypography {
  const fontSize = reading.fontSize;
  const lineHeight = Math.round(fontSize * reading.lineHeight);
  const letterSpacing = reading.letterSpacing === 0 ? baseLetterSpacing : letterSpacingPx(fontSize, reading.letterSpacing);
  const weights = readingTokens.fontWeights;
  const fontFamily = (weights.find((w) => w.value === reading.fontWeight) ?? weights.find((w) => w.value === readingTokens.fontWeightDefault)!).font;
  const nested = { fontSize, lineHeight, letterSpacing, fontFamily };
  return { fontSize, lineHeight, letterSpacing, fontFamily, numberLineHeight: lineHeight, nested };
}
