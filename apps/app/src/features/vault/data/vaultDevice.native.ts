// Android: módulo nativo `vault-device` e a impressão do sistema (que também salva em PDF).
import * as Print from 'expo-print';

import { vaultDevice as native } from '../../../../modules/vault-device';

import type { VaultDeviceAccess } from './vaultDeviceTypes';

export const vaultDevice: VaultDeviceAccess = {
  files: {
    pick: (name) => native.pickTarget(name),
    persisted: (uri) => native.persisted(uri),
    release: (uri) => native.release(uri),
    write: (uri, text) => native.write(uri, text),
    read: (uri) => native.read(uri),
  },
  onScreenOff(listener) {
    const sub = native.addListener('onScreenOff', listener);
    return () => sub.remove();
  },
  setSecure: (on) => void native.setSecure(on).catch(() => undefined),
  copy: (text, clearAfterMs) => native.copySensitive(text, clearAfterMs),
  async print(html) {
    try {
      await Print.printAsync({ html });
    } catch (e) {
      // Fechar a janela de impressão não é erro.
      if (!/did not complete|cancel/i.test(e instanceof Error ? e.message : '')) throw e;
    }
  },
  download: () => undefined,
};
