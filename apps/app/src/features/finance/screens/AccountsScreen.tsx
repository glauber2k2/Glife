// Contas e cartões (protótipo v2, `is.contas`): Em contas · Faturas a pagar, saldo de cada conta, fatura atual de
// cada cartão, "…" com ver extrato, editar, ajustar saldo e arquivar, as arquivadas ("Reativar") e o modo "Ordenar".
import { accountBalance, addMonths, lastDayOf, monthOf, monthOverview, type Account } from '@glife/domain/finance';
import { router } from 'expo-router';
import { ArrowUpDown, Archive, Check, CreditCard, Eye, EyeOff, Pencil, Plus, Receipt, Scale } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useSplit, useSplitItems } from '@/shared/navigation/Split';

import { MoneyFade, useMoneyVisibility } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Button, EmptyState, ListGroup, OverflowMenu, Reveal, Screen, SectionHeader, useToast, type OverflowMenuItem, Block } from '@/shared/ui';

import { BalanceAdjustSheet } from '../components/BalanceAdjustSheet';
import { ACCOUNT_KIND_LABEL, accountIcon } from '../components/categories';
import { failureReason } from '../components/errors';
import { todayIso } from '../components/format';
import { ActionSheetList, FinanceRow, InfoNote, StatPair, type SheetAction } from '../components/kit';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { FlashRow, OrderArrows } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { invoiceTitle, useOccurrences } from '../hooks/useFlows';
import { useOrdering } from '../hooks/useOrdering';

