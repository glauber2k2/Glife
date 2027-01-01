// Erros seguidos e último uso da senha-mestra neste aparelho. Fechar o app não zera a espera.
import type { Attempts } from '@glife/domain/vault';
import { z } from 'zod';

import type { KeyValueStorage } from '@/shared/ui/theme/preferenceStore';

const schema = z.object({ failures: z.number().int().min(0), blockedUntil: z.number().nullable(), masterAt: z.number().nullable() });
const ZERO: Attempts = { failures: 0, blockedUntil: null, masterAt: null };

export function createAttemptStore(storage: KeyValueStorage, userId: string) {
  const key = `glife.vault.attempts.${userId}`;
  return {
    async load(): Promise<Attempts> {
      try {
        return schema.parse(JSON.parse((await storage.getItem(key)) ?? 'null'));
      } catch {
        return ZERO;
      }
    },
    save: async (a: Attempts) => storage.setItem(key, JSON.stringify(a)),
  };
}
