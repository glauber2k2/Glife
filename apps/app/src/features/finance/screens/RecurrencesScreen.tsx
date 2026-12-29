// Recorrentes (protótipo v2, `is.recorrentes`): quanto entra e sai por mês pelas regras ativas, as entradas e as
// saídas com frequência, conta e a próxima data (ou Hoje/Atrasado), e "Nova recorrência" (Novo lançamento com Repetir).
import { addDays, isRecurrenceActive, nextOccurrenceOf, type Recurrence } from '@glife/domain/finance';
import { router } from 'expo-router';
import { Archive, ArchiveRestore, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { useOpenItem, useSplit, useSplitItems } from '@/shared/navigation/Split';

import { MoneyFade } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Button, EmptyState, ListGroup, OverflowMenu, Reveal, Screen, SectionHeader, Block } from '@/shared/ui';

import { TRANSFER_ICON, categoryHue, categoryIcon } from '../components/categories';
import { dm, dmy, todayIso } from '../components/format';
import { FinanceRow, InfoNote, StatPair, type RowTag } from '../components/kit';
import { NewEntrySheet } from '../components/NewEntrySheet';
import { useFinance } from '../hooks/FinanceData';
import { useOccurrences } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { frequencyText, perMonth } from '../view/planning';

/** Texto da frequência de uma regra: "Mensal · dia 10", "A cada 2 semanas", "Anual · 12/03". */
export const ruleFrequency = (r: Pick<Recurrence, 'frequency' | 'interval_count' | 'start_date'>) =>
  frequencyText(r.frequency, r.interval_count, { day: Number(r.start_date.slice(8, 10)), next: r.start_date });

const valueOf = (r: Pick<Recurrence, 'type' | 'amount_cents'>) => (r.type === 'income' ? r.amount_cents : -r.amount_cents);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** ordem das seções na tela */
const ORDER = { income: 0, expense: 1, transfer: 2 } as const;

