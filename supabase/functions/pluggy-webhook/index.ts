// Composição da Edge Function `pluggy-webhook` (verify_jwt = false no config.toml: quem chama é a Pluggy).
// Secrets: PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET, PLUGGY_WEBHOOK_TOKEN (header x-glife-webhook-token cadastrado no
// painel da Pluggy), PLUGGY_OWNER_USER_IDS e PLUGGY_WEBHOOK_SIGNING_SECRET (opcional; com ele, a assinatura passa a ser obrigatória).
// Publique com --import-map supabase/functions/deno.json --no-verify-jwt.
import { createClient } from '@supabase/supabase-js';

import { createPluggyClient } from '../_shared/pluggy.ts';
import { createSupabaseOpenFinanceStore } from '../_shared/openFinanceStore.ts';
import { createWebhookHandler } from './handler.ts';

const env = (name: string) => Deno.env.get(name)?.trim() || null;

const admin = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

Deno.serve(
  createWebhookHandler({
    token: env('PLUGGY_WEBHOOK_TOKEN') ?? '',
    signingSecret: env('PLUGGY_WEBHOOK_SIGNING_SECRET'),
    owners: new Set((env('PLUGGY_OWNER_USER_IDS') ?? '').split(',').map((s) => s.trim()).filter(Boolean)),
    pluggy: createPluggyClient({ clientId: env('PLUGGY_CLIENT_ID') ?? '', clientSecret: env('PLUGGY_CLIENT_SECRET') ?? '' }),
    store: createSupabaseOpenFinanceStore(admin),
    now: () => new Date(),
    defer: (p) => (typeof EdgeRuntime !== 'undefined' ? EdgeRuntime.waitUntil(p) : void p),
  }),
);
