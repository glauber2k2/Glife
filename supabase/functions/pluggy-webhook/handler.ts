// Edge Function `pluggy-webhook` (sem JWT: quem chama é a Pluggy). Autentica por token próprio no header e, quando
// configurado, pela assinatura da Pluggy. Responde 2XX na hora e processa depois (a Pluggy exige resposta em 10 s).
// Nunca segue URLs do corpo: busca na API pela conta e pela data. Nada do corpo vai para log.
import { z } from 'zod';

import type { PluggyClient } from '../_shared/pluggy.ts';
import type { ConnectionRow, OpenFinanceStore } from '../_shared/openFinanceStore.ts';
import { pullLinked, pullStart } from '../_shared/openFinanceSync.ts';
import { safeEqual, verifySignature } from './signature.ts';

const MAX_BODY = 64 * 1024;
const json = (body: unknown, status = 200) => Response.json(body, { status });

const eventSchema = z.looseObject({
  event: z.string().min(1).max(80),
  itemId: z.string().min(1).max(120).optional(),
  accountId: z.string().min(1).max(120).nullish(),
  transactionIds: z.array(z.string().min(1).max(120)).max(5000).nullish(),
  transactionsCreatedAtFrom: z.string().max(40).nullish(),
});
type WebhookEvent = z.infer<typeof eventSchema>;

export interface WebhookDeps {
  token: string;
  signingSecret: string | null;
  /** usuários donos das credenciais da Pluggy (PLUGGY_OWNER_USER_IDS) */
  owners: ReadonlySet<string>;
  pluggy: PluggyClient;
  store: OpenFinanceStore;
  now: () => Date;
  defer: (work: Promise<unknown>) => void;
}

const STATUS_DETAIL = {
  error: 'O banco pediu atenção na conexão. Confira no Meu Pluggy.',
  action: 'O banco pede uma ação sua no Meu Pluggy.',
} as const;

async function processEvent(deps: WebhookDeps, ev: WebhookEvent): Promise<void> {
  if (!ev.itemId) return;
  // Só conexões vivas de quem é dono das credenciais: "Desconectar" para de vez e uma linha criada por outra conta
  // com o mesmo itemId nunca recebe os dados do dono.
  const conns = (await deps.store.connectionsByItem(ev.itemId)).filter((c) => c.status !== 'disconnected' && deps.owners.has(c.user_id));
  for (const conn of conns) await processForConnection(deps, ev, conn);
}

async function processForConnection(deps: WebhookDeps, ev: WebhookEvent, conn: ConnectionRow): Promise<void> {
  const stamp = deps.now().toISOString();
  switch (ev.event) {
    case 'transactions/created':
    case 'transactions/updated': {
      const links = (await deps.store.links(conn.id)).filter((l) => !ev.accountId || l.provider_account_id === ev.accountId);
      const createdFrom = ev.event === 'transactions/created' && ev.transactionsCreatedAtFrom && !Number.isNaN(Date.parse(ev.transactionsCreatedAtFrom))
        ? ev.transactionsCreatedAtFrom
        : null;
      const start = pullStart(conn);
      await pullLinked(deps, conn, links, () => (createdFrom ? { createdAtFrom: createdFrom } : { dateFrom: start }));
      await deps.store.updateConnection(conn.id, { last_sync_at: stamp, status: 'active', status_detail: null });
      return;
    }
    case 'transactions/deleted':
      await deps.store.discardPending(conn.user_id, ev.transactionIds ?? []);
      return;
    case 'item/error':
      await deps.store.updateConnection(conn.id, { status: 'error', status_detail: STATUS_DETAIL.error });
      return;
    case 'item/waiting_user_action':
    case 'item/waiting_user_input':
      await deps.store.updateConnection(conn.id, { status: 'error', status_detail: STATUS_DETAIL.action });
      return;
    case 'item/deleted':
      await deps.store.updateConnection(conn.id, { status: 'disconnected' });
      return;
    case 'item/updated':
    case 'item/login_succeeded':
      await deps.store.updateConnection(conn.id, { status: 'active', status_detail: null, last_sync_at: stamp });
      return;
    default:
      return;
  }
}

export function createWebhookHandler(deps: WebhookDeps) {
  return async function handler(req: Request): Promise<Response> {
    if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
    if (!deps.token || !safeEqual(req.headers.get('x-glife-webhook-token') ?? '', deps.token)) return json({ error: 'Não autorizado.' }, 401);
    if (Number(req.headers.get('Content-Length') ?? '0') > MAX_BODY) return json({ error: 'Grande demais.' }, 413);
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: 'Grande demais.' }, 413);
    if (deps.signingSecret && !(await verifySignature(req.headers.get('X-Pluggy-Signature'), raw, deps.signingSecret, deps.now()))) {
      return json({ error: 'Não autorizado.' }, 401);
    }
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: 'Inválido.' }, 400);
    }
    const ev = eventSchema.safeParse(body);
    if (!ev.success) return json({ error: 'Inválido.' }, 400);

    deps.defer(
      processEvent(deps, ev.data).catch(() => {
        // Só o tipo do evento: nada do corpo nem dado bancário.
        console.error(`pluggy-webhook: falha ao processar ${ev.data.event}`);
      }),
    );
    return json({ ok: true });
  };
}
