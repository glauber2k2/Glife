import { describe, expect, it } from 'vitest';

import { fonts, palettes, planHues, reading, typeScale } from '../src/shared/ui/theme/tokens';

describe('tokens da leitura bíblica (Bíblia v2)', () => {
  it('texto bíblico em Literata (usuário, 08/12/2026); o resto, inclusive o número do capítulo, em Outfit', () => {
    for (const [name, style] of Object.entries(typeScale)) if (!name.startsWith('scripture')) expect(style.font, name).not.toMatch(/^Literata/);
    expect(typeScale.scripture.font).toBe(fonts.serif.regular);
    expect(typeScale.chapterNumber.font).toBe(fonts.sans.extraLight);
    expect(reading.fontWeights.map((w) => w.font)).toEqual(['Literata_200ExtraLight', 'Literata_300Light', 'Literata_400Regular', 'Literata_500Medium', 'Literata_600SemiBold']);
  });

  it('sobretom da seleção, papel e tinta nos dois temas', () => {
    expect(palettes.light.selectionTone).toBe('rgba(45,91,255,0.12)');
    expect(palettes.dark.selectionTone).toBe('rgba(143,167,255,0.20)');
    expect(palettes.light.paper).toBe('#FFFFFF');
    expect(palettes.dark.paper).toBe('#0F1219');
    expect(palettes.light.ink).toBe('#171B22');
    expect(palettes.dark.ink).toBe('#E6E9F0');
  });

  it('faixas e limites dos ajustes de leitura', () => {
    expect(reading.highlightGapEm).toBe(0.42);
    expect(reading.highlightGapMin).toBe(4);
    expect(reading.fontSize).toEqual({ min: 14, max: 26, step: 1, default: 18 });
    expect(reading.lineHeightPresets.map((p) => p.label)).toEqual(['Compacto', 'Normal', 'Amplo']);
    expect(reading.lineHeight).toEqual({ min: 1.55, max: 2, step: 0.05, default: 1.75 });
    expect(reading.lineHeightPresets.map((p) => [p.value, p.verseGap])).toEqual([[1.55, 2], [1.75, 4], [2, 8]]);
    expect(reading.letterSpacing).toEqual({ min: -2, max: 10, step: 1, default: 0 });
    expect(planHues).toEqual([350, 25, 130, 205, 260, 305]);
  });
});
