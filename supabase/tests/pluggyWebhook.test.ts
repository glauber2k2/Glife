import { describe, expect, it, vi } from 'vitest';

import { createPluggyClient } from '../functions/_shared/pluggy.ts';
import { createWebhookHandler } from '../functions/pluggy-webhook/handler.ts';
import { signPayload, verifySignature } from '../functions/pluggy-webhook/signature.ts';
import { createMemoryStore, pluggyFake } from './support/openFinanceFakes.ts';

vi.mock('@glife/domain/openfinance', () => import('../../packages/domain/src/openfinance/index.ts'));

const USER = '00000000-0000-4000-8000-00000000000a';
const ACC = '00000000-0000-4000-8000-00000000acc1';
const NOW = new Date('2026-11-28T12:00:00Z');
const SECRET = 'assinatura-secreta';

async function setup(signingSecret: string | null = null) {
  const fake = pluggyFake();
  const store = createMemoryStore();
  const conn = await store.saveConnection(USER, { item_id: 'item-1', bank_name: 'Nubank', import_from: '2026-11-27' });
  await store.saveLinks(USER, conn.id, [
    { provider_account_id: 'bank-1', kind: 'checking', name: 'Conta', number_hint: '1234', account_id: ACC },
    { provider_account_id: 'card-1', kind: 'credit_card', name: 'Cartão', number_hint: null, account_id: null },
  ]);
  const pending: Promise<unknown>[] = [];
  const pluggy = createPluggyClient({ clientId: 'id', clientSecret: 'secret', fetch: fake.fetch });
  const handler = createWebhookHandler({ token: 'tok', signingSecret, owners: new Set([USER]), pluggy, store, now: () => NOW, defer: (p) => { pending.push(p); } });
  const settle = () => Promise.all(pending.splice(0));
  return { handler, store, fake, conn, settle };
}

async function hook(body: unknown, o: { token?: string | null; signature?: string; method?: string } = {}) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (o.token !== null) headers['x-glife-webhook-token'] = o.token ?? 'tok';
  if (o.signature) headers['X-Pluggy-Signature'] = o.signature;
  return new Request('https://example.test/functions/v1/pluggy-webhook', { method: o.method ?? 'POST', headers, body: o.method === 'GET' ? undefined : raw });
}

const created = { event: 'transactions/created', eventId: 'e1', itemId: 'item-1', accountId: 'bank-1', transactionsCreatedAtFrom: '2026-11-28T00:00:00.000Z', createdTransactionsLinkV2: 'https://evil.example/steal' };

describe('pluggy-webhook: entrada', () => {
  it('só POST', async () => {
    const { handler } = await setup();
    expect((await handler(await hook({}, { method: 'GET' }))).status).toBe(405);
  });

  it('sem token ou token errado → 401 sem efeito', async () => {
    const { handler, fake } = await setup();
    expect((await handler(await hook(created, { token: null }))).status).toBe(401);
    expect((await handler(await hook(created, { token: 'outro' }))).status).toBe(401);
    expect(fake.calls).toHaveLength(0);
  });

  it('com segredo de assinatura: inválida ou velha → 401; válida → 200', async () => {
    const { handler } = await setup(SECRET);
    const raw = JSON.stringify(created);
    expect((await handler(await hook(raw))).status).toBe(401);
    expect((await handler(await hook(raw, { signature: 't=1,v1=00' }))).status).toBe(401);
    const old = await signPayload(raw, SECRET, Math.floor(NOW.getTime() / 1000) - 6 * 60);
    expect((await handler(await hook(raw, { signature: old }))).status).toBe(401);
    const ok = await signPayload(raw, SECRET, Math.floor(NOW.getTime() / 1000));
    expect((await handler(await hook(raw, { signature: ok }))).status).toBe(200);
  });

  it('corpo grande demais → 413; JSON inválido → 400', async () => {
    const { handler } = await setup();
    expect((await handler(await hook('x'.repeat(70_000)))).status).toBe(413);
    expect((await handler(await hook('{'))).status).toBe(400);
  });
});

