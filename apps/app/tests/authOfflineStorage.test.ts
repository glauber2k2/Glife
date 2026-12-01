import { afterEach, describe, expect, it, vi } from 'vitest';

import { createChunkedStorage } from '../src/shared/lib/chunkedStorage';

const fake = vi.hoisted(() => ({
  values: new Map<string, string>(),
  platform: { OS: 'android' },
  createClient: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: fake.createClient }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => fake.values.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => { fake.values.set(key, value); },
  deleteItemAsync: async (key: string) => { fake.values.delete(key); },
}));
vi.mock('react-native', () => ({ Platform: fake.platform, AppState: { addEventListener: vi.fn() } }));

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); fake.values.clear(); fake.createClient.mockClear(); });

async function reader(platform: string) {
  fake.platform.OS = platform;
  vi.stubEnv('EXPO_PUBLIC_SUPABASE_URL', 'https://fixture.example.test');
  vi.resetModules();
  return (await import('../src/shared/lib/supabase')).getCachedSupabaseSession;
}

describe('leitura da sessão que o SDK já persistiu', () => {
  it('no celular lê os pedaços do SecureStore, sem inicializar cliente ou renovar sessão', async () => {
    const read = await reader('android');
    const data = { token: 'fixture', metadata: 'x'.repeat(4500) };
    await createChunkedStorage({ getItem: async (k) => fake.values.get(k) ?? null, setItem: async (k, v) => { fake.values.set(k, v); }, removeItem: async (k) => { fake.values.delete(k); } }).setItem('sb-fixture-auth-token', JSON.stringify(data));
    expect(await read()).toEqual(data);
    expect(fake.createClient).not.toHaveBeenCalled();
  });

  it('no web usa a chave padrão do mesmo projeto e não acessa SecureStore', async () => {
    const read = await reader('web');
    const getItem = vi.fn(() => JSON.stringify({ fixture: true }));
    vi.stubGlobal('localStorage', { getItem });
    expect(await read()).toEqual({ fixture: true });
    expect(getItem).toHaveBeenCalledWith('sb-fixture-auth-token');
    expect(fake.values.size).toBe(0);
    expect(fake.createClient).not.toHaveBeenCalled();
  });

  it('cache ausente ou JSON inválido não fabrica uma sessão', async () => {
    const read = await reader('web');
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(await read()).toBeNull();
    vi.stubGlobal('localStorage', { getItem: () => '{ inválido' });
    expect(await read()).toBeNull();
  });
});
