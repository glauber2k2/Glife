// Abrir o arquivo de outro gerenciador ou do próprio Glife. Só lê: gravar é com a tela, depois da conferência.
import {
  BackupError,
  ImportError,
  VaultOpenError,
  fileKind,
  openBackup,
  openItem,
  openSpass,
  parseKit,
  readBackup,
  readCsv,
  type Found,
  type ImportProblem,
  type ImportRow,
  type Kdf,
  type Pbkdf2,
} from '@glife/domain/vault';

export type SecretKind = 'spass' | 'backup';

/** O arquivo está cifrado? Diz de quem é, para pedir a senha certa. */
export function needsSecret(text: string): SecretKind | null {
  const kind = fileKind(text);
  return kind === 'spass' || kind === 'backup' ? kind : null;
}

async function openGlife(text: string, secret: string, kdf: Kdf): Promise<Found> {
  try {
    const backup = readBackup(text);
    const key = await openBackup(backup, parseKit(secret).ok ? { kit: secret } : { master: secret }, kdf);
    const found: Found = { items: [], left: 0, noPassword: 0, broken: 0 };
    try {
      for (const item of backup.items) {
        if (item.deletedAt) continue;
        const [current] = item.versions;
        try {
          found.items.push(openItem(key, { vaultId: backup.vault.id, itemId: item.id, versionId: current!.id }, current!.sealed));
        } catch {
          found.broken++;
        }
      }
    } finally {
      key.fill(0);
    }
    return found;
  } catch (e) {
    if (e instanceof VaultOpenError) throw new ImportError('password');
    if (e instanceof BackupError) throw new ImportError(e.problem === 'not_backup' ? 'unknown' : 'damaged');
    throw e;
  }
}

export async function openImport({ text, secret, kdf, pbkdf2, now }: { text: string; secret: string; kdf: Kdf; pbkdf2: Pbkdf2; now: Date }): Promise<Found> {
  switch (fileKind(text)) {
    case 'spass':
      return openSpass(text, secret, pbkdf2, now);
    case 'backup':
      return openGlife(text, secret, kdf);
    case 'csv':
      return readCsv(text, now);
    case null:
      throw new ImportError('unknown');
  }
}

export function importProblemText(problem: ImportProblem, kind: SecretKind | null): string {
  switch (problem) {
    case 'password':
      return kind === 'backup' ? 'Não abriu. Use a senha-mestra ou o kit que valiam quando o arquivo foi feito.' : 'Não abriu. Use a senha que você criou ao exportar, não a do Samsung Pass.';
    case 'unknown':
      return 'O Glife não reconhece este arquivo. Escolha um .spass, um CSV ou um .glifecofre.';
    case 'damaged':
      return 'O arquivo está incompleto. Exporte de novo e tente outra vez.';
    case 'encoding':
      return 'Há letras que não deu para ler, e alguma senha entraria errada. Exporte de novo em CSV com UTF-8.';
    case 'empty':
      return 'Não há nenhuma senha neste arquivo.';
    case 'too_many':
      return 'O arquivo tem mais de 5.000 linhas. Divida em dois e importe um de cada vez.';
  }
}

/** O que não entra, e por quê. */
export function leftText({ left, noPassword, broken }: Omit<Found, 'items'>, rows: readonly ImportRow[]): string[] {
  const same = rows.filter((r) => r.state === 'same').length;
  const some = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
  return [
    ...some(same, 'já está no cofre, igual', 'já estão no cofre, iguais'),
    ...some(left, 'cartão, endereço ou chave de acesso não vem', 'cartões, endereços ou chaves de acesso não vêm'),
    ...some(noPassword, 'conta sem senha salva não vem', 'contas sem senha salva não vêm'),
    ...some(broken, 'linha não deu para ler', 'linhas não deram para ler'),
  ];
}
