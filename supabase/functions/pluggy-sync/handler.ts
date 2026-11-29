// Edge Function `pluggy-sync`: o app (sessão aal2, só os usuários do dono das credenciais da Pluggy) lista as contas de
// uma conexão do MeuPluggy, conecta (grava conexão + contas ligadas e importa desde a data escolhida) ou busca de novo.
// Diagnóstico só com etapa fixa e status HTTP; nada de dado bancário em log ou resposta de erro.
import { mapPluggyAccount } from '@glife/domain/openfinance';
import { z } from 'zod';

import { requireAal2, type VerifyJwt } from '../_shared/auth.ts';
import { PluggyError, type PluggyClient } from '../_shared/pluggy.ts';
import type { OpenFinanceStore } from '../_shared/openFinanceStore.ts';
import { pullLinked, pullStart } from '../_shared/openFinanceSync.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
const MAX_BODY = 16 * 1024;

const itemId = z.string().trim().min(1).max(120);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const syncRequestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accounts'), itemId }),
  z.object({
    action: z.literal('connect'),
    itemId,
    bankName: z.string().trim().min(1).max(60),
    importFrom: isoDate,
    links: z.array(z.object({
      providerAccountId: z.string().trim().min(1).max(120),
      kind: z.enum(['checking', 'savings', 'credit_card']),
      name: z.string().trim().min(1).max(80),
      numberHint: z.string().trim().max(8).nullable(),
      accountId: z.uuid().nullable(),
    })).min(1).max(20),
  }),
  z.object({ action: z.literal('pull'), connectionId: z.uuid() }),
]);

export interface SyncDeps {
  verify: VerifyJwt;
  owners: ReadonlySet<string>;
  pluggy: PluggyClient;
  store: OpenFinanceStore;
  now: () => Date;
}

export function createSyncHandler(deps: SyncDeps) {
  return async function handler(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

    const auth = await requireAal2(req, deps.verify);
    if ('status' in auth) return json({ error: auth.error }, auth.status);
    if (!deps.owners.has(auth.userId)) return json({ error: 'O Open Finance não está liberado para esta conta.' }, 403);

    if (Number(req.headers.get('Content-Length') ?? '0') > MAX_BODY) return json({ error: 'Pedido grande demais.' }, 413);
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'Pedido grande demais.' }, 413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: 'Pedido inválido.' }, 400);
    }
    const parsed = syncRequestSchema.safeParse(body);
    if (!parsed.success) return json({ error: 'Pedido inválido.' }, 400);
    const input = parsed.data;

    try {
      if (input.action === 'accounts') {
        const accounts = (await deps.pluggy.accounts(input.itemId)).map(mapPluggyAccount).filter((a) => a !== null);
        return json({ accounts });
      }

      if (input.action === 'connect') {
        const conn = await deps.store.saveConnection(auth.userId, { item_id: input.itemId, bank_name: input.bankName, import_from: input.importFrom });
        const links = await deps.store.saveLinks(auth.userId, conn.id, input.links.map((l) => ({
          provider_account_id: l.providerAccountId, kind: l.kind, name: l.name, number_hint: l.numberHint, account_id: l.accountId,
        })));
        const imported = await pullLinked(deps, conn, links, () => ({ dateFrom: input.importFrom }));
        const item = await deps.pluggy.item(input.itemId).catch(() => ({ consentExpiresAt: null, status: null }));
        await deps.store.updateConnection(conn.id, { last_sync_at: deps.now().toISOString(), consent_expires_at: item.consentExpiresAt });
        return json({ connectionId: conn.id, imported });
      }

      const conn = await deps.store.connection(input.connectionId, auth.userId);
      if (!conn) return json({ error: 'Conexão não encontrada.' }, 404);
      const links = await deps.store.links(conn.id);
      const start = pullStart(conn);
      const imported = await pullLinked(deps, conn, links, () => ({ dateFrom: start }));
      await deps.store.updateConnection(conn.id, { last_sync_at: deps.now().toISOString(), status: 'active', status_detail: null });
      return json({ imported });
    } catch (e) {
      if (e instanceof PluggyError) {
        console.error(`pluggy-sync: operation=${e.operation} status=${e.status}`);
        return json({ error: `Falha na Pluggy (${e.operation}, HTTP ${e.status}).` }, 502);
      }
      return json({ error: 'Não deu para concluir agora. Tente de novo.' }, 500);
    }
  };
}
