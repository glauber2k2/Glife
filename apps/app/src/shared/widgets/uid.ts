import * as Crypto from 'expo-crypto';

/** Id das ações e segredo do "Falar": gerador nativo, disponível também com o app fechado. */
export const newWidgetUid = (): string => Crypto.randomUUID();
