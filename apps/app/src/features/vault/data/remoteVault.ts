// O registro do cofre direto no servidor, fora da fila: criar e trocar embrulho exigem internet, para nunca existirem dois
// cofres nem um aparelho atrasado desfazer a troca de outro. Só dado já cifrado passa por aqui.
import type { RemoteVault, UnsentVersion, VaultRecord } from '@glife/domain/vault';
import type { SupabaseClient } from '@supabase/supabase-js';

import { isFatalUploadError } from '@/shared/lib/powersync/connector';

import type { VaultSender } from './unsent';

type Answer = PromiseLike<{ data: unknown; error: unknown }>;
type Row = Record<string, unknown>;

export interface VaultTable {
  /** o cofre vivo do dono, ou null */
  alive(): Answer;
  insert(row: Row): Answer;
  updateIf(id: string, updatedAt: string, patch: Row): Answer;
  upsert(row: Row, ignoreExisting: boolean): Answer;
}

const COLUMNS = 'id, format, kdf, wrapped_master, wrapped_recovery, recovery_created_at, updated_at';

export const supabaseVaultTable =
  (client: () => SupabaseClient) =>
  (name: string): VaultTable => {
    const from = () => client().from(name);
    return {
      alive: () => from().select(COLUMNS).is('deleted_at', null).maybeSingle(),
      insert: (row) => from().insert(row).select(COLUMNS).single(),
      updateIf: (id, updatedAt, patch) => from().update(patch).eq('id', id).eq('updated_at', updatedAt).select(COLUMNS).maybeSingle(),
      upsert: (row, ignoreDuplicates) => from().upsert(row, { onConflict: 'id', ignoreDuplicates }),
    };
  };

async function ok(answer: Answer): Promise<unknown> {
  const { data, error } = await answer;
  if (error) throw error;
  return data;
}

export function createRemoteVault(table: (name: string) => VaultTable, userId: string): RemoteVault {
  const vaults = table('vaults');
  return {
    refused: isFatalUploadError,
    fetch: async () => (await ok(vaults.alive())) as VaultRecord | null,
    async create({ updated_at: _, ...row }) {
      try {
        return (await ok(vaults.insert({ ...row, user_id: userId }))) as VaultRecord;
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code === '23505') return null;
        throw e;
      }
    },
    rewrap: async (known, patch) => (await ok(vaults.updateIf(known.id, known.updated_at, patch))) as VaultRecord | null,
  };
}

export function createVaultSender(table: (name: string) => VaultTable, userId: string): VaultSender {
  return {
    async send(v: UnsentVersion) {
      // O item pode já existir (e estar na lixeira): não mexe nele.
      await ok(table('vault_items').upsert({ id: v.itemId, user_id: userId, vault_id: v.vaultId }, true));
      await ok(table('vault_versions').upsert({ id: v.id, user_id: userId, item_id: v.itemId, sealed: v.sealed, created_at: v.createdAt }, false));
    },
  };
}
