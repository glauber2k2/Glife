// Site: nada da chave do cofre fica no navegador. Abre com a senha-mestra ou o kit a cada visita.
import type { DeviceKey } from '@glife/domain/vault';

const none: DeviceKey = {
  available: async () => false,
  armed: async () => false,
  save: async () => 'unavailable',
  read: async () => ({ outcome: 'unavailable' }),
  forget: async () => undefined,
};

export const vaultKeys = (_prompt: <T>(fn: () => Promise<T>) => Promise<T>): DeviceKey => none;
