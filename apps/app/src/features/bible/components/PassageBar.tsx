// Barra invertida dos versículos selecionados (protótipo Main.dc.html): sobe em 400 ms do fundo com sombra nível 3.
// Linha 1: referência (e contagem quando > 1) + fechar. Linha 2: bolinhas de cor (tocar na cor ativa apaga a marca)
// e botão Sublinhar à direita. Linha 3: 4 blocos iguais — Anotar · Copiar · Ligar a… · Glife (cobalto).
import { HIGHLIGHT_COLORS, type HighlightColor, type HighlightMark, type HighlightStyle } from '@glife/domain/bible';
import { Copy, Link2, NotebookPen, Sparkles, Underline, X, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconButton, Text, makeStyles, usePress, useReduceMotion, useTheme } from '@/shared/ui';

const COLOR_NAMES: Record<HighlightColor, string> = { yellow: 'amarelo', green: 'verde', blue: 'azul', pink: 'rosa' };

export interface PassageBarProps {
  /** "Romanos 8:28" ou "Romanos 8:28–30 · 3 versículos" */
  refLabel: string;
  mode: HighlightStyle;
  onModeChange(mode: HighlightStyle): void;
  /** marcação comum a todos os selecionados (null = nenhuma ou misturadas) */
  current: HighlightMark | null;
  busy: boolean;
  onMark(mark: HighlightMark): void;
  onClear(): void;
  onAnnotate(): void;
  onCopy(): void;
  onLink(): void;
  onAskGlife(): void;
  onClose(): void;
}

export function PassageBar({
  refLabel,
  mode,
  onModeChange,
  current,
  busy,
  onMark,
  onClear,
  onAnnotate,
  onCopy,
  onLink,
  onAskGlife,
  onClose,
}: PassageBarProps) {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const rise = useSharedValue(0);

  useEffect(() => {
    const [a, b, c, d] = t.easing.enter;
    rise.set(
      reduceMotion
        ? withTiming(1, { duration: t.motion.reduced })
        : withTiming(1, { duration: t.motion.sheetIn, easing: Easing.bezier(a, b, c, d) }),
    );
  }, [rise, reduceMotion, t]);

  const hostStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? rise.get() : 1,
    transform: reduceMotion ? [] : [{ translateY: (1 - rise.get()) * (t.size.readerAction * 3) }],
  }));

  const underline = mode === 'underline';

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[s.host, { bottom: t.space[4] + insets.bottom }, hostStyle]}
    >
      <View style={s.bar} accessibilityRole="toolbar" accessibilityLabel={`Ações do trecho ${refLabel}`}>
        <View style={s.topRow}>
          <Text variant="item" tone="inverse" style={s.ref} numberOfLines={1}>
            {refLabel}
          </Text>
          <IconButton icon={X} label="Limpar seleção" variant="onInverse" size={t.size.iconButtonSmall} onPress={onClose} />
        </View>

        <View style={s.colorsRow} accessibilityRole="radiogroup" accessibilityLabel="Cor da marcação">
          {HIGHLIGHT_COLORS.map((c) => {
            const on = current?.color === c && current.style === mode;
            return (
              <ColorDot
                key={c}
                color={c}
                underline={underline}
                active={on}
                disabled={busy}
                onPress={() => (on ? onClear() : onMark({ color: c, style: mode }))}
              />
            );
          })}
          <View style={s.spacer} />
          <UnderlineToggle
            active={underline}
            disabled={busy}
            onPress={() => onModeChange(underline ? 'highlight' : 'underline')}
          />
        </View>

        <View style={s.actionsGrid}>
          <ActionTile label="Anotar" icon={NotebookPen} disabled={busy} onPress={onAnnotate} />
          <ActionTile label="Copiar" icon={Copy} disabled={busy} onPress={onCopy} />
          <ActionTile label="Ligar a…" icon={Link2} disabled={busy} onPress={onLink} />
          <ActionTile label="Glife" icon={Sparkles} accent disabled={busy} onPress={onAskGlife} />
        </View>
      </View>
    </Animated.View>
  );
}

