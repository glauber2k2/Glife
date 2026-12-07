// Cartão do Glife no início da Bíblia (protótipo Bíblia, 06/12/2026): o mascote "lendo com você" puxa conversa com
// dicas que mudam sozinhas a cada 6,5 s; tocar nele faz ele sorrir. O campo "Pergunte sobre a Bíblia…" abre a conversa.
import { Mic } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Mascot, Text, makeStyles, riseIn, usePress, useTheme } from '@/shared/ui';

const TIP_MS = 6500;
const SMILE_MS = 1400;

export function GlifeHomeCard({ tips, onAsk }: { tips: readonly string[]; onAsk(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const [tip, setTip] = useState(0);
  const [happy, setHappy] = useState(false);
  const smile = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count = tips.length;
  useEffect(() => {
    if (count < 2) return;
    const id = setInterval(() => setTip((n) => (n + 1) % count), TIP_MS);
    return () => clearInterval(id);
  }, [count]);
  useEffect(() => () => {
    if (smile.current) clearTimeout(smile.current);
  }, []);
  const poke = () => {
    setHappy(true);
    setTip(count - 1);
    if (smile.current) clearTimeout(smile.current);
    smile.current = setTimeout(() => setHappy(false), SMILE_MS);
  };

  return (
    <View style={s.card} accessibilityLabel="Pergunte ao Glife">
      <View style={s.top}>
        <Pressable style={s.block} onPress={poke} accessibilityRole="button" accessibilityLabel="Cumprimentar o Glife">
          <Mascot size={t.size.glifeBlockMascot} color={t.colors.accent} eyes={t.colors.card} mood={happy ? 'feliz' : 'normal'} activity={happy ? 'rest' : 'peek'} />
        </Pressable>
        <View style={s.texts}>
          <View style={s.status}>
            <Text variant="nameSmall">Glife</Text>
            <View style={s.dot} />
            <Text variant="eyebrowMedium" tone="tertiary" style={s.statusText}>
              lendo com você
            </Text>
          </View>
          <Animated.View key={tip} entering={riseIn(0, t.motion.standard)}>
            <Text variant="tip" accessibilityLiveRegion="polite">
              {tips[tip % Math.max(count, 1)]}
            </Text>
          </Animated.View>
        </View>
      </View>
      <Pressable onPress={onAsk} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel="Pergunte sobre a Bíblia">
        <Animated.View style={[s.ask, press.style]}>
          <Text variant="tip" tone="tertiary" style={s.grow} numberOfLines={1}>
            Pergunte sobre a Bíblia…
          </Text>
          <View style={s.mic}>
            <Icon icon={Mic} size={t.icon.blockSmall} color="onAccent" />
          </View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.card, borderRadius: t.radius.card, padding: t.space[4], gap: t.space[3.5] },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[3] },
  block: { width: t.size.glifeBlock, height: t.size.glifeBlock, borderRadius: t.radius.fieldLarge, backgroundColor: t.colors.tonal, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: t.space[0], gap: t.space[1] },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  statusText: { lineHeight: t.type.nameSmall.lineHeight },
  dot: { width: t.space[1.5], height: t.space[1.5], borderRadius: t.radius.full, backgroundColor: t.colors.success },
  ask: {
    height: t.size.search,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.bg,
    paddingLeft: t.space[4.5],
    paddingRight: t.space[1.5],
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
  },
  grow: { flex: 1 },
  mic: { width: t.size.iconButtonSmall, height: t.size.iconButtonSmall, borderRadius: t.radius.full, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center' },
}));
