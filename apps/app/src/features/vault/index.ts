// Cofre de senhas. Só o que a raiz e as rotas usam: nenhum outro módulo lê itens daqui (tests/vaultBoundary.test.ts).
export { VaultProvider, useVaultMaybe } from './hooks/VaultProvider';
export { useVaultExit } from './hooks/useVaultExit';
export { forgetVaultKey } from './data/services';
export { leaveVaultFill } from './data/services';
export { stashUnsent, createUploadOutcome } from './data/unsent';
export { vaultLocalTables, vaultTableLabels, vaultTables } from './data/schema';
export { CreateVaultScreen } from './screens/CreateVaultScreen';
export { NewKitScreen } from './screens/NewKitScreen';
export { RecoverScreen } from './screens/RecoverScreen';
export { VaultFillRoute, VaultFormRoute, VaultImportRoute, VaultItemRoute, VaultListRoute, VaultSecurityRoute, VaultTrashRoute } from './screens/routes';
