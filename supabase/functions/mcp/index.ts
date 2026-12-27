// Composição da Edge Function `mcp` (conector do Claude para agenda, notas, finanças, investimentos, compras e dieta).
// Secrets: MCP_PUBLIC_URL (URL pública do projeto, sem barra final), MCP_OAUTH_CLIENT_ID e, só se a política
// "MFA ou cliente MCP confiável" estiver publicada, MCP_REQUIRE_AAL2=false. SUPABASE_URL e SUPABASE_ANON_KEY vêm do
// ambiente. Nunca usa service_role: os dados são lidos e gravados com o token do próprio usuário (RLS).
import { createAgendaRepository } from '@glife/domain/agenda';
import { DIET_TABLES, createDietRepository, type DietRows } from '@glife/domain/diet';
import { createFinanceRepositories } from '@glife/domain/finance';
import { createClient } from '@supabase/supabase-js';

import { createPostgrestFinanceStore } from './financeStore.ts';
import { createMcpHandler } from './handler.ts';
import { createPostgrestNotesStore, createPostgrestRowStore, createPostgrestRowStoreFor } from './rowStore.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || null;
const NO_SESSION = { persistSession: false, autoRefreshToken: false };

const url = env('SUPABASE_URL');
const anonKey = env('SUPABASE_ANON_KEY');
const publicUrl = env('MCP_PUBLIC_URL')?.replace(/\/+$/, '') ?? null;
const clientId = env('MCP_OAUTH_CLIENT_ID');
const missing = Object.entries({ SUPABASE_URL: url, SUPABASE_ANON_KEY: anonKey, MCP_PUBLIC_URL: publicUrl, MCP_OAUTH_CLIENT_ID: clientId })
  .filter(([, v]) => !v)
  .map(([k]) => k);

if (missing.length) {
  console.error('mcp misconfigured', missing.join(','));
  Deno.serve(() => new Response(JSON.stringify({ error: 'misconfigured' }), { status: 500, headers: { 'Content-Type': 'application/json' } }));
} else {
  const auth = createClient(url!, anonKey!, { auth: NO_SESSION });
  /** Cliente com o token do próprio usuário: o RLS vale em toda leitura e gravação. */
  const asUser = (jwt: string) => createClient(url!, anonKey!, { auth: NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } });
  Deno.serve(
    createMcpHandler({
      cfg: { publicUrl: publicUrl!, clientId: clientId!, requireAal2: env('MCP_REQUIRE_AAL2') !== 'false' },
      verify: async (jwt) => {
        const { data, error } = await auth.auth.getClaims(jwt);
        return error || !data ? null : (data.claims as unknown as Record<string, unknown>);
      },
      agendaFor: (jwt, userId) => createAgendaRepository(createPostgrestRowStore(asUser(jwt), userId), userId),
      notesFor: (jwt, userId) => createPostgrestNotesStore(asUser(jwt), userId),
      financeFor: (jwt, userId) => createFinanceRepositories(createPostgrestFinanceStore(asUser(jwt), userId), userId),
      dietFor: (jwt, userId) => createDietRepository(createPostgrestRowStoreFor<DietRows>(asUser(jwt), userId, DIET_TABLES), userId),
      now: () => new Date(),
    }),
  );
}
