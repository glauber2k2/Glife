// Nova caixinha / Editar caixinha (protótipo v2, `is.novaCaixinha`): nome, valor inicial (só ao criar), taxa anual e a
// prévia da estimativa bruta em 12 meses. Guardar, resgatar e rendimento ficam na folha da lista de Caixinhas.
import { ACCOUNT_NAME_MAX, formatBRL, parseReserveAnnualRate, reserveAnnualEstimate, type Account } from '@glife/domain/finance';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { Archive, ArchiveRestore, TrendingUp, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { goBackOr } from '@/shared/navigation/backNavigation';
import {
  BackHeader,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  Input,
  OverflowMenu,
  Reveal,
  Screen,
  Text,
  makeStyles,
  useTheme,
  useToast,
  type OverflowMenuItem,
} from '@/shared/ui';

import { failureReason } from '../components/errors';
import { MoneyField } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const LIST = '/financas/caixinhas' as const;

export function ReserveFormScreen() {
  const { id, mode } = useLocalSearchParams<{ id?: string; mode?: string }>();
  const { data } = useFinance();
  const reserve = data?.accounts.find((a) => a.id === id && a.is_reserve && a.deleted_at === null);

  if (!data) return <Screen>{null}</Screen>;
  if ((id && !reserve) || (mode && mode !== 'edit')) {
    return (
      <Screen header={<BackHeader title="Caixinha" fallback={LIST} />}>
        <EmptyState title="Caixinha indisponível" message="Confira as caixinhas ativas e arquivadas." mood="pensando" />
      </Screen>
    );
  }
  return <ReserveForm key={reserve?.id ?? 'new'} reserve={reserve} />;
}

function ReserveForm({ reserve }: { reserve?: Account }) {
  const { repos, refresh } = useFinance();
  const { money } = useMoneyFormat();
  const navigation = useNavigation();
  const toast = useToast();
  const s = useStyles();
  const t = useTheme();
  const [name, setName] = useState(reserve?.name ?? '');
  const [rate, setRate] = useState(() => (reserve?.annual_rate_bps ? formatBRL(reserve.annual_rate_bps, { symbol: false }).replaceAll('.', '') : ''));
  const [initial, setInitial] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const rateBps = parseReserveAnnualRate(rate);
  const nameValid = name.trim().length > 0 && !/[\r\n]/.test(name);
  const estimate = !reserve && rateBps && initial ? reserveAnnualEstimate(initial, rateBps) : null;
  const back = () => goBackOr(LIST);

  const submit = async (write: () => Promise<unknown>, message: string, validation?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await write();
    } catch (e) {
      console.warn('Falha ao salvar a caixinha', e);
      toast({ message: `Não foi possível salvar a caixinha: ${failureReason(e, validation)}` });
      setBusy(false);
      return;
    }
    await refresh().catch((e) => console.warn('Falha ao atualizar as caixinhas', e));
    toast({ message });
    if (navigation.isFocused()) back();
    else setBusy(false);
  };

  const save = () => {
    if (!nameValid) {
      toast({ message: 'Dê um nome para a caixinha' });
      return;
    }
    if (rateBps === null) return;
    const metadata = { name: name.trim(), annual_rate_bps: rateBps };
    void submit(
      () =>
        reserve
          ? repos.accounts.update(reserve.id, metadata)
          : repos.accounts.create({ ...metadata, kind: 'savings', is_reserve: true, initial_balance_cents: initial ?? 0 }),
      reserve ? 'Caixinha salva' : 'Caixinha criada',
      reserve ? 'confira o nome e a taxa anual.' : 'confira o nome, o valor inicial e a taxa anual.',
    );
  };
  const toggleArchive = () => {
    if (!reserve) return;
    void submit(
      () => (reserve.archived ? repos.accounts.unarchive(reserve.id) : repos.accounts.archive(reserve.id)),
      reserve.archived ? 'Caixinha reativada' : 'Caixinha arquivada',
    );
  };
  const menu: OverflowMenuItem[] = reserve
    ? [
        reserve.archived
          ? { label: 'Reativar caixinha', icon: ArchiveRestore, onPress: toggleArchive }
          : { label: 'Arquivar caixinha', icon: Archive, onPress: toggleArchive, destructive: true },
      ]
    : [];

  return (
    <Screen
      header={
        <BackHeader
          title={reserve ? 'Editar caixinha' : 'Nova caixinha'}
          subtitle="Caixinhas e reserva"
          left={<IconButton icon={X} label="Fechar" onPress={back} />}
          right={menu.length ? <OverflowMenu label="Mais opções da caixinha" items={menu} /> : undefined}
        />
      }
      footer={
        <Button label={reserve ? 'Salvar' : 'Criar caixinha'} fullWidth haptic loading={busy} disabled={rateBps === null} onPress={save} />
      }
    >
      <Reveal>
        <Card gap={t.space[4]}>
          <Input label="Nome" value={name} onChangeText={setName} maxLength={ACCOUNT_NAME_MAX} placeholder="Ex.: Reserva de emergência" />
          {!reserve && (
            <MoneyField label="Valor inicial" cents={initial} onChange={setInitial} hint="Opcional. Quanto já está guardado nesta caixinha hoje." />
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
        </Card>
        {estimate !== null && estimate > 0 && (
          <Card>
            <View style={s.estimate}>
              <Icon icon={TrendingUp} size={t.icon.small} color="success" />
              <Text variant="emphasis" tone="success" numeric>{`≈ ${money(estimate)}`}</Text>
              <Text variant="small" tone="tertiary">
                estimativa bruta em 12 meses
              </Text>
            </View>
          </Card>
        )}
      </Reveal>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  estimate: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space[2] },
}));
