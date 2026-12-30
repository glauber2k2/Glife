import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/** Modo dentro da tela (seleção, busca): o voltar do Android e o Esc saem dele em vez de sair da tela. */
export function useDismiss(active: boolean, onDismiss: () => void) {
  const focused = useIsFocused();
  const latest = useRef(onDismiss);
  useEffect(() => {
    latest.current = onDismiss;
  });
  useEffect(() => {
    if (!active || !focused) return;
    if (Platform.OS !== 'web') {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        latest.current();
        return true;
      });
      return () => back.remove();
    }
    const onKey = (e: KeyboardEvent) => {
      // Com uma folha ou janela aberta, o Esc é dela.
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) latest.current();
    };
    // Na captura: o campo de texto do navegador não deixa a tecla subir.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [active, focused]);
}
