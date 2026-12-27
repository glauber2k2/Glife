// Cliente supabase falso com dados: filtros, ordem, páginas de no máximo 1000 linhas (como o PostgREST hospedado) e o
// RPC `mcp_put_rows` tudo ou nada. Registra as chamadas para os testes conferirem quantas foram.
type Row = Record<string, unknown>;

export const PAGE_LIMIT = 1000;

export function createFakePostgrest(seed: Record<string, Row[]> = {}) {
  const tables = new Map<string, Map<string, Row>>(Object.entries(seed).map(([t, rows]) => [t, new Map(rows.map((r) => [r.id as string, r]))]));
  const table = (t: string) => tables.get(t) ?? tables.set(t, new Map()).get(t)!;
  const reads: string[] = [];
  const rpcs: { fn: string; rows: { table: string; row: Row }[] }[] = [];
  let failRpc = false;

  const from = (name: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    const orders: string[] = [];
    let window: [number, number] = [0, PAGE_LIMIT - 1];
    const add = (f: (r: Row) => boolean) => (filters.push(f), q);
    const run = () => {
      reads.push(name);
      const rows = [...table(name).values()].filter((r) => filters.every((f) => f(r)));
      rows.sort((a, b) => {
        for (const c of orders) if (a[c] !== b[c]) return String(a[c]) < String(b[c]) ? -1 : 1;
        return 0;
      });
      return structuredClone(rows.slice(window[0], Math.min(window[1] + 1, window[0] + PAGE_LIMIT)));
    };
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => add((r) => r[c] === v),
      is: (c: string, v: unknown) => add((r) => (r[c] ?? null) === v),
      gte: (c: string, v: string) => add((r) => (r[c] as string) >= v),
      lte: (c: string, v: string) => add((r) => (r[c] as string) <= v),
      in: (c: string, v: unknown[]) => add((r) => v.includes(r[c])),
      or: (expr: string) => {
        const parts = expr.split(',').map((p) => p.split('.eq.') as [string, string]);
        return add((r) => parts.some(([c, v]) => r[c] === v));
      },
      order: (c: string) => (orders.push(c), q),
      range: (a: number, b: number) => ((window = [a, b]), q),
      maybeSingle: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      upsert: (row: Row) => (table(name).set(row.id as string, structuredClone(row)), Promise.resolve({ data: null, error: null })),
      then: (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok, fail),
    };
    return q;
  };

  return {
    db: {
      from,
      rpc: async (fn: string, args: { rows: { table: string; row: Row }[] }) => {
        if (failRpc) return { data: null, error: { message: 'falha simulada' } };
        rpcs.push({ fn, rows: args.rows });
        for (const { table: t, row } of args.rows) table(t).set(row.id as string, structuredClone(row));
        return { data: args.rows.length, error: null };
      },
    } as never,
    reads,
    rpcs,
    rows: (t: string) => [...table(t).values()],
    failNextRpc: () => (failRpc = true),
  };
}
