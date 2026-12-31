// Liga o vigia (rodado à mão pelo dono, ver scripts/ligar.mjs): cria a conta-robô com senha sorteada, cadastra no banco,
// guarda os segredos no Worker e faz uma rodada de teste. Rodar de novo troca a senha da mesma conta. A senha nunca é
// mostrada nem gravada em arquivo; os erros dizem só a etapa e o código HTTP.
import type { WatchEnv, WatchResult } from './watch.ts';

/** Endereço reservado (.invalid): não existe e nunca recebe e-mail. */
export const ROBOT_EMAIL = 'vigia@glife.invalid';

export interface SetupInput {
  supabaseUrl: string;
  supabaseKey: string;
  powersyncUrl: string;
  /** token da CLI do Supabase (.env.supabase.local) */
  accessToken: string;
}

export interface SetupDeps {
  fetch: typeof fetch;
  password: () => string;
  putSecrets: (secrets: WatchEnv) => Promise<void>;
  watch: (env: WatchEnv) => Promise<WatchResult>;
  log: (line: string) => void;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function setup(input: SetupInput, deps: SetupDeps): Promise<WatchResult> {
  const missing = Object.entries(input).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error(`Falta configurar: ${missing.join(', ')}`);
  const url = new URL(input.supabaseUrl);
  const ref = url.hostname.match(/^([a-z0-9]{20})\.supabase\.co$/)?.[1];
  if (url.protocol !== 'https:' || !ref) throw new Error('O endereço do Supabase não é o de um projeto hospedado.');

  const call = async (step: string, target: string, headers: Record<string, string>, method = 'GET', body?: unknown): Promise<unknown> => {
    const res = await deps.fetch(target, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => {
      throw new Error(`${step}: falha de rede`);
    });
    if (!res.ok) throw new Error(`${step}: HTTP ${res.status}`);
    return res.json().catch(() => null);
  };
  const api = `https://api.supabase.com/v1/projects/${ref}`;
  const owner = { Authorization: `Bearer ${input.accessToken}` };

  const keys = (await call('chaves do projeto', `${api}/api-keys?reveal=true`, owner)) as { name?: string; type?: string; api_key?: string }[] | null;
  const list = Array.isArray(keys) ? keys : [];
  const admin = (list.find((k) => k.type === 'secret' && k.api_key) ?? list.find((k) => k.name === 'service_role' && k.api_key))?.api_key;
  if (!admin) throw new Error('chaves do projeto: chave de administração não encontrada');

  const auth = `${url.origin}/auth/v1/admin/users`;
  const adminHeaders = { apikey: admin, Authorization: `Bearer ${admin}` };
  const password = deps.password();
  const found = (await call('procurar a conta', `${auth}?per_page=1000`, adminHeaders)) as { users?: { id: string; email?: string }[] } | null;
  const old = found?.users?.find((u) => u.email === ROBOT_EMAIL);
  const saved = (old
    ? await call('trocar a senha da conta', `${auth}/${old.id}`, adminHeaders, 'PUT', { password })
    : await call('criar a conta', auth, adminHeaders, 'POST', { email: ROBOT_EMAIL, password, email_confirm: true })) as { id?: string } | null;
  const id = saved?.id ?? '';
  if (!UUID.test(id)) throw new Error('criar a conta: resposta inesperada');
  deps.log(old ? 'Conta-robô já existia: senha trocada.' : 'Conta-robô criada.');

  await call('cadastrar no banco', `${api}/database/query`, owner, 'POST', {
    query: `insert into private.keep_alive_robots (user_id) values ('${id}') on conflict do nothing`,
  });
  deps.log('Conta cadastrada no banco.');

  const env: WatchEnv = { SUPABASE_URL: url.origin, SUPABASE_KEY: input.supabaseKey, POWERSYNC_URL: input.powersyncUrl, ROBOT_EMAIL, ROBOT_PASSWORD: password };
  await deps.putSecrets(env);
  deps.log('Segredos guardados no vigia.');
  return deps.watch(env);
}
