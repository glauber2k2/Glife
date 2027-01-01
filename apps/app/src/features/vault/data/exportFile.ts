// Levar as senhas: grava no lugar escolhido, relê e só então diz que salvou.
import type { BackupFiles } from './backup';

export const EXPORT_NAMES = { sealed: 'senhas-glife.glifecofre', csv: 'senhas-glife.csv' } as const;
export type SaveOutcome = 'ok' | 'cancel' | 'failed';

export async function saveChecked(files: BackupFiles, name: string, text: string): Promise<SaveOutcome> {
  const uri = await files.pick(name);
  if (!uri) return 'cancel';
  try {
    await files.write(uri, text);
    return (await files.read(uri)) === text ? 'ok' : 'failed';
  } catch {
    return 'failed';
  } finally {
    // O Glife não volta a este arquivo: larga a permissão.
    await files.release(uri).catch(() => undefined);
  }
}
