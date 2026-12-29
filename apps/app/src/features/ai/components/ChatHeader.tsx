// Cabeçalho da conversa (protótipo de 04/12/2026): voltar; no centro a identidade (mascote com ponto de presença,
// "Glife AI ✦" e a frase de estado), que abre os Ajustes do Glife; relógio (conversas antigas) e lápis (nova).
import { ChevronLeft, History, SquarePen } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { IconButton, Mascot, Text, makeStyles, useReduceMotion, useTheme, type MascotActivity, type MascotMood } from '@/shared/ui';

import { Sparkles } from './Sparkles';

const STAR = 'M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10Z';

/** Entra subindo 6 e esmaecendo (o nome, o "AI" e a estrelinha, um depois do outro). */
function useRiseIn(index: number) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const v = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = t.easing.enter;
    v.set(withDelay(index * t.glife.wordmarkStagger, withTiming(1, { duration: t.glife.wordmarkIn, easing: Easing.bezier(a, b, c, d) })));
  }, [v, index, reduceMotion, t]);
  return useAnimatedStyle(() => ({ opacity: v.get(), transform: [{ translateY: t.space[1.5] * (1 - v.get()) }] }));
}

function Star() {
  const t = useTheme();
  const g = t.glife;
  const reduceMotion = useReduceMotion();
  const rise = useRiseIn(2);
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = t.easing.standard;
    const ease = Easing.bezier(a, b, c, d);
    const at = (f: number) => g.twinkle * f;
    // parada até 62%, cresce e gira até 72%, encolhe até 84%, volta até 100%
    v.set(
      withDelay(
        g.twinkleDelay,
        withRepeat(
          withSequence(withTiming(0, { duration: at(0.62) }), withTiming(1, { duration: at(0.1), easing: ease }), withTiming(2, { duration: at(0.12), easing: ease }), withTiming(3, { duration: at(0.16), easing: ease }), withTiming(0, { duration: 0 })),
          -1,
        ),
      ),
    );
  }, [v, reduceMotion, g, t]);
  const twinkle = useAnimatedStyle(() => {
    const p = v.get();
    const scale = p <= 1 ? 1 + (g.twinkleScale - 1) * p : p <= 2 ? g.twinkleScale - (g.twinkleScale - g.twinkleShrink) * (p - 1) : g.twinkleShrink + (1 - g.twinkleShrink) * (p - 2);
    const rotate = p <= 2 ? (g.twinkleTurn * p) / 2 : g.twinkleTurn;
    return { transform: [{ scale }, { rotate: `${p >= 3 ? 0 : rotate}deg` }] };
  });
  return (
    <Animated.View style={[rise, twinkle]}>
      <Svg width={g.star} height={g.star} viewBox="0 0 24 24">
        <Path d={STAR} fill={t.colors.accentInk} />
      </Svg>
    </Animated.View>
  );
}

function BusyDot({ index }: { index: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const step = t.glife.dots * t.glife.flyPopAt;
    v.set(withDelay(index * t.motion.dotStagger * 2, withRepeat(withSequence(withTiming(1, { duration: step }), withTiming(0, { duration: step }), withTiming(0, { duration: t.glife.dots - 2 * step })), -1)));
  }, [v, index, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.opacity.faint + (1 - t.opacity.faint) * v.get(), transform: [{ translateY: -t.space[1] * v.get() }] }));
  return <Animated.View style={[s.busyDot, style]} />;
}

function Presence({ busy }: { busy: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const halo = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion || busy) {
      halo.set(0);
      return;
    }
    const [a, b, c, d] = t.easing.loop;
    halo.set(withRepeat(withTiming(1, { duration: t.glife.presencePulse / 2, easing: Easing.bezier(a, b, c, d) }), -1, true));
  }, [halo, busy, reduceMotion, t]);
  const haloStyle = useAnimatedStyle(() => ({ opacity: t.opacity.faint * halo.get(), transform: [{ scale: 1 + halo.get() * ((t.glife.presenceHalo * 2) / (t.glife.presence + 2 * t.glife.presenceRing)) }] }));
  return (
    <View style={s.presenceWrap} pointerEvents="none">
      <Animated.View style={[s.presenceHalo, haloStyle]} />
      <View style={[s.presence, busy && s.presenceBusy]} />
    </View>
  );
}

