// Guardado no cofre: a cor nasce no botão tocado e toma a janela, o cadeado cai e fecha, e o próximo passo está a um toque.
import { Check, Copy } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { Button, Reveal, Text, makeStyles, usePane, useReduceMotion, useTheme } from '@/shared/ui';

import { Padlock } from './Padlock';

/** Onde fica o Salvar, em fração da janela: no alto no celular, no rodapé na janela. */
const ORIGIN = { phone: { x: 0.88, y: 0.06 }, window: { x: 0.88, y: 0.94 }, footer: { x: 0.5, y: 0.94 } };
const WAVES = [0, 1, 2] as const;

export interface SavedOverlayProps {
  name: string;
  account: string;
  onCopy: () => void;
  onDone: () => void;
}

export function SavedOverlay({ name, account, onCopy, onDone }: SavedOverlayProps) {
  const { flat } = usePane();
  const [copied, setCopied] = useState(false);
  return (
    <VaultedOverlay title="Guardada no cofre" lines={[name, account]} from={flat ? 'window' : 'phone'}>
      <Button
        label={copied ? 'Copiada' : 'Copiar senha'}
        icon={copied ? Check : Copy}
        variant="onAccent"
        fullWidth={!flat}
        grow={flat}
        haptic
        onPress={() => {
          setCopied(true);
          onCopy();
        }}
      />
      <Button label="Pronto" variant="veil" fullWidth={!flat} grow={flat} haptic onPress={onDone} />
    </VaultedOverlay>
  );
}

interface VaultedOverlayProps {
  title: string;
  /** vazias não aparecem */
  lines: string[];
  /** onde estava o botão tocado */
  from: keyof typeof ORIGIN;
  /** um ou dois botões */
  children: ReactNode;
}

export function VaultedOverlay({ title, lines, from, children }: VaultedOverlayProps) {
  const s = useStyles();
  const t = useTheme();
  const { flat } = usePane();
  const reduceMotion = useReduceMotion();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const grow = useSharedValue(0);
  const drop = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (!box) return;
    grow.set(withTiming(1, { duration: reduceMotion ? t.motion.reduced : t.motion.expand, easing: Easing.bezier(...t.easing.standard) }));
    if (!reduceMotion) drop.set(withDelay(t.motion.tap, withSpring(1, t.spring.emphasis)));
  }, [box, grow, drop, reduceMotion, t]);

  const origin = ORIGIN[from];
  const radius = box ? Math.hypot(box.width, box.height) : 0;
  const circle = useAnimatedStyle(() => (reduceMotion ? { opacity: grow.get() } : { transform: [{ scale: grow.get() }] }));
  const fall = t.space[8];
  const lock = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, drop.get())), transform: [{ translateY: -fall * (1 - drop.get()) }] }));

  return (
    <View
      style={s.root}
      accessibilityViewIsModal
      onLayout={({ nativeEvent: { layout } }) => setBox((now) => (now && now.width === layout.width && now.height === layout.height ? now : { width: layout.width, height: layout.height }))}
    >
      {box && (
        <Animated.View
          style={[s.circle, { width: radius * 2, height: radius * 2, left: box.width * origin.x - radius, top: box.height * origin.y - radius }, circle]}
        />
      )}
      {box && (
        <View style={s.content}>
          <View style={s.stage}>
            {!reduceMotion && WAVES.map((i) => <Wave key={i} delay={t.motion.shuffle * 2 + i * t.motion.tap} />)}
            <Animated.View style={lock}>
              <Padlock size={t.size.vaultLockDone} open={0} closing delay={t.motion.emphasis + t.motion.tap} />
            </Animated.View>
          </View>
          <Reveal delay={reduceMotion ? 0 : t.motion.emphasis}>
            <Text variant="screenTitle" tone="onAccent" align="center" accessibilityRole="header" accessibilityLiveRegion="polite">
              {title}
            </Text>
            <View style={s.who}>
              {lines.filter(Boolean).map((line) => (
                <Text key={line} variant="tip" tone="onAccent" align="center" numberOfLines={3}>
                  {line}
                </Text>
              ))}
            </View>
            <View style={[s.buttons, flat && s.buttonsRow]}>{children}</View>
          </Reveal>
        </View>
      )}
    </View>
  );
}

function Wave({ delay }: { delay: number }) {
  const s = useStyles();
  const t = useTheme();
  const k = useSharedValue(0);
  useEffect(() => {
    k.set(withDelay(delay, withTiming(1, { duration: t.motion.burst, easing: Easing.bezier(...t.easing.enter) })));
  }, [k, delay, t]);
  const peak = t.opacity.disabled;
  const style = useAnimatedStyle(() => ({ opacity: k.get() > 0 ? peak * (1 - k.get()) : 0, transform: [{ scale: 0.4 + 1.6 * k.get() }] }));
  return <Animated.View pointerEvents="none" style={[s.wave, style]} />;
}

const useStyles = makeStyles((t) => ({
  root: { position: 'absolute', left: t.space[0], top: t.space[0], right: t.space[0], bottom: t.space[0], zIndex: t.layer.float + 1, overflow: 'hidden' },
  circle: { position: 'absolute', borderRadius: t.radius.full * t.space[1], backgroundColor: t.colors.accent },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: t.space[6], gap: t.space[2.5] },
  stage: { alignItems: 'center', justifyContent: 'center', marginBottom: t.space[3.5] },
  wave: { position: 'absolute', width: t.size.vaultWave, height: t.size.vaultWave, borderRadius: t.radius.full, borderWidth: t.size.radioBorder, borderColor: t.colors.onAccent },
  who: { maxWidth: '100%' },
  buttons: { width: t.layout.emptyActionsMax, maxWidth: '100%', marginTop: t.space[5], gap: t.space[2.5] },
  buttonsRow: { flexDirection: 'row', width: t.layout.emptyActionsMax + t.space[10] },
}));