describe('pluggy-webhook: eventos', () => {
  it('transactions/created responde já e importa depois, sem seguir o link do corpo', async () => {
    const { handler, store, fake, settle } = await setup();
    const res = await handler(await hook(created));
    expect(res.status).toBe(200);
    expect(store.imports).toHaveLength(0);
    await settle();
    expect(store.imports.map((i) => i.provider_tx_id).sort()).toEqual(['t-new-1', 't-new-2']);
    expect(fake.calls.some((c) => c.includes('evil.example'))).toBe(false);
    expect(fake.calls.some((c) => c.includes('createdAtFrom=2026-11-28'))).toBe(true);
    expect(store.connections[0]!.last_sync_at).toBe(NOW.toISOString());
  });

  it('o mesmo evento duas vezes não duplica', async () => {
    const { handler, store, settle } = await setup();
    await handler(await hook(created));
    await handler(await hook(created));
    await settle();
    expect(store.imports).toHaveLength(2);
  });

  it('transactions/deleted descarta só as pendentes', async () => {
    const { handler, store, settle } = await setup();
    await handler(await hook(created));
    await settle();
    store.imports.find((i) => i.provider_tx_id === 't-new-2')!.status = 'launched';
    await handler(await hook({ event: 'transactions/deleted', eventId: 'e2', itemId: 'item-1', accountId: 'bank-1', transactionIds: ['t-new-1', 't-new-2'] }));
    await settle();
    expect(store.imports.map((i) => `${i.provider_tx_id}:${i.status}`).sort()).toEqual(['t-new-1:discarded', 't-new-2:launched']);
  });

  it('item/error e item/deleted mudam o estado; item desconhecido não faz nada', async () => {
    const { handler, store, settle, fake } = await setup();
    await handler(await hook({ event: 'item/error', eventId: 'e3', itemId: 'item-1' }));
    await settle();
    expect(store.connections[0]!.status).toBe('error');
    await handler(await hook({ event: 'item/deleted', eventId: 'e4', itemId: 'item-1' }));
    await settle();
    expect(store.connections[0]!.status).toBe('disconnected');
    const res = await handler(await hook({ ...created, itemId: 'desconhecido' }));
    await settle();
    expect(res.status).toBe(200);
    expect(fake.calls).toHaveLength(0);
  });

  it('falha na Pluggy durante o processamento não derruba a resposta', async () => {
    const { handler, fake, settle, store } = await setup();
    fake.fail = 500;
    expect((await handler(await hook(created))).status).toBe(200);
    await expect(settle()).resolves.toBeDefined();
    expect(store.imports).toHaveLength(0);
  });
});

describe('pluggy-webhook: quem recebe', () => {
  it('conexão desconectada não importa nem volta a ficar ativa', async () => {
    const { handler, store, settle, fake } = await setup();
    store.connections[0]!.status = 'disconnected';
    await handler(await hook(created));
    await handler(await hook({ event: 'item/updated', eventId: 'e9', itemId: 'item-1' }));
    await settle();
    expect(store.imports).toHaveLength(0);
    expect(store.connections[0]!.status).toBe('disconnected');
    expect(fake.calls).toHaveLength(0);
  });

  it('conexão de usuário fora da lista do dono é ignorada', async () => {
    const { handler, store, settle, fake } = await setup();
    store.connections[0]!.user_id = '00000000-0000-4000-8000-0000000000ff';
    await handler(await hook(created));
    await settle();
    expect(store.imports).toHaveLength(0);
    expect(fake.calls).toHaveLength(0);
  });
});

describe('verifySignature', () => {
  it('confere HMAC de "t.corpo" dentro de 5 minutos', async () => {
    const t = Math.floor(NOW.getTime() / 1000);
    const sig = await signPayload('{"a":1}', SECRET, t);
    expect(await verifySignature(sig, '{"a":1}', SECRET, NOW)).toBe(true);
    expect(await verifySignature(sig, '{"a":2}', SECRET, NOW)).toBe(false);
    expect(await verifySignature(sig, '{"a":1}', 'outro', NOW)).toBe(false);
    expect(await verifySignature(null, '{"a":1}', SECRET, NOW)).toBe(false);
    expect(await verifySignature('lixo', '{"a":1}', SECRET, NOW)).toBe(false);
  });
});
