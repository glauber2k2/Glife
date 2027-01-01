// A chave do cofre no armazenamento seguro, presa à digital (testável, sem dependência nativa). Ler abre o diálogo do
// sistema; uma digital nova invalida a chave e a leitura volta vazia.
import { VAULT_KEY_BYTES, fromBase64, toBase64, type DeviceKey, type DeviceKeyOutcome } from '@glife/domain/vault';

const SECRET = 'glife.vault.key.v1';
/** Qual cofre a chave abre; sem a digital, só para saber se ela está ligada. */
const MARK = 'glife.vault.for.v1';

export interface DeviceKeyBackend {
  hasStrongBiometrics(): Promise<boolean>;
  /** Estes três pedem a digital. */
  setSecret(key: string, value: string): Promise<void>;
  getSecret(key: string): Promise<string | null>;
  deleteSecret(key: string): Promise<void>;
  setMark(key: string, value: string): Promise<void>;
  getMark(key: string): Promise<string | null>;
  deleteMark(key: string): Promise<void>;
}

const failure = (e: unknown): Exclude<DeviceKeyOutcome, 'ok'> => (/cancel/i.test(e instanceof Error ? e.message : '') ? 'cancel' : 'error');

function parseKey(text: string): Uint8Array | null {
  try {
    const key = fromBase64(text);
    return key.length === VAULT_KEY_BYTES ? key : null;
  } catch {
    return null;
  }
}

/** `prompt`: o diálogo da digital não pode contar como "saiu do app". */
export function createDeviceKey(backend: DeviceKeyBackend, prompt: <T>(fn: () => Promise<T>) => Promise<T>): DeviceKey {
  const available = () => backend.hasStrongBiometrics().catch(() => false);
  return {
    available,
    armed: async () => (await backend.getMark(MARK).catch(() => null)) !== null,
    async save(vaultId, key) {
      if (!(await available())) return 'unavailable';
      try {
        await prompt(() => backend.setSecret(SECRET, toBase64(key)));
        await backend.setMark(MARK, vaultId);
        return 'ok';
      } catch (e) {
        return failure(e);
      }
    },
    async read(vaultId) {
      if (!(await available())) return { outcome: 'unavailable' };
      try {
        if ((await backend.getMark(MARK)) !== vaultId) return { outcome: 'changed' };
        const text = await prompt(() => backend.getSecret(SECRET));
        const key = text === null ? null : parseKey(text);
        return key ? { outcome: 'ok', key } : { outcome: 'changed' };
      } catch (e) {
        return { outcome: failure(e) };
      }
    },
    async forget() {
      await backend.deleteMark(MARK).catch(() => undefined);
      await backend.deleteSecret(SECRET).catch(() => undefined);
    },
  };
}
