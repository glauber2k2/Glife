import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import worker from '../src/index.ts';
import { watch, type WatchEnv } from '../src/watch.ts';

const env: WatchEnv = {
  SUPABASE_URL: 'https://banco.test/',
  SUPABASE_KEY: 'chave-publica',
  POWERSYNC_URL: 'https://sync.test',
  ROBOT_EMAIL: 'robo@exemplo.test',
  ROBOT_PASSWORD: 'segredo-do-robo',
};
const TOKEN = 'token-da-sessao';
const LOGIN = 'https://banco.test/auth/v1/token?grant_type=password';
const SYNC = 'https://sync.test/sync/stream';
const SIGNAL = 'https://banco.test/rest/v1/rpc/keep_alive';
const LOGOUT = 'https://banco.test/auth/v1/logout?scope=local';

type Reply = (init: RequestInit) => Response | Promise<Response>;

function fakeNet(over: Record<string, Reply> = {}) {
  const calls: { url: string; init: RequestInit; body: unknown }[] = [];
  const closed = vi.fn();
  const replies: Record<string, Reply> = {
    [LOGIN]: () => Response.json({ access_token: TOKEN }),
    [SYNC]: () =>
      new Response(new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode('{"checkpoint":{}}\n')), cancel: closed })),
    [SIGNAL]: () => new Response(null, { status: 204 }),
    [LOGOUT]: () => new Response(null, { status: 204 }),
    ...over,
  };
  const fetch = (async (input: string, init: RequestInit) => {
    calls.push({ url: input, init, body: JSON.parse(String(init.body)) });
    return replies[input]!(init);
  }) as typeof globalThis.fetch;
  return { calls, closed, deps: { fetch, timeoutMs: 50, holdMs: 1 } };
}

const sent = (net: ReturnType<typeof fakeNet>, url: string) => net.calls.find((c) => c.url === url);

describe('watch', () => {
  it('entra, conecta no PowerSync, grava o sinal e sai, nessa ordem', async () => {
    const net = fakeNet();
    expect(await watch(env, net.deps)).toEqual({ supabase: true, powersync: true, problems: [] });
    expect(net.calls.map((c) => c.url)).toEqual([LOGIN, SYNC, SIGNAL, LOGOUT]);
    expect(sent(net, LOGIN)!.body).toEqual({ email: env.ROBOT_EMAIL, password: env.ROBOT_PASSWORD });
    expect(sent(net, LOGIN)!.init.headers).toMatchObject({ apikey: env.SUPABASE_KEY });
    expect(sent(net, SYNC)!.init.headers).toMatchObject({ Authorization: `Token ${TOKEN}` });
    expect(sent(net, SYNC)!.body).toMatchObject({ buckets: [], raw_data: true, include_checksum: true, streams: { include_defaults: true, subscriptions: [] } });
    expect(sent(net, SIGNAL)!.init.headers).toMatchObject({ Authorization: `Bearer ${TOKEN}` });
    expect(sent(net, SIGNAL)!.body).toEqual({ powersync_ok: true });
  });

  it('fecha a conexão do PowerSync', async () => {
    const net = fakeNet();
    await watch(env, net.deps);
    expect(net.closed).toHaveBeenCalledOnce();
  });

  it('PowerSync recusou: o sinal do Supabase vai assim mesmo, dizendo a verdade', async () => {
    const net = fakeNet({ [SYNC]: () => new Response('detalhe interno', { status: 401 }) });
    expect(await watch(env, net.deps)).toEqual({ supabase: true, powersync: false, problems: ['powersync: HTTP 401'] });
    expect(sent(net, SIGNAL)!.body).toEqual({ powersync_ok: false });
  });

  it.each([
    ['não responde', () => new Promise<Response>(() => {})],
    ['abre e fica muda', () => new Response(new ReadableStream({}))],
  ])('PowerSync que %s: desiste no prazo', async (_name, reply) => {
    const net = fakeNet({ [SYNC]: reply });
    expect(await watch(env, net.deps)).toEqual({ supabase: true, powersync: false, problems: ['powersync: sem resposta no prazo'] });
  });

  it('PowerSync que abre e fecha sem nada não conta', async () => {
    const net = fakeNet({ [SYNC]: () => new Response('') });
    expect(await watch(env, net.deps)).toMatchObject({ powersync: false, problems: ['powersync: conexão vazia'] });
  });

  it('login recusado: para aí', async () => {
    const net = fakeNet({ [LOGIN]: () => new Response('{}', { status: 400 }) });
    expect(await watch(env, net.deps)).toEqual({ supabase: false, powersync: false, problems: ['entrar: HTTP 400'] });
    expect(net.calls).toHaveLength(1);
  });

  it('login sem token na resposta: para aí', async () => {
    const net = fakeNet({ [LOGIN]: () => new Response('<html>') });
    expect((await watch(env, net.deps)).problems).toEqual(['entrar: resposta sem sessão']);
  });

  it('sinal recusado pelo banco é problema, e a sessão é encerrada', async () => {
    const net = fakeNet({ [SIGNAL]: () => new Response('{}', { status: 403 }) });
    expect(await watch(env, net.deps)).toEqual({ supabase: false, powersync: true, problems: ['keep_alive: HTTP 403'] });
    expect(sent(net, LOGOUT)).toBeDefined();
  });

  it('erro de rede não leva endereço, token nem senha para o registro', async () => {
    const boom = () => Promise.reject(new Error(`falhou ${env.SUPABASE_URL} ${TOKEN} ${env.ROBOT_PASSWORD}`));
    const net = fakeNet({ [SYNC]: boom, [SIGNAL]: boom, [LOGOUT]: boom });
    expect((await watch(env, net.deps)).problems).toEqual(['powersync: falha de rede', 'keep_alive: falha de rede', 'sair: falha de rede']);
  });

  it('segredo faltando: diz qual, sem chamar nada', async () => {
    const net = fakeNet();
    expect((await watch({ ...env, ROBOT_PASSWORD: '' }, net.deps)).problems).toEqual(['configuração: falta ROBOT_PASSWORD']);
    expect(net.calls).toHaveLength(0);
  });
});

describe('Worker', () => {
  const config = readFileSync(join(import.meta.dirname, '..', 'wrangler.jsonc'), 'utf8');

  it('só tem a agenda: nenhum endereço responde', () => {
    expect(Object.keys(worker)).toEqual(['scheduled']);
    expect(config).toContain('"workers_dev": false');
    expect(config).toContain('"preview_urls": false');
  });

  it('roda de 6 em 6 horas', () => {
    expect(config).toContain('"0 */6 * * *"');
  });

  it('rodada com problema aparece como falha no painel', async () => {
    await expect(worker.scheduled({}, { ...env, ROBOT_EMAIL: '' })).rejects.toThrow('configuração: falta ROBOT_EMAIL');
  });
});
