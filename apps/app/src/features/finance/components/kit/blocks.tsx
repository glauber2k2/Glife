// Blocos de topo e de apoio das telas de Finanças (protótipo v2): saldo em destaque, par de números, seletor de mês em
// pílula e a nota "i" do fim das telas.
import { CalendarClock, ChevronLeft, ChevronRight, Info } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Card, Icon, IconButton, Tag, Text, makeStyles, usePress, useTheme, type TextTone, ToolbarStepper, usePane, frame } from '@/shared/ui';

import { useCountUp } from '../ui';

/** "Saldo hoje" + número grande (sobe contando) + pílula tonal com o esperado. */
export function HeroBalance({ label, value, caption }: { label: string; value: string; caption?: string }) {
  const s = useStyles();
  const { flat } = usePane();
  return (
    <View style={s.hero}>
      <Text variant="small" tone="tertiary">
        {label}
      </Text>
      <Text variant="balance" numeric numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {!!caption && flat && (
        <Text variant="small" tone="tertiary" numeric>
          {caption}
        </Text>
      )}
      {!!caption && !flat && (
        <View style={s.heroCaption}>
          <Tag label={caption} tone="tonal" icon={CalendarClock} large />
        </View>
      )}
    </View>
  );
}

/** Número que sobe contando (800 ms) e já formatado. */
export function useCountedMoney(cents: number, format: (c: number) => string): string {
  return format(Math.round(useCountUp(cents)));
}

export interface Stat {
  label: string;
  /** ponto da legenda: verde (entra) ou cinza (sai) */
  dot: 'positive' | 'neutral';
  value: string;
  valueTone?: TextTone;
  sub?: string;
}

/** Dois números lado a lado num cartão; com `onPress` vira botão com a linha "Próximo: …" embaixo. */
export function StatPair({
  items,
  onPress,
  accessibilityLabel,
  footer,
}: {
  items: readonly [Stat, Stat];
  onPress?: () => void;
  accessibilityLabel?: string;
  footer?: { lead: string; text: string; value?: string };
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(!onPress);
  const { flat, kind, width } = usePane();
  // Lista estreita: o valor inteiro vale mais que o tamanho dele.
  const small = kind === 'list' && width < frame.listPane[2];
  const grid = (
    <View style={[s.grid, flat && s.gridPane]}>
      {items.map((k, i) => (
        <View key={k.label} style={[s.stat, flat ? s.statPane : i > 0 && s.statDivider]}>
          <View style={s.statLabel}>
            <View style={[s.dot, k.dot === 'positive' ? s.dotPositive : s.dotNeutral]} />
            <Text variant="micro" tone="tertiary" numberOfLines={1}>
              {k.label}
            </Text>
          </View>
          <Text variant={small ? 'amount' : 'statValue'} tone={k.valueTone ?? 'primary'} numeric numberOfLines={1} adjustsFontSizeToFit>
            {k.value}
          </Text>
          {!!k.sub && (
            <Text variant="micro" tone="tertiary" numberOfLines={1}>
              {k.sub}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
  if (!onPress) return <Card padding="none">{grid}</Card>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={press.style}>
        <Card padding="none">
          {grid}
          {footer && !flat && (
            <>
              <View style={s.footDivider} />
              <View style={s.foot}>
                <Icon icon={CalendarClock} size={t.icon.small} color="textTertiary" />
                <Text variant="chapterMeta" numberOfLines={1} style={s.footText}>
                  <Text variant="chapterMeta" style={s.bold}>
                    {footer.lead}
                  </Text>{' '}
                  <Text variant="chapterMeta" tone="tertiary">
                    {footer.text}
                  </Text>
                </Text>
                {!!footer.value && (
                  <Text variant="chapterMeta" numeric style={s.bold}>
                    {footer.value}
                  </Text>
                )}
                <Icon icon={ChevronRight} size={t.icon.small + t.space[0.5]} color="textQuaternary" />
              </View>
            </>
          )}
        </Card>
      </Animated.View>
    </Pressable>
  );
}

/** Seletor de mês em pílula (44): setas esmaecidas quando não há para onde ir. */
export function MonthPill({ label, onPrev, onNext }: { label: string; onPrev?: () => void; onNext?: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const { flat } = usePane();
  if (flat) return <ToolbarStepper label={label} canPrev={!!onPrev} canNext={!!onNext} onPrev={() => onPrev?.()} onNext={() => onNext?.()} />;
  return (
    <View style={s.pill}>
      <View style={!onPrev && s.faded}>
        <IconButton icon={ChevronLeft} label="Anterior" variant="ghost" size={t.size.iconButtonSmall} disabled={!onPrev} onPress={onPrev} />
      </View>
      <Text variant="pillLabel" numberOfLines={1}>
        {label}
      </Text>
      <View style={!onNext && s.faded}>
        <IconButton icon={ChevronRight} label="Próximo" variant="ghost" size={t.size.iconButtonSmall} disabled={!onNext} onPress={onNext} />
      </View>
    </View>
  );
}

/** Nota com "i" no fim das telas: regra curta do módulo. */
export function InfoNote({ children }: { children: string }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.info}>
      <View style={s.infoIcon}>
        <Icon icon={Info} size={t.icon.small} color="textTertiary" />
      </View>
      <Text variant="caption" tone="tertiary" style={s.infoText}>
        {children}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[1.5] },
  heroCaption: { flexDirection: 'row', flexWrap: 'wrap', marginTop: t.space[1] },
  grid: { flexDirection: 'row' },
  stat: { flex: 1, minWidth: 0, gap: t.space[1], padding: t.space[4] },
  gridPane: { gap: t.space[8] },
  statPane: { padding: t.space[0] },
  statDivider: { borderLeftWidth: t.hairline, borderLeftColor: t.colors.hairline },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  dot: { width: t.size.legendDot, height: t.size.legendDot, borderRadius: t.radius.full },
  dotPositive: { backgroundColor: t.colors.success },
  dotNeutral: { backgroundColor: t.colors.textSecondary },
  footDivider: { height: t.hairline, backgroundColor: t.colors.hairline, marginHorizontal: t.space[4] },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
    minHeight: t.size.button,
    paddingVertical: t.space[2.5],
    paddingLeft: t.space[4],
    paddingRight: t.space[3],
  },
  footText: { flex: 1, minWidth: 0 },
  bold: { fontFamily: t.type.pillLabel.font },
  pill: {
    height: t.size.buttonMedium,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[1],
  },
  faded: { opacity: t.opacity.faint },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[2.5], paddingHorizontal: t.space[1] },
  infoIcon: { paddingTop: t.hairline },
  infoText: { flex: 1 },
}));
