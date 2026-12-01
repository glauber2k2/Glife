import { accountBalance, formatBRL, reserveAnnualEstimate, type Account } from '@glife/domain/finance';
import { router } from 'expo-router';
import { PiggyBank, Plus } from 'lucide-react-native';
import { View } from 'react-native';

import { MoneyFade } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Button, Card, EmptyState, IconButton, ModuleIcon, Reveal, Screen, Section, Text, makeStyles, useTheme } from '@/shared/ui';

import { MoneyEyeButton } from '../components/MoneyEyeButton';
import { useFinance } from '../hooks/FinanceData';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

export function ReservesScreen() {
  const { data } = useFinance();
  const reserves = data?.accounts.filter((a) => a.is_reserve && a.deleted_at === null) ?? [];
  const active = reserves.filter((a) => !a.archived);
  const archived = reserves.filter((a) => a.archived);
  const create = () => router.push('/financas/caixinhas/formulario');

  return (
    <Screen header={
      <BackHeader title="Caixinhas e reserva" fallback="/financas" right={
        <>
          <MoneyEyeButton />
          <IconButton icon={Plus} label="Criar caixinha" onPress={create} />
        </>
      } />
    }>
      {data && (
        <MoneyFade>
          <Reveal>
            {active.length === 0 && (
              <EmptyState
                title="Nenhuma caixinha ativa"
                message="Separe dinheiro para emergências ou para um objetivo."
                actionLabel="Criar caixinha"
                onAction={create}
              />
            )}
            {active.map((account) => (
              <ReserveCard key={account.id} account={account} cents={accountBalance(account, data.transactions, data.flows)} />
            ))}
            {archived.length > 0 && (
              <Section title="Arquivadas">
                {archived.map((account) => (
                  <ReserveCard key={account.id} account={account} cents={accountBalance(account, data.transactions, data.flows)} />
                ))}
              </Section>
            )}
          </Reveal>
        </MoneyFade>
      )}
    </Screen>
  );
}

function ReserveCard({ account, cents }: { account: Account; cents: number }) {
  const t = useTheme();
  const s = useStyles();
  const { balance, money } = useMoneyFormat();
  const estimate = reserveAnnualEstimate(cents, account.annual_rate_bps);
  const openForm = (mode: 'edit' | 'deposit' | 'withdrawal' | 'income') =>
    router.push({ pathname: '/financas/caixinhas/formulario', params: { id: account.id, mode } });

  return (
    <Card gap={t.space[3]}>
      <View style={s.title}>
        <ModuleIcon icon={PiggyBank} module="investments" tone="module" />
        <Text variant="heading" style={s.name}>{account.name}</Text>
      </View>
      <View>
        <Text variant="caption" tone="tertiary">Saldo confirmado</Text>
        <Text variant="title" numeric>{balance(cents)}</Text>
      </View>
      {account.archived && cents !== 0 && (
        <Text variant="small" tone="warning">Uma alteração no histórico mudou o saldo desta caixinha arquivada. Confira o extrato ou reative a caixinha em Editar.</Text>
      )}
      <View style={s.metrics}>
        <View style={s.metric}>
          <Text variant="caption" tone="tertiary">Taxa anual</Text>
          <Text numeric>{`${formatBRL(account.annual_rate_bps, { symbol: false })}% a.a.`}</Text>
        </View>
        <View style={s.metric}>
          <Text variant="caption" tone="tertiary">Estimativa bruta em 12 meses</Text>
          <Text numeric>{estimate === null ? 'Fora do intervalo exibido' : money(estimate)}</Text>
        </View>
      </View>
      {!account.archived && (
        <View style={s.actions}>
          <Button label="Guardar dinheiro" variant="secondary" size="compact" selfAlign="center" onPress={() => openForm('deposit')} />
          <Button label="Resgatar" variant="secondary" size="compact" selfAlign="center" onPress={() => openForm('withdrawal')} />
        </View>
      )}
      <View style={s.actions}>
        {!account.archived && <Button label="Registrar rendimento" variant="ghost" size="sm" selfAlign="center" onPress={() => openForm('income')} />}
        <Button label="Editar" variant="ghost" size="sm" selfAlign="center" onPress={() => openForm('edit')} />
        <Button label="Ver extrato" variant="ghost" size="sm" selfAlign="center" onPress={() =>
          router.push({ pathname: '/financas/conta/[id]', params: { id: account.id } })
        } />
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  title: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  name: { flex: 1, minWidth: 0 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  metric: { flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space[2] },
}));
