// Protótipo "Para revisar" (docs/prototipos/open-finance, tela of-revisar): a fila do que veio do banco e ainda não
// virou lançamento. Nada aqui mexe em saldo, fatura ou orçamento até confirmar.
import { addDays, plannedItems, type IsoDate, type PlannedItem, type Transaction } from '@glife/domain/finance';
import { findExistingInstallment, matchPlanned, prefillFromImport, type BankAccountLink, type BankImport, type EntryPrefill } from '@glife/domain/openfinance';
import { Check, CircleHelp, Info, Pencil, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AIInsight, BackHeader, Button, EmptyState, IconButton, ProgressBar, Reveal, Screen, Tag, Text, makeStyles, useToast } from '@/shared/ui';

import { categoryHue, categoryIcon } from '../components/categories';
import { dm, relativeDay, todayIso } from '../components/format';
import { NewEntrySheet } from '../components/NewEntrySheet';
import { Block, BlockHeader, Disc, MoneyRow } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useOccurrences } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { useOpenFinance } from '../hooks/OpenFinanceData';
import { formFromPrefill, useBankImportActions } from '../hooks/useBankImportActions';
import { undoAutoPaid } from '../hooks/bankAutoSettle';

interface Row {
  imp: BankImport;
  link: BankAccountLink | null;
  accountId: string | null;
  prefill: EntryPrefill;
  suggestion: PlannedItem | null;
  /** parcela 2 de N em diante que já está lançada no cartão */
  installment: Transaction | null;
}

const KIND_LABEL = { checking: 'Conta', savings: 'Poupança', credit_card: 'Cartão' } as const;
const sourceOf = (bank: string, link: BankAccountLink | null, date: IsoDate) =>
  `${link ? `${KIND_LABEL[link.kind]} ${bank}${link.number_hint ? ` •• ${link.number_hint}` : ''}` : bank} · ${dm(date)}`;

