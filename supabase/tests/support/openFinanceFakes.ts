// Falsos do Open Finance para os testes das Edge Functions: a API da Pluggy (fetch) e o armazenamento (service role).
import type { ConnectionRow, ImportRow, LinkRow, OpenFinanceStore } from '../../functions/_shared/openFinanceStore.ts';

const tx = (id: string, accountId: string, date: string, amount: number, description = 'PAG*JOSE') => ({ id, accountId, date: `${date}T15:00:00.000Z`, description, amount, type: 'DEBIT' });

export function pluggyFake() {
  const state = { calls: [] as string[], fail: 0, evilNext: false };
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    state.calls.push(url);
    if (state.fail) return new Response('{"message":"boom secret"}', { status: state.fail });
    const u = new URL(url);
    if (u.pathname === '/auth' && init?.method === 'POST') return Response.json({ apiKey: 'key-1' });
    if (u.pathname === '/accounts') {
      return Response.json({
        results: [
          { id: 'bank-1', type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Conta', marketingName: 'NuConta', number: '12341234' },
          { id: 'card-1', type: 'CREDIT', subtype: 'CREDIT_CARD', name: 'Ultravioleta', number: '5162 **** **** 4821' },
        ],
      });
    }
    if (u.pathname.startsWith('/items/')) return Response.json({ id: 'item-1', status: 'UPDATED', consentExpiresAt: '2027-11-28T00:00:00.000Z' });
    if (u.pathname === '/v2/transactions') {
      if (u.searchParams.has('pageSize')) return Response.json({ codeDescription: 'INVALID_PARAMETERS' }, { status: 400 });
      const account = u.searchParams.get('accountId');
      if (account === 'bank-1' && !u.searchParams.get('after')) {
        return Response.json({ results: [tx('t-old', 'bank-1', '2026-11-20', 10), tx('t-new-1', 'bank-1', '2026-11-27', 43.9)], next: state.evilNext ? 'https://evil.example/v2/transactions?after=x' : '?accountId=bank-1&after=p2' });
      }
      if (account === 'bank-1') return Response.json({ results: [tx('t-new-2', 'bank-1', '2026-11-28', 27.3)], next: null });
      if (account === 'card-1') return Response.json({ results: [tx('t-card', 'card-1', '2026-11-28', 89.9)], next: null });
      return Response.json({ results: [], next: null });
    }
    return new Response('not found', { status: 404 });
  };
  return Object.assign(state, { fetch });
}

let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;

export function createMemoryStore() {
  const connections: ConnectionRow[] = [];
  const linkRows: LinkRow[] = [];
  const imports: ImportRow[] = [];
  const store: OpenFinanceStore & { connections: ConnectionRow[]; linkRows: LinkRow[]; imports: ImportRow[] } = {
    connections, linkRows, imports,
    async connectionsByItem(itemId) { return connections.filter((c) => c.item_id === itemId); },
    async connection(id, userId) { return connections.find((c) => c.id === id && c.user_id === userId) ?? null; },
    async links(connectionId) { return linkRows.filter((l) => l.connection_id === connectionId); },
    async saveConnection(userId, input) {
      let c = connections.find((x) => x.user_id === userId && x.item_id === input.item_id);
      if (!c) { c = { id: uuid(), user_id: userId, item_id: input.item_id, bank_name: input.bank_name, import_from: input.import_from, status: 'active', last_sync_at: null }; connections.push(c); }
      Object.assign(c, { bank_name: input.bank_name, import_from: input.import_from, status: 'active' });
      return c;
    },
    async saveLinks(userId, connectionId, input) {
      for (const l of input) {
        const found = linkRows.find((x) => x.user_id === userId && x.provider_account_id === l.provider_account_id);
        if (found) Object.assign(found, l, { connection_id: connectionId });
        else linkRows.push({ id: uuid(), user_id: userId, connection_id: connectionId, ...l });
      }
      return linkRows.filter((l) => l.connection_id === connectionId);
    },
    async insertImports(rows) {
      let n = 0;
      for (const r of rows) {
        if (imports.some((i) => i.user_id === r.user_id && i.provider_tx_id === r.provider_tx_id)) continue;
        imports.push({ ...r, status: 'pending' });
        n += 1;
      }
      return n;
    },
    async updateConnection(id, patch) { Object.assign(connections.find((c) => c.id === id)!, patch); },
    async discardPending(userId, txIds) {
      for (const i of imports) if (i.user_id === userId && txIds.includes(i.provider_tx_id) && i.status === 'pending') i.status = 'discarded';
    },
  };
  return store;
}
