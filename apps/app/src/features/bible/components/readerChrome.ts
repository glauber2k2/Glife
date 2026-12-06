// Contas puras do leitor: as medidas do texto.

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
