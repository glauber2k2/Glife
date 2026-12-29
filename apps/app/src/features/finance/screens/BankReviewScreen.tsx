// Revisar do banco (protótipo v2, `is.revisar`): a fila do que veio do banco e ainda não virou lançamento. Nada aqui mexe em saldo, fatura ou orçamento até confirmar.
import { addDays, plannedItems, type IsoDate, type PlannedItem, type Transaction } from '@glife/domain/finance';
import { findExistingInstallment, matchPlanned, prefillFromImport, type BankAccountLink, type BankImport, type EntryPrefill } from '@glife/domain/openfinance';
import { router } from 'expo-router';
import { Check, CircleCheck, CircleHelp, RefreshCw, SlidersHorizontal, Undo2, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { BackHeader, Button, Card, ListGroup, ModuleIcon, OverflowMenu, Reveal, Screen, SectionHeader, Text, makeStyles, useToast, type OverflowMenuItem, Block, Columns } from '@/shared/ui';

import { categoryHue, categoryIcon } from '../components/categories';
import { dm, relativeDay, todayIso } from '../components/format';
import { NewEntrySheet } from '../components/NewEntrySheet';
import { ActionSheetList, FinanceRow, InfoNote } from '../components/kit';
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
  const [undoing, setUndoing] = useState<BankImport | null>(null);
  const [busy, setBusy] = useState(false);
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
  const installments = rows.filter((r) => r.installment);
  const suggested = rows.filter((r) => r.suggestion && !r.installment);
  const queue = rows.filter((r) => !r.suggestion && !r.installment);
  // Parcela 2 de N em diante nunca entra no lote rápido: sem a 1ª lançada aqui, pede revisão.
  const ready = queue.filter((r) => r.prefill.categoryId && r.accountId && !((r.imp.installment_index ?? 1) > 1));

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

  const bulk = async () => {
    setBusy(true);
    await actions.launchMany(ready.map((r) => ({ imp: r.imp, form: formFromPrefill(r.prefill, r.accountId!) })));
    setBusy(false);
  };

  const pullAll = async () => {
    if (!of.client) return;
    const live = of.connections.filter((c) => c.status !== 'disconnected');
    try {
      let imported = 0;
      for (const c of live) imported += (await of.client.pull(c.id)).imported;
      toast({ message: imported ? `${imported} novas para revisar` : 'Nada novo do banco por enquanto' });
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Não deu para buscar agora.' });
    }
  };
  const menu: OverflowMenuItem[] = [
    { label: 'Buscar agora', icon: RefreshCw, onPress: () => void pullAll() },
    { label: 'Ajustes do Open Finance', icon: SlidersHorizontal, onPress: () => router.push('/financas/ajustes') },
  ];
  const signedOf = (imp: BankImport) => signed(imp.direction === 'debit' ? -imp.amount_cents : imp.amount_cents);
  const visualOf = (categoryId: string | null | undefined) => {
    const c = categoryId ? data.categories.find((x) => x.id === categoryId) : undefined;
    return { icon: c ? categoryIcon(c.icon) : CircleHelp, hue: c ? categoryHue(c.color) : undefined, name: c?.name ?? null };
  };
  const sameValue = suggested.every((r) => r.suggestion!.amount_cents === r.imp.amount_cents);
  const newest = [...queue].sort((a, b) => (a.imp.date < b.imp.date ? 1 : a.imp.date > b.imp.date ? -1 : 0));

  const note = (
        <InfoNote>
          Marco como pago sozinho só quando o valor é exatamente o previsto e há um único previsto parecido na mesma conta. Pagamento de
          fatura e transferência entre suas contas: descarte, ou deixe o Glife reconhecer quando houver previsto.
        </InfoNote>
  );

  return (
    <Screen
      header={
        <BackHeader
          title="Revisar do banco"
          subtitle={`${bankName} · ${lastSyncLabel(of.connections.map((c) => c.last_sync_at))}`}
          fallback="/financas"
          right={<OverflowMenu label="Mais opções de Revisar" items={menu} />}
        />
      }
      footer={
        ready.length > 0 ? (
          <Button
            label={`Lançar ${ready.length} ${ready.length === 1 ? 'movimentação' : 'movimentações'}`}
            haptic
            fullWidth
            loading={busy}
            onPress={() => void bulk()}
          />
        ) : undefined
      }
    >
      <Columns
 side={of.recentAuto.length > 0 && <Reveal>
{of.recentAuto.length > 0 && (
          <Block>
            <SectionHeader title="Pagos automaticamente · 7 dias" meta="Desfazer em ⋯" />
            <ListGroup still>
              {of.recentAuto.map((imp) => {
                const tx = data.transactions.find((x) => x.id === imp.transaction_id);
                const link = of.links.find((l) => l.id === imp.link_id) ?? null;
                const v = visualOf(tx?.category_id);
                return (
                  <FinanceRow
                    key={imp.id}
                    icon={v.icon}
                    hue={v.hue}
                    title={tx?.description || 'Previsto'}
                    meta={`${sourceOf(bankName, link, imp.date)} · igual ao previsto`}
                    value={signedOf(imp)}
                    valueTone="muted"
                    onMore={() => setUndoing(imp)}
                  />
                );
              })}
            </ListGroup>
          </Block>
        )}
        {note}
      </Reveal>}
>
<Reveal>

        {rows.length === 0 && (
          <Card>
            <View style={s.done}>
              <ModuleIcon icon={CircleCheck} tone="tonal" />
              <Text variant="emphasis">Tudo revisado</Text>
              <Text variant="small" tone="tertiary" style={s.center}>
                Quando o banco mandar algo novo, eu aviso.
              </Text>
            </View>
          </Card>
        )}

        {installments.length > 0 && (
          <Block>
            <SectionHeader title="Parcela já lançada" meta={`${installments.length}`} />
            <ListGroup still>
              {installments.map((r) => (
                <ReviewRow
                  key={r.imp.id}
                  icon={Check}
                  title={`${r.installment!.description || r.prefill.description} · ${r.imp.installment_index} de ${r.imp.installment_count}`}
                  meta={`Já na fatura · ${sourceOf(bankName, r.link, r.imp.date)}`}
                  value={signed(-r.imp.amount_cents)}
                >
                  <Button label="É essa" size="sm" variant="secondary" onPress={() => void actions.linkExisting(r.imp, r.installment!.id, r.prefill.description)} />
                  <Button label="Não é" size="sm" variant="neutral" onPress={() => setOpen(r)} />
                </ReviewRow>
              ))}
            </ListGroup>
          </Block>
        )}

        {suggested.length > 0 && (
          <Block>
            <SectionHeader title="Parece um previsto" meta={sameValue ? 'igual ao valor' : `${suggested.length} ${suggested.length === 1 ? 'item' : 'itens'}`} />
            <ListGroup still>
              {suggested.map((r) => {
                const sug = r.suggestion!;
                const diff = r.imp.amount_cents - sug.amount_cents;
                const v = visualOf(sug.category_id);
                return (
                  <ReviewRow
                    key={r.imp.id}
                    icon={v.icon}
                    hue={v.hue}
                    title={`${sug.description || 'Previsto'}?`}
                    meta={`${diff === 0 ? 'Igual ao previsto' : `${money(Math.abs(diff))} ${diff > 0 ? 'a mais' : 'a menos'} que o previsto`} · ${dm(r.imp.date)}`}
                    value={signedOf(r.imp)}
                  >
                    <Button label="É esse, marcar pago" size="sm" variant="secondary" onPress={() => void actions.confirmPlanned(r.imp, sug)} />
                    <Button label="Não é" size="sm" variant="neutral" onPress={() => setOpen(r)} />
                  </ReviewRow>
                );
              })}
            </ListGroup>
          </Block>
        )}

        {newest.length > 0 && (
          <Block>
            <SectionHeader title="Para revisar" meta={`${newest.length} ${newest.length === 1 ? 'nova' : 'novas'}`} />
            <ListGroup still>
              {newest.map((r) => {
                const v = visualOf(r.prefill.categoryId);
                return (
                  <ReviewRow
                    key={r.imp.id}
                    icon={v.icon}
                    hue={v.hue}
                    title={r.prefill.description}
                    meta={`${dm(r.imp.date)} · ${r.imp.description_raw}${r.imp.installment_count ? ` · ${r.imp.installment_index} de ${r.imp.installment_count}` : ''}`}
                    value={signedOf(r.imp)}
                    onPress={() => setOpen(r)}
                    hint={v.name && r.accountId ? `Vai como ${v.name}` : 'Sem categoria · toque para completar'}
                  >
                    <Button label="Descartar" size="sm" variant="neutral" onPress={() => void actions.discard(r.imp, r.prefill.description)} />
                  </ReviewRow>
                );
              })}
            </ListGroup>
          </Block>
        )}

          {of.recentAuto.length === 0 && note}
        </Reveal>
</Columns>

      <ActionSheetList
        visible={!!undoing}
        title="Pago automaticamente"
        subtitle={undoing ? `${signedOf(undoing)} · ${dm(undoing.date)}` : undefined}
        actions={[{ label: 'Desfazer e revisar', icon: Undo2, onPress: () => { const imp = undoing; setUndoing(null); if (imp) void undoAuto(imp); } }]}
        onClose={() => setUndoing(null)}
      />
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

/** Linha de revisão (protótipo v2): ícone, título, meta e valor; embaixo, recuado, a dica e os botões. */
function ReviewRow({
  icon,
  hue,
  title,
  meta,
  value,
  hint,
  onPress,
  children,
}: {
  icon: LucideIcon;
  hue?: number;
  title: string;
  meta: string;
  value: string;
  hint?: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  const s = useStyles();
  const top = (
    <View style={s.rowTop}>
      <ModuleIcon icon={icon} hue={hue} tone={hue === undefined ? 'neutral' : 'module'} />
      <View style={s.flex}>
        <Text variant="item" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Text variant="amount" numeric>
        {value}
      </Text>
    </View>
  );
  return (
    <View style={s.row}>
      {onPress ? (
        <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}>
          {top}
        </Pressable>
      ) : (
        top
      )}
      <View style={s.rowBottom}>
        {hint ? (
          <Text variant="micro" tone="tertiary" style={s.flex} numberOfLines={2}>
            {hint}
          </Text>
        ) : null}
        {children}
      </View>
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
  flex: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  center: { textAlign: 'center' },
  done: { alignItems: 'center', gap: t.space[2], paddingVertical: t.space[4] },
  row: { gap: t.space[2.5], paddingVertical: t.space[3.5] },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  rowBottom: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingLeft: t.size.rowInsetIcon, flexWrap: 'wrap' },
}));
