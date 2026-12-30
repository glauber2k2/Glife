// O que acontece com as fotos ao sair da conta. Só a escolha explícita do dono apaga, no Android, as que não subiram; uma
// sessão encerrada pelo servidor as mantém na pasta privada do app até ele entrar de novo.
import type { GallerySession } from './session';

export interface GalleryExit {
  opened(session: GallerySession): void;
  /** "Sair e perder as fotos" */
  discardPending(value: boolean): void;
  clear(): Promise<void>;
}

export function createGalleryExit(deps: { clear: (what: 'cache' | 'all') => Promise<void>; keepPending: boolean }): GalleryExit {
  const sessions = new Set<GallerySession>();
  let discard = false;
  return {
    opened: (session) => void sessions.add(session),
    discardPending: (value) => void (discard = value),
    async clear() {
      await Promise.all([...sessions].map((s) => s.close()));
      sessions.clear();
      await deps.clear(deps.keepPending && !discard ? 'cache' : 'all');
      discard = false;
    },
  };
}
