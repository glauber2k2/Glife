import {
  AuthError,
  normalizeEmail,
  normalizeTotpCode,
  type AuthService,
  type AuthState,
} from '@glife/domain/auth';
import type { Session, SupabaseClient } from '@supabase/supabase-js';

import { toAuthError } from './errors';
import { svgFromDataUrl } from './qr';
import { isConnectionFailure, storedAuthState } from './sessionState';

/** Fatores TOTP verificados, lidos da própria sessão (sem rede). */
function verifiedTotp(session: Session | null) {
  return (session?.user.factors ?? []).filter((f) => f.factor_type === 'totp' && f.status === 'verified');
}

/** Implementação do AuthService sobre o Supabase Auth. */
export function createSupabaseAuthService(supabase: SupabaseClient, readCachedSession: () => Promise<unknown> = async () => null): AuthService {
  const auth = supabase.auth;
  let operation = 0;
  let signedOut = false;
  let observedUser: string | null = null;
  const absent = (): AuthState => ({ stage: 'signed_out', email: null, userId: null });
  const unavailable = (): AuthState => ({ stage: 'unavailable', email: null, userId: null });

  function stateOf(session: Session | null): AuthState {
    // O SDK pode tentar renovar outra vez ao consultar AAL. A sessão recebida já contém esse nível.
    return storedAuthState(session) ?? absent();
  }

  async function offlineState(): Promise<AuthState> {
    if (signedOut) return absent();
    let cached: AuthState | null;
    try { cached = storedAuthState(await readCachedSession()); } catch { return unavailable(); }
    if (signedOut) return absent();
    if (cached && observedUser && cached.userId !== observedUser) return unavailable();
    // O SecureStore pode estar entre dois pedaços de uma gravação do SDK. Isso não prova uma saída.
    return cached ?? unavailable();
  }

  async function resolveCurrent(): Promise<AuthState> {
    if (signedOut) return absent();
    try {
      const { data, error } = await auth.getSession();
      if (error) return isConnectionFailure(error) ? offlineState() : absent();
      return stateOf(data.session);
    } catch (error) {
      if (isConnectionFailure(error)) return offlineState();
      throw toAuthError(error);
    }
  }

  /** Executa uma chamada do Supabase e converte qualquer falha em AuthError. */
  async function run<R extends { error: unknown }>(op: () => Promise<R>): Promise<R> {
    let result: R;
    try {
      result = await op();
    } catch (e) {
      throw toAuthError(e);
    }
    if (result.error) throw toAuthError(result.error);
    return result;
  }

  function required<T>(data: T | null | undefined): T {
    if (data == null) throw new AuthError('unknown');
    return data;
  }

  async function currentSession() {
    const { data } = await auth.getSession();
    return data.session;
  }

  return {
    async getState() {
      const started = operation;
      const state = await resolveCurrent();
      return signedOut || started !== operation ? absent() : state;
    },

    watch(listener) {
      let active = true;
      let sequence = 0;
      // O Supabase já emite INITIAL_SESSION ao se inscrever.
      const { data } = auth.onAuthStateChange((event, session) => {
        if (!active) return;
        if (event === 'SIGNED_OUT') { signedOut = true; observedUser = null; }
        else if (session && event === 'SIGNED_IN') signedOut = false;
        else if (signedOut) return;
        if (session) observedUser = session.user.id;
        const turn = ++sequence;
        const started = operation;
        // Não chamar o Supabase de dentro do callback (trava o lock interno): adia.
        setTimeout(() => {
          // Saída é uma barreira: não pode ser descartada por uma entrada ou operação mais recente.
          if (active && event === 'SIGNED_OUT') { listener(absent()); return; }
          if (!active || turn !== sequence || started !== operation) return;
          const result = session ? Promise.resolve(stateOf(session)) : resolveCurrent();
          void result.then((s) => {
            if (active && turn === sequence && started === operation) listener(s);
          }).catch(() => {
            if (active && turn === sequence && started === operation) listener(unavailable());
          });
        }, 0);
      });
      return () => {
        active = false;
        data.subscription.unsubscribe();
      };
    },

    async signIn(email, password) {
      const normalized = normalizeEmail(email);
      if (!normalized || !password) throw new AuthError('invalid_credentials');
      const started = ++operation;
      await run(() => auth.signInWithPassword({ email: normalized, password }));
      if (started === operation) signedOut = false;
    },

    async signOut() {
      operation++;
      signedOut = true;
      observedUser = null;
      // 'local': encerra só este aparelho, também sem rede.
      await run(() => auth.signOut({ scope: 'local' }));
    },

    async startTotpEnrollment() {
      const factors = required((await run(() => auth.mfa.listFactors())).data);
      for (const f of factors.all) {
        if (f.factor_type === 'totp' && f.status !== 'verified') {
          await run(() => auth.mfa.unenroll({ factorId: f.id }));
        }
      }
      const enrolled = required(
        (await run(() => auth.mfa.enroll({ factorType: 'totp', friendlyName: `Glife ${Date.now()}` }))).data,
      );
      const qrSvg = svgFromDataUrl(enrolled.totp.qr_code);
      if (!qrSvg) throw new AuthError('unknown');
      return { factorId: enrolled.id, qrSvg, secret: enrolled.totp.secret };
    },

    async confirmTotpEnrollment(factorId, code) {
      const normalized = normalizeTotpCode(code);
      if (!normalized) throw new AuthError('invalid_code');
      await run(() => auth.mfa.challengeAndVerify({ factorId, code: normalized }));
    },

    async verifyTotp(code) {
      const normalized = normalizeTotpCode(code);
      if (!normalized) throw new AuthError('invalid_code');
      const factor = verifiedTotp(await currentSession())[0];
      if (!factor) throw new AuthError('unknown');
      await run(() => auth.mfa.challengeAndVerify({ factorId: factor.id, code: normalized }));
    },
  };
}
