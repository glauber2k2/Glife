// Listas de Investimentos (protótipo "Glife — Investimentos"): cartão com divisórias do texto até a borda, linha de
// ativo com a participação na carteira e linha de evento, movimento ou nota.
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, isValidElement, useEffect, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Icon, ModuleIcon, Text, makeStyles, moduleColors, useReduceMotion, usePress, useTheme, type TextTone } from '@/shared/ui';

export function InvestList({ children }: { children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.list}>
      {Children.toArray(children).map((row, i) => (
        <View key={isValidElement(row) && row.key !== null ? row.key : i}>
          {i > 0 && <View style={s.divider} />}
          {row}
        </View>
      ))}
    </View>
  );
}

/** Barra que cresce da esquerda (x) ou da base (y) quando aparece. */
export function GrowBar({ axis, delay = 0, style }: { axis: 'x' | 'y'; delay?: number; style: StyleProp<ViewStyle> }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const grown = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    const [a, b, c, d] = t.easing.enter;
    grown.set(reduceMotion ? 1 : withDelay(delay, withTiming(1, { duration: t.motion.grow, easing: Easing.bezier(a, b, c, d) })));
  }, [grown, delay, reduceMotion, t]);
  const scale = useAnimatedStyle(() => ({ transform: [axis === 'x' ? { scaleX: grown.get() } : { scaleY: grown.get() }] }));
  return <Animated.View style={[style, axis === 'x' ? s.fromLeft : s.fromBottom, scale]} />;
}

export function HoldingRow({ icon, hue, name, sub, share, width, value, change, changeTone, onPress }: {
  icon: LucideIcon;
  hue: number;
  name: string;
  sub: string;
  /** fração da carteira (0–1) */
  share: number;
  /** barra em relação ao maior ativo (0–1) */
  width: number;
  value: string;
  change: string;
  changeTone: TextTone;
  onPress: () => void;
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${value}, ${change} no mês`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.row, s.holding, press.style]}>
        <ModuleIcon icon={icon} hue={hue} />
        <View style={s.texts}>
          <Text variant="item" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="note" tone="tertiary" numeric numberOfLines={1}>
            {sub}
          </Text>
          <View style={s.shareLine}>
            <View style={s.track}>
              <GrowBar axis="x" delay={t.motion.barDelay} style={[s.fill, { width: `${width * 100}%`, backgroundColor: moduleColors(hue, t.scheme).chart }]} />
            </View>
            <Text variant="tab" tone="tertiary" numeric align="right" style={s.share}>
              {`${Math.round(share * 100)}%`}
            </Text>
          </View>
        </View>
        <View style={s.right}>
          <Text variant="amount" numeric>
            {value}
          </Text>
          <Text variant="note" tone={changeTone} numeric style={s.strong}>
            {change}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

/** Evento, movimento ou nota: valor à direita, ou a seta quando só abre outra tela. */
export function EventRow({ icon, hue, title, sub, value, valueTone, onPress }: { icon: LucideIcon; hue: number; title: string; sub: string; value?: string; valueTone?: TextTone; onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, sub, value].filter(Boolean).join(', ')} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.row, s.event, press.style]}>
        <ModuleIcon icon={icon} hue={hue} />
        <View style={s.texts}>
          <Text variant="item" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="tertiary" numeric numberOfLines={1}>
            {sub}
          </Text>
        </View>
        {value ? (
          <Text variant="amount" tone={valueTone} numeric>
            {value}
          </Text>
        ) : (
          <Icon icon={ChevronRight} size={t.icon.size - t.space[0.5]} color="textTertiary" />
        )}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  list: { backgroundColor: t.colors.card, borderRadius: t.radius.card, paddingVertical: t.space[1], overflow: 'hidden' },
  divider: { height: t.hairline, marginLeft: t.size.holdingInset, backgroundColor: t.colors.hairline },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3], paddingHorizontal: t.space[4] },
  holding: { minHeight: t.size.holdingRow },
  event: { minHeight: t.size.listRow },
  texts: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  shareLine: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], marginTop: t.space[1] },
  track: { flex: 1, height: t.size.trackThin, borderRadius: t.radius.full, backgroundColor: t.colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full },
  fromLeft: { transformOrigin: 'left center' },
  fromBottom: { transformOrigin: 'center bottom' },
  share: { width: t.size.shareColumn, fontFamily: t.type.micro.font },
  right: { flexShrink: 0, alignItems: 'flex-end', gap: t.space[0.5], paddingLeft: t.space[1] },
  strong: { fontFamily: t.type.tag.font },
}));
