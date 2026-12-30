// Composição da Edge Function `media-sign` (fotos da galeria). SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY vêm do ambiente e
// nunca chegam ao app. Publique com --import-map supabase/functions/deno.json.
import { createClient } from '@supabase/supabase-js';

import { createMediaHandler } from './handler.ts';
import { createLedger } from './ledger.ts';
import { createSupabaseStore } from './store.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || null;

const admin = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const verify = async (jwt: string) => {
  const { data, error } = await admin.auth.getClaims(jwt);
  return error || !data ? null : (data.claims as unknown as Record<string, unknown>);
};

Deno.serve(createMediaHandler({ verify, ledger: createLedger(admin), stores: { supabase: createSupabaseStore(admin.storage) } }));
