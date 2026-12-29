// Compositor da conversa (protótipo de 04/12/2026): cápsula flutuante de 56 com "+", "Escreva ou fale…" e o botão
// cobalto. Com texto, o botão envia. Vazio, ele fala: segurar grava (tempo, ondas e o trilho com o cadeado), subir
// trava (Cancelar, tempo, ondas e cadeado; o botão vira Enviar) e soltar envia. O gesto é o mesmo do botão da barra
// (holdGesture.ts). Pensando, o botão vira Parar. O fundo é sólido (regra do projeto: sem degradê).
import { ArrowUp, ChevronUp, Lock, Mic, Plus, Square, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';

import { Icon, Spinner, makeStyles, useReduceMotion, useTheme, usePane } from '@/shared/ui';

import { Elapsed, Wave } from './GlifeBubble';
import { HOLD_MS, holdStep, type HoldEffect, type HoldEvent, type HoldState } from './holdGesture';

const IDLE: HoldState = { phase: 'idle' };

/** Estado do gesto de segurar/travar do compositor; os efeitos (começar a ouvir, enviar…) ficam com a tela. */
export function useComposerHold(onEffect: (effect: HoldEffect) => void) {
  const [state, setState] = useState<HoldState>(IDLE);
  const current = useRef<HoldState>(IDLE);
  const effectRef = useRef(onEffect);
  useEffect(() => {
    effectRef.current = onEffect;
  });
  const dispatch = useCallback((event: HoldEvent) => {
    const r = holdStep(current.current, event);
    current.current = r.state;
    setState(r.state);
    if (r.effect) effectRef.current(r.effect);
  }, []);
  /** volta ao repouso sem efeito (ex.: o microfone não abriu) */
  const reset = useCallback(() => {
    current.current = IDLE;
    setState(IDLE);
  }, []);
  return { state, dispatch, reset };
}

export interface ComposerProps {
  text: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  busy: boolean;
  onStop: () => void;
  hold: HoldState;
  dispatch: (event: HoldEvent) => void;
  /** quando começou a gravar */
  since: number;
  /** pode enviar o texto (anexos lidos etc.) */
  canSend: boolean;
  onAttach: () => void;
  attachDisabled: boolean;
  attaching: boolean;
  maxLength: number;
}

export function Composer({ text, onChangeText, onSend, busy, onStop, hold, dispatch, since, canSend, onAttach, attachDisabled, attaching, maxLength }: ComposerProps) {
  const s = useStyles();
  const { flat } = usePane();
  const t = useTheme();
  const g = t.glife;
  const reduceMotion = useReduceMotion();
  const recording = hold.phase === 'recording';
  const locked = hold.phase === 'locked';
  const listening = recording || locked;
  const progress = recording ? hold.lockProgress : 0;
  const hasText = text.trim().length > 0;
  const near = progress > g.near;

  // botão: afunda no toque; gravando cresce 15% e sobe com o arraste
  const press = useSharedValue(1);
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.set(withSpring(recording ? 1 : 0, t.spring.tap));
  }, [recording, grow, t]);
  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -g.travel * progress }, { scale: (1 + (g.composerGrow - 1) * grow.get()) * press.get() }],
  }));
  const bob = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion || !recording) return;
    const [a, b, c, d] = t.easing.loop;
    bob.set(withRepeat(withTiming(1, { duration: g.chevron / 2, easing: Easing.bezier(a, b, c, d) }), -1, true));
  }, [bob, recording, reduceMotion, g, t]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ translateY: -t.space[0.5] * bob.get() }] }));

  const startY = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clearTimer, []);
  const holdTouch = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const at = e.nativeEvent.timestamp;
      startY.current = e.nativeEvent.pageY;
      press.set(withTiming(g.pressed, { duration: t.motion.press }));
      dispatch({ type: 'down', at });
      timer.current = setTimeout(() => dispatch({ type: 'tick', at: at + HOLD_MS }), HOLD_MS);
    },
    onResponderMove: (e: GestureResponderEvent) => dispatch({ type: 'move', dy: e.nativeEvent.pageY - startY.current }),
    onResponderRelease: (e: GestureResponderEvent) => {
      clearTimer();
      press.set(withSpring(1, t.spring.tap));
      dispatch({ type: 'up', at: e.nativeEvent.timestamp });
    },
    onResponderTerminate: () => {
      clearTimer();
      press.set(withSpring(1, t.spring.tap));
      dispatch({ type: 'cancel' });
    },
  };

  const action = busy && !listening ? 'stop' : locked ? 'sendVoice' : hasText ? 'send' : 'mic';
  const label = { stop: 'Parar', sendVoice: 'Enviar áudio', send: 'Enviar', mic: 'Segure para falar' }[action];
  const icon = { stop: Square, sendVoice: ArrowUp, send: ArrowUp, mic: Mic }[action];
  const onPress = action === 'stop' ? onStop : action === 'sendVoice' ? () => dispatch({ type: 'send' }) : action === 'send' ? onSend : undefined;

  return (
    <View style={[s.capsule, flat ? s.capsulePane : s.capsuleFloat]}>
      {locked ? (
        <Pressable onPress={() => dispatch({ type: 'cancel' })} accessibilityRole="button" accessibilityLabel="Cancelar gravação" style={({ pressed }) => [s.round, flat && s.roundPane, pressed && s.pressed]}>
          <Icon icon={X} size={t.icon.size} color="textSecondary" />
        </Pressable>
      ) : null}
      {listening ? (
        <View style={[s.live, !locked && s.liveRecording]}>
          <Elapsed since={since} bare />
          <Wave compact />
          {locked ? (
            <Icon icon={Lock} size={t.icon.small} color="accentInk" />
          ) : (
            <View style={s.miniTrack} importantForAccessibility="no-hide-descendants">
              <View style={[s.miniFill, { width: `${Math.round(progress * 100)}%` }]} />
              <Animated.View style={chevron}>
                <Icon icon={ChevronUp} size={t.icon.tiny} color="textTertiary" />
              </Animated.View>
              <View style={{ transform: [{ scale: 1 + g.trackKnobGrow * progress }] }}>
                <Icon icon={Lock} size={t.icon.tiny} color={near ? 'accentInk' : 'textTertiary'} />
              </View>
            </View>
          )}
        </View>
      ) : (
        <>
          <Pressable onPress={onAttach} disabled={attachDisabled} accessibilityRole="button" accessibilityLabel="Anexar" style={({ pressed }) => [s.round, flat && s.roundPane, pressed && s.pressed, attachDisabled && s.disabled]}>
            {attaching ? <Spinner /> : <Icon icon={Plus} size={t.icon.size} color="textSecondary" />}
          </Pressable>
          <TextInput
            value={text}
            onChangeText={onChangeText}
            placeholder="Escreva ou fale…"
            placeholderTextColor={t.colors.textQuaternary}
            onSubmitEditing={() => canSend && onSend()}
            returnKeyType="send"
            submitBehavior="submit"
            maxLength={maxLength}
            accessibilityLabel="Mensagem para o Glife IA"
            style={s.input}
          />
        </>
      )}
      <Animated.View style={buttonStyle}>
        <View
          {...(action === 'mic' ? holdTouch : {})}
          accessible
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={action === 'mic' ? 'Segure para falar; suba para travar' : undefined}
          onAccessibilityTap={onPress}
        >
          <Pressable onPress={onPress} disabled={action === 'mic' || (action === 'send' && !canSend)} style={({ pressed }) => [s.act, pressed && onPress && s.pressedAccent]} importantForAccessibility="no-hide-descendants">
            <Icon icon={icon} size={t.icon.size} color="onAccent" />
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  capsule: {
    height: t.glife.composer,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    padding: t.glife.composerPad,
  },
  capsuleFloat: { boxShadow: t.colors.shadow.level2 },
  capsulePane: { backgroundColor: t.colors.bg },
  roundPane: { backgroundColor: t.colors.card },
  round: { width: t.glife.composerButton, height: t.glife.composerButton, borderRadius: t.radius.full, backgroundColor: t.colors.bg, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: t.opacity.pressed },
  disabled: { opacity: t.opacity.disabled },
  input: { flex: 1, minWidth: t.space[0], height: t.glife.composerButton, paddingHorizontal: t.space[1], color: t.colors.text, fontFamily: t.type.body.font, fontSize: t.type.body.fontSize },
  live: { flex: 1, minWidth: t.space[0], height: t.glife.composerButton, flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  liveRecording: { paddingLeft: t.space[3] },
  miniTrack: {
    width: t.glife.composerTrackW,
    height: t.glife.composerTrackH,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.bg,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[0.5] + t.hairline,
  },
  miniFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.colors.tonal },
  act: { width: t.glife.composerButton, height: t.glife.composerButton, borderRadius: t.radius.full, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center', boxShadow: t.colors.shadow.fab },
  pressedAccent: { backgroundColor: t.colors.accentPressed },
}));
