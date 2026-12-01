// Apenas estado de acesso LOCAL a partir da sessão que o SDK já persistiu no aparelho.
// Não valida tokens para o servidor e nunca entrega credenciais à sincronização.
import { resolveAuthStage, type AuthState } from '@glife/domain/auth';

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const object = (v: unknown): Record<string, unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
function decode(part: string): Record<string, unknown> | null {
  const raw = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
  return object(JSON.parse(raw));
}

export function storedAuthState(value: unknown): AuthState | null {
  try {
    const session = object(value);
    const user = object(session?.user);
    if (!session || !user || typeof user.id !== 'string' || !UUID.test(user.id)) return null;
    if (typeof session.refresh_token !== 'string' || !session.refresh_token || typeof session.access_token !== 'string') return null;
    const parts = session.access_token.split('.');
    if (parts.length !== 3 || parts.some((p) => !/^[\w-]+$/.test(p))) return null;
    const header = decode(parts[0]!);
    const payload = decode(parts[1]!);
    if (!header || typeof header.alg !== 'string' || header.alg.toLowerCase() === 'none' || !payload) return null;
    if (payload.sub !== user.id || (payload.aal !== 'aal1' && payload.aal !== 'aal2')) return null;
    if (payload.aud !== 'authenticated' && !(Array.isArray(payload.aud) && payload.aud.includes('authenticated'))) return null;
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= 0) return null;
    const factors = Array.isArray(user.factors) ? user.factors : [];
    const verified = factors.filter((f) => object(f)?.factor_type === 'totp' && object(f)?.status === 'verified').length;
    return {
      stage: resolveAuthStage({ signedIn: true, currentLevel: payload.aal, verifiedTotpFactors: verified }),
      userId: user.id,
      email: typeof user.email === 'string' ? user.email : null,
    };
  } catch {
    return null;
  }
}

/** Só indisponibilidade de conexão/renovação temporária autoriza usar a sessão guardada. */
export function isConnectionFailure(value: unknown): boolean {
  const e = object(value);
  if (typeof e?.status === 'number' && e.status >= 400 && e.status < 500) return false;
  return e?.name === 'AuthRetryableFetchError' || (value instanceof TypeError && /fetch|network|request failed/i.test(value.message));
}
