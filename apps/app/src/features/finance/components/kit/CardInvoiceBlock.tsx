// Bloco de um cartão de crédito (protótipo v2, Início › Cartões): nome, fatura e vencimento, situação, valor em
// destaque, limite disponível com barra e o botão "Pagar R$ …" quando há o que pagar numa fatura fechada.
import type { InvoiceStatus } from '@glife/domain/finance';
import { CreditCard } from 'lucide-react-native';
import { View } from 'react-native';

import { Button, Card, ModuleIcon, ProgressBar, Tag, Text, makeStyles, useTheme, type TagTone } from '@/shared/ui';

import { INVOICE_STATUS } from '../status';

/** Tom do selo da situação da fatura (Início e Fatura). */
export const INVOICE_TAG_TONE: Record<InvoiceStatus, TagTone> = { open: 'tonal', closed: 'warning', partial: 'warning', paid: 'success', overdue: 'danger' };

export interface CardInvoiceBlockProps {
  name: string;
  /** "Fatura de janeiro · vence 10/01" */
  meta: string;
  status: InvoiceStatus;
  /** "Até agora · fecha 03/01", "Total da fatura", "Restante de R$ …", "Paga" */
  caption: string;
  value: string;
  /** limite: "Disponível R$ …" e "de R$ …"; sem limite cadastrado, nada */
  limit: { available: string; total: string; usedRatio: number } | null;
  payLabel: string | null;
  onPay: () => void;
  onPress: () => void;
}

export function CardInvoiceBlock(p: CardInvoiceBlockProps) {
  const s = useStyles();
  const t = useTheme();
  return (
    <Card padding="sm" gap={t.space[3.5]} onPress={p.onPress} accessibilityLabel={`${p.name}, ${p.meta}, ${INVOICE_STATUS[p.status].label}`}>
      <View style={s.head}>
        <ModuleIcon icon={CreditCard} tone="neutral" />
        <View style={s.texts}>
          <Text variant="item" numberOfLines={1}>
            {p.name}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {p.meta}
          </Text>
        </View>
        <Tag label={INVOICE_STATUS[p.status].label} tone={INVOICE_TAG_TONE[p.status]} />
      </View>
      <View style={s.values}>
        <View style={s.texts}>
          <Text variant="micro" tone="tertiary" numberOfLines={1}>
            {p.caption}
          </Text>
          <Text variant="cardValue" numeric numberOfLines={1} adjustsFontSizeToFit>
            {p.value}
          </Text>
        </View>
        {p.limit && (
          <View style={s.limit}>
            <Text variant="micro" tone="tertiary" numeric>
              {`Disponível ${p.limit.available}`}
            </Text>
            <Text variant="micro" tone="tertiary" numeric>
              {`de ${p.limit.total}`}
            </Text>
          </View>
        )}
      </View>
      {p.limit && <ProgressBar value={p.limit.usedRatio} thickness="budget" label={`Disponível ${p.limit.available} de ${p.limit.total}`} />}
      {p.payLabel && <Button label={p.payLabel} variant="secondary" size="compact" fullWidth onPress={p.onPay} />}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  texts: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  values: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[3] },
  limit: { alignItems: 'flex-end' },
}));