export function RecurrencesScreen() {
  const { money, signed, toneOf } = useMoneyFormat();
  const today = todayIso();
  const { data } = useFinance();
  const occurrences = useOccurrences(addDays(today, 800));
  const [creating, setCreating] = useState(false);
  const [showEnded, setShowEnded] = useState(false);
  const split = useSplit('recurrence');
  const openRule = useOpenItem('recurrence', (id) => router.push({ pathname: '/financas/recorrente/[id]', params: { id } }));
  useSplitItems((data?.rules ?? []).filter((r) => r.deleted_at === null && isRecurrenceActive(r, today)).sort((a, b) => ORDER[a.type] - ORDER[b.type] || b.amount_cents - a.amount_cents).map((r) => r.id));
  if (!data) return <Screen>{null}</Screen>;

  const accounts = new Map(data.accounts.map((a) => [a.id, a]));
  const categories = new Map(data.categories.map((c) => [c.id, c]));
  const live = data.rules.filter((r) => r.deleted_at === null);
  const active = live.filter((r) => isRecurrenceActive(r, today));
  // Encerradas de verdade: a metade antiga de uma regra alterada ("daqui em diante") continua na nova e não entra.
  const continued = (r: Recurrence) =>
    live.some((n) => n.id !== r.id && n.start_date === addDays(r.end_date!, 1) && n.account_id === r.account_id && n.type === r.type);
  const ended = live.filter((r) => !isRecurrenceActive(r, today) && r.end_date !== null && r.end_date < today && !continued(r));
  const byValue = (a: Recurrence, b: Recurrence) => b.amount_cents - a.amount_cents;
  const ins = active.filter((r) => r.type === 'income').sort(byValue);
  const outs = active.filter((r) => r.type === 'expense').sort(byValue);
  const transfers = active.filter((r) => r.type === 'transfer').sort(byValue);
  const monthly = (list: Recurrence[]) => list.reduce((sum, r) => sum + perMonth(r.amount_cents, r.frequency, r.interval_count), 0);
  const inMonth = monthly(ins);
  const outMonth = monthly(outs);

  const row = (r: Recurrence, done = false) => {
    const account = accounts.get(r.account_id);
    const cat = categories.get(r.category_id ?? '');
    const next = done ? null : nextOccurrenceOf(r, occurrences, today, account?.kind === 'credit_card');
    const tag: RowTag | null = next?.late ? { label: 'Atrasado', tone: 'warning' } : next?.date === today ? { label: 'Hoje', tone: 'tonal' } : null;
    const transfer = r.type === 'transfer';
    return (
      <FinanceRow
        key={r.id}
        icon={transfer ? TRANSFER_ICON : categoryIcon(cat?.icon)}
        hue={transfer ? undefined : categoryHue(cat?.color)}
        title={r.description || cat?.name || 'Recorrência'}
        tag={tag}
        meta={done ? `Encerrada em ${dmy(r.end_date!)} · ${account?.name ?? ''}` : `${ruleFrequency(r)} · ${account?.name ?? ''}`}
        value={signed(valueOf(r))}
        valueTone={done ? 'muted' : r.type === 'income' ? toneOf('positive', 'default') : 'default'}
        sub={!tag && next ? `próx. ${next.date.slice(0, 4) === today.slice(0, 4) ? dm(next.date) : dmy(next.date)}` : undefined}
        chevron
        selected={split?.selected === r.id}
        onPress={() => openRule(r.id)}
      />
    );
  };

  return (
    <Screen
      header={
        <BackHeader
          title="Recorrentes"
          subtitle="Finanças"
          fallback="/financas"
          right={
            <OverflowMenu
              label="Mais opções de Recorrentes"
              items={[
                showEnded
                  ? { label: 'Esconder encerradas', icon: ArchiveRestore, onPress: () => setShowEnded(false) }
                  : { label: 'Mostrar encerradas', icon: Archive, onPress: () => setShowEnded(true) },
              ]}
            />
          }
        />
      }
      footer={<Button label="Nova recorrência" icon={Plus} haptic fullWidth onPress={() => setCreating(true)} />}
    >
      <MoneyFade>
        <Reveal>
          {active.length === 0 ? (
            <EmptyState
              title="Nada recorrente ainda"
              message="Salário, aluguel e assinaturas viram previstos todo mês. Crie aqui ou ligue “Repetir” num lançamento."
              mood="feliz"
            />
          ) : (
            <StatPair
              items={[
                { label: 'Entram por mês', dot: 'positive', value: money(inMonth), valueTone: toneOf('success', 'primary'), sub: plural(ins.length, 'recorrência', 'recorrências') },
                { label: 'Saem por mês', dot: 'neutral', value: money(outMonth), sub: `${plural(outs.length, 'recorrência', 'recorrências')} · média` },
              ]}
            />
          )}
          {ins.length > 0 && (
            <Block>
              <SectionHeader title="Entradas" meta={`${money(inMonth)}/mês`} />
              <ListGroup>{ins.map((r) => row(r))}</ListGroup>
            </Block>
          )}
          {outs.length > 0 && (
            <Block>
              <SectionHeader title="Saídas" meta="anuais e semanais na média" />
              <ListGroup>{outs.map((r) => row(r))}</ListGroup>
            </Block>
          )}
          {transfers.length > 0 && (
            <Block>
              <SectionHeader title="Transferências" />
              <ListGroup>{transfers.map((r) => row(r))}</ListGroup>
            </Block>
          )}
          {showEnded && ended.length > 0 && (
            <Block>
              <SectionHeader title="Encerradas" meta={`${ended.length}`} />
              <ListGroup>{ended.map((r) => row(r, true))}</ListGroup>
            </Block>
          )}
          <InfoNote>Cada recorrência gera os previstos do mês. No dia, eles aparecem em “A confirmar”; o saldo real só muda com o confirmado.</InfoNote>
        </Reveal>
      </MoneyFade>
      <NewEntrySheet visible={creating} onClose={() => setCreating(false)} today={today} preset={{ repeat: true, planned: true }} />
    </Screen>
  );
}
