// Bloco de entrada da fila do banco (protótipo of-entrada): aparece em Finanças, acima de "A confirmar", e no Hoje.
// Some sozinho com a fila vazia.
import { router } from 'expo-router';
import { ChevronRight, Landmark, Sparkles } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Tag, Text, makeStyles, useTheme, usePress } from '@/shared/ui';

import { useFinanceMaybe } from '../hooks/FinanceData';
import { useOpenFinance } from '../hooks/OpenFinanceData';
import { lastSyncLabel } from '../screens/BankReviewScreen';
import { reviewSummary } from './bankReviewSummary';
import { Block, Disc } from './ui';

export function BankReviewBlock() {
  const of = useOpenFinance();
  const fin = useFinanceMaybe();
  const s = useStyles();
  const t = useTheme();
  const press = usePress(false);
  if (!of || !fin?.data) return null;
  const sum = reviewSummary({ pending: of.pending, connections: of.connections, rules: of.rules, categories: fin.data.categories });
  if (!sum) return null;
  return (
    <Block>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${sum.count} do ${sum.bankName} para revisar`}
        onPress={() => router.push('/financas/revisar')}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
      >
        <Animated.View style={press.style}>
        <View style={s.row}>
          <Disc icon={Landmark} />
          <View style={s.text}>
            <Text variant="emphasis">
              {sum.count} do {sum.bankName} para revisar
            </Text>
            <Text variant="caption" tone="tertiary">
              {lastSyncLabel([sum.lastSync])}
            </Text>
          </View>
          <Icon icon={ChevronRight} size={t.icon.small} color="textQuaternary" />
        </View>
        {sum.withSuggestion > 0 && (
          <View style={s.tags}>
            <Tag label={`${sum.withSuggestion} com sugestão`} tone="tonal" icon={Sparkles} />
          </View>
        )}
        </Animated.View>
      </Pressable>
    </Block>
  );
}

/** Para o Hoje: mesmo bloco, null sem sessão. */
export const TodayBankReviewBlock = BankReviewBlock;

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.moduleIcon, paddingVertical: t.space[2] },
  text: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  tags: { flexDirection: 'row', gap: t.space[2], flexWrap: 'wrap', paddingBottom: t.space[2] },
}));