export function BankReviewScreen() {
  const today = todayIso();
  const s = useStyles();
  const toast = useToast();
  const { signed, money } = useMoneyFormat();
  const of = useOpenFinance();
  const { data, repos } = useFinance();
  const occurrences = useOccurrences(addDays(today, 10));
  const actions = useBankImportActions();
  const [open, setOpen] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  // Quantas havia ao abrir: a barra mostra o progresso desta revisão.
  const [start, setStart] = useState<number | null>(null);
  const loadedCount = of?.loaded ? of.pending.length : null;
  // Ajuste durante a renderização (padrão do React para estado derivado de props), sem efeito em cascata.
  if (loadedCount !== null && (start === null || loadedCount > start)) setStart(loadedCount);
  if (!of || !data) return <Screen>{null}</Screen>;

  const bankName = of.connections.find((c) => c.status !== 'disconnected')?.bank_name ?? 'banco';
  const planned = plannedItems(data.transactions, occurrences);
  const rows: Row[] = of.pending.map((imp) => {
    const link = of.links.find((l) => l.id === imp.link_id) ?? null;
    const accountId = link?.account_id ?? null;
    const match = accountId ? matchPlanned(imp, accountId, planned, []) : ({ kind: 'none' } as const);
    return {
      imp,
      link,
      accountId,
      prefill: prefillFromImport(imp, link, of.rules, data.categories),
      suggestion: match.kind === 'suggest' || match.kind === 'auto' ? match.item : null,
      installment: accountId ? findExistingInstallment(imp, accountId, data.transactions) : null,
    };
  });
  const initial = Math.max(start ?? rows.length, rows.length);
  const installments = rows.filter((r) => r.installment);
  const suggested = rows.filter((r) => r.suggestion && !r.installment);
  const queue = rows.filter((r) => !r.suggestion && !r.installment);
  // Parcela 2 de N em diante nunca entra no lote rápido: sem a 1ª lançada aqui, pede revisão.
  const ready = queue.filter((r) => r.prefill.categoryId && r.accountId && !((r.imp.installment_index ?? 1) > 1));
  const total = rows.reduce((sum, r) => sum + (r.imp.direction === 'debit' ? -r.imp.amount_cents : r.imp.amount_cents), 0);

  const byDay = new Map<IsoDate, Row[]>();
  for (const r of queue) byDay.set(r.imp.date, [...(byDay.get(r.imp.date) ?? []), r]);
  const dayTitle = (d: IsoDate) => relativeDay(d, today) ?? dm(d);

  const undoAuto = async (imp: BankImport) => {
    const tx = data.transactions.find((x) => x.id === imp.transaction_id) ?? null;
    try {
      await undoAutoPaid(
        {
          remove: (id) => repos.transactions.remove(id),
          toPlanned: async (id) => {
            await repos.transactions.update(id, { status: 'planned' });
          },
          reopen: (id, opts) => of.repo.reopen(id, opts),
        },
        imp,
        tx,
      );
      toast({ message: 'Voltou para revisar. Não pago mais esta sozinho.' });
    } catch (e) {
      console.warn('Falha ao desfazer o pago automaticamente', e);
      toast({ message: 'Não foi possível desfazer agora.' });
    }
  };

  const quick = (r: Row) => {
    if (!r.prefill.categoryId || !r.accountId || (r.imp.installment_index ?? 1) > 1) {
      setOpen(r);
      return;
    }
    void actions.launchMany([{ imp: r.imp, form: formFromPrefill(r.prefill, r.accountId) }]);
  };
  const bulk = async () => {
    setBusy(true);
    await actions.launchMany(ready.map((r) => ({ imp: r.imp, form: formFromPrefill(r.prefill, r.accountId!) })));
    setBusy(false);
  };

  return (
    <Screen>
      <BackHeader
        title="Para revisar"
        subtitle={`${bankName} · ${lastSyncLabel(of.connections.map((c) => c.last_sync_at))}`}
        fallback="/financas"
        right={<IconButton icon={Info} label="Como funciona" onPress={() => toast({ message: 'O banco atualiza uma vez por dia. Nada entra no saldo até você confirmar.' })} />}
      />
      <Reveal>
        {rows.length === 0 ? (
          <Block>
            <EmptyState
              title="Tudo revisado"
              message={`O que veio do ${bankName} já está em Finanças. A próxima atualização do banco chega em até um dia.`}
              mood="feliz"
            />
          </Block>
        ) : (
          <View style={s.hero}>
            <View style={s.heroTop}>
              <View style={s.flex}>
                <Text variant="caption" tone="inverseMuted">
                  Esperando você
                </Text>
                <View style={s.countRow}>
                  <Text variant="display" tone="inverseAccent" numeric>
                    {rows.length}
                  </Text>
                  <Text variant="small" tone="inverseMuted">
                    {rows.length === 1 ? 'movimentação' : 'movimentações'}
                  </Text>
                </View>
              </View>
              <Tag label={bankName} tone="neutral" />
            </View>
            <ProgressBar value={initial ? (initial - rows.length) / initial : 0} tone="accent" thickness="thin" label="Revisadas" />
            <Text variant="caption" tone="inverseMuted" numeric>
              {initial - rows.length} de {initial} revisadas · {signed(total)} no total
            </Text>
            {ready.length > 0 && (
              <View style={s.heroAction}>
                <Button
                  label={`Lançar ${ready.length === 1 ? 'a' : `as ${ready.length}`} com sugestão`}
                  icon={Sparkles}
                  size="sm"
                  variant="inverse"
                  loading={busy}
                  onPress={() => void bulk()}
                />
              </View>
            )}
          </View>
        )}

        {installments.length > 0 && (
          <Block>
            <BlockHeader title="Parcela já lançada" />
            {installments.map((r, i) => (
              <View key={r.imp.id} style={[s.item, i > 0 && s.divider]}>
                <MoneyRow
                  leading={<Disc icon={Check} />}
                  title={`${r.installment!.description || r.prefill.description} · ${r.imp.installment_index} de ${r.imp.installment_count}`}
                  meta={<Raw text={r.imp.description_raw} sub={sourceOf(bankName, r.link, r.imp.date)} />}
                  amount={signed(-r.imp.amount_cents)}
                />
                <AIInsight text={`Você já lançou esta compra em ${r.imp.installment_count} parcelas. Esta é a ${r.imp.installment_index}ª, que já está na fatura.`} />
                <View style={s.actions}>
                  <Button label="É essa" icon={Check} size="sm" onPress={() => void actions.linkExisting(r.imp, r.installment!.id, r.prefill.description)} />
                  <Button label="Não é" size="sm" variant="neutral" onPress={() => setOpen(r)} />
                </View>
              </View>
            ))}
          </Block>
        )}

        {suggested.length > 0 && (
          <Block>
            <BlockHeader title="Parece um previsto" />
            {suggested.map((r, i) => (
              <View key={r.imp.id} style={[s.item, i > 0 && s.divider]}>
                <MoneyRow
                  leading={<Disc icon={categoryIcon(data.categories.find((c) => c.id === r.suggestion!.category_id)?.icon)} hue={categoryHue(data.categories.find((c) => c.id === r.suggestion!.category_id)?.color)} />}
                  title={`${r.suggestion!.description || 'Previsto'}?`}
                  meta={<Raw text={r.imp.description_raw} sub={sourceOf(bankName, r.link, r.imp.date)} />}
                  amount={signed(r.imp.direction === 'debit' ? -r.imp.amount_cents : r.imp.amount_cents)}
                  amountSub={{ text: `${money(r.suggestion!.amount_cents)} previsto`, tone: 'tertiary' }}
                />
                <AIInsight
                  text={
                    r.suggestion!.amount_cents === r.imp.amount_cents
                      ? `Parece ${r.suggestion!.description || 'um previsto'}, para ${dm(r.suggestion!.date)}. Há mais de um parecido, então perguntei antes.`
                      : `Parece ${r.suggestion!.description || 'um previsto'}, para ${dm(r.suggestion!.date)}. Veio ${money(Math.abs(r.imp.amount_cents - r.suggestion!.amount_cents))} ${r.imp.amount_cents > r.suggestion!.amount_cents ? 'a mais' : 'a menos'}, então não marquei sozinho.`
                  }
                />
                <View style={s.actions}>
                  <Button label="É esse, marcar pago" icon={Check} size="sm" onPress={() => void actions.confirmPlanned(r.imp, r.suggestion!)} />
                  <Button label="Não é" size="sm" variant="neutral" onPress={() => setOpen(r)} />
                </View>
              </View>
            ))}
          </Block>
        )}

        {[...byDay.entries()].map(([day, list]) => (
          <Block key={day}>
            <BlockHeader title={dayTitle(day)} />
            {list.map((r, i) => {
              const cat = data.categories.find((c) => c.id === r.prefill.categoryId);
              return (
                <View key={r.imp.id} style={[s.item, i > 0 && s.divider]}>
                  <MoneyRow
                    leading={cat ? <Disc icon={categoryIcon(cat.icon)} hue={categoryHue(cat.color)} /> : <Disc icon={CircleHelp} muted />}
                    title={r.prefill.description}
                    meta={<Raw text={r.imp.description_raw} sub={sourceOf(bankName, r.link, r.imp.date) + (r.imp.installment_count ? ` · ${r.imp.installment_index} de ${r.imp.installment_count}` : '')} />}
                    amount={signed(r.imp.direction === 'debit' ? -r.imp.amount_cents : r.imp.amount_cents)}
                    amountSub={cat ? { text: cat.name, tone: 'tertiary' } : { text: 'Sem categoria', tone: 'warning' }}
                    onPress={() => setOpen(r)}
                  />
                  <View style={s.actions}>
                    <Button
                      label={cat && r.accountId ? 'Lançar' : 'Completar'}
                      icon={cat && r.accountId ? Check : Pencil}
                      size="sm"
                      variant="secondary"
                      onPress={() => quick(r)}
                    />
                    <Button label="Descartar" size="sm" variant="neutral" onPress={() => void actions.discard(r.imp, r.prefill.description)} />
                  </View>
                </View>
              );
            })}
          </Block>
        ))}
        {of.recentAuto.length > 0 && (
          <Block>
            <BlockHeader title="Pagos automaticamente · 7 dias" />
            {of.recentAuto.map((imp, i) => {
              const tx = data.transactions.find((x) => x.id === imp.transaction_id);
              const link = of.links.find((l) => l.id === imp.link_id) ?? null;
              return (
                <MoneyRow
                  key={imp.id}
                  divider={i > 0}
                  leading={<Disc icon={Check} hue={categoryHue(data.categories.find((c) => c.id === tx?.category_id)?.color)} />}
                  title={tx?.description || 'Previsto'}
                  meta={`${sourceOf(bankName, link, imp.date)} · igual ao previsto`}
                  amount={signed(imp.direction === 'debit' ? -imp.amount_cents : imp.amount_cents)}
                  trailing={<Button label="Desfazer" size="sm" variant="ghost" onPress={() => void undoAuto(imp)} />}
                />
              );
            })}
            <Text variant="caption" tone="tertiary">
              Marco como pago só quando o valor é exatamente o previsto e existe um único previsto compatível na mesma conta.
            </Text>
          </Block>
        )}
        {rows.length > 0 && (
          <Text variant="caption" tone="tertiary" style={s.footnote}>
            Pagamento da fatura e transferência entre suas contas: descarte, ou deixe o Glife reconhecer quando houver previsto.
          </Text>
        )}
      </Reveal>

      <NewEntrySheet
        visible={!!open}
        onClose={() => setOpen(null)}
        today={today}
        preset={
          open
            ? {
                bank: {
                  prefill: open.prefill,
                  bankName,
                  sourceLabel: sourceOf(bankName, open.link, open.imp.date),
                  rememberDefault: of.prefs.learn,
                  onSaved: (created, form, remember) => actions.launch(open.imp, created, form, remember),
                  onDiscard: () => {
                    const r = open;
                    setOpen(null);
                    void actions.discard(r.imp, r.prefill.description);
                  },
                },
              }
            : undefined
        }
      />
    </Screen>
  );
}

