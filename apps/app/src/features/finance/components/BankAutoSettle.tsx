// Sem tela: quando chegam movimentações do banco (pelo sync) e os dados de Finanças estão carregados, paga sozinho o que
// bate exatamente com um previsto e avisa no celular (pagos ou fila nova). Montado dentro do FinanceProvider com sessão.
import { addDays, invoiceSummary, plannedItems, suggestInvoiceToPay } from '@glife/domain/finance';
import type { OpenInvoice } from '@glife/domain/openfinance';
import { useEffect, useRef } from 'react';

import type { ImmediateNotice } from '@/shared/lib/notices/types';

import { useFinance } from '../hooks/FinanceData';
import { useOpenFinance } from '../hooks/OpenFinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useOccurrences } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { bankNoticeFor, runAutoSettle } from '../hooks/bankAutoSettle';
import { todayIso } from './format';
import { enableBankBackgroundCheck } from '../data/bankBackgroundTask';
import { unseenSince } from '../data/bankBackgroundCheck';
import { createLatestRunner, type LatestRunner } from '../hooks/latestRunner';

export function BankAutoSettle({ notify }: { notify: ((n: ImmediateNotice) => Promise<void>) | null }) {
  const of = useOpenFinance();
  const { data } = useFinance();
  const { settle, payInvoice } = useFinanceActions();
  const { money } = useMoneyFormat();
  const today = todayIso();
  const occurrences = useOccurrences(addDays(today, 10));
  const tried = useRef(new Set<string>());
  const key = of?.pending.map((p) => p.id).join(',') ?? '';
  const watchBank = !!of?.prefs.notify && !!of?.connections.some((c) => c.status !== 'disconnected');

  // Conferência com o app fechado: só com banco conectado e avisos ligados.
  useEffect(() => {
    if (of?.loaded) void enableBankBackgroundCheck(watchBank);
  }, [watchBank, of?.loaded]);

  // Uma execução por vez; um lote que chega no meio roda logo depois (nada se perde).
  const run = async () => {
    if (!of || !of.loaded || !data) return;
    const fresh = of.pending.filter((p) => !tried.current.has(p.id));
    if (fresh.length === 0) return;
    const store = of.prefsStore;
    for (const p of fresh) tried.current.add(p.id);
    const cards = data.accounts.filter((a) => a.kind === 'credit_card' && !a.archived);
    const invoices: OpenInvoice[] = cards.flatMap((card) => {
      const month = suggestInvoiceToPay(card, data.transactions, today);
      if (!month) return [];
      const sum = invoiceSummary(card, month, data.transactions, today, occurrences);
      return [{ cardId: card.id, month, remaining: sum.remaining, paymentAccountId: card.payment_account_id }];
    });
    const { paid } = of.prefs.autoPay
      ? await runAutoSettle({
          pending: fresh,
          links: of.links,
          planned: plannedItems(data.transactions, occurrences),
          invoices,
          settle: async (item, changes) => {
            await settle(item, 'confirmed', changes);
            return item.transactionId ?? item.key;
          },
          payInvoice: (p) => payInvoice(p),
          resolve: (id, status, txId) => of.repo.resolve(id, status, txId),
        })
      : { paid: [] };

    // Aviso: só o que chegou depois do último aviso (na primeira vez, só marca o ponto de partida).
    const last = await (store?.lastNotified() ?? Promise.resolve(null));
    const paidIds = new Set(paid.map((p) => p.imp.id));
    // Instante, não texto: o sync traz o formato do Postgres e o último aviso fica em ISO.
    const { unseen: newer, newestIso } = unseenSince(fresh, last ?? '1970-01-01T00:00:00.000Z');
    const unseen = last === null ? [] : newer.filter((p) => !paidIds.has(p.id));
    if (newestIso) await store?.setLastNotified(newestIso);
    const bankName = of.connections.find((c) => c.status !== 'disconnected')?.bank_name ?? 'banco';
    const notice = of.prefs.notify ? bankNoticeFor({ paid, fresh: unseen, bankName, money }) : null;
    if (notice && notify) await notify(notice).catch((e) => console.warn('Falha ao avisar', e));
  };
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });
  const runner = useRef<LatestRunner | null>(null);
  const ready = !!of?.loaded && data !== null;
  useEffect(() => {
    if (!ready || !key) return;
    runner.current ??= createLatestRunner(() => runRef.current());
    runner.current.request(key);
  }, [key, ready]);

  return null;
}
