// Cartão vivo da Nova senha: ganha letra, nome, conta e pontos enquanto se digita. Em janela larga vira o lado esquerdo.
import type { Strength } from '@glife/domain/vault';
import { KeyRound, Star } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { ZoomIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon, Reveal, Text, makeStyles, moduleColors, usePress, useReduceMotion, useTheme } from '@/shared/ui';

import { Padlock } from './Padlock';
import { nameHue } from './Secret';

const OPEN: Record<Strength, number> = { weak: 0.8, fair: 0.4, strong: 0 };
const DOTS = { min: 6, max: 16, perLetter: 0.7 };

export interface VaultCardProps {
  name: string;
  account: string;
  /** tamanho da senha: o cartão nunca recebe a senha */
  letters: number;
  /** null: ainda sem senha */
  level: Strength | null;
  /** lado esquerdo da janela larga */
  tall?: boolean;
  favorite: boolean;
  onFavorite: () => void;
}

const advice = ({ name, account, level }: VaultCardProps) =>
  !name ? 'Comece pelo site.' : !account ? 'Qual conta você usa lá?' : level !== 'strong' ? 'Falta uma senha forte.' : 'Pronta para guardar.';

export function VaultCard(props: VaultCardProps) {
  const { name, account, letters, level, tall, favorite, onFavorite } = props;
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const dots = letters ? Math.min(DOTS.max, Math.max(DOTS.min, Math.round(letters * DOTS.perLetter))) : 0;
  const phrase = advice(props);
  return (
    <View style={[s.card, tall ? s.tall : s.wide]}>
      <View style={tall ? s.lockTall : s.lock} pointerEvents="none" needsOffscreenAlphaCompositing>
        <Padlock size={tall ? t.size.vaultLockLarge : t.size.vaultLock} open={level ? OPEN[level] : 1} />
      </View>
      {tall && (
        <View style={s.top}>
          <View style={s.advice} accessibilityLiveRegion="polite">
            <Reveal key={phrase}>
              <Text variant="continueTitle" tone="onAccent">
                {phrase}
              </Text>
            </Reveal>
          </View>
          <FavoriteStar on={favorite} onPress={onFavorite} />
        </View>
      )}
      <View style={[s.who, tall && s.whoTall]}>
        <Letter name={name} />
        <View style={s.texts}>
          <Text variant="heading" tone="onAccent" numberOfLines={1}>
            {name || 'Sua senha nova'}
          </Text>
          <Text variant="small" tone="onAccent" numberOfLines={1} style={s.soft}>
            {account || 'A conta aparece aqui'}
          </Text>
        </View>
      </View>
      <View style={[s.dots, tall && s.dotsTall]} aria-hidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: dots }, (_, i) => (
          <Animated.View key={i} entering={reduceMotion ? undefined : ZoomIn.duration(t.motion.standard)} style={s.dot} />
        ))}
      </View>
    </View>
  );
}

function Letter({ name }: { name: string }) {
  const s = useStyles();
  const t = useTheme();
  const letter = [...name.trim()][0]?.toUpperCase();
  return (
    <View style={s.letter} aria-hidden importantForAccessibility="no-hide-descendants">
      <Pop key={letter ?? ''}>
        {letter ? (
          <Text variant="paneTitle" style={{ color: moduleColors(nameHue(name), 'light').strong }}>
            {letter}
          </Text>
        ) : (
          <Icon icon={KeyRound} size={t.icon.large} color="onWhite" />
        )}
      </Pop>
    </View>
  );
}

/** Sobe com mola ao surgir. Valor compartilhado: `entering` próprio não existe no navegador. */
function Pop({ children }: { children: ReactNode }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    shown.set(reduceMotion ? 1 : withSpring(1, t.spring.tap));
  }, [shown, reduceMotion, t]);
  const travel = t.size.vaultLetter / 2;
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, shown.get())), transform: [{ translateY: travel * (1 - shown.get()) }, { scale: 0.6 + 0.4 * shown.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function FavoriteStar({ on, onPress }: { on: boolean; onPress: () => void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel="Favorita" accessibilityState={{ checked: on }} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.star, press.style]}>
        <StarIcon on={on} onAccent />
      </Animated.View>
    </Pressable>
  );
}

/** Estrela que gira e se preenche ao marcar. */
export function StarIcon({ on, onAccent }: { on: boolean; onAccent?: boolean }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const turn = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    turn.set(reduceMotion ? (on ? 1 : 0) : withSpring(on ? 1 : 0, t.spring.tap));
  }, [turn, on, reduceMotion, t]);
  // Uma ponta da estrela: 360 / 5.
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${72 * turn.get()}deg` }] }));
  const color = onAccent ? t.colors.onAccent : on ? t.colors.accentInk : t.colors.textTertiary;
  return (
    <Animated.View style={style}>
      <Star size={t.icon.size} strokeWidth={t.icon.strokeWidth} color={color} fill={on ? color : 'none'} />
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.accent, overflow: 'hidden' },
  wide: { height: t.size.vaultCard, borderRadius: t.radius.dialog, padding: t.space[5], justifyContent: 'space-between' },
  tall: { flex: 1, paddingVertical: t.space[8], paddingHorizontal: t.space[7] },
  lock: { position: 'absolute', right: -t.space[3.5], bottom: -t.space[12], opacity: t.opacity.watermark },
  lockTall: { position: 'absolute', right: t.space[5], bottom: -t.space[12] * 2, opacity: t.opacity.watermark },
  top: { flexDirection: 'row', alignItems: 'flex-start' },
  advice: { flex: 1, minHeight: t.type.continueTitle.lineHeight * 2 },
  star: { width: t.touch.minTarget, height: t.touch.minTarget, marginTop: -t.space[1.5], marginRight: -t.space[3], alignItems: 'center', justifyContent: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5] },
  whoTall: { marginTop: t.space[5] },
  texts: { flex: 1, minWidth: t.space[0] },
  soft: { opacity: t.opacity.soft },
  letter: { width: t.size.vaultLetter, height: t.size.vaultLetter, borderRadius: t.radius.field, backgroundColor: t.colors.onAccent, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dots: { flexDirection: 'row', gap: t.space[1.5], height: t.size.vaultDot },
  dotsTall: { marginTop: t.space[6] },
  dot: { width: t.size.vaultDot, height: t.size.vaultDot, borderRadius: t.radius.full, backgroundColor: t.colors.onAccent },
}));
