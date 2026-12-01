import type { AuthState } from '@glife/domain/auth';

export interface AuthSnapshot {
  state: AuthState | null;
  /** Troca a instância do portão local mesmo se o React agrupar saída e entrada. */
  sessionKey: number;
}

/** Limpeza confirmada antes de liberar outra sessão; independente do agrupamento de renders. */
export function createAuthStateBridge(emit: (snapshot: AuthSnapshot) => void, cleanup: () => Promise<void>) {
  let active = true;
  let version = 0;
  let generation = 0;
  let cleared = 0;
  let owner: string | null = null;
  let queue = Promise.resolve();
  const ensureCleared = async () => {
    const target = generation;
    if (cleared < target) { await cleanup(); cleared = target; }
  };
  const push = (state: AuthState) => {
    if (!active) return;
    const turn = ++version;
    const changedOwner = !!(owner && state.userId && owner !== state.userId);
    if (state.stage === 'signed_out' || changedOwner) {
      generation++;
      owner = null;
      emit({ state: { stage: 'signed_out', userId: null, email: null }, sessionKey: generation });
    }
    if (state.userId) owner = state.userId;
    if (state.stage === 'unavailable') {
      emit({ state, sessionKey: generation });
      return;
    }
    queue = queue.then(async () => {
      await ensureCleared();
      if (active && turn === version && state.stage !== 'signed_out') emit({ state, sessionKey: generation });
    }).catch(() => {
      // Continua fechado. Uma tentativa posterior repete a limpeza que ainda falta.
      if (active && turn === version) emit({ state: { stage: 'unavailable', userId: null, email: null }, sessionKey: generation });
    });
  };
  return {
    push,
    async refresh(load: () => Promise<AuthState>) {
      const turn = version;
      const state = await load();
      if (active && turn === version) push(state);
      await queue;
    },
    drain: () => queue,
    stop: () => { active = false; },
  };
}
