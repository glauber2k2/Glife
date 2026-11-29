import { describe, expect, it, vi } from 'vitest';

import { createPluggyClient } from '../functions/_shared/pluggy.ts';
import { createSyncHandler } from '../functions/pluggy-sync/handler.ts';
import { createMemoryStore, pluggyFake } from './support/openFinanceFakes.ts';

vi.mock('@glife/domain/openfinance', () => import('../../packages/domain/src/openfinance/index.ts'));

const OWNER = '00000000-0000-4000-8000-00000000000a';
const STRANGER = '00000000-0000-4000-8000-00000000000b';
const ACC = '00000000-0000-4000-8000-00000000acc1';
const claims: Record<string, Record<string, unknown>> = {
  owner: { sub: OWNER, aal: 'aal2' },
  'owner-aal1': { sub: OWNER, aal: 'aal1' },
  stranger: { sub: STRANGER, aal: 'aal2' },
};

function setup() {
  const fake = pluggyFake();
  const store = createMemoryStore();
  const pluggy = createPluggyClient({ clientId: 'id', clientSecret: 'secret', fetch: fake.fetch });
  const handler = createSyncHandler({ verify: async (jwt) => claims[jwt] ?? null, owners: new Set([OWNER]), pluggy, store, now: () => new Date('2026-11-28T12:00:00Z') });
  return { handler, fake, store };
}

const call = (body: unknown, token = 'owner') =>
  new Request('https://example.test/functions/v1/pluggy-sync', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const connectBody = {
  action: 'connect', itemId: 'item-1', bankName: 'Nubank', importFrom: '2026-11-27',
  links: [
    { providerAccountId: 'bank-1', kind: 'checking', name: 'Conta', numberHint: '1234', accountId: ACC },
    { providerAccountId: 'card-1', kind: 'credit_card', name: 'Cartão', numberHint: '4821', accountId: null },
  ],
};

describe('pluggy-sync', () => {
  it('exige segundo fator', async () => {
    const { handler, fake } = setup();
    expect((await handler(call({ action: 'accounts', itemId: 'item-1' }, 'owner-aal1'))).status).toBe(403);
    expect(fake.calls).toHaveLength(0);
  });

  it('usuário fora da lista do dono não toca a Pluggy', async () => {
    const { handler, fake } = setup();
    expect((await handler(call({ action: 'accounts', itemId: 'item-1' }, 'stranger'))).status).toBe(403);
    expect(fake.calls).toHaveLength(0);
  });

  it('accounts devolve as contas mapeadas', async () => {
    const { handler } = setup();
    const res = await handler(call({ action: 'accounts', itemId: 'item-1' }));
    expect(res.status).toBe(200);
    expect((await res.json()).accounts).toEqual([
      { provider_account_id: 'bank-1', kind: 'checking', name: 'NuConta', number_hint: '1234' },
      { provider_account_id: 'card-1', kind: 'credit_card', name: 'Ultravioleta', number_hint: '4821' },
    ]);
  });

  it('connect grava conexão e contas e importa só conta ligada a partir da data', async () => {
    const { handler, store } = setup();
    const res = await handler(call(connectBody));
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.imported).toBe(2);
    expect(store.connections).toHaveLength(1);
    expect(store.connections[0]).toEqual(expect.objectContaining({ user_id: OWNER, item_id: 'item-1', import_from: '2026-11-27', status: 'active' }));
    expect(store.linkRows.map((l) => l.provider_account_id).sort()).toEqual(['bank-1', 'card-1']);
    expect(store.imports.map((i) => i.provider_tx_id).sort()).toEqual(['t-new-1', 't-new-2']);
    expect(store.imports.every((i) => i.user_id === OWNER && i.link_id !== null)).toBe(true);
  });

  it('pull repetido não duplica', async () => {
    const { handler, store } = setup();
    const { connectionId } = await (await handler(call(connectBody))).json();
    const res = await handler(call({ action: 'pull', connectionId }));
    expect((await res.json()).imported).toBe(0);
    expect(store.imports).toHaveLength(2);
  });

  it('pull em conexão de outro usuário → 404', async () => {
    const { handler, store } = setup();
    const { connectionId } = await (await handler(call(connectBody))).json();
    store.connections[0]!.user_id = STRANGER;
    expect((await handler(call({ action: 'pull', connectionId }))).status).toBe(404);
  });

  it('corpo inválido, ação desconhecida ou grande demais', async () => {
    const { handler } = setup();
    expect((await handler(call({ action: 'nada' }))).status).toBe(400);
    expect((await handler(call({ action: 'accounts', itemId: '' }))).status).toBe(400);
    expect((await handler(call({ action: 'accounts', itemId: 'x'.repeat(20_000) }))).status).toBe(413);
    const bad = new Request('https://example.test/x', { method: 'POST', headers: { Authorization: 'Bearer owner' }, body: '{' });
    expect((await handler(bad)).status).toBe(400);
  });

  it('Pluggy fora do ar vira 502 sem detalhes', async () => {
    const { handler, fake } = setup();
    fake.fail = 500;
    const res = await handler(call({ action: 'accounts', itemId: 'item-1' }));
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});

describe('cliente da Pluggy', () => {
  it.each([
    ['auth', 401], ['accounts', 403], ['accounts', 404], ['transactions', 429], ['item', 500],
  ] as const)('preserva etapa %s e HTTP %s sem expor corpo, URL ou credenciais', async (operation, status) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const pluggy = createPluggyClient({ clientId: 'private-id', clientSecret: 'private-secret', fetch: async (input) => {
        if (String(input).endsWith('/auth') && operation !== 'auth') return Response.json({ apiKey: 'private-key' });
        return Response.json({ message: 'private-bank-data' }, { status });
      } });
      const handler = createSyncHandler({ verify: async () => claims.owner!, owners: new Set([OWNER]), pluggy, store: createMemoryStore(), now: () => new Date() });
      if (operation === 'auth' || operation === 'accounts') {
        const res = await handler(call({ action: 'accounts', itemId: 'private-item' }));
        expect(res.status).toBe(502);
        expect(await res.json()).toEqual({ error: `Falha na Pluggy (${operation}, HTTP ${status}).` });
        expect(log).toHaveBeenCalledWith(`pluggy-sync: operation=${operation} status=${status}`);
      } else {
        const promise = operation === 'item' ? pluggy.item('private-item') : pluggy.transactions('private-account', { dateFrom: '2026-11-01' });
        await expect(promise).rejects.toMatchObject({ operation, status });
      }
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/private/);
    } finally { log.mockRestore(); }
  });

  it('autentica uma vez e reaproveita a chave', async () => {
    const { fake } = setup();
    const pluggy = createPluggyClient({ clientId: 'id', clientSecret: 'secret', fetch: fake.fetch });
    await pluggy.accounts('item-1');
    await pluggy.accounts('item-1');
    expect(fake.calls.filter((c) => c.endsWith('/auth'))).toHaveLength(1);
  });

  it('segue as páginas e recusa "next" que troca de host', async () => {
    const { fake } = setup();
    const pluggy = createPluggyClient({ clientId: 'id', clientSecret: 'secret', fetch: fake.fetch });
    expect(await pluggy.transactions('bank-1', { dateFrom: '2026-11-01' })).toHaveLength(3);
    fake.evilNext = true;
    expect(await pluggy.transactions('bank-1', { dateFrom: '2026-11-01' })).toHaveLength(2);
    expect(fake.calls.some((c) => c.includes('evil.example'))).toBe(false);
  });
});
