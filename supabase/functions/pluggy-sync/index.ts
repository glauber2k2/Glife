// Composição da Edge Function `pluggy-sync`. Secrets: PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e PLUGGY_OWNER_USER_IDS
// (UUIDs separados por vírgula: só esses usuários usam as credenciais da Pluggy). Publique com
// --import-map supabase/functions/deno.json.
import { createClient } from '@supabase/supabase-js';

import { createPluggyClient } from '../_shared/pluggy.ts';
import { createSupabaseOpenFinanceStore } from '../_shared/openFinanceStore.ts';
import { createSyncHandler } from './handler.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || null;

const admin = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const verify = async (jwt: string) => {
  const { data, error } = await admin.auth.getClaims(jwt);
  return error || !data ? null : (data.claims as unknown as Record<string, unknown>);
};

Deno.serve(
  createSyncHandler({
    verify,
    owners: new Set((env('PLUGGY_OWNER_USER_IDS') ?? '').split(',').map((s) => s.trim()).filter(Boolean)),
    pluggy: createPluggyClient({ clientId: env('PLUGGY_CLIENT_ID') ?? '', clientSecret: env('PLUGGY_CLIENT_SECRET') ?? '' }),
    store: createSupabaseOpenFinanceStore(admin),
    now: () => new Date(),
  }),
);
