// Teste de restauração: abre o arquivo como faria um aparelho novo e só compara com o cofre. Não grava nada.
import { BackupError, VaultOpenError, checkBackup, openBackup, readBackup, type BackupProblem, type Kdf, type SealedItem } from '@glife/domain/vault';

export interface RestoreVerdict {
  tone: 'success' | 'warning' | 'danger';
  title: string;
  text: string;
  /** conta como teste feito */
  proven: boolean;
}

const FILE: Record<BackupProblem, { title: string; text: string }> = {
  not_backup: { title: 'Este arquivo não é um backup do cofre', text: 'Procure por um arquivo com o nome cofre-a ou cofre-b.' },
  newer: { title: 'O backup é de uma versão mais nova', text: 'Atualize o Glife neste aparelho e teste de novo.' },
  damaged: { title: 'O arquivo está incompleto', text: 'Ele não serve para recuperar. Faça um backup novo agora.' },
};

export async function testRestore({ text, secret, kdf, vaultId, items }: { text: string; secret: { master: string } | { kit: string }; kdf: Kdf; vaultId: string; items: readonly SealedItem[] }): Promise<RestoreVerdict> {
  const fail = (title: string, why: string): RestoreVerdict => ({ tone: 'danger', title, text: why, proven: false });
  try {
    const backup = readBackup(text);
    const key = await openBackup(backup, secret, kdf);
    try {
      // Conferido depois de abrir: a resposta sobre o cofre só sai para quem tem o segredo.
      if (backup.vault.id !== vaultId) return { tone: 'warning', title: 'É o backup de outro cofre', text: 'Ele abre, mas não é deste cofre.', proven: false };
      const check = checkBackup(backup, key, items);
      const bad = new Set([...check.unreadable, ...check.different]).size;
      if (bad) return fail('O backup tem defeito', `${bad} de ${check.total} ${bad === 1 ? 'item não abriu ou não bate' : 'itens não abriram ou não batem'}. O cofre está intacto: faça um backup novo agora.`);
      const late = check.missing.length;
      return {
        tone: 'success',
        title: 'Backup em ordem',
        text: `${check.total} de ${check.total} ${check.total === 1 ? 'item abriu' : 'itens abriram'}${late ? `. No cofre, ${late} ${late === 1 ? 'mudou' : 'mudaram'} depois dele` : ` e ${check.total === 1 ? 'bate' : 'batem'} com o cofre`}. Nada foi alterado.`,
        proven: true,
      };
    } finally {
      key.fill(0);
    }
  } catch (e) {
    if (e instanceof BackupError) return fail(FILE[e.problem].title, FILE[e.problem].text);
    if (e instanceof VaultOpenError) return fail('Não abriu', 'master' in secret ? 'Senha-mestra incorreta para este arquivo. Se você trocou depois dele, use a antiga ou o kit.' : 'O código do kit não abre este arquivo. Se você fez outro kit depois dele, use o antigo.');
    return fail('Não deu para testar agora', 'Tente de novo. Nada foi alterado.');
  }
}
