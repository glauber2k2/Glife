import { Copy } from 'lucide-react-native';
import { useCallback } from 'react';

import { useToast } from '@/shared/ui';

import { vaultDevice } from '../data/vaultDevice';

export const CLEAR_AFTER_MS = 60_000;

/** Copia e limpa sozinho depois de 60 s. O aviso diz o que foi copiado, nunca o conteúdo. */
export function useSecretCopy() {
  const toast = useToast();
  return useCallback(
    (what: string, text: string) =>
      vaultDevice.copy(text, CLEAR_AFTER_MS).then(
        () => toast({ message: `${what}. Some em 60 segundos`, icon: Copy }),
        () => toast({ message: 'Não deu para copiar. Mostre e digite.' }),
      ),
    [toast],
  );
}
