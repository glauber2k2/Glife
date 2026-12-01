import type { AuthState } from '@glife/domain/auth';
import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createSupabaseAuthService } from '../src/features/auth/data/supabaseAuthService';
import { storedAuthState } from '../src/features/auth/data/sessionState';
import { createSyncController } from '../src/shared/lib/powersync/lifecycle';
import { createSupabaseConnector, type UploadClient } from '../src/shared/lib/powersync/connector';

// Sessões e tokens artificiais: nenhum identificador ou segredo real.
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const network = { name: 'AuthRetryableFetchError', status: 0 };
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
function session(aal = 'aal2', id = A, verified = true): Session {
  const exp = Math.floor(Date.now() / 1000) - 3600;
  return {
    access_token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, aal, exp, aud: 'authenticated' })}.fixture-signature`,
    refresh_token: 'fixture-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: exp,
    user: { id, email: 'pessoa@example.test', factors: verified ? [{ id: 'fixture-factor', factor_type: 'totp', status: 'verified' }] : [] },
  } as unknown as Session;
}

function fakeClient(result = { data: { session: null as Session | null }, error: null as unknown }) {
  let callback: (event: AuthChangeEvent, s: Session | null) => void = () => {};
  const auth = {
    getSession: vi.fn(async () => result),
    onAuthStateChange: vi.fn((fn: typeof callback) => { callback = fn; return { data: { subscription: { unsubscribe: vi.fn() } } }; }),
    mfa: { getAuthenticatorAssuranceLevel: vi.fn(async () => { throw new Error('A leitura de AAL não deve fazer outra chamada ao SDK.'); }) },
    signOut: vi.fn(async () => { callback('SIGNED_OUT', null); return { error: null }; }),
    signInWithPassword: vi.fn(async () => ({ error: null })),
  };
  return { auth, client: { auth } as unknown as SupabaseClient, emit: (event: AuthChangeEvent, s: Session | null) => callback(event, s) };
}

afterEach(() => vi.useRealTimers());

describe('estado da sessão persistida', () => {
  it('lê MFA já validado de uma sessão expirada sem depender de rede', () => {
    expect(storedAuthState(session())).toEqual({ stage: 'ready', userId: A, email: 'pessoa@example.test' });
    expect(storedAuthState(session('aal1'))?.stage).toBe('verify_mfa');
    expect(storedAuthState(session('aal1', A, false))?.stage).toBe('enroll_mfa');
  });

  it('recusa cache inválido, identidade divergente e token sem nível de autenticação', () => {
    const mismatched = session(); mismatched.user.id = B;
    for (const value of [null, {}, { ...session(), access_token: 'inválido' }, mismatched, session('desconhecido'), { ...session(), refresh_token: '' }]) {
      expect(storedAuthState(value)).toBeNull();
    }
  });
});

describe('autenticação offline', () => {
  it('preserva a sessão MFA salva se a renovação falhar por conexão e não pede AAL novamente ao servidor', async () => {
    const mock = fakeClient({ data: { session: null }, error: network });
    const read = vi.fn(async () => session());
    const service = createSupabaseAuthService(mock.client, read);
    expect(await service.getState()).toMatchObject({ stage: 'ready', userId: A });
    expect(read).toHaveBeenCalledTimes(1);
    expect(mock.auth.mfa.getAuthenticatorAssuranceLevel).not.toHaveBeenCalled();
  });

  it.each([null, { name: 'AuthApiError', status: 401 }, { name: 'AuthApiError', status: 403 }])('ausência de sessão ou rejeição definitiva não usa o cache: %o', async (error) => {
    const mock = fakeClient({ data: { session: null }, error });
    const read = vi.fn(async () => session());
    expect(await createSupabaseAuthService(mock.client, read).getState()).toMatchObject({ stage: 'signed_out', userId: null });
    expect(read).not.toHaveBeenCalled();
  });

  it('não libera dados com MFA incompleto, cache ausente ou cache corrompido', async () => {
    for (const cached of [session('aal1'), session('aal1', A, false), null, {}]) {
      const mock = fakeClient({ data: { session: null }, error: network });
      expect((await createSupabaseAuthService(mock.client, async () => cached).getState()).stage).not.toBe('ready');
    }
  });

  it('uma sessão atual de outro usuário prevalece sobre o cache anterior', async () => {
    const mock = fakeClient({ data: { session: session('aal1', B) }, error: null });
    const read = vi.fn(async () => session('aal2', A));
    expect(await createSupabaseAuthService(mock.client, read).getState()).toMatchObject({ stage: 'verify_mfa', userId: B });
    expect(read).not.toHaveBeenCalled();
  });

  it('acesso local restaurado não entrega o token expirado do cache à sincronização', async () => {
    const mock = fakeClient({ data: { session: null }, error: network });
    const service = createSupabaseAuthService(mock.client, async () => session());
    const connector = createSupabaseConnector({ supabase: mock.client, endpoint: 'https://sync.example.test', client: {} as UploadClient });
    expect((await service.getState()).stage).toBe('ready');
    expect(await connector.fetchCredentials()).toBeNull();
  });

  it('um novo login concluído permite ler a nova sessão mesmo sem observador ativo', async () => {
    const mock = fakeClient({ data: { session: session('aal2', B) }, error: null });
    const service = createSupabaseAuthService(mock.client, async () => session('aal2', A));
    await service.signOut();
    await service.signIn('pessoa@example.test', 'fixture-password');
    expect(await service.getState()).toMatchObject({ stage: 'ready', userId: B });
  });

  it('INITIAL_SESSION sem rede preserva dados; SIGNED_OUT explícito continua limpando', async () => {
    vi.useFakeTimers();
    const mock = fakeClient({ data: { session: null }, error: network });
    const read = vi.fn(async () => session());
    const syncDb = { connect: vi.fn(async () => {}), disconnect: vi.fn(async () => {}), disconnectAndClear: vi.fn(async () => {}) };
    const sync = createSyncController(syncDb, {});
    const states: AuthState[] = [];
    const stop = createSupabaseAuthService(mock.client, read).watch((s) => { states.push(s); void sync.apply(s.stage); });
    mock.emit('INITIAL_SESSION', null);
    await vi.runAllTimersAsync();
    expect(states.at(-1)?.stage).toBe('ready');
    expect(syncDb.disconnectAndClear).not.toHaveBeenCalled();
    mock.emit('SIGNED_OUT', null);
    await vi.runAllTimersAsync();
    expect(states.at(-1)?.stage).toBe('signed_out');
    expect(syncDb.disconnectAndClear).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    stop();
  });

  it('cache temporariamente incompleto depois de falha de rede bloqueia sem limpar os dados', async () => {
    vi.useFakeTimers();
    const mock = fakeClient({ data: { session: null }, error: network });
    const states: AuthState[] = [];
    const syncDb = { connect: vi.fn(async () => {}), disconnect: vi.fn(async () => {}), disconnectAndClear: vi.fn(async () => {}) };
    const sync = createSyncController(syncDb, {});
    createSupabaseAuthService(mock.client, async () => null).watch((s) => { states.push(s); void sync.apply(s.stage); });
    mock.emit('INITIAL_SESSION', null);
    await vi.runAllTimersAsync();
    expect(states.at(-1)?.stage).toBe('unavailable');
    expect(syncDb.disconnectAndClear).not.toHaveBeenCalled();
  });

  it('uma entrada rápida não descarta o evento de saída anterior', async () => {
    vi.useFakeTimers();
    const mock = fakeClient();
    const states: AuthState[] = [];
    createSupabaseAuthService(mock.client).watch((s) => states.push(s));
    mock.emit('SIGNED_OUT', null);
    mock.emit('SIGNED_IN', session('aal2', B));
    await vi.runAllTimersAsync();
    expect(states.map((s) => s.stage)).toEqual(['signed_out', 'ready']);
  });

  it('resultado atrasado de restauração não reabre a conta depois de sair', async () => {
    vi.useFakeTimers();
    const mock = fakeClient();
    let release!: (r: { data: { session: Session | null }; error: unknown }) => void;
    mock.auth.getSession.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    const states: AuthState[] = [];
    const service = createSupabaseAuthService(mock.client, async () => session());
    service.watch((s) => states.push(s));
    mock.emit('INITIAL_SESSION', null);
    await vi.runAllTimersAsync();
    await service.signOut();
    await vi.runAllTimersAsync();
    release({ data: { session: null }, error: network });
    await vi.runAllTimersAsync();
    expect(states.map((s) => s.stage)).toEqual(['signed_out']);
  });

  it('troca de usuário invalida uma restauração offline anterior ainda em andamento', async () => {
    vi.useFakeTimers();
    const mock = fakeClient();
    let release!: (r: { data: { session: Session | null }; error: unknown }) => void;
    mock.auth.getSession.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    const states: AuthState[] = [];
    createSupabaseAuthService(mock.client, async () => session('aal2', A)).watch((s) => states.push(s));
    mock.emit('INITIAL_SESSION', null);
    await vi.runAllTimersAsync();
    mock.emit('SIGNED_IN', session('aal1', B));
    await vi.runAllTimersAsync();
    release({ data: { session: null }, error: network });
    await vi.runAllTimersAsync();
    expect(states).toHaveLength(1);
    expect(states[0]).toMatchObject({ stage: 'verify_mfa', userId: B });
  });

  it('sessão renovada volta ao estado normal e uma revogação não restaura o cache', async () => {
    vi.useFakeTimers();
    const mock = fakeClient({ data: { session: null }, error: network });
    const states: AuthState[] = [];
    createSupabaseAuthService(mock.client, async () => session()).watch((s) => states.push(s));
    mock.emit('INITIAL_SESSION', null);
    await vi.runAllTimersAsync();
    mock.emit('TOKEN_REFRESHED', session());
    await vi.runAllTimersAsync();
    mock.emit('SIGNED_OUT', null);
    await vi.runAllTimersAsync();
    expect(states.map((s) => s.stage)).toEqual(['ready', 'ready', 'signed_out']);
  });
});
