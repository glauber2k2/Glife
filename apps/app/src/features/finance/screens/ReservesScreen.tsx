// Caixinhas e reserva (protótipo v2, `is.caixinhas`): total guardado com a estimativa de 12 meses, um cartão por
// caixinha (Guardar/Resgatar e ⋯ com rendimento, editar, extrato e arquivar), arquivadas com "Reativar".
import { accountBalance, formatBRL, reserveAnnualEstimate, type Account, type ReserveMovementKind } from '@glife/domain/finance';
import { router } from 'expo-router';
import { Archive, Eye, EyeOff, MoreHorizontal, Pencil, PiggyBank, Plus, Receipt, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { MoneyFade, useMoneyVisibility } from '@/shared/lib/MoneyVisibility';
import {
  BackHeader,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  ListGroup,
  ModuleIcon,
  OverflowMenu,
  Reveal,
  Screen,
  SectionHeader,
  Text,
  makeStyles,
  useTheme,
  useToast,
  type OverflowMenuItem,
} from '@/shared/ui';

import { failureReason } from '../components/errors';
import { ActionSheetList, FinanceRow, InfoNote, type SheetAction } from '../components/kit';
import { ReserveMoveSheet } from '../components/ReserveMoveSheet';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const FORM = '/financas/caixinhas/formulario' as const;

export function ReservesScreen() {
  const { data } = useFinance();
  const { balance, money } = useMoneyFormat();
  const { hidden, toggle } = useMoneyVisibility();
  const { archiveAccount, unarchiveAccount } = useFinanceActions();
  const toast = useToast();
  const s = useStyles();
  const [move, setMove] = useState<{ reserve: Account; kind: ReserveMovementKind } | null>(null);
  const [more, setMore] = useState<Account | null>(null);

  if (!data) return <Screen>{null}</Screen>;
  const balances: Record<string, number> = {};
  for (const a of data.accounts) if (a.deleted_at === null) balances[a.id] = accountBalance(a, data.transactions, data.flows);
  const reserves = data.accounts.filter((a) => a.is_reserve && a.deleted_at === null);
  const active = reserves.filter((a) => !a.archived);
  const archived = reserves.filter((a) => a.archived);
  const total = active.reduce((sum, a) => sum + (balances[a.id] ?? 0), 0);
  const estimate = active.reduce((sum, a) => sum + (reserveAnnualEstimate(balances[a.id] ?? 0, a.annual_rate_bps) ?? 0), 0);
  const payers = data.accounts.filter((a) => a.deleted_at === null && !a.archived && !a.is_reserve && a.kind !== 'credit_card');
  const create = () => router.push(FORM);

  const archive = async (a: Account) => {
    try {
      const undo = await archiveAccount(a.id);
      toast({ message: 'Caixinha arquivada', icon: Archive, actionLabel: 'Desfazer', onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)) });
    } catch (e) {
      console.warn('Falha ao arquivar a caixinha', e);
      toast({ message: `Não foi possível arquivar: ${failureReason(e)}` });
    }
  };
  const reactivate = async (a: Account) => {
    try {
      await unarchiveAccount(a.id);
      toast({ message: 'Caixinha de volta' });
    } catch (e) {
      console.warn('Falha ao reativar a caixinha', e);
      toast({ message: `Não foi possível reativar: ${failureReason(e)}` });
    }
  };
  const moreActions: SheetAction[] = more
    ? [
        { label: 'Registrar rendimento', icon: TrendingUp, onPress: () => setMove({ reserve: more, kind: 'income' }) },
        { label: 'Editar', icon: Pencil, onPress: () => router.push({ pathname: FORM, params: { id: more.id, mode: 'edit' } }) },
        { label: 'Ver extrato', icon: Receipt, onPress: () => router.push({ pathname: '/financas/conta/[id]', params: { id: more.id } }) },
        { label: 'Arquivar', icon: Archive, onPress: () => void archive(more) },
      ]
    : [];
  const menu: OverflowMenuItem[] = [{ label: hidden ? 'Mostrar valores' : 'Ocultar valores', icon: hidden ? Eye : EyeOff, onPress: toggle }];

  return (
    <Screen
      header={<BackHeader title="Caixinhas e reserva" subtitle="Finanças" fallback="/financas" right={<OverflowMenu label="Mais opções das Caixinhas" items={menu} />} />}
      footer={<Button label="Criar caixinha" icon={Plus} haptic fullWidth onPress={create} />}
    >
      <MoneyFade>
        <Reveal>
          <View style={s.hero}>
            <Text variant="small" tone="tertiary">
              Guardado nas caixinhas
            </Text>
            <Text variant="balance" numeric numberOfLines={1} adjustsFontSizeToFit>
              {balance(total)}
            </Text>
            {estimate > 0 && (
              <View style={s.estimate}>
                <Icon icon={TrendingUp} size={s.estimateIcon.width} color="success" />
                <Text variant="small" tone="success" numeric>{`Rende cerca de ${money(estimate)} em 12 meses`}</Text>
              </View>
            )}
          </View>

          {active.length === 0 ? (
            <EmptyState title="Nenhuma caixinha ativa" message="Separe dinheiro para emergências ou para um objetivo." mood="feliz" />
          ) : (
            active.map((a) => (
              <ReserveCard
                key={a.id}
                account={a}
                cents={balances[a.id] ?? 0}
                onSave={() => setMove({ reserve: a, kind: 'deposit' })}
                onTake={() => setMove({ reserve: a, kind: 'withdrawal' })}
                onMore={() => setMore(a)}
              />
            ))
          )}

          {archived.length > 0 && (
            <View style={s.block}>
              <SectionHeader title="Arquivadas" />
              <ListGroup>
                {archived.map((a) => (
                  <FinanceRow
                    key={a.id}
                    icon={PiggyBank}
                    title={a.name}
                    meta={(balances[a.id] ?? 0) !== 0 ? `Arquivada · ainda tem ${money(balances[a.id] ?? 0)}` : 'Arquivada'}
                    action={{ label: 'Reativar', onPress: () => void reactivate(a) }}
                    onPress={() => router.push({ pathname: '/financas/conta/[id]', params: { id: a.id } })}
                  />
                ))}
              </ListGroup>
            </View>
          )}
          <InfoNote>
            A estimativa é bruta: taxa anual sobre o saldo de hoje, sem imposto. Guardar e resgatar são transferências: não contam no orçamento.
          </InfoNote>
        </Reveal>
      </MoneyFade>

      <ReserveMoveSheet
        reserve={move?.reserve ?? null}
        initialKind={move?.kind ?? 'deposit'}
        reserveBalance={move ? (balances[move.reserve.id] ?? 0) : 0}
        accounts={payers}
        balances={balances}
        onClose={() => setMove(null)}
      />
      <ActionSheetList visible={!!more} title={more?.name ?? ''} subtitle={more ? balance(balances[more.id] ?? 0) : undefined} actions={moreActions} onClose={() => setMore(null)} />
    </Screen>
  );
}

