// Barra do trecho selecionado (protótipo Bíblia, 06/12/2026): cartão inverso que sobe do rodapé, em três linhas:
// 1) "Romanos 8:28–30 · 3 versículos" e limpar · 2) as cores (bolinhas de 36; a marcada ganha um anel) e, à direita,
// sublinhar em vez de grifar · 3) Anotar, Copiar, Ligar a… e Glife (cobalto, com o mascote). Tocar na cor que já
// está marcada apaga a marcação.
import { HIGHLIGHT_COLORS, type HighlightColor, type HighlightMark } from '@glife/domain/bible';
import { Underline, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconButton, Mascot, Text, makeStyles, usePress, useReduceMotion, useTheme } from '@/shared/ui';

export const COLOR_NAMES: Record<HighlightColor, string> = { yellow: 'amarelo', green: 'verde', blue: 'azul', pink: 'rosa', orange: 'laranja' };

export interface PassageBarAction {
  id: string;
  label: string;
  icon: LucideIcon;
  run(): void;
}

export interface PassageBarProps {
  /** "Romanos 8:28–30 · 3 versículos" */
  refLabel: string;
  underline: boolean;
  onUnderlineChange(on: boolean): void;
  /** marcação comum a todos os selecionados (null = nenhuma ou misturadas) */
  current: HighlightMark | null;
  busy: boolean;
  actions: readonly PassageBarAction[];
  onMark(mark: HighlightMark): void;
  onClear(): void;
  onGlife(): void;
  onClose(): void;
}

export function PassageBar({ refLabel, underline, onUnderlineChange, current, busy, actions, onMark, onClear, onGlife, onClose }: PassageBarProps) {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const style = underline ? 'underline' : 'highlight';
  return (
    <Animated.View
      pointerEvents="box-none"
      entering={reduceMotion ? undefined : FadeInDown.duration(t.motion.standard)}
      exiting={reduceMotion ? undefined : FadeOut.duration(t.motion.tap)}
      style={[s.host, { bottom: t.space[4] + insets.bottom }]}
    >
      <View style={s.bar} accessibilityRole="toolbar" accessibilityLabel={`Ações do trecho ${refLabel}`}>
        <View style={s.head}>
          <Text variant="amount" tone="inverse" style={s.ref} numberOfLines={1}>
            {refLabel}
          </Text>
          <IconButton icon={X} label="Limpar seleção" variant="onInverse" size={t.size.iconButtonSmall} onPress={onClose} />
        </View>
        <View style={s.colors} accessibilityRole="radiogroup" accessibilityLabel="Cor da marcação">
          {HIGHLIGHT_COLORS.map((c) => {
            const on = current?.color === c && current.style === style;
            return (
              <Pressable
                key={c}
                disabled={busy}
                onPress={() => (on ? onClear() : onMark({ color: c, style }))}
                accessibilityRole="radio"
                accessibilityLabel={on ? `Apagar ${underline ? 'sublinhado' : 'grifo'} ${COLOR_NAMES[c]}` : `${underline ? 'Sublinhar' : 'Grifar'} em ${COLOR_NAMES[c]}`}
                accessibilityState={{ checked: on, disabled: busy }}
                style={[s.swatch, { backgroundColor: underline ? t.colors.onInverseSoft : t.colors.highlightSwatch[c] }, on && s.ring]}
              >
                <View style={[s.swatchLine, { backgroundColor: t.colors.highlightSwatchLine[c], opacity: underline ? t.opacity.full : t.opacity.hidden }]} />
              </Pressable>
            );
          })}
          <View style={s.grow} />
          <Pressable
            onPress={() => onUnderlineChange(!underline)}
            accessibilityRole="switch"
            accessibilityLabel="Sublinhar em vez de grifar"
            accessibilityState={{ checked: underline }}
            style={[s.toggle, { backgroundColor: underline ? t.colors.accent : t.colors.onInverseFaint }]}
          >
            <Icon icon={Underline} size={t.icon.blockSmall + t.hairline} color="inverseInk" />
          </Pressable>
        </View>
        <View style={s.actions}>
          {actions.map((a) => (
            <BarButton key={a.id} label={a.label} disabled={busy} onPress={a.run}>
              <Icon icon={a.icon} size={t.icon.size} color="inverseInk" />
            </BarButton>
          ))}
          <BarButton label="Glife" a11y={`Perguntar ao Glife sobre ${refLabel}`} glife disabled={busy} onPress={onGlife}>
            <Mascot size={t.icon.large} color={t.colors.onAccent} eyes={t.colors.accent} />
          </BarButton>
        </View>
      </View>
    </Animated.View>
  );
}

function BarButton({ label, a11y, glife, disabled, onPress, children }: { label: string; a11y?: string; glife?: boolean; disabled: boolean; onPress(): void; children: React.ReactNode }) {
  const s = useStyles();
  const press = usePress(disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.slot}
    >
      <Animated.View style={[s.button, glife && s.glife, disabled && s.disabled, press.style]}>
        {children}
        <Text variant="note" tone={glife ? 'onAccent' : 'inverse'} numberOfLines={1} style={s.label}>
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
    boxShadow: t.colors.shadow.level2,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], paddingLeft: t.space[1.5] },
  ref: { flex: 1 },
  colors: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingHorizontal: t.space[1.5] },
  swatch: { width: t.size.markSwatch, height: t.size.markSwatch, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'flex-end' },
  ring: { boxShadow: `0px 0px 0px 2px ${t.colors.inverse}, 0px 0px 0px 4px ${t.colors.inverseInk}` },
  swatchLine: { width: t.size.markLine, height: t.size.markLineHeight, marginBottom: t.space[2] + t.hairline, borderRadius: t.radius.full },
  grow: { flex: 1 },
  toggle: { width: t.touch.minTarget, height: t.size.markSwatch, borderRadius: t.radius.heroIcon, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: t.space[1.5] },
  slot: { flex: 1, minWidth: t.space[0] },
  button: {
    height: t.size.passageAction,
    borderRadius: t.radius.field,
    backgroundColor: t.colors.onInverseFaint,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[1],
  },
  glife: { backgroundColor: t.colors.accent, boxShadow: t.colors.shadow.fab },
  label: { fontFamily: t.type.amount.font },
  disabled: { opacity: t.opacity.disabled },
}));
