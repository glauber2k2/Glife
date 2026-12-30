import { describe, expect, it } from 'vitest';

import { frameOf, frameScale, listPaneWidth, scaleTokens } from '../src/shared/ui/theme/frame';
import { field, size, space, typeScale } from '../src/shared/ui/theme/tokens';

describe('faixas do layout responsivo', () => {
  it.each([
    [360, 800, 'phone'], [599, 900, 'phone'], [600, 960, 'rail'], [1024, 768, 'rail'], [1359, 800, 'rail'], [1360, 768, 'sidebar'], [1920, 1080, 'sidebar'],
  ] as const)('%i × %i é %s', (w, h, kind) => {
    expect(frameOf(w, h).kind).toBe(kind);
  });

  it('lista e detalhe lado a lado só a partir de 760', () => {
    expect(frameOf(759, 1000).split).toBe(false);
    expect(frameOf(760, 1000).split).toBe(true);
    expect([800, 1000, 1200, 1440, 1500].map(listPaneWidth)).toEqual([270, 312, 300, 312, 372]);
  });

  it('acima de 1500 a interface cresce por igual e nunca além da altura', () => {
    expect(frameScale(1500, 900)).toBe(1);
    expect(frameScale(1920, 1080)).toBe(1.25);
    expect(frameScale(2560, 740)).toBe(1);
    expect(frameOf(1920, 1080).width).toBe(1536);
  });

  it('cresce medidas e letras, não proporções nem pesos de traço', () => {
    const big = scaleTokens(1.25);
    expect(scaleTokens(1).space).toBe(space);
    expect(big.space[4]).toBe(20);
    expect(big.type.body.fontSize).toBe(typeScale.body.fontSize * 1.25);
    expect(big.type.body.font).toBe(typeScale.body.font);
    expect(big.radius.full).toBe(999);
    expect(big.size.previewRatio).toBe(size.previewRatio);
    expect(big.icon.strokeWidth).toBe(1.5);
    expect(big.glife.hello).toBe(900);
  });

  it('o campo cresce junto com o rótulo flutuante, que encolhe sempre na mesma proporção', () => {
    const big = scaleTokens(1.25);
    expect(big.field.paddingX).toBe(field.paddingX * 1.25);
    expect(big.field.paddingTop).toBe(field.paddingTop * 1.25);
    expect(big.field.labelScale).toBe(field.labelScale);
    expect(scaleTokens(1).field).toBe(field);
  });
});
