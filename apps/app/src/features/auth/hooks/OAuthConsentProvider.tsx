import type { OAuthConsentService } from '@glife/domain/auth';
import { createContext, useContext, type ReactNode } from 'react';

import { createPendingConsent, type PendingConsent } from '../data/consentFlow';

interface OAuthConsentValue {
  service: OAuthConsentService;
  pending: PendingConsent;
}

const OAuthConsentContext = createContext<OAuthConsentValue | null>(null);

/** No web guarda o pedido em `sessionStorage`; no nativo não há o que guardar. */
const pendingConsent = createPendingConsent(typeof sessionStorage === 'undefined' ? null : sessionStorage);

/** O serviço concreto é injetado na raiz (src/app/_layout.tsx). */
export function OAuthConsentProvider({ service, children }: { service: OAuthConsentService; children: ReactNode }) {
  return <OAuthConsentContext.Provider value={{ service, pending: pendingConsent }}>{children}</OAuthConsentContext.Provider>;
}

export function useOAuthConsentContext(): OAuthConsentValue {
  const ctx = useContext(OAuthConsentContext);
  if (!ctx) throw new Error('useOAuthConsent precisa de <OAuthConsentProvider>.');
  return ctx;
}

export function useOAuthConsent(): OAuthConsentService {
  return useOAuthConsentContext().service;
}
