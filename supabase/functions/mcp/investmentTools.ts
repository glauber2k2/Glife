// Executores de investimentos no MCP: ativos, movimentos e proventos em lote. Quantidade vai e volta em unidades
// (no banco fica × 10⁸).
import {
  QTY_SCALE,
  assetPosition,
  isAutoQuoted,
  splitDuplicateMovements,
  type AssetOpening,
  type FinanceRepositories,
  type InvestmentAsset,
  type InvestmentAssetDraft,
  type InvestmentAssetPatch,
  type InvestmentMovement,
  type InvestmentMovementDraft,
  type InvestmentMovementPatch,
} from '@glife/domain/finance';

import { latest, publicRow, refuse, renamed, spanOf, type McpExecutor } from './toolKit.ts';

const COLUMNS = { asset: 'asset_id', account: 'account_id' };
const toUnits = (q: number) => Math.round(q * QTY_SCALE);
const fromUnits = (q: number | null) => (q === null ? null : q / QTY_SCALE);
const publicMovement = (m: InvestmentMovement) => ({ ...publicRow(m), quantity: fromUnits(m.quantity) });
const publicAsset = ({ last_price_e8, ...a }: InvestmentAsset) => ({ ...publicRow(a), last_price: fromUnits(last_price_e8) });

function columns(input: object): Record<string, unknown> {
  const out = renamed(input, COLUMNS);
  if (typeof out.quantity === 'number') out.quantity = toUnits(out.quantity);
  return out;
}

export function createInvestmentMcpTools(repos: FinanceRepositories, today: string): Record<string, McpExecutor> {
  const { investments } = repos;

  /** Motivo da recusa de um movimento, ou null (o repositório confere de novo). */
  function problemOf(m: InvestmentMovementDraft, assets: Map<string, InvestmentAsset>, accounts: Map<string, { kind: string }>): string | null {
    const asset = assets.get(m.asset_id);
    if (!asset) return 'ativo não encontrado (veja investments_list)';
    const auto = isAutoQuoted(asset.kind);
    const flow = m.kind === 'contribution' || m.kind === 'withdrawal';
    if (auto && m.kind === 'quote') return 'este ativo tem cotação automática';
    if (auto && flow && !m.quantity) return 'aporte e resgate deste ativo precisam de quantity';
    if (m.quantity && (!auto || !flow)) return 'só aporte e resgate de ações, FIIs e cripto têm quantity';
    if (m.account_id) {
      const account = accounts.get(m.account_id);
      if (!account) return 'conta não encontrada (veja finance_accounts_list)';
      if (account.kind === 'credit_card') return 'a conta não pode ser um cartão';
      if (m.kind === 'quote') return 'valor atual (quote) não tem conta';
      if (m.kind === 'income' && m.date > today) return 'provento com data futura não pode ser registrado como recebido';
    }
    if (m.kind === 'income' && !m.account_id ? m.amount_cents === 0 : m.amount_cents <= 0) return 'valor inválido';
    return null;
  }
  const refs = async () => {
    const [snap, accounts] = await Promise.all([investments.snapshot(), repos.accounts.list({ includeArchived: true })]);
    return { snap, assets: new Map(snap.assets.map((a) => [a.id, a])), accounts: new Map(accounts.map((a) => [a.id, a])) };
  };

  return {
    async investments_list(input) {
      const { include_closed } = input as { include_closed: boolean };
      const { assets, movements } = await investments.snapshot();
      return {
        assets: assets
          .map((a) => {
            const p = assetPosition(a, movements, today);
            return {
              ...publicAsset(a),
              position: { invested_cents: p.invested, current_cents: p.hasPrice ? p.current : null, quantity: fromUnits(p.units), income_cents: p.income, result_cents: p.hasPrice ? p.result : null, closed: p.closed },
            };
          })
          .filter((a) => include_closed || !a.position.closed),
      };
    },
    async investment_asset_create(input) {
      const { opening, ...draft } = input as InvestmentAssetDraft & { opening?: { invested_cents: number; current_cents?: number; quantity?: number; date: string; account?: string | null } };
      const auto = isAutoQuoted(draft.kind);
      if (auto && !draft.quote_symbol) throw refuse('Ações, FIIs e cripto precisam de quote_symbol.');
      if (!auto && draft.quote_symbol) throw refuse('Só ações, FIIs e cripto têm quote_symbol.');
      if (opening && auto !== (opening.quantity !== undefined)) throw refuse(auto ? 'opening precisa de quantity (cotas).' : 'Este tipo de ativo não tem quantity.');
      const first: AssetOpening | undefined = opening && {
        investedCents: opening.invested_cents,
        currentCents: opening.current_cents,
        quantity: opening.quantity === undefined ? undefined : toUnits(opening.quantity),
        date: opening.date,
        accountId: opening.account ?? null,
      };
      return publicAsset(await investments.createAsset(draft, first));
    },
    async investment_asset_update(input) {
      const { asset, ...patch } = input as { asset: string } & InvestmentAssetPatch;
      return publicAsset(await investments.updateAsset(asset, renamed(patch, {}) as InvestmentAssetPatch));
    },
    async investment_asset_trash(input) {
      return { ok: true, movement_ids: await investments.removeAsset((input as { asset: string }).asset) };
    },
    async investment_asset_restore(input) {
      const { asset, movement_ids } = input as { asset: string; movement_ids: string[] };
      await investments.restoreAsset(asset, movement_ids);
      return { ok: true };
    },
    async investment_movements_list(input) {
      const { from, to, asset, kind, limit } = input as { from: string; to: string; asset?: string; kind?: string; limit: number };
      const { assets, movements } = await investments.snapshot();
      const names = new Map(assets.map((a) => [a.id, a.name]));
      const { total, rows } = latest(movements.filter((m) => m.date >= from && m.date <= to && (!asset || m.asset_id === asset) && (!kind || m.kind === kind)), limit);
      return { total, movements: rows.map((m) => ({ ...publicMovement(m), asset_name: names.get(m.asset_id) })) };
    },
    async investment_movements_create(input) {
      const { movements, allow_duplicates } = input as { movements: object[]; allow_duplicates: boolean };
      const drafts = movements.map((m) => columns(m) as unknown as InvestmentMovementDraft);
      const { snap, assets, accounts } = await refs();
      drafts.forEach((d, i) => {
        const problem = problemOf(d, assets, accounts);
        if (problem) throw refuse(`Item ${i + 1}: ${problem}. Nada foi gravado.`);
      });
      const split = allow_duplicates
        ? { fresh: drafts.map((_, i) => i), duplicates: [] }
        : splitDuplicateMovements(
            drafts.map((d) => ({ asset_id: d.asset_id, kind: d.kind, amount_cents: d.amount_cents, date: d.date, account_id: d.account_id ?? null })),
            await repos.transactions.listRange(spanOf(drafts.map((d) => d.date))),
            snap.movements,
          );
      const created = split.fresh.length ? await investments.addMovements(split.fresh.map((i) => drafts[i]!)) : [];
      return { created: created.map(publicMovement), duplicates: split.duplicates.map((d) => ({ item: movements[d.index], existing: d.existing })) };
    },
    async investment_movement_update(input) {
      const { movement, ...rest } = input as { movement: string } & Record<string, unknown>;
      return publicMovement(await investments.updateMovement(movement, columns(rest) as InvestmentMovementPatch));
    },
    async investment_movement_trash(input) {
      await investments.removeMovement((input as { movement: string }).movement);
      return { ok: true };
    },
    async investment_movement_restore(input) {
      await investments.restoreMovement((input as { movement: string }).movement);
      return { ok: true };
    },
  };
}
