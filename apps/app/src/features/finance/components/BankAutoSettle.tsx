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

export function BankAutoSettle({ notify }: { notify: ((n: ImmediateNotice) => Promise<void>) | null }) {
  const of = useOpenFinance();
  const { data } = useFinance();
  const { settle, payInvoice } = useFinanceActions();
  const { money } = useMoneyFormat();
  const today = todayIso();
  const occurrences = useOccurrences(addDays(today, 10));
  const busy = useRef(false);
  const tried = useRef(new Set<string>());
  const key = of?.pending.map((p) => p.id).join(',') ?? '';
  const watchBank = !!of?.prefs.notify && !!of?.connections.some((c) => c.status !== 'disconnected');

  // Conferência com o app fechado: só com banco conectado e avisos ligados.
  useEffect(() => {
    if (of?.loaded) void enableBankBackgroundCheck(watchBank);
  }, [watchBank, of?.loaded]);

  useEffect(() => {
    if (!of || !of.loaded || !data || busy.current || !key) return;
    const fresh = of.pending.filter((p) => !tried.current.has(p.id));
    if (fresh.length === 0) return;
    busy.current = true;
    const store = of.prefsStore;
    void (async () => {
      try {
        for (const p of fresh) tried.current.add(p.id);
        const skip = new Set(await (store?.noAuto() ?? Promise.resolve([])));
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
              skip,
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
        const newest = fresh.map((p) => p.created_at).sort().at(-1) ?? null;
        const unseen = last === null ? [] : fresh.filter((p) => !paidIds.has(p.id) && p.created_at > last);
        if (newest && (last === null || newest > last)) await store?.setLastNotified(newest);
        const bankName = of.connections.find((c) => c.status !== 'disconnected')?.bank_name ?? 'banco';
        const notice = of.prefs.notify ? bankNoticeFor({ paid, fresh: unseen, bankName, money }) : null;
        if (notice && notify) await notify(notice).catch((e) => console.warn('Falha ao avisar', e));
      } finally {
        busy.current = false;
      }
    })();
    // A chave muda quando a fila muda; o resto é lido no momento.
  }, [key, of?.loaded, data !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
