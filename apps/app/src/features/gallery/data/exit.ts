import { Platform } from 'react-native';

import { clearAllOwners } from './mediaFiles';
import { createGalleryExit } from './signOut';

/** No navegador (que pode ser compartilhado) sair apaga tudo; no Android as pendentes ficam na pasta privada do app. */
export const galleryExit = createGalleryExit({ clear: clearAllOwners, keepPending: Platform.OS !== 'web' });

/** Parte da limpeza de saída, antes de apagar o banco local. */
export const clearGalleryOnSignOut = (): Promise<void> => galleryExit.clear();