export function AccountsScreen() {
  const { money, balance, toneOf } = useMoneyFormat();
  const { hidden, toggle: toggleHidden } = useMoneyVisibility();
  const toast = useToast();
  const today = todayIso();
  const month = monthOf(today);
  const { data } = useFinance();
  const { reorderAccounts, archiveAccount, unarchiveAccount } = useFinanceActions();
  const occurrences = useOccurrences(lastDayOf(addMonths(month, 1)));
  const overview = useMemo(() => (data ? monthOverview(data, occurrences, today, month) : null), [data, occurrences, today, month]);
  const [ordering, setOrdering] = useState(false);
  const [menuFor, setMenuFor] = useState<Account | null>(null);
  const [adjusting, setAdjusting] = useState<Account | null>(null);
  const [flash, setFlash] = useState<{ id: string; n: number }>({ id: '', n: 0 });
  const allIds = useMemo(() => (data?.accounts ?? []).filter((a) => !a.is_reserve).map((a) => a.id), [data]);
  const order = useOrdering(allIds, reorderAccounts, (e) => {
    console.warn('Falha ao reordenar as contas', e);
    toast({ message: `Não foi possível salvar a ordem: ${failureReason(e)}` });
  });

  const split = useSplit('account');
  const shown = split?.selected;
  useSplitItems((data?.accounts ?? []).filter((a) => a.deleted_at === null && !a.is_reserve && !a.archived).sort((a, b) => Number(a.kind === 'credit_card') - Number(b.kind === 'credit_card')).map((a) => a.id));

  if (!data || !overview) return <Screen>{null}</Screen>;

  const live = data.accounts.filter((a) => a.deleted_at === null && !a.is_reserve);
  const banks = order.sort(live.filter((a) => !a.archived && a.kind !== 'credit_card'));
  const cards = order.sort(live.filter((a) => !a.archived && a.kind === 'credit_card'));
  const archived = live.filter((a) => a.archived);
  const balanceOf = (a: Account) => accountBalance(a, data.transactions, data.flows);
  const total = banks.reduce((acc, a) => acc + balanceOf(a), 0);
  const cardInfo = new Map(overview.cards.map((c) => [c.card.id, c]));
  const canOrder = banks.length > 1 || cards.length > 1;

  const toggleOrdering = () => {
    if (ordering) order.reset();
    setMenuFor(null);
    setOrdering(!ordering);
  };

  const archive = async (a: Account) => {
    setMenuFor(null);
    const pays = live.filter((c) => c.kind === 'credit_card' && !c.archived && c.payment_account_id === a.id);
    if (pays.length > 0) {
      toast({ message: `Esta conta paga a fatura de ${pays.map((c) => c.name).join(', ')}. Troque a conta pagadora antes.` });
      return;
    }
    try {
      const undo = await archiveAccount(a.id);
      toast({
        message: a.kind === 'credit_card' ? 'Cartão arquivado' : 'Conta arquivada',
        icon: Archive,
        actionLabel: 'Desfazer',
        onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)),
      });
    } catch (e) {
      console.warn('Falha ao arquivar a conta', e);
      toast({ message: `Não foi possível arquivar: ${failureReason(e)}` });
    }
  };

  const reactivate = async (a: Account) => {
    try {
      await unarchiveAccount(a.id);
      toast({ message: a.kind === 'credit_card' ? 'Cartão de volta às escolhas' : 'Conta de volta às escolhas' });
    } catch (e) {
      console.warn('Falha ao reativar a conta', e);
      toast({ message: `Não foi possível reativar: ${failureReason(e)}` });
    }
  };

  const open = (a: Account) =>
    split
      ? split.select(a.id, { mes: '' })
      : a.kind === 'credit_card'
      ? router.push({ pathname: '/financas/fatura/[id]', params: { id: a.id } })
      : router.push({ pathname: '/financas/conta/[id]', params: { id: a.id } });

  const arrows = (a: Account, list: Account[], i: number) =>
    ordering ? <OrderArrows name={a.name} first={i === 0} last={i === list.length - 1} onMove={(d) => order.move(list, a.id, d)} /> : undefined;
  const actionsOf = (a: Account): SheetAction[] => {
    const card = a.kind === 'credit_card';
    return [
      { label: card ? 'Ver fatura' : 'Ver extrato', icon: Receipt, onPress: () => (setMenuFor(null), open(a)) },
      { label: card ? 'Editar cartão' : 'Editar conta', icon: Pencil, onPress: () => (setMenuFor(null), router.push({ pathname: '/financas/nova-conta', params: { id: a.id } })) },
      ...(card ? [] : [{ label: 'Ajustar saldo', icon: Scale, onPress: () => (setMenuFor(null), setAdjusting(a)) }]),
      { label: card ? 'Arquivar cartão' : 'Arquivar conta', icon: Archive, onPress: () => void archive(a) },
    ];
  };
  const toPay = overview.cards.reduce((sum, c) => sum + (c.summary.status === 'paid' ? 0 : c.summary.remaining), 0);
  const menu: OverflowMenuItem[] = [
    { label: hidden ? 'Mostrar valores' : 'Ocultar valores', icon: hidden ? Eye : EyeOff, onPress: toggleHidden },
    ...(canOrder ? [{ label: ordering ? 'Terminar de ordenar' : 'Ordenar contas', icon: ordering ? Check : ArrowUpDown, onPress: toggleOrdering }] : []),
  ];

  return (
    <Screen
      header={<BackHeader title={split ? 'Contas' : 'Contas e cartões'} subtitle="Finanças" fallback="/financas" right={<OverflowMenu label="Mais opções de Contas" items={menu} />} />}
      footer={<Button label="Nova conta" icon={Plus} haptic fullWidth onPress={() => router.push('/financas/nova-conta')} />}
    >
      <MoneyFade>
        <Reveal>
          {live.length === 0 ? (
            <EmptyState
              title="Nenhuma conta ainda"
              message="Adicione a conta corrente ou o cartão que você mais usa."
              actionLabel="Adicionar conta"
              mood="feliz"
              onAction={() => router.push('/financas/nova-conta')}
            />
          ) : (
            <StatPair
              items={[
                { label: 'Em contas', dot: 'positive', value: balance(total), sub: `${banks.length} ${banks.length === 1 ? 'conta' : 'contas'}` },
                { label: 'Faturas a pagar', dot: 'neutral', value: money(toPay), sub: `${cards.length} ${cards.length === 1 ? 'cartão' : 'cartões'}` },
              ]}
            />
          )}

          {banks.length > 0 && (
            <Block>
              <SectionHeader title="Contas" />
              <ListGroup>
                {banks.map((a, i) => {
                  const v = balanceOf(a);
                  return (
                    <FlashRow key={a.id} flash={flash.id === a.id ? flash.n : 0}>
                      <FinanceRow
                        icon={accountIcon(a.kind)}
                        selected={shown === a.id}
                        title={a.name}
                        meta={ACCOUNT_KIND_LABEL[a.kind]}
                        value={balance(v)}
                        valueTone={toneOf(v < 0 ? 'danger' : 'default', 'default')}
                        trailing={arrows(a, banks, i)}
                        onMore={ordering ? null : () => setMenuFor(a)}
                        moreLabel={`Opções de ${a.name}`}
                        onPress={ordering ? undefined : () => open(a)}
                      />
                    </FlashRow>
                  );
                })}
              </ListGroup>
            </Block>
          )}

          {cards.length > 0 && (
            <Block>
              <SectionHeader title="Cartões" />
              <ListGroup>
                {cards.map((c, i) => {
                  const info = cardInfo.get(c.id);
                  return (
                    <FinanceRow
                      key={c.id}
                      icon={CreditCard}
                      selected={shown === c.id}
                      title={c.name}
                      meta={`Fecha dia ${c.closing_day} · vence dia ${c.due_day}`}
                      value={money(info ? info.summary.remaining : 0)}
                      sub={info ? invoiceTitle(info.invoiceMonth).toLowerCase() : undefined}
                      trailing={arrows(c, cards, i)}
                      onMore={ordering ? null : () => setMenuFor(c)}
                      moreLabel={`Opções de ${c.name}`}
                      onPress={ordering ? undefined : () => open(c)}
                    />
                  );
                })}
              </ListGroup>
            </Block>
          )}

          {archived.length > 0 && (
            <Block>
              <SectionHeader title="Arquivadas" />
              <ListGroup>
                {archived.map((a) => (
                  <FinanceRow
                    key={a.id}
                    icon={accountIcon(a.kind)}
                    title={a.name}
                    meta={a.kind === 'credit_card' ? 'Arquivado · faturas guardadas' : 'Arquivada · extrato guardado'}
                    action={{ label: 'Reativar', onPress: () => void reactivate(a) }}
                    onPress={() => open(a)}
                  />
                ))}
              </ListGroup>
            </Block>
          )}
          {live.length > 0 && (
            <InfoNote>Arquivar tira a conta das escolhas e do saldo, mas guarda o extrato e as faturas. Excluir apaga tudo e vai para a lixeira.</InfoNote>
          )}
        </Reveal>
      </MoneyFade>

      <ActionSheetList
        visible={!!menuFor}
        title={menuFor?.name ?? ''}
        subtitle={menuFor ? (menuFor.kind === 'credit_card' ? 'Cartão de crédito' : `${ACCOUNT_KIND_LABEL[menuFor.kind]} · ${balance(balanceOf(menuFor))}`) : undefined}
        actions={menuFor ? actionsOf(menuFor) : []}
        onClose={() => setMenuFor(null)}
      />
      <BalanceAdjustSheet
        account={adjusting}
        currentCents={adjusting ? balanceOf(adjusting) : 0}
        onClose={() => setAdjusting(null)}
        onAdjusted={(id) => setFlash((f) => ({ id, n: f.n + 1 }))}
      />
    </Screen>
  );
}
