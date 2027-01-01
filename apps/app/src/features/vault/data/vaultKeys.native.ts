// Android: SecureStore com biometria forte (setUserAuthenticationRequired; a chave morre com digital nova).
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

import { createDeviceKey } from './vaultKeysCore';

const OPTIONS: SecureStore.SecureStoreOptions = { requireAuthentication: true, authenticationPrompt: 'Abrir o cofre' };

export const vaultKeys = (prompt: <T>(fn: () => Promise<T>) => Promise<T>) =>
  createDeviceKey(
    {
      async hasStrongBiometrics() {
        return SecureStore.canUseBiometricAuthentication() && (await LocalAuthentication.getEnrolledLevelAsync()) >= LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG;
      },
      setSecret: (k, v) => SecureStore.setItemAsync(k, v, OPTIONS),
      getSecret: (k) => SecureStore.getItemAsync(k, OPTIONS),
      deleteSecret: (k) => SecureStore.deleteItemAsync(k, OPTIONS),
      setMark: (k, v) => SecureStore.setItemAsync(k, v),
      getMark: (k) => SecureStore.getItemAsync(k),
      deleteMark: (k) => SecureStore.deleteItemAsync(k),
    },
    prompt,
  );