function ColorDot({
  color,
  underline,
  active,
  disabled,
  onPress,
}: {
  color: HighlightColor;
  underline: boolean;
  active: boolean;
  disabled: boolean;
  onPress(): void;
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(disabled);
  const label = active
    ? `Remover marcação em ${COLOR_NAMES[color]}`
    : `${underline ? 'Sublinhar' : 'Grifar'} em ${COLOR_NAMES[color]}`;
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: active, disabled }}
    >
      <Animated.View style={[s.dotRing, active && s.dotRingOn, press.style]}>
        <View style={[s.dot, underline ? s.dotUnderline : { backgroundColor: t.colors.highlight[color] }]}>
          <View
            pointerEvents="none"
            style={[
              s.dotLine,
              {
                backgroundColor: t.colors.highlightLine[color],
                opacity: underline ? t.opacity.full : t.opacity.hidden,
              },
            ]}
          />
        </View>
      </Animated.View>
    </Pressable>
  );
}

function UnderlineToggle({ active, disabled, onPress }: { active: boolean; disabled: boolean; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(disabled);
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="switch"
      accessibilityLabel="Sublinhar em vez de grifar"
      accessibilityState={{ checked: active, disabled }}
    >
      <Animated.View style={[s.ulBtn, active && s.ulBtnOn, press.style]}>
        <Icon icon={Underline} size={t.icon.blockSmall} color="inverseInk" />
      </Animated.View>
    </Pressable>
  );
}

function ActionTile({
  label,
  icon,
  accent = false,
  disabled,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  accent?: boolean;
  disabled: boolean;
  onPress(): void;
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.actionSlot}
    >
      <Animated.View style={[s.actionTile, accent && s.actionAccent, disabled && s.disabled, press.style]}>
        <Icon icon={icon} size={t.icon.size} color="inverseInk" />
        <Text variant="headerCaption" tone="inverse" numberOfLines={1} style={s.actionLabel}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: t.space[3], right: t.space[3], alignItems: 'center', zIndex: t.layer.float },
  bar: {
    width: '100%',
    maxWidth: t.layout.sheetMaxWidth,
    padding: t.space[3],
    gap: t.space[3],
    borderRadius: t.radius.card,
    backgroundColor: t.colors.inverse,
    boxShadow: t.colors.shadow.level3,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], paddingLeft: t.space[1.5] },
  ref: { flex: 1, fontFamily: t.type.emphasis.font },
  colorsRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingHorizontal: t.space[1.5] },
  spacer: { flex: 1 },
  dotRing: {
    width: t.size.colorDot + t.space[1],
    height: t.size.colorDot + t.space[1],
    borderRadius: t.radius.full,
    padding: t.space[0.5],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: t.field.ring,
    borderColor: 'transparent',
  },
  dotRingOn: { borderColor: t.colors.inverseInk },
  dot: {
    width: t.size.colorDot - t.space[0.5],
    height: t.size.colorDot - t.space[0.5],
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  dotUnderline: { backgroundColor: t.colors.onInverseSoft },
  dotLine: {
    width: t.space[4.5],
    height: t.size.underline + t.hairline,
    marginBottom: t.space[2],
    borderRadius: t.radius.full,
  },
  ulBtn: {
    width: t.size.underlineToggle,
    height: t.size.colorDot,
    borderRadius: t.radius.heroIcon,
    backgroundColor: t.colors.onInverseSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ulBtnOn: { backgroundColor: t.colors.accent },
  actionsGrid: { flexDirection: 'row', gap: t.space[1.5] },
  actionSlot: { flex: 1, minWidth: t.space[0] },
  actionTile: {
    height: t.size.readerAction,
    borderRadius: t.radius.field,
    backgroundColor: t.colors.onInverseSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[1.5],
    paddingHorizontal: t.space[1],
  },
  actionAccent: { backgroundColor: t.colors.accent },
  actionLabel: { fontFamily: t.type.tag.font },
  disabled: { opacity: t.opacity.disabled },
}));
