// Desenhos (gráficos) que ocupam a sobra de altura da coluna: partem do mínimo e param no máximo.
import { useCallback, useState } from 'react';
import type { LayoutChangeEvent, ViewStyle } from 'react-native';

import { useGrow, usePane } from './pane';

export function useGrowHeight(phone: number, min: number, max: number) {
  const { flat, kind } = usePane();
  const grow = useGrow();
  const base = flat && kind !== 'window' ? min : phone;
  const [measured, setMeasured] = useState(base);
  const onHeight = useCallback((e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.height);
    setMeasured((h) => (Math.abs(h - next) > 1 ? next : h));
  }, []);
  const style: ViewStyle = grow ? { flexGrow: 1, flexShrink: 0, flexBasis: base, minHeight: base, maxHeight: max } : { height: base };
  return { height: grow ? Math.max(base, measured) : base, onHeight, style, wrap: grow ? ({ flexGrow: 1 } as ViewStyle) : undefined };
}
