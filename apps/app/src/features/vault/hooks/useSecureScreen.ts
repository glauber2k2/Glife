// Print e prévia nos recentes ficam bloqueados só enquanto alguma tela do cofre está à vista (Android).
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import { vaultDevice } from '../data/vaultDevice';

let showing = 0;
const change = (by: 1 | -1) => {
  const before = showing > 0;
  showing += by;
  if (showing > 0 !== before) vaultDevice.setSecure(showing > 0);
};

export function useSecureScreen() {
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    change(1);
    return () => change(-1);
  }, [focused]);
}
