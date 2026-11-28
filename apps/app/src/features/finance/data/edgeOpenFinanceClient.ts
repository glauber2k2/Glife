// Cliente da Edge Function `pluggy-sync` (as credenciais da Pluggy ficam no servidor). Só confere o formato da resposta.
import type { PluggyAccountInfo } from '@glife/domain/openfinance';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ConnectInput {
  itemId: string;
  bankName: string;
  importFrom: string;
  links: { providerAccountId: string; kind: PluggyAccountInfo['kind']; name: string; numberHint: string | null; accountId: string | null }[];
}

export interface OpenFinanceClient {
  accounts(itemId: string): Promise<PluggyAccountInfo[]>;
  connect(input: ConnectInput): Promise<{ connectionId: string; imported: number }>;
  pull(connectionId: string): Promise<{ imported: number }>;
}

/** Erro com a mensagem amigável que a função devolveu (quando houver). */
export class OpenFinanceCallError extends Error {}

async function call<T>(supabase: SupabaseClient, body: object, ok: (d: unknown) => d is T): Promise<T> {
  const { data, error } = await supabase.functions.invoke('pluggy-sync', { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const msg = ctx && typeof ctx.json === 'function' ? await ctx.json().then((b: { error?: unknown }) => b?.error, () => null) : null;
    throw new OpenFinanceCallError(typeof msg === 'string' ? msg : 'Não deu para falar com o servidor agora.');
  }
  if (!ok(data)) throw new OpenFinanceCallError('Resposta inesperada do servidor.');
  return data;
}

const obj = (d: unknown): d is Record<string, unknown> => !!d && typeof d === 'object';

export function createEdgeOpenFinanceClient(supabase: SupabaseClient): OpenFinanceClient {
  return {
    accounts: async (itemId) =>
      (await call(supabase, { action: 'accounts', itemId }, (d): d is { accounts: PluggyAccountInfo[] } => obj(d) && Array.isArray(d.accounts))).accounts,
    connect: (input) =>
      call(supabase, { action: 'connect', ...input }, (d): d is { connectionId: string; imported: number } => obj(d) && typeof d.connectionId === 'string' && typeof d.imported === 'number'),
    pull: (connectionId) => call(supabase, { action: 'pull', connectionId }, (d): d is { imported: number } => obj(d) && typeof d.imported === 'number'),
  };
}
