import { newId } from '@glife/domain/core';
import { ACCOUNT_NAME_MAX, formatBRL, parseReserveAnnualRate, type Account, type ReserveMovementKind } from '@glife/domain/finance';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { goBackOr } from '@/shared/navigation/backNavigation';
import { Alert, BackHeader, Button, Card, Chip, EmptyState, Input, Reveal, Screen, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { failureReason } from '../components/errors';
import { todayIso } from '../components/format';
import { DateRow, MoneyField } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';

const LIST = '/financas/caixinhas' as const;
const MOVEMENT_TITLE: Record<ReserveMovementKind, string> = {
  deposit: 'Guardar dinheiro',
  withdrawal: 'Resgatar',
  income: 'Registrar rendimento',
};
const CONFIRM_LABEL: Record<ReserveMovementKind, string> = {
  deposit: 'Guardar',
  withdrawal: 'Resgatar',
  income: 'Registrar',
};

export function ReserveFormScreen() {
  const { id, mode } = useLocalSearchParams<{ id?: string; mode?: string }>();
  const { data } = useFinance();
  const reserve = data?.accounts.find((a) => a.id === id && a.is_reserve && a.deleted_at === null);
  const movement = mode === 'deposit' || mode === 'withdrawal' || mode === 'income' ? mode : null;

  if (!data) return <Screen header={<BackHeader title="Caixinha" fallback={LIST} />}>{null}</Screen>;
  if (((id || mode) && !reserve) || (movement && reserve?.archived) || (mode && mode !== 'edit' && !movement)) {
    return (
      <Screen header={<BackHeader title="Caixinha" fallback={LIST} />}>
        <EmptyState title="Caixinha indisponível" message="Confira as caixinhas ativas e arquivadas." />
      </Screen>
    );
  }
  if (reserve && movement) {
    const accounts = data.accounts.filter((a) => !a.archived && a.deleted_at === null && a.kind !== 'credit_card' && a.id !== reserve.id);
    return <MovementForm key={`${reserve.id}:${movement}`} reserve={reserve} kind={movement} accounts={accounts} />;
  }
  return <MetadataForm key={reserve?.id ?? 'new'} reserve={reserve} />;
}

function MetadataForm({ reserve }: { reserve?: Account }) {
  const { repos } = useFinance();
  const t = useTheme();
  const [name, setName] = useState(reserve?.name ?? '');
  const [rate, setRate] = useState(() => reserve?.annual_rate_bps ? formatBRL(reserve.annual_rate_bps, { symbol: false }).replaceAll('.', '') : '');
  const [initial, setInitial] = useState<number | null>(null);
  const rateBps = parseReserveAnnualRate(rate);
  const nameValid = name.trim().length > 0 && !/[\r\n]/.test(name);
  const { busy, submit } = useReserveSubmit();
  const title = reserve ? 'Editar caixinha' : 'Criar caixinha';

  const save = () => {
    if (!nameValid || rateBps === null) return;
    const metadata = { name: name.trim(), annual_rate_bps: rateBps };
    void submit(
      () => reserve
        ? repos.accounts.update(reserve.id, metadata)
        : repos.accounts.create({ ...metadata, kind: 'savings', is_reserve: true, initial_balance_cents: initial ?? 0 }),
      reserve ? 'Caixinha salva' : 'Caixinha criada',
      reserve ? 'confira o nome e a taxa anual da caixinha.' : 'confira o nome, o valor inicial e a taxa anual da caixinha.',
    );
  };
  return (
    <Screen header={<BackHeader title={title} fallback={LIST} />}>
      <Reveal>
        <Card gap={t.space[4]}>
          <Input label="Nome" value={name} onChangeText={setName} maxLength={ACCOUNT_NAME_MAX} placeholder="Ex.: Reserva de emergência" />
          {!reserve && (
            <MoneyField
              label="Valor inicial"
              cents={initial}
              onChange={setInitial}
              hint="Opcional. Quanto já está guardado nesta caixinha hoje."
            />
          )}
          <Input
            label="Taxa anual (%)"
            value={rate}
            onChangeText={setRate}
            keyboardType="decimal-pad"
            placeholder="Ex.: 12,50"
            hint="Opcional. Usada na estimativa bruta dos próximos 12 meses."
            error={rateBps === null ? 'Informe um percentual positivo ou zero, com até duas casas decimais.' : undefined}
          />
          <Button label={reserve ? 'Salvar' : 'Criar caixinha'} disabled={!nameValid || rateBps === null} loading={busy} haptic onPress={save} />
          {reserve && (
            <Button
              label={reserve.archived ? 'Reativar caixinha' : 'Arquivar caixinha'}
              variant="subtle"
              disabled={busy}
              onPress={() => void submit(
                () => reserve.archived ? repos.accounts.unarchive(reserve.id) : repos.accounts.archive(reserve.id),
                reserve.archived ? 'Caixinha reativada' : 'Caixinha arquivada',
              )}
            />
          )}
        </Card>
      </Reveal>
    </Screen>
  );
}

function MovementForm({ reserve, kind, accounts }: { reserve: Account; kind: ReserveMovementKind; accounts: Account[] }) {
  const { repos } = useFinance();
  const s = useStyles();
  const t = useTheme();
  const today = todayIso();
  const [selected, setSelected] = useState<string>();
  const [cents, setCents] = useState<number | null>(null);
  const [date, setDate] = useState(today);
  const id = useRef<string | null>(null);
  const income = kind === 'income';
  const accountId = income ? undefined : accounts.find((account) => account.id === selected)?.id ?? accounts[0]?.id;
  const future = date > today;
  const { busy, submit } = useReserveSubmit();
  const ready = cents !== null && cents > 0 && !future && (income || !!accountId);

  const save = () => {
    if (!ready || cents === null) return;
    id.current ??= newId();
    const input = { id: id.current, kind, reserveId: reserve.id, accountId, cents, date };
    void submit(
      () => repos.transactions.recordReserveMovement(input),
      income ? 'Rendimento registrado' : 'Transferência registrada',
      'confira a conta, o valor e a data.',
    );
  };
  return (
    <Screen header={<BackHeader title={MOVEMENT_TITLE[kind]} fallback={LIST} />}>
      <Reveal>
        <Card gap={t.space[4]}>
          <Text variant="heading">{reserve.name}</Text>
          {!income && (
            <View style={s.fields}>
              <Text variant="label">{kind === 'deposit' ? 'Conta de origem' : 'Conta de destino'}</Text>
              {accounts.length ? (
                <View style={s.chips}>
                  {accounts.map((a) => <Chip key={a.id} label={a.name} selected={a.id === accountId} onPress={() => setSelected(a.id)} />)}
                </View>
              ) : <Alert tone="info">Adicione uma conta ativa em Finanças para registrar a transferência.</Alert>}
            </View>
          )}
          <MoneyField label={income ? 'Valor recebido' : 'Valor'} cents={cents} onChange={setCents} />
          <DateRow date={date} onChange={setDate} />
          {future && <Alert tone="info">Escolha hoje ou uma data anterior.</Alert>}
          <Button label={CONFIRM_LABEL[kind]} disabled={!ready} loading={busy} haptic onPress={save} />
        </Card>
      </Reveal>
    </Screen>
  );
}

function useReserveSubmit() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const { refresh } = useFinance();
  const navigation = useNavigation();
  const toast = useToast();
  const submit = async (write: () => Promise<unknown>, message: string, validation?: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await write();
    } catch (e) {
      toast({ message: `Não foi possível salvar a caixinha. ${failureReason(e, validation)}` });
      lock.current = false;
      setBusy(false);
      return;
    }
    await refresh().catch(() => console.warn('Falha ao atualizar as caixinhas'));
    toast({ message });
    if (navigation.isFocused()) {
      goBackOr(LIST);
    } else {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, submit };
}

const useStyles = makeStyles((t) => ({
  fields: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
