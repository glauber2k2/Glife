import { useEffect, useRef } from 'react';
import type { TextInputInstance } from 'react-native';

import { useTheme } from '@/shared/ui';

/** Campo que já abre pronto para digitar dentro de uma folha. Espera a folha assentar: o menu que a abriu ainda devolve o foco ao fechar, e o `autoFocus` se perderia. */
export function useFocusOnOpen(enabled = true) {
  const field = useRef<TextInputInstance>(null);
  const wait = useTheme().motion.gentle;
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => field.current?.focus(), wait);
    return () => clearTimeout(timer);
  }, [enabled, wait]);
  return field;
}
