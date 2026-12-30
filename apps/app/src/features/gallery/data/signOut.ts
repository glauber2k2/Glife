// O que acontece com as fotos ao sair da conta. Só a escolha explícita do dono apaga, no Android, as que não subiram; uma
// sessão encerrada pelo servidor as mantém na pasta privada do app até ele entrar de novo.
import type { GallerySession } from './session';

export interface GalleryExit {
  opened(session: GallerySession): void;
  /** "Sair e perder as fotos" */
  discardPending(value: boolean): void;
  clear(): Promise<void>;
}

const CHOICE_MS = 120_000;

export function createGalleryExit(deps: { clear: (what: 'cache' | 'all') => Promise<void>; keepPending: boolean; now?: () => number }): GalleryExit {
  const now = deps.now ?? Date.now;
  const sessions = new Set<GallerySession>();
  /** até quando vale a escolha de perder; se a saída falhar, uma sessão encerrada depois não pode apagar as fotos */
  let discardUntil = 0;
  return {
    opened: (session) => void sessions.add(session),
    discardPending: (value) => void (discardUntil = value ? now() + CHOICE_MS : 0),
    async clear() {
      await Promise.all([...sessions].map((s) => s.close()));
      sessions.clear();
      await deps.clear(deps.keepPending && now() >= discardUntil ? 'cache' : 'all');
      discardUntil = 0;
    },
  };
}
