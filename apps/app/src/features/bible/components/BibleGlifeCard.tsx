// Cartão vivo do Glife na raiz da Bíblia (protótipo Main.dc.html): avatar tonal 52×52 que sorri e dá um pulinho ao
// toque, dicas que alternam sozinhas a cada 6,5 s com base nos dados reais, e barra "Pergunte sobre a Bíblia…".
import { Mic } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Card, Icon, Mascot, Text, makeStyles, usePress, useReduceMotion, useTheme } from '@/shared/ui';

export interface BibleGlifeCardProps {
  tips: readonly [string, string, string];
  onAsk(): void;
}

export function BibleGlifeCard({ tips, onAsk }: BibleGlifeCardProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const pokePress = usePress();
  const askPress = usePress();
  const [tipIndex, setTipIndex] = useState(0);
  const [poked, setPoked] = useState(false);
  const pokeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fade = useSharedValue(1);

  useEffect(() => {
    const id = setInterval(() => {
      setTipIndex((cur) => (cur + 1) % tips.length);
    }, t.motion.tipRotate);
    return () => clearInterval(id);
  }, [tips.length, t.motion.tipRotate]);

  useEffect(() => {
    if (reduceMotion) {
      fade.set(1);
      return;
    }
    fade.set(0);
    fade.set(withTiming(1, { duration: t.motion.standard }));
  }, [tipIndex, fade, reduceMotion, t.motion.standard]);

  useEffect(() => () => void (pokeTimer.current && clearTimeout(pokeTimer.current)), []);

  const poke = () => {
    if (pokeTimer.current) clearTimeout(pokeTimer.current);
    setPoked(true);
    setTipIndex(2);
    pokeTimer.current = setTimeout(() => setPoked(false), t.motion.pokeHappy);
  };

  const tipStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  return (
    <Card padding="sm">
      <View style={s.root}>
        <View style={s.top}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cumprimentar o Glife"
            onPress={poke}
            onPressIn={pokePress.onPressIn}
            onPressOut={pokePress.onPressOut}
          >
            <Animated.View style={[s.avatar, pokePress.style]}>
              <Mascot size={t.size.glifeMascotCard} activity={poked ? 'happy' : 'peek'} eyes={t.colors.card} />
            </Animated.View>
          </Pressable>
          <View style={s.texts}>
            <View style={s.nameRow}>
              <Text variant="caption" style={s.name}>
                Glife
              </Text>
              <View style={s.dot} />
              <Text variant="caption" tone="tertiary">
                lendo com você
              </Text>
            </View>
            <Animated.View style={tipStyle} accessibilityLiveRegion="polite">
              <Text variant="small" style={s.tip}>
                {tips[tipIndex] ?? tips[0]}
              </Text>
            </Animated.View>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pergunte sobre a Bíblia"
          onPress={onAsk}
          onPressIn={askPress.onPressIn}
          onPressOut={askPress.onPressOut}
        >
          <Animated.View style={[s.askBar, askPress.style]}>
            <Text variant="item" tone="tertiary" style={s.askPlaceholder} numberOfLines={1}>
              Pergunte sobre a Bíblia…
            </Text>
            <View style={s.micBadge}>
              <Icon icon={Mic} size={t.icon.blockSmall} color="onAccent" />
            </View>
          </Animated.View>
        </Pressable>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space[3.5] },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[3] },
  avatar: {
    width: t.size.glifeAvatar,
    height: t.size.glifeAvatar,
    borderRadius: t.radius.glifeAvatar,
    backgroundColor: t.colors.tonal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, minWidth: t.space[0], gap: t.space[1] },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  name: { fontFamily: t.type.emphasis.font },
  dot: {
    width: t.size.statusDot,
    height: t.size.statusDot,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.success,
  },
  tip: { color: t.colors.text },
  askBar: {
    height: t.size.glifeInput,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.bg,
    paddingLeft: t.space[4.5],
    paddingRight: t.space[1.5],
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
  },
  askPlaceholder: { flex: 1, fontFamily: t.type.body.font },
  micBadge: {
    width: t.size.shortcutIcon,
    height: t.size.shortcutIcon,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
