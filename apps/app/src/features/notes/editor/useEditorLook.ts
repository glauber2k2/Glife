// Cores e medidas do editor a partir do tema (o componente DOM não lê o tema: recebe tudo pronto, só JSON).
import type { DOMProps } from 'expo/dom';
import { useMemo } from 'react';

import { useTheme } from '@/shared/ui';

import type { EditorPalette, EditorType } from './editorTheme';

export function useEditorLook(): { palette: EditorPalette; type: EditorType; dom: DOMProps } {
  const t = useTheme();
  return useMemo(() => {
    const c = t.colors;
    const palette: EditorPalette = {
      text: c.text,
      textSecondary: c.textSecondary,
      textTertiary: c.textTertiary,
      accent: c.accent,
      accentInk: c.accentInk,
      tonal: c.tonal,
      card: c.card,
      hairline: c.hairline,
      highlight: c.highlight,
    };
    const metric = (size: number, line: number) => ({ size, line });
    const type: EditorType = {
      body: metric(t.type.body.fontSize, Math.round(t.type.body.fontSize * 1.6)),
      h1: metric(t.type.title.fontSize - t.space[2], t.type.title.lineHeight - t.space[1]),
      h2: metric(t.type.heading.fontSize, t.type.heading.lineHeight + t.space[1]),
      h3: metric(t.type.stat.fontSize, t.type.stat.lineHeight + t.space[1]),
      mono: metric(t.type.mono.fontSize + t.space[0.5], t.type.mono.lineHeight + t.space[1]),
      radius: t.space[2],
      pad: t.space[2],
    };
    // A webview cresce com o texto (a rolagem é a da tela) e não pinta fundo próprio.
    const dom: DOMProps = {
      matchContents: true,
      scrollEnabled: false,
      nestedScrollEnabled: false,
      overScrollMode: 'never',
      showsVerticalScrollIndicator: false,
      keyboardDisplayRequiresUserAction: false,
      hideKeyboardAccessoryView: true,
      style: { backgroundColor: 'transparent' },
      containerStyle: { backgroundColor: 'transparent' },
    };
    return { palette, type, dom };
  }, [t]);
}
