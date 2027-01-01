import type { BackupFiles } from './backup';

/** O que o cofre pede ao aparelho. No site, parte disso não existe. */
export interface VaultDeviceAccess {
  /** arquivos de backup regraváveis; null: só dá para baixar */
  files: BackupFiles | null;
  onScreenOff(listener: () => void): () => void;
  /** sem print nem prévia nos recentes */
  setSecure(on: boolean): void;
  copy(text: string, clearAfterMs: number): Promise<void>;
  print(html: string): Promise<void>;
  download(name: string, text: string): void;
}
