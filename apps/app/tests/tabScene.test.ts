import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { TabScene } from '../src/shared/navigation/TabScene';

const navigation = vi.hoisted(() => ({ focused: true }));
vi.mock('expo-router', () => ({ useIsFocused: () => navigation.focused }));
vi.mock('react-native', () => ({
  View: ({ children, style, accessibilityElementsHidden, pointerEvents }: Record<string, unknown>) =>
    createElement('div', { 'data-style': JSON.stringify(style), 'aria-hidden': accessibilityElementsHidden, 'data-touch': pointerEvents }, children as string),
  useWindowDimensions: () => ({ width: 360 }),
}));
vi.mock('../src/shared/ui/theme', () => ({ makeStyles: (style: () => object) => style }));
vi.mock('react-native-reanimated', async () => {
  const { View } = await import('react-native');
  return {
    default: { View },
    cancelAnimation: () => undefined,
    Easing: {},
    ReduceMotion: {},
    useAnimatedStyle: (getStyle: () => object) => getStyle(),
    useSharedValue: (value: number) => ({ get: () => value }),
    withTiming: (value: number) => value,
  };
});
vi.mock('@/shared/ui', () => ({
  makeStyles: (styles: (theme: object) => object) => () => styles({ colors: { bg: 'white' } }),
  useReduceMotion: () => false,
  useTheme: () => ({ opacity: { full: 1 }, pressScale: { rest: 1 }, space: { 0: 0 } }),
}));

describe('cena das abas principais', () => {
  it('exibe todo o conteúdo ativo no primeiro quadro e mantém a cena inativa isolada', () => {
    const scene = createElement(TabScene, { children: createElement('input', { defaultValue: 'rascunho' }) });
    navigation.focused = true;
    const active = renderToStaticMarkup(scene);
    navigation.focused = false;
    const inactive = renderToStaticMarkup(scene);

    expect(active).not.toMatch(/opacity|translate|scale/);
    expect(active).toContain('data-touch="auto"');
    expect(active).toContain('aria-hidden="false"');
    expect(inactive).toContain('data-touch="none"');
    expect(inactive).toContain('aria-hidden="true"');
    expect(inactive).toContain('value="rascunho"');
  });
});
