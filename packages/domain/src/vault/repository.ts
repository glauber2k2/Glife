// Contrato do cofre guardado: só linhas cifradas passam por aqui. Quem abre é a sessão, com a chave em memória.
import type { ErrorListener, Listener, Unsubscribe } from '../core/index.ts';
import type { VersionStamp } from './history.ts';

/** O registro do cofre: a chave embrulhada pelos dois caminhos. */
export interface VaultRecord {
  id: string;
  format: number;
  /** parâmetros do scrypt, como vieram (conferidos ao abrir) */
  kdf: unknown;
  wrapped_master: string;
  wrapped_recovery: string;
  recovery_created_at: string;
  updated_at: string;
}

export interface SealedVersion extends VersionStamp {
  sealed: string;
}

export interface SealedItem {
  id: string;
  deletedAt: string | null;
  /** da mais nova para a mais antiga */
  versions: SealedVersion[];
  /** há versão que o servidor ainda não confirmou */
  unsent: boolean;
}

export interface NewVersion extends SealedVersion {
  vaultId: string;
  itemId: string;
}

/** Cópia cifrada de uma versão que o servidor ainda não confirmou. */
export interface UnsentVersion extends NewVersion {
  /** código da última recusa do servidor */
  error: string | null;
}

export interface VaultRepository {
  watchVault(listener: Listener<VaultRecord | null>, onError?: ErrorListener): Unsubscribe;
  watchItems(listener: Listener<SealedItem[]>, onError?: ErrorListener): Unsubscribe;
  items(): Promise<SealedItem[]>;
  /** Cria o item se ele ainda não existe. A versão e a cópia de segurança entram juntas ou nenhuma entra. */
  addVersions(versions: NewVersion[]): Promise<void>;
  trash(ids: string[]): Promise<void>;
  restore(ids: string[]): Promise<void>;
  /** Exclui de vez, só o que está na lixeira. Devolve o que saiu. */
  purge(ids: string[]): Promise<string[]>;
  unsent(): Promise<UnsentVersion[]>;
}
