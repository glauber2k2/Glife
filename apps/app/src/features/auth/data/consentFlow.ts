// Regras da página de autorização OAuth (`/oauth/consent`), sem React: para onde ir conforme a sessão, o que mostrar
// e como voltar à mesma autorização depois do login e do MFA.
import { parseAuthorizationId, type AuthStage, type OAuthConsentService } from '@glife/domain/auth';

export const CONSENT_ACCESS_TEXT = 'Ver, criar, editar e excluir seus eventos e lembretes';
export const CONSENT_EXPIRED_TEXT = 'Este pedido de acesso expirou ou já foi usado. Volte ao Claude e conecte de novo.';

export type ConsentEntry = { kind: 'invalid' } | { kind: 'login'; to: '/entrar' | '/verificacao'; id: string } | { kind: 'load'; id: string };
export type ConsentView = { kind: 'redirect'; url: string } | { kind: 'ask'; clientName: string } | { kind: 'error'; message: string };
export type ConsentDecision = { kind: 'redirect'; url: string } | { kind: 'error'; message: string };

export function consentEntry(stage: AuthStage, rawId: unknown): ConsentEntry {
  const id = parseAuthorizationId(rawId);
  if (!id) return { kind: 'invalid' };
  if (stage === 'signed_out' || stage === 'unavailable') return { kind: 'login', to: '/entrar', id };
  if (stage !== 'ready') return { kind: 'login', to: '/verificacao', id };
  return { kind: 'load', id };
}

export async function loadConsent(service: OAuthConsentService, id: string): Promise<ConsentView> {
  try {
    const d = await service.details(id);
    return d.kind === 'done' ? { kind: 'redirect', url: d.redirectUrl } : { kind: 'ask', clientName: d.request.clientName };
  } catch {
    return { kind: 'error', message: CONSENT_EXPIRED_TEXT };
  }
}

export async function decideConsent(service: OAuthConsentService, id: string, allow: boolean): Promise<ConsentDecision> {
  try {
    return { kind: 'redirect', url: allow ? await service.approve(id) : await service.deny(id) };
  } catch {
    return { kind: 'error', message: CONSENT_EXPIRED_TEXT };
  }
}

type SmallStorage = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

export interface PendingConsent {
  save(id: string): void;
  /** Há autorização esperando o login (sem consumir). */
  has(): boolean;
  /** Devolve e apaga (uma vez só). */
  take(): string | null;
}

const KEY = 'glife.oauth.pending';

/** No web, `sessionStorage` (some ao fechar a aba); no nativo, `null` (nada a guardar). */
export function createPendingConsent(storage: SmallStorage | null): PendingConsent {
  return {
    save(id) {
      storage?.setItem(KEY, id);
    },
    has() {
      return !!storage && parseAuthorizationId(storage.getItem(KEY)) !== null;
    },
    take() {
      if (!storage) return null;
      const id = parseAuthorizationId(storage.getItem(KEY));
      storage.removeItem(KEY);
      return id;
    },
  };
}

/** Com a sessão pronta e um pedido pendente, a rota da mesma autorização; senão nada. */
export function resumeTarget(stage: AuthStage, pending: PendingConsent): string | null {
  if (stage !== 'ready') return null;
  const id = pending.take();
  return id ? `/oauth/consent?authorization_id=${id}` : null;
}

/** Rota da autorização: nela o app não liga o sync nem mostra o primeiro sync (só aprova o acesso). */
export function isConsentPath(pathname: string | null | undefined): boolean {
  return !!pathname && pathname.replace(/\/+$/, '') === '/oauth/consent';
}
