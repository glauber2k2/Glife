// Todos os ativos: a lista que fica ao lado do ativo aberto em telas largas.
import { periodReturns, portfolio, portfolioReturns } from '@glife/domain/finance';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useMemo } from 'react';

import { useOpenItem, useSplit, useSplitItems } from '@/shared/navigation/Split';
import { BackHeader, Button, EmptyState, Reveal, Screen, assetHue } from '@/shared/ui';

import { KIND_ICONS } from '../components/assetKindIcons';
import { todayIso } from '../components/format';
import { assetTitle, pctSigned } from '../components/investmentFormat';
import { HoldingRow, InvestList } from '../components/investmentList';
import { sortAssets } from '../components/investmentPanel';
import { resultTone } from '../components/investmentRows';
import { StatPair } from '../components/kit';
import { MoneyEyeButton } from '../components/MoneyEyeButton';
import { useInvestments } from '../hooks/useInvestments';
import { useMarketData } from '../hooks/useMarket';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { subOf } from './InvestmentsScreen';

const NOT_FOUND: ReadonlySet<string> = new Set();
const add = () => router.push('/financas/investimento/novo');

export function AssetsScreen() {
  const { money, signed, toneOf } = useMoneyFormat();
  const today = todayIso();
  const snap = useInvestments();
  const { book } = useMarketData(snap);
  const p = useMemo(() => (snap ? portfolio(snap.assets, snap.movements, today) : null), [snap, today]);
  const returns = useMemo(() => (p && snap ? portfolioReturns(p, snap.movements, book, today) : null), [p, snap, book, today]);
  const open = useMemo(() => (p ? sortAssets(p.groups.flatMap((g) => g.assets)) : []), [p]);
  const split = useSplit('asset');
  const openAsset = useOpenItem('asset', (id) => router.push({ pathname: '/financas/investimento/[id]', params: { id } }));
  useSplitItems(open.map((x) => x.asset.id));
  const month = periodReturns(returns?.total ?? [], '1M', today);
  const monthPct = month.pct.at(-1) ?? 0;
  const largest = Math.max(1, ...open.map((x) => x.position.current));
  return (
    <Screen
      header={<BackHeader title="Seus ativos" subtitle="Investimentos" fallback="/financas/investimentos" right={split ? undefined : <MoneyEyeButton />} />}
      footer={<Button label="Novo ativo" icon={Plus} fullWidth haptic onPress={add} />}
    >
      {p && (
        <Reveal>
          {open.length === 0 ? (
            <EmptyState title="Nenhum ativo ainda" message="Cadastre o que você já tem para acompanhar aqui." />
          ) : (
            <StatPair
              items={[
                { label: 'Total', dot: 'neutral', value: money(p.total) },
                { label: 'No mês', dot: 'positive', value: signed(month.gain), valueTone: toneOf(resultTone(monthPct), 'primary') },
              ]}
            />
          )}
          {open.length > 0 && (
            <InvestList>
              {open.map((x) => {
                const change = periodReturns(returns?.byAsset.get(x.asset.id) ?? [], '1M', today).pct.at(-1) ?? 0;
                return (
                  <HoldingRow
                    key={x.asset.id}
                    icon={KIND_ICONS[x.asset.kind]}
                    hue={assetHue[x.asset.kind]}
                    name={assetTitle(x.asset)}
                    sub={subOf(x, NOT_FOUND)}
                    share={p.total > 0 ? x.position.current / p.total : 0}
                    width={x.position.current / largest}
                    value={money(x.position.current)}
                    valueLabel={money(x.position.current)}
                    change={pctSigned(change)}
                    changeTone={toneOf(resultTone(change), 'tertiary')}
                    selected={split?.selected === x.asset.id}
                    onPress={() => openAsset(x.asset.id)}
                  />
                );
              })}
            </InvestList>
          )}
        </Reveal>
      )}
    </Screen>
  );
}
