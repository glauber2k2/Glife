// Folha Guardar / Resgatar / Rendimento de uma caixinha (protótipo v2, folha `guardar`). Guardar e resgatar são
// transferências entre a conta e a caixinha; rendimento entra só na caixinha. O id fica fixo enquanto a folha está
// aberta: tocar de novo depois de uma falha não duplica o movimento.
import { newId } from '@glife/domain/core';
import type { Account, ReserveMovementKind } from '@glife/domain/finance';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Chip, SegmentedControl, Sheet, Text, makeStyles, useToast } from '@/shared/ui';

import { accountIcon } from './categories';
import { failureReason } from './errors';
import { todayIso } from './format';
import { InfoNote } from './kit';
import { reserveMoveProblem } from './reserves';
import { MoneyField } from './ui';
import { useFinance } from '../hooks/FinanceData';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const MODES = [
  { value: 'deposit', label: 'Guardar' },
  { value: 'withdrawal', label: 'Resgatar' },
  { value: 'income', label: 'Rendimento' },
] as const;

export function ReserveMoveSheet(p: {
  reserve: Account | null;
  initialKind: ReserveMovementKind;
  reserveBalance: number;
  accounts: Account[];
  balances: Record<string, number>;
  onClose: () => void;
}) {
  const { repos, refresh } = useFinance();
  const { money, balance } = useMoneyFormat();
  const toast = useToast();
  const s = useStyles();
  const [kind, setKind] = useState<ReserveMovementKind>(p.initialKind);
  const [cents, setCents] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<string | null>(p.accounts[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [moveId, setMoveId] = useState<string | null>(null);
  // Abriu de novo (outra caixinha ou outro modo): começa do zero.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const key = p.reserve ? `${p.reserve.id}:${p.initialKind}` : null;
  if (key !== openedFor) {
    setOpenedFor(key);
    if (key) {
      setKind(p.initialKind);
      setCents(null);
      setAccountId(p.accounts[0]?.id ?? null);
      setMoveId(null);
    }
  }

  const income = kind === 'income';
  const value = cents ?? 0;
  const save = async () => {
    if (!p.reserve || busy) return;
    const problem = reserveMoveProblem({ kind, cents, reserveBalance: p.reserveBalance, accountId }, money);
    if (problem) {
      toast({ message: problem });
      return;
    }
    const id = moveId ?? newId();
    setMoveId(id);
    setBusy(true);
    try {
      await repos.transactions.recordReserveMovement({
        id,
        kind,
        reserveId: p.reserve.id,
        accountId: income ? undefined : (accountId ?? undefined),
        cents: value,
        date: todayIso(),
      });
    } catch (e) {
      console.warn('Falha ao registrar o movimento da caixinha', e);
      toast({ message: `Não foi possível registrar: ${failureReason(e, 'confira a conta e o valor.')}` });
      setBusy(false);
      return;
    }
    await refresh().catch((e) => console.warn('Falha ao atualizar as caixinhas', e));
    setBusy(false);
    const to = p.accounts.find((a) => a.id === accountId)?.name ?? 'a conta';
    toast({ message: kind === 'deposit' ? `Guardado em ${p.reserve.name}` : kind === 'withdrawal' ? `Resgatado para ${to}` : 'Rendimento registrado' });
    p.onClose();
  };

  return (
    <Sheet visible={!!p.reserve} onClose={p.onClose} title={p.reserve?.name} subtitle={`Guardado ${balance(p.reserveBalance)}`}>
      <SegmentedControl label="Movimento" options={MODES} value={kind} onChange={setKind} fullWidth />
      <MoneyField large label={income ? 'Valor recebido' : 'Valor'} cents={cents} onChange={setCents} />
      {!income && (
        <View style={s.field}>
          <Text variant="label" tone="tertiary">
            {kind === 'deposit' ? 'Sai de qual conta' : 'Vai para qual conta'}
          </Text>
          {p.accounts.length ? (
            <View style={s.chips}>
              {p.accounts.map((a) => (
                <Chip
                  key={a.id}
                  size="sm"
                  numeric
                  icon={accountIcon(a.kind)}
                  label={`${a.name} · ${balance(p.balances[a.id] ?? 0)}`}
                  selected={a.id === accountId}
                  onPress={() => setAccountId(a.id)}
                />
              ))}
            </View>
          ) : (
            <Text variant="small" tone="secondary">
              Adicione uma conta ativa em Finanças para registrar a transferência.
            </Text>
          )}
        </View>
      )}
      <InfoNote>{income ? 'Rendimento entra só na caixinha: não é receita do mês.' : 'É uma transferência: não conta no orçamento.'}</InfoNote>
      <Button
        label={kind === 'deposit' ? `Guardar ${money(value)}` : kind === 'withdrawal' ? `Resgatar ${money(value)}` : 'Registrar rendimento'}
        fullWidth
        haptic
        loading={busy}
        disabled={!value || (!income && !accountId)}
        onPress={() => void save()}
      />
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  field: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
