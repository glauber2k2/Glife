import { describe, expect, it, vi } from 'vitest';

import { ROBOT_EMAIL, setup, type SetupInput } from '../src/setup.ts';
import type { WatchEnv } from '../src/watch.ts';

const REF = 'abcdefghijklmnopqrst';
const ID = '00000000-0000-4000-8000-00000000000b';
const input: SetupInput = { supabaseUrl: `https://${REF}.supabase.co`, supabaseKey: 'publica', powersyncUrl: 'https://sync.test', accessToken: 'token-da-cli' };
const API = `https://api.supabase.com/v1/projects/${REF}`;
const USERS = `https://${REF}.supabase.co/auth/v1/admin/users`;
const SENHA = 'senha-sorteada';

function fake(over: Record<string, () => Response> = {}) {
  const calls: { key: string; init: RequestInit }[] = [];
  const log: string[] = [];
  const replies: Record<string, () => Response> = {
    [`GET ${API}/api-keys?reveal=true`]: () => Response.json([{ name: 'anon', api_key: 'publica' }, { name: 'service_role', api_key: 'chave-admin' }]),
    [`GET ${USERS}?per_page=1000`]: () => Response.json({ users: [{ id: 'x', email: 'dono@exemplo.test' }] }),
    [`POST ${USERS}`]: () => Response.json({ id: ID }),
    [`PUT ${USERS}/${ID}`]: () => Response.json({ id: ID }),
    [`POST ${API}/database/query`]: () => Response.json([]),
    ...over,
  };
  const putSecrets = vi.fn(async (_: WatchEnv) => {});
  const watch = vi.fn(async (_: WatchEnv) => ({ supabase: true, powersync: true, problems: [] }));
  const fetch = (async (url: string, init: RequestInit) => {
    const key = `${init.method} ${url}`;
    calls.push({ key, init });
    return replies[key]!();
  }) as typeof globalThis.fetch;
  return { calls, log, putSecrets, watch, deps: { fetch, putSecrets, watch, password: () => SENHA, log: (l: string) => void log.push(l) } };
}
const bodyOf = (f: ReturnType<typeof fake>, key: string) => JSON.parse(String(f.calls.find((c) => c.key === key)!.init.body));

describe('setup', () => {
  it('cria a conta, cadastra, guarda os segredos e testa', async () => {
    const f = fake();
    expect(await setup(input, f.deps)).toEqual({ supabase: true, powersync: true, problems: [] });
    expect(bodyOf(f, `POST ${USERS}`)).toEqual({ email: ROBOT_EMAIL, password: SENHA, email_confirm: true });
    expect(bodyOf(f, `POST ${API}/database/query`).query).toContain(`values ('${ID}') on conflict do nothing`);
    const env = { SUPABASE_URL: input.supabaseUrl, SUPABASE_KEY: 'publica', POWERSYNC_URL: 'https://sync.test', ROBOT_EMAIL, ROBOT_PASSWORD: SENHA };
    expect(f.putSecrets).toHaveBeenCalledWith(env);
    expect(f.watch).toHaveBeenCalledWith(env);
  });

  it('rodar de novo troca a senha da conta-robô, sem criar outra nem tocar na do dono', async () => {
    const f = fake({ [`GET ${USERS}?per_page=1000`]: () => Response.json({ users: [{ id: 'x', email: 'dono@exemplo.test' }, { id: ID, email: ROBOT_EMAIL }] }) });
    await setup(input, f.deps);
    expect(f.calls.map((c) => c.key)).not.toContain(`POST ${USERS}`);
    expect(bodyOf(f, `PUT ${USERS}/${ID}`)).toEqual({ password: SENHA });
  });

  it('nunca mostra senha nem chave', async () => {
    const f = fake();
    await setup(input, f.deps);
    expect(f.log.join('\n')).not.toMatch(/senha-sorteada|chave-admin|token-da-cli/);
  });

  it('para na etapa que falhou e não guarda segredos', async () => {
    const f = fake({ [`POST ${USERS}`]: () => new Response('detalhe interno', { status: 422 }) });
    await expect(setup(input, f.deps)).rejects.toThrow('criar a conta: HTTP 422');
    expect(f.putSecrets).not.toHaveBeenCalled();
  });

  it('id que não é UUID não chega ao SQL', async () => {
    const f = fake({ [`POST ${USERS}`]: () => Response.json({ id: `x'); drop table a; --` }) });
    await expect(setup(input, f.deps)).rejects.toThrow('resposta inesperada');
    expect(f.calls.map((c) => c.key)).not.toContain(`POST ${API}/database/query`);
  });

  it.each([
    [{ accessToken: '' }, 'accessToken'],
    [{ supabaseUrl: 'http://127.0.0.1:54321' }, 'projeto hospedado'],
  ])('configuração errada: nem começa', async (over, message) => {
    const f = fake();
    await expect(setup({ ...input, ...over }, f.deps)).rejects.toThrow(message);
    expect(f.calls).toEqual([]);
  });
});