export interface ChatHeaderProps {
  status: string;
  busy: boolean;
  activity: MascotActivity;
  mood: MascotMood;
  /** contador de faíscas (resposta chegou); 0 não mostra */
  sparks: number;
  onBack: () => void;
  onSettings: () => void;
  onHistory: () => void;
  onNew: () => void;
}

export function ChatHeader({ status, busy, activity, mood, sparks, onBack, onSettings, onHistory, onNew }: ChatHeaderProps) {
  const s = useStyles();
  const t = useTheme();
  const nameIn = useRiseIn(0);
  const aiIn = useRiseIn(1);
  return (
    <View style={s.header}>
      <IconButton icon={ChevronLeft} label="Voltar" variant="ghost" onPress={onBack} />
      <View style={s.center}>
        <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel="Glife AI: abrir ajustes" style={({ pressed }) => [s.identity, pressed && s.identityPressed]}>
          <View style={s.avatar}>
            <Sparkles spots={t.glife.sparkSpotsHeader} run={sparks} />
            <Mascot size={t.glife.headerMascot} eyes={t.colors.tonal} activity={activity} mood={mood} />
            <Presence busy={busy} />
          </View>
          <View style={s.texts}>
            <View style={s.wordmark}>
              <Animated.View style={nameIn}>
                <Text variant="aiWordmark">Glife</Text>
              </Animated.View>
              <Animated.View style={aiIn}>
                <Text variant="aiWordmarkStrong" tone="accent">
                  AI
                </Text>
              </Animated.View>
              <Star />
            </View>
            <View style={s.statusRow}>
              {busy && (
                <View style={s.busyDots} importantForAccessibility="no-hide-descendants">
                  {[0, 1, 2].map((i) => (
                    <BusyDot key={i} index={i} />
                  ))}
                </View>
              )}
              <Text variant="micro" tone="tertiary" numberOfLines={1} style={s.status} accessibilityLiveRegion="polite">
                {status}
              </Text>
            </View>
          </View>
        </Pressable>
      </View>
      <IconButton icon={History} label="Conversas antigas" variant="ghost" onPress={onHistory} />
      <IconButton icon={SquarePen} label="Nova conversa" variant="ghost" onPress={onNew} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    paddingTop: t.space[3.5],
    paddingBottom: t.space[2.5],
    paddingHorizontal: t.space[3],
    width: '100%',
    maxWidth: t.layout.contentMaxWidth,
    alignSelf: 'center',
  },
  center: { flex: 1, minWidth: t.space[0], alignItems: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], paddingVertical: t.space[1], paddingLeft: t.space[1], paddingRight: t.space[3], borderRadius: t.radius.full, maxWidth: '100%' },
  identityPressed: { backgroundColor: t.colors.card },
  avatar: { width: t.glife.headerAvatar, height: t.glife.headerAvatar, borderRadius: t.radius.full, backgroundColor: t.colors.tonal, alignItems: 'center', justifyContent: 'center' },
  presenceWrap: { position: 'absolute', right: -t.hairline, bottom: -t.hairline, width: t.glife.presence + 2 * t.glife.presenceRing, height: t.glife.presence + 2 * t.glife.presenceRing, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: t.glife.presenceRing }, { translateY: t.glife.presenceRing }] },
  presenceHalo: { position: 'absolute', width: '100%', height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.success },
  presence: { width: t.glife.presence + 2 * t.glife.presenceRing, height: t.glife.presence + 2 * t.glife.presenceRing, borderRadius: t.radius.full, borderWidth: t.glife.presenceRing, borderColor: t.colors.bg, backgroundColor: t.colors.success },
  presenceBusy: { backgroundColor: t.colors.accent },
  texts: { alignItems: 'flex-start', minWidth: t.space[0], flexShrink: 1 },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], height: t.space[4], minWidth: t.space[0], maxWidth: '100%' },
  status: { flexShrink: 1 },
  busyDots: { flexDirection: 'row', gap: t.space[0.5] + t.hairline },
  busyDot: { width: t.glife.busyDot, height: t.glife.busyDot, borderRadius: t.radius.full, backgroundColor: t.colors.accentInk },
}));
