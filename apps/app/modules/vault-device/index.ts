// Módulo nativo do cofre de senhas (só Android): tela protegida, copiar que se limpa, aviso de tela apagada e o arquivo de
// backup regravável no lugar que o dono escolheu. Nada aqui registra conteúdo.
import { requireNativeModule } from 'expo';

interface VaultDeviceModule {
  addListener(event: 'onScreenOff', listener: () => void): { remove(): void };
  setSecure(on: boolean): Promise<void>;
  copySensitive(text: string, clearAfterMs: number): Promise<void>;
  pickTarget(name: string): Promise<string | null>;
  persisted(uri: string): Promise<boolean>;
  release(uri: string): Promise<void>;
  write(uri: string, text: string): Promise<void>;
  read(uri: string): Promise<string>;
}

export const vaultDevice = requireNativeModule<VaultDeviceModule>('VaultDevice');
