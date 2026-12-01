import type { AuthService, AuthState } from '@glife/domain/auth';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { createAuthStateBridge, type AuthSnapshot } from '../data/authTransitions';

interface AuthContextValue {
  /** null enquanto a sessão guardada ainda está sendo lida. */
  state: AuthState | null;
  service: AuthService;
  sessionKey: number;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** O serviço concreto é injetado na raiz (src/app/_layout.tsx). */
const noCleanup = async () => {};

export function AuthProvider({ service, children, onSignedOut = noCleanup }: { service: AuthService; children: ReactNode; onSignedOut?: () => Promise<void> }) {
  const [snapshot, setSnapshot] = useState<AuthSnapshot>({ state: null, sessionKey: 0 });
  const bridge = useRef<ReturnType<typeof createAuthStateBridge> | null>(null);

  useEffect(() => {
    const current = createAuthStateBridge(setSnapshot, onSignedOut);
    bridge.current = current;
    const stop = service.watch(current.push);
    return () => { stop(); current.stop(); if (bridge.current === current) bridge.current = null; };
  }, [service, onSignedOut]);
  const refresh = useCallback(async () => { await bridge.current?.refresh(() => service.getState()); }, [service]);

  const value = useMemo(() => ({ ...snapshot, service, refresh }), [snapshot, service, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa de <AuthProvider>.');
  return ctx;
}
