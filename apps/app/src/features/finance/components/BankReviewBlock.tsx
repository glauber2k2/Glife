// Cartão de entrada da fila do banco (protótipo v2, Início): "N movimentações do banco para revisar". Aparece em
// Finanças (mês atual) e no Hoje; some sozinho com a fila vazia.
import { router } from 'expo-router';
import { ChevronRight, RefreshCw } from 'lucide-react-native';
import { View } from 'react-native';

import { Card, Icon, ModuleIcon, Text, makeStyles, useTheme } from '@/shared/ui';

import { useFinanceMaybe } from '../hooks/FinanceData';
import { useOpenFinance } from '../hooks/OpenFinanceData';
import { lastSyncLabel } from '../screens/BankReviewScreen';
import { reviewSummary } from './bankReviewSummary';

export function BankReviewBlock() {
  const of = useOpenFinance();
  const fin = useFinanceMaybe();
  const s = useStyles();
  const t = useTheme();
  if (!of || !fin?.data) return null;
  const sum = reviewSummary({ pending: of.pending, connections: of.connections, rules: of.rules, categories: fin.data.categories });
  if (!sum) return null;
  const title = `${sum.count} ${sum.count === 1 ? 'movimentação do banco' : 'movimentações do banco'} para revisar`;
  const meta = `${sum.bankName} · ${lastSyncLabel([sum.lastSync])}${sum.withSuggestion > 0 ? ` · ${sum.withSuggestion} com sugestão` : ''}`;
  return (
    <Card padding="tight" accessibilityLabel={title} onPress={() => router.push('/financas/revisar')}>
      <View style={s.row}>
        <ModuleIcon icon={RefreshCw} tone="tonal" />
        <View style={s.text}>
          <Text variant="item" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <Icon icon={ChevronRight} size={t.icon.small + t.space[0.5]} color="textQuaternary" />
      </View>
    </Card>
  );
}

/** Para o Hoje: mesmo bloco, null sem sessão. */
export const TodayBankReviewBlock = BankReviewBlock;

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  text: { flex: 1, minWidth: 0, gap: t.space[0.5] },
}));
