// Menu lateral recolhido ou não: preferência do aparelho, lembrada ao fechar e abrir. O armazenamento vem da raiz.
import type { KeyValueStorage } from '../ui/theme/preferenceStore';

export interface SideNavStore {
  load(): Promise<boolean>;
  save(folded: boolean): Promise<void>;
}

const KEY = 'glife.nav.folded';

/** Falha de armazenamento nunca derruba o app: a escolha só deixa de ser lembrada. */
export function createSideNavStore(storage: KeyValueStorage): SideNavStore {
  return {
    load: async () => {
      try {
        return (await storage.getItem(KEY)) === '1';
      } catch {
        return false;
      }
    },
    save: async (folded) => {
      try {
        await storage.setItem(KEY, folded ? '1' : '0');
      } catch {
        // vale só nesta sessão
      }
    },
  };
}
