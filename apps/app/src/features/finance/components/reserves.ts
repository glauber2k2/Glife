// Regras da folha Guardar/Resgatar/Rendimento das caixinhas (protótipo v2, folha `guardar`).
import type { ReserveMovementKind } from '@glife/domain/finance';

export interface ReserveMoveDraft {
  kind: ReserveMovementKind;
  cents: number | null;
  /** saldo atual da caixinha */
  reserveBalance: number;
  /** conta de origem (guardar) ou destino (resgatar); rendimento não usa */
  accountId: string | null;
}

/** O que falta para registrar o movimento, ou `null` quando está pronto. */
export function reserveMoveProblem(d: ReserveMoveDraft, money: (cents: number) => string): string | null {
  if (!d.cents || d.cents <= 0) return 'Informe o valor';
  if (d.kind !== 'income' && !d.accountId) return 'Escolha a conta';
  if (d.kind === 'withdrawal' && d.cents > d.reserveBalance) return `A caixinha tem só ${money(d.reserveBalance)}`;
  return null;
}