function ReserveCard(p: { account: Account; cents: number; onSave: () => void; onTake: () => void; onMore: () => void }) {
  const t = useTheme();
  const s = useStyles();
  const { balance, money } = useMoneyFormat();
  const rate = p.account.annual_rate_bps;
  const estimate = reserveAnnualEstimate(p.cents, rate);
  return (
    <Card gap={t.space[4]}>
      <View style={s.head}>
        <ModuleIcon icon={PiggyBank} module="finance" />
        <View style={s.grow}>
          <Text variant="item" numberOfLines={1}>
            {p.account.name}
          </Text>
          <Text variant="caption" tone="tertiary" numeric>
            {rate ? `${formatBRL(rate, { symbol: false })}% ao ano` : 'Sem rendimento'}
          </Text>
        </View>
        <IconButton icon={MoreHorizontal} label={`Mais opções de ${p.account.name}`} onPress={p.onMore} />
      </View>
      <View style={s.amounts}>
        <Text variant="title" numeric style={s.grow} numberOfLines={1}>
          {balance(p.cents)}
        </Text>
        <Text variant="caption" tone="tertiary" numeric align="right">
          {rate && estimate !== null ? `≈ ${money(estimate)}\nem 12 meses` : 'Só separado'}
        </Text>
      </View>
      <View style={s.actions}>
        <View style={s.grow}>
          <Button label="Guardar" variant="secondary" fullWidth onPress={p.onSave} />
        </View>
        <View style={s.grow}>
          <Button label="Resgatar" variant="neutral" fullWidth onPress={p.onTake} />
        </View>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[1] },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  estimate: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  estimateIcon: { width: t.icon.small },
  block: { gap: t.space[3] },
  amounts: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[3] },
  actions: { flexDirection: 'row', gap: t.space[2] },
  grow: { flex: 1, minWidth: 0 },
}));
