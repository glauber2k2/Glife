// Uma rodada do vigia: entra com a conta-robô, abre uma conexão curta no PowerSync, grava o sinal no Supabase e sai.
// Nunca registra respostas, tokens ou e-mail: cada problema é só a etapa e o código HTTP.

export interface WatchEnv {
  SUPABASE_URL: string;
  /** chave pública (publishable/anon) */
  SUPABASE_KEY: string;
  POWERSYNC_URL: string;
  ROBOT_EMAIL: string;
  ROBOT_PASSWORD: string;
}

export interface WatchDeps {
  fetch: typeof fetch;
  /** prazo de cada chamada */
  timeoutMs: number;
  /** tempo com a conexão do PowerSync aberta depois da primeira resposta */
  holdMs: number;
}

export interface WatchResult {
  supabase: boolean;
  powersync: boolean;
  problems: string[];
}

const DEFAULTS: WatchDeps = { fetch: (input, init) => fetch(input, init), timeoutMs: 20_000, holdMs: 5_000 };
const REQUIRED = ['SUPABASE_URL', 'SUPABASE_KEY', 'POWERSYNC_URL', 'ROBOT_EMAIL', 'ROBOT_PASSWORD'] as const;

/** Falha conhecida, com texto que pode ir para o registro. */
class StepError extends Error {}

const base = (url: string) => url.replace(/\/+$/, '');

/** Roda uma etapa com prazo; qualquer erro vira "etapa: motivo", sem o texto original (pode trazer endereço). */
async function step<T>(name: string, ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new StepError(`${name}: sem resposta no prazo`));
      abort.abort();
    }, ms);
  });
  try {
    return await Promise.race([run(abort.signal), late]);
  } catch (e) {
    throw e instanceof StepError ? e : new StepError(`${name}: falha de rede`);
  } finally {
    clearTimeout(timer);
  }
}

function ensureOk(name: string, res: Response) {
  if (!res.ok) throw new StepError(`${name}: HTTP ${res.status}`);
}

export async function watch(env: WatchEnv, overrides: Partial<WatchDeps> = {}): Promise<WatchResult> {
  const deps = { ...DEFAULTS, ...overrides };
  const result: WatchResult = { supabase: false, powersync: false, problems: [] };
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) return { ...result, problems: [`configuração: falta ${missing.join(', ')}`] };

  const supabase = base(env.SUPABASE_URL);
  const post = (name: string, path: string, body: unknown, token?: string) =>
    step(name, deps.timeoutMs, async (signal) => {
      const res = await deps.fetch(`${supabase}${path}`, {
        method: 'POST',
        headers: { apikey: env.SUPABASE_KEY, 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
        signal,
      });
      ensureOk(name, res);
      return res;
    });
  /** Anota o problema e deixa a rodada seguir. */
  const attempt = async (run: () => Promise<unknown>): Promise<boolean> => {
    try {
      await run();
      return true;
    } catch (e) {
      result.problems.push(e instanceof StepError ? e.message : 'erro inesperado');
      return false;
    }
  };

  let token = '';
  await attempt(async () => {
    const res = await post('entrar', '/auth/v1/token?grant_type=password', { email: env.ROBOT_EMAIL, password: env.ROBOT_PASSWORD });
    const body: unknown = await res.json().catch(() => null);
    const value = (body as { access_token?: unknown } | null)?.access_token;
    if (typeof value !== 'string' || !value) throw new StepError('entrar: resposta sem sessão');
    token = value;
  });
  if (!token) return result;

  result.powersync = await attempt(() => connectPowerSync(env, token, deps));
  result.supabase = await attempt(() => post('keep_alive', '/rest/v1/rpc/keep_alive', { powersync_ok: result.powersync }, token));
  // Encerra só esta sessão, para não acumular uma por rodada.
  await attempt(() => post('sair', '/auth/v1/logout?scope=local', {}, token));
  return result;
}

/**
 * Conexão de cliente de verdade, no mesmo pedido que o SDK faz (`/sync/stream`). A conta-robô não recebe linha nenhuma:
 * as regras de sincronização exigem aal2. Conta como feita quando chega o primeiro pedaço da resposta.
 */
async function connectPowerSync(env: WatchEnv, token: string, deps: WatchDeps): Promise<void> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    await step('powersync', deps.timeoutMs, async (signal) => {
      const res = await deps.fetch(`${base(env.POWERSYNC_URL)}/sync/stream`, {
        method: 'POST',
        headers: { Authorization: `Token ${token}`, 'content-type': 'application/json', accept: 'application/x-ndjson' },
        body: JSON.stringify({
          buckets: [],
          include_checksum: true,
          raw_data: true,
          client_id: 'glife-vigia',
          parameters: {},
          streams: { include_defaults: true, subscriptions: [] },
        }),
        signal,
      });
      ensureOk('powersync', res);
      reader = res.body?.getReader();
      const first = await reader?.read();
      if (!first || first.done) throw new StepError('powersync: conexão vazia');
    });
    await new Promise((resolve) => setTimeout(resolve, deps.holdMs));
  } finally {
    await reader?.cancel().catch(() => undefined);
  }
}