function Raw({ text, sub }: { text: string; sub: string }) {
  return (
    <View>
      <Text variant="mono" tone="tertiary" numberOfLines={1}>
        {text}
      </Text>
      <Text variant="caption" tone="tertiary" numberOfLines={1}>
        {sub}
      </Text>
    </View>
  );
}

/** "atualizado hoje, 06:12" pela conexão mais recente. */
export function lastSyncLabel(stamps: readonly (string | null)[], now: Date = new Date()): string {
  const last = stamps.filter((x): x is string => !!x).sort().at(-1);
  if (!last) return 'aguardando a primeira atualização';
  const d = new Date(last);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = todayIso(d);
  const rel = relativeDay(day, todayIso(now));
  return `atualizado ${rel ? rel.toLowerCase() : dm(day)}, ${time}`;
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  hero: {
    backgroundColor: t.colors.inverse,
    borderRadius: t.radius.card,
    padding: t.space[5],
    gap: t.space[3],
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[3] },
  countRow: { flexDirection: 'row', alignItems: 'baseline', gap: t.space[2] },
  heroAction: { flexDirection: 'row' },
  item: { gap: t.space[2], paddingVertical: t.space[2] },
  divider: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  actions: { flexDirection: 'row', gap: t.space[2], flexWrap: 'wrap', paddingLeft: t.size.moduleIcon + t.space[3] },
  footnote: { paddingHorizontal: t.space[1] },
}));
