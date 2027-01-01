// Módulo nativo do preenchimento (só Android): serviço, janelas e botão do painel rápido funcionam com o Glife fechado.
// Por aqui passam linhas cifradas, o índice sem senhas e, uma vez, a chave do cofre para ser embrulhada pela digital.
import { requireNativeModule } from 'expo';

interface VaultAutofillModule {
  status(): Promise<{ supported: boolean; vaultId: string | null; valid: boolean; service: boolean; chrome: boolean | null; tile: boolean }>;
  arm(vaultId: string, key: string): Promise<'ok' | 'cancel' | 'unavailable' | 'error'>;
  forget(): Promise<void>;
  publishMirror(json: string): Promise<void>;
  publishIndex(json: string): Promise<void>;
  queued(): Promise<{ id: string; vaultId: string; itemId: string; sealed: string; createdAt: string }[]>;
  ack(versions: string[]): Promise<void>;
  openSettings(): Promise<boolean>;
  openChrome(): Promise<boolean>;
  addTile(): Promise<boolean>;
}

export const vaultAutofill = requireNativeModule<VaultAutofillModule>('VaultAutofill');
