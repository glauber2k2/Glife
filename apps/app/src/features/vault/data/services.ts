// Monta o cofre de um dono: repositório local, sessão, envio do que ficou para trás, backup e senhas geradas.
import { newId, type LocalDb } from '@glife/domain/core';
import { createVaultSession, type VaultRepository, type VaultSession } from '@glife/domain/vault';
import type { SupabaseClient } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';

import { scryptKdf } from '@/shared/lib/scrypt/scryptKdf';

import { createAttemptStore } from './attemptStore';
import { createBackupRunner, type BackupRunner } from './backup';
import { createGeneratedLog, type GeneratedLog } from './generatedLog';
import { leaveFill } from './fillSync';
import { createLocalVault } from './localVault';
import { createRemoteVault, createVaultSender, supabaseVaultTable } from './remoteVault';
import { resendUnsent, restoreStash, type StashStorage } from './unsent';
import { vaultDevice } from './vaultDevice';
import { vaultFill } from './vaultFill';
import { vaultKeys } from './vaultKeys';

export type VaultClient = () => SupabaseClient;
export type SystemPrompt = <T>(fn: () => Promise<T>) => Promise<T>;

export const randomBytes = (n: number) => Crypto.getRandomBytes(n);

export interface VaultServices {
  repo: VaultRepository;
  session: VaultSession;
  generated: GeneratedLog;
  /** null no site: lá o backup é baixado */
  backup: BackupRunner | null;
  /** há digital forte neste aparelho? */
  canUseBiometrics(): Promise<boolean>;
  biometricsOn(): Promise<boolean>;
  forgetBiometrics(): Promise<void>;
  /** devolve quantas o servidor ainda não tem */
  resend(): Promise<number>;
  restoreStash(): Promise<void>;
}

export function createVaultServices({ db, userId, client, storage, prompt }: { db: LocalDb; userId: string; client: VaultClient; storage: StashStorage; prompt: SystemPrompt }): VaultServices {
  const repo = createLocalVault(db, userId);
  const table = supabaseVaultTable(client);
  const sender = createVaultSender(table, userId);
  const device = vaultKeys(prompt);
  let sending: Promise<number> | null = null;
  return {
    repo,
    session: createVaultSession({
      kdf: scryptKdf,
      random: randomBytes,
      newId,
      now: Date.now,
      remote: createRemoteVault(table, userId),
      device,
      attempts: createAttemptStore(storage, userId),
    }),
    generated: createGeneratedLog(db, userId),
    backup: vaultDevice.files && createBackupRunner({ files: vaultDevice.files, storage, userId, now: () => new Date() }),
    canUseBiometrics: () => device.available(),
    biometricsOn: () => device.armed(),
    forgetBiometrics: () => device.forget(),
    resend: () => (sending ??= resendUnsent(repo, db, sender).finally(() => (sending = null))),
    restoreStash: () => restoreStash(db, storage, userId),
  };
}

/** Ao sair da conta, sem diálogo nenhum: a chave presa à digital some do aparelho. */
export const forgetVaultKey = () => vaultKeys((fn) => fn()).forget();

/** Ao sair da conta: recolhe as senhas criadas fora do app e apaga o que o preenchimento usa. */
export const leaveVaultFill = (db: LocalDb) => leaveFill(db, vaultFill);
