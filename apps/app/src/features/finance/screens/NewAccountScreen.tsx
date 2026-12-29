// /financas/nova-conta: sem `?id=` abre "Nova conta" (AccountCreateScreen); com `?id=` vira
// "Editar conta" (Contas e cartões → …): conta pede nome e saldo inicial; cartão, dias de fechamento e vencimento,
// limite e conta pagadora. O tipo não muda na edição.
import type { Account } from '@glife/domain/finance';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { BackHeader, Button, Chip, EmptyState, IconButton, Input, Reveal, Screen, Text, makeStyles, useToast, useFrame } from '@/shared/ui';
import { goBackOr } from '@/shared/navigation/backNavigation';

import { failureReason as reasonOf } from '../components/errors';
import { DayField, MoneyField } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { AccountCreateScreen } from './AccountCreateScreen';

export function NewAccountScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data } = useFinance();
  if (!id) return <AccountCreateScreen />;
  if (!data) return <Screen>{null}</Screen>;
  const account = data.accounts.find((a) => a.id === id && a.deleted_at === null) ?? null;
  if (!account) {
    return (
      <Screen header={<BackHeader title="Conta" fallback="/financas/contas" />}>
        <EmptyState title="Não encontrada" message="Esta conta não existe mais." mood="pensando" />
      </Screen>
    );
  }
  if (account.is_reserve) return <Redirect href={{ pathname: '/financas/caixinhas/formulario', params: { id: account.id, mode: 'edit' } }} />;
  return <AccountForm key={account.id} account={account} />;
}

function AccountForm({ account }: { account: Account }) {
  const { wide } = useFrame();
  const s = useStyles();
  const toast = useToast();
  const { data } = useFinance();
  const { updateAccount } = useFinanceActions();
  const banks = (data?.accounts ?? []).filter(
    (a) => a.kind !== 'credit_card' && !a.is_reserve && a.deleted_at === null && (!a.archived || a.id === account.payment_account_id),
  );

  const [name, setName] = useState(account.name);
  const [initial, setInitial] = useState<number | null>(account.kind !== 'credit_card' ? Math.abs(account.initial_balance_cents) : null);
  const [negative, setNegative] = useState(account.initial_balance_cents < 0);
  const [closing, setClosing] = useState<number | null>(account.closing_day ?? 1);
  const [due, setDue] = useState<number | null>(account.due_day ?? 8);
  const [limit, setLimit] = useState<number | null>(account.credit_limit_cents ?? null);
  const [payerId, setPayerId] = useState<string | null>(account.payment_account_id ?? banks[0]?.id ?? null);
  const [saving, setSaving] = useState(false);

  const isCard = account.kind === 'credit_card';
  const payer = payerId ?? banks[0]?.id ?? null;
  const cl = closing ?? 1;
  const du = due ?? 8;
  const closeHint =
    cl === 1
      ? `Fecha no dia 1: compras até o fim do mês entram na fatura que vence no dia ${du}; a partir do dia 1, na seguinte.`
      : `Compras até o dia ${cl - 1} entram na fatura do mês; a partir do dia ${cl}, na seguinte. Vence no dia ${du}.`;

  const back = () => goBackOr('/financas');

  const saveEdit = async () => {
    if (!name.trim()) return;
    if (isCard && (!payer || closing === null || due === null)) return;
    setSaving(true);
    try {
      await updateAccount(
        account.id,
        isCard
          ? { name: name.trim(), closing_day: closing, due_day: due, credit_limit_cents: limit, payment_account_id: payer }
          : { name: name.trim(), initial_balance_cents: (negative ? -1 : 1) * (initial ?? 0) },
      );
      toast({ message: isCard ? 'Cartão salvo' : 'Conta salva' });
      back();
    } catch (e) {
      console.warn('Falha ao salvar a conta', e);
      toast({ message: `Não foi possível salvar: ${reasonOf(e, 'confira os dias e a conta que paga a fatura.')}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen header={<BackHeader title={isCard ? 'Editar cartão' : 'Editar conta'} subtitle="Contas e cartões" left={<IconButton icon={X} label="Fechar" onPress={back} />} />}
      footer={wide ? (
        <Button label={isCard ? 'Salvar cartão' : 'Salvar conta'} haptic disabled={!name.trim() || (isCard && (!payer || closing === null || due === null))} loading={saving} onPress={() => void saveEdit()} />
      ) : undefined}
    >

      <Reveal>
        <View style={s.group}>
          <Input label="Nome" value={name} onChangeText={setName} placeholder={isCard ? 'Ex.: Nubank' : 'Ex.: Itaú'} maxLength={80} />
          {!isCard ? (
            <>
              <MoneyField
                label="Saldo inicial"
                cents={initial}
                onChange={setInitial}
                allowNegative
                negative={negative}
                onNegativeChange={setNegative}
                hint="Saldo com que a conta começou no Glife. Para igualar ao banco hoje, use “Ajustar saldo”."
              />
              {!wide && (
<View style={s.actions}>
                <Button label="Salvar conta" haptic disabled={!name.trim()} loading={saving} onPress={() => void saveEdit()} />
              </View>
)}
            </>
          ) : (
            <>
              <View style={s.twoCols}>
                <View style={s.col}>
                  <DayField label="Dia do fechamento" value={closing} onChange={setClosing} />
                </View>
                <View style={s.col}>
                  <DayField label="Dia do vencimento" value={due} onChange={setDue} />
                </View>
              </View>
              <Text variant="caption" tone="tertiary" style={s.hint}>
                {closeHint}
              </Text>
              <MoneyField label="Limite (opcional)" cents={limit} onChange={setLimit} />
              <Text variant="label" tone="tertiary" style={s.payerLabel}>
                Conta que paga a fatura
              </Text>
              {banks.length === 0 ? (
                <Text variant="small" tone="tertiary">
                  Cadastre antes a conta que paga a fatura (conta corrente, poupança ou carteira).
                </Text>
              ) : (
                <View style={s.chips}>
                  {banks.map((b) => (
                    <Chip key={b.id} label={b.name} selected={payer === b.id} onPress={() => setPayerId(b.id)} />
                  ))}
                </View>
              )}
              {!wide && (
<View style={s.actions}>
                <Button
                  label="Salvar cartão"
                  haptic
                  loading={saving}
                  disabled={!name.trim() || !payer || closing === null || due === null}
                  onPress={() => void saveEdit()}
                />
              </View>
)}
            </>
          )}
        </View>
      </Reveal>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  actions: { flexDirection: 'row', marginTop: t.space[3] },
  twoCols: { flexDirection: 'row', gap: t.space[3] },
  col: { flex: 1 },
  hint: { paddingLeft: t.field.paddingX },
  payerLabel: { marginTop: t.space[2] },
}));
