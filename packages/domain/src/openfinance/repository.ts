// Contrato do repositório da fila do banco no aparelho. A fila é escrita pelo servidor; o app só a resolve.
import type { Unsubscribe } from '../core/repository.ts';
import type { BankAccountLink, BankConnection, BankImport, MerchantRule } from './model.ts';

export type ResolvedStatus = 'launched' | 'discarded' | 'auto_paid';

export interface OpenFinanceRepository {
  connections(): Promise<BankConnection[]>;
  links(): Promise<BankAccountLink[]>;
  /** Pendentes, da data mais nova para a mais antiga. */
  pending(): Promise<BankImport[]>;
  /** Pagas sozinhas desde `sinceIso` (resolved_at), mais recentes primeiro. */
  recentAuto(sinceIso: string): Promise<BankImport[]>;
  rules(): Promise<MerchantRule[]>;
  /** Chama `listener` agora e a cada mudança em qualquer tabela do Open Finance. */
  watch(listener: () => void, onError?: (e: unknown) => void): Unsubscribe;
  /** Só resolve o que está pendente (senão RepositoryError 'conflict'). */
  resolve(id: string, status: ResolvedStatus, transactionId: string | null): Promise<void>;
  /** Volta para a fila. `blockAuto`: desfez um pago automaticamente, não pagar sozinho de novo (vale em todo aparelho). */
  reopen(id: string, opts?: { blockAuto?: boolean }): Promise<void>;
  upsertRule(merchantKey: string, categoryId: string | null, description: string): Promise<MerchantRule>;
  removeRule(id: string): Promise<void>;
  disconnect(connectionId: string): Promise<void>;
}
