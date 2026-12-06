// Botão da Glife IA no centro da barra (protótipo "Glife IA Central", aprovado em 28/11/2026):
// toque abre a conversa (/ia); segurar ouve e soltar envia; segurar e arrastar até o cadeado trava, e só "Enviar"
// envia. Pedido por voz não sai da tela: a resposta volta resumida num balão acima do botão (com "Confirmar?" e
// "Desfazer" quando a IA mexe em dados) e o expandir abre a conversa completa. As regras do gesto estão em
// holdGesture.ts; o que o balão mostra, em quickReply.ts.
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, View, useWindowDimensions, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { aiContext, aiPrompts, type AiContext } from '@/shared/lib/aiPrompt';
import { AI_MESSAGE_MAX } from '@/shared/navigation/askGlifeAi';
import { GlifeAskText, type GlifeAskProps } from '@/shared/navigation/GlifeAsk';
import { Icon, Mascot, makeStyles, useReduceMotion, useTheme, useToast, type MascotActivity } from '@/shared/ui';

import { useAiChat } from '../AiChatProvider';
import { voice, type VoiceSession } from '../data/speech';
import type { AiActionEntry } from '../executor';
import { BubbleShell, ListeningContent, NoteContent, QuickContent } from './GlifeBubble';
import { HOLD_MS, holdStep, type HoldEffect, type HoldEvent, type HoldState } from './holdGesture';
import { LockBurst, LockTrack } from './LockTrack';
import { quickView, type QuickView } from './quickReply';

const haptic = (style: Haptics.ImpactFeedbackStyle) => {
  if (Platform.OS !== 'web') void Haptics.impactAsync(style);
};

/** O que dá para medir na janela (View nativa ou do web). */
interface Measurable {
  measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void;
}

/** Retângulo na janela. */
interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** O balão depois do pedido: a conversa decide o conteúdo (`asked`) ou é um aviso curto (`note`). */
type Quick = { kind: 'asked'; from: number; asked: string } | { kind: 'note'; message: string };

const IDLE: HoldState = { phase: 'idle' };

/** Onda que sai do botão enquanto ouve (`offset` defasa a segunda onda em meia volta). */
function PulseRing({ pulse, offset }: { pulse: SharedValue<number>; offset: number }) {
  const s = useStyles();
  const t = useTheme();
  const g = t.glife;
  const style = useAnimatedStyle(() => {
    const v = (pulse.get() + offset) % 1;
    return { opacity: g.pulseOpacity * (1 - v) * (pulse.get() > 0 ? 1 : 0), transform: [{ scale: 1 + (g.pulseScale - 1) * v }] };
  });
  return <Animated.View style={[s.ring, style]} pointerEvents="none" />;
}

/** "Perguntar ao Glife" largo do leitor da Bíblia: o mesmo gesto, com o contexto da tela indo junto. */
export function GlifePillButton(props: GlifeAskProps) {
  return <GlifeAiButton shape="pill" {...props} />;
}

interface GlifeAiButtonProps extends Partial<GlifeAskProps> {
  /** `top`: no topo do web largo (trilho e balão abrem para baixo e o arraste para travar é para baixo). */
  placement?: 'bottom' | 'top';
  /** `pill`: botão largo com "Perguntar ao Glife" e o subtítulo (rodapé do leitor) */
  shape?: 'fab' | 'pill';
}

export function GlifeAiButton({ placement = 'bottom', shape = 'fab', subtitle, context = null, onEngage }: GlifeAiButtonProps) {
  const s = useStyles();
  const t = useTheme();
  const g = t.glife;
  const toast = useToast();
  const chat = useAiChat();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const top = placement === 'top';
  const pill = shape === 'pill';
  // contexto mais recente (o gesto termina depois de renders)
  const contextRef = useRef<AiContext | null>(context);
  useEffect(() => {
    contextRef.current = context;
  });
  const engageRef = useRef(onEngage);
  useEffect(() => {
    engageRef.current = onEngage;
  });
  const openChat = useCallback(() => {
    aiContext.set(contextRef.current);
    router.navigate('/ia');
  }, []);

  const [state, setState] = useState<HoldState>(IDLE);
  const current = useRef<HoldState>(IDLE);
  const [heard, setHeard] = useState('');
  const [since, setSince] = useState(0);
  const [quick, setQuick] = useState<Quick | null>(null);
  const [burst, setBurst] = useState<{ from: { x: number; y: number }; to: { x: number; y: number } } | null>(null);
  const [badge, setBadge] = useState(false);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [root, setRoot] = useState<{ y: number; h: number } | null>(null);
  const [smiling, setSmiling] = useState(false);
  const wrapRef = useRef<Measurable | null>(null);
  const rootRef = useRef<Measurable | null>(null);
  const setWrap = useCallback((node: Measurable | null) => {
    wrapRef.current = node;
  }, []);
  const setRootNode = useCallback((node: Measurable | null) => {
    rootRef.current = node;
  }, []);
  const session = useRef<Promise<VoiceSession | null> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // a conversa mais recente para os efeitos do gesto (atualizada depois de cada render)
  const chatRef = useRef(chat);
  useEffect(() => {
    chatRef.current = chat;
  });

  const measure = useCallback(() => {
    wrapRef.current?.measureInWindow((x, y, w, h) => setFrame({ x, y, w, h }));
  }, []);

  const busy = chat.status === 'submitted' || chat.status === 'streaming';
  const view: QuickView | null =
    quick?.kind === 'asked'
      ? quickView({
          messages: chat.messages,
          from: quick.from,
          busy,
          pendingSummary: chat.pending?.summary ?? null,
          error: chat.error,
          actions: chat.actions,
          unmask: chat.unmask,
        })
      : null;

  // o mascote sorri quando a resposta chega
  const lastKind = useRef<QuickView['kind'] | null>(null);
  useEffect(() => {
    const kind = view?.kind ?? null;
    const arrived = lastKind.current === 'waiting' && kind !== null && kind !== 'waiting';
    lastKind.current = kind;
    if (!arrived) return;
    haptic(Haptics.ImpactFeedbackStyle.Light);
    setSmiling(true);
    const id = setTimeout(() => setSmiling(false), g.smile);
    return () => clearTimeout(id);
  }, [view?.kind, g.smile]);

  const run = useCallback(
    (effect: HoldEffect) => {
      switch (effect) {
        case 'openChat':
          openChat();
          return;
        case 'startVoice':
          engageRef.current?.();
          haptic(Haptics.ImpactFeedbackStyle.Light);
          measure();
          setQuick(null);
          setHeard('');
          setSince(Date.now());
          session.current = voice.start(setHeard, (message) => toast({ message, aboveTabBar: true })).then((r) => {
            if (r.session) return r.session;
            // sem voz: volta ao repouso e abre a conversa para digitar
            current.current = IDLE;
            setState(IDLE);
            toast({ message: r.status === 'denied' ? 'Sem acesso ao microfone. Digite o pedido.' : 'Pedido por voz indisponível aqui. Digite o pedido.', aboveTabBar: true });
            openChat();
            return null;
          });
          return;
        case 'lock':
          haptic(Haptics.ImpactFeedbackStyle.Medium);
          wrapRef.current?.measureInWindow((x, y, w, h) => {
            setFrame({ x, y, w, h });
            const cx = x + w / 2;
            const knob = g.trackInset + g.trackKnob / 2;
            const lockY = top ? y + h + g.trackGap + g.trackHeight - knob : y - g.trackGap - g.trackHeight + knob;
            setBurst({ from: { x: cx, y: lockY }, to: { x: x + w + g.badgeOffset - g.badge / 2, y: y - g.badgeOffset + g.badge / 2 } });
          });
          return;
        case 'sendVoice': {
          const pending = session.current;
          session.current = null;
          setBadge(false);
          void pending?.then(async (v) => {
            if (!v) return;
            const text = (await v.finish()).trim();
            if (!text) {
              setQuick({ kind: 'note', message: 'Não ouvi nada. Segure o Glife e fale.' });
              return;
            }
            haptic(Haptics.ImpactFeedbackStyle.Light);
            setQuick({ kind: 'asked', from: chatRef.current.messages.length, asked: text });
            aiPrompts.ask({ text: text.slice(0, AI_MESSAGE_MAX), attachments: contextRef.current?.attachments });
          });
          return;
        }
        case 'cancelVoice': {
          const pending = session.current;
          session.current = null;
          setBadge(false);
          void pending?.then((v) => v?.cancel());
        }
      }
    },
    [toast, measure, top, g, openChat],
  );

  const dispatch = useCallback(
    (event: HoldEvent) => {
      const r = holdStep(current.current, event);
      current.current = r.state;
      setState(r.state);
      if (r.effect) run(r.effect);
    },
    [run],
  );

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      clearTimer();
      void session.current?.then((v) => v?.cancel());
    },
    [],
  );

  // ---- animações do botão ----
  const recording = state.phase === 'recording';
  const locked = state.phase === 'locked';
  const listening = recording || locked;
  const progress = recording ? state.lockProgress : 0;
  const press = useSharedValue(1);
  const hold = useSharedValue(0);
  const ping = useSharedValue(0);
  const pulse = useSharedValue(0);
  const badgeIn = useSharedValue(0);

  useEffect(() => {
    hold.set(withSpring(listening ? 1 : 0, t.spring.emphasis));
  }, [listening, hold, t]);
  useEffect(() => {
    if (reduceMotion || listening) {
      ping.set(0);
      pulse.set(listening && !reduceMotion ? withRepeat(withTiming(1, { duration: g.pulse }), -1) : 0);
      return;
    }
    pulse.set(0);
    ping.set(withRepeat(withSequence(withDelay(g.ping - g.pingTime, withTiming(0, { duration: 0 })), withTiming(1, { duration: g.pingTime })), -1));
  }, [listening, reduceMotion, ping, pulse, g]);
  useEffect(() => {
    badgeIn.set(badge ? withSpring(1, t.spring.tap) : withTiming(0, { duration: t.motion.tap }));
  }, [badge, badgeIn, t]);

  const dir = top ? 1 : -1;
  // largura e altura do botão (o largo mede a própria largura)
  const bw = pill ? (frame?.w ?? g.button) : g.button;
  const bh = pill ? t.size.readerPill : g.button;
  const knobStyle = useAnimatedStyle(() => {
    const h = hold.get();
    // o largo não cresce (já é grande): só a gelatina do arraste
    const grow = pill ? 1 : 1 + (g.holdScale - 1) * h;
    return {
      borderRadius: pill ? bh / 2 : g.buttonRadius + (g.button / 2 - g.buttonRadius) * h,
      transform: [{ translateY: dir * progress * g.travel }, { scaleX: (grow - progress * g.stretchX) * press.get() }, { scaleY: (grow + progress * g.stretchY) * press.get() }],
    };
  });
  const pingStyle = useAnimatedStyle(() => ({ opacity: (1 - ping.get()) * t.opacity.muted * (ping.get() > 0 ? 1 : 0), transform: [{ scale: 1 + g.pingGrow * ping.get() }] }));
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badgeIn.get() }] }));

  // ---- toques (sistema de responder da View: Android e web; tempo pelo relógio do toque) ----
  const startY = useRef(0);
  const touch = {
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
    onResponderMove: (e: GestureResponderEvent) => {
      const dy = e.nativeEvent.pageY - startY.current;
      dispatch({ type: 'move', dy: top ? -dy : dy });
    },
    onResponderRelease: (e: GestureResponderEvent) => {
      clearTimer();
      press.set(withSpring(1, t.spring.tap));
      dispatch({ type: 'up', at: e.nativeEvent.timestamp });
    },
    onResponderTerminate: () => {
      clearTimer();
      press.set(withSpring(1, t.spring.tap));
      // a camada do travado abre por cima do botão e pode tomar o toque: travado continua travado
      if (current.current.phase !== 'locked') dispatch({ type: 'cancel' });
    },
  };

  // ---- balão ----
  const bubbleW = Math.min(winW - 2 * t.layout.gutter, g.bubbleMaxWidth);
  const close = useCallback(() => setQuick(null), []);
  const expand = useCallback(() => {
    setQuick(null);
    openChat();
  }, [openChat]);
  const undo = useCallback(
    (entry: AiActionEntry) => {
      void chatRef.current.undo(entry).then((r) => {
        if (!r.ok) toast({ message: r.reason ?? 'Não deu para desfazer.', aboveTabBar: true });
      });
    },
    [toast],
  );
  const hideAfter =
    quick?.kind === 'note' ? g.shortHide : view?.kind === 'reply' ? g.replyHide : view?.kind === 'done' ? g.doneHide : view?.kind === 'error' ? g.shortHide : undefined;

  // posição na camada de cima (coordenadas da janela, corrigidas pela origem da camada)
  const fallbackFrame: Frame = { x: winW / 2 - g.button / 2, y: winH - insets.bottom - t.layout.tabBarBottom - t.size.tabBar / 2 - g.button / 2 - g.lift, w: g.button, h: g.button };
  const f = frame ?? fallbackFrame;
  const rootY = root?.y ?? 0;
  const rootH = root?.h ?? winH;
  const centerX = f.x + f.w / 2;
  const bubbleLeft = Math.min(Math.max(centerX - bubbleW / 2, t.layout.gutter), winW - t.layout.gutter - bubbleW);
  const bubblePos = top ? { top: f.y - rootY + f.h + g.bubbleGap } : { bottom: rootH - (f.y - rootY) + g.bubbleGap };
  const layerVisible = locked || quick !== null || burst !== null;

  const onRootLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    rootRef.current?.measureInWindow((_x, y) => setRoot({ y, h }));
    setRoot((r) => r ?? { y: 0, h });
  };

  const activity: MascotActivity = listening ? 'listening' : view?.kind === 'waiting' ? 'typing' : 'peek';
  const trackPos = top ? { top: bh + g.trackGap } : { bottom: bh + g.trackGap };
  const liveBubblePos = top ? { top: bh + g.trackGap + g.trackHeight + g.bubbleGap } : { bottom: bh + g.trackGap + g.trackHeight + g.bubbleGap };

  return (
    <View style={[s.slot, pill && s.slotPill]}>
      <View ref={setWrap} style={pill ? s.wrapPill : [s.wrap, !top && s.lifted]} onLayout={measure}>
        {recording && (
          // enquanto o dedo segura: só mostra (os toques continuam no botão)
          <>
            <View pointerEvents="none" style={[s.float, { left: (bw - g.trackWidth) / 2 }, trackPos]}>
              <LockTrack progress={progress} direction={top ? 'down' : 'up'} />
            </View>
            <View pointerEvents="none" style={[s.float, { width: bubbleW, left: (bw - bubbleW) / 2 }, liveBubblePos]}>
              <BubbleShell tailX={bubbleW / 2} placement={placement} contentKey="listening">
                <ListeningContent text={heard} since={since} locked={false} />
              </BubbleShell>
            </View>
          </>
        )}
        {!pill && (
          <>
            <PulseRing pulse={pulse} offset={0} />
            <PulseRing pulse={pulse} offset={0.5} />
            <Animated.View style={[s.ping, pingStyle]} pointerEvents="none" />
          </>
        )}
        <View
          {...touch}
          style={pill ? s.fill : undefined}
          accessible
          accessibilityRole="button"
          accessibilityLabel={pill ? `Perguntar ao Glife. ${subtitle ?? ''}` : 'Glife IA'}
          accessibilityHint="Toque para abrir a conversa; segure para pedir por voz"
          onAccessibilityTap={openChat}
        >
          {pill ? (
            <Animated.View style={[s.pill, knobStyle]}>
              <View style={s.pillFace}>
                <Mascot size={t.size.readerPillMascot - t.space[2.5]} color={t.colors.onAccent} eyes={t.colors.accent} activity={activity} lookUp={progress} mood={smiling ? 'feliz' : 'normal'} />
              </View>
              <GlifeAskText subtitle={listening ? 'Ouvindo você…' : (subtitle ?? '')} />
            </Animated.View>
          ) : (
            <Animated.View style={[s.knob, knobStyle]}>
              <Mascot size={g.mascot} color={t.colors.onAccent} eyes={t.colors.accent} activity={activity} lookUp={progress} mood={smiling ? 'feliz' : 'normal'} />
            </Animated.View>
          )}
        </View>
        <Animated.View style={[s.badge, badgeStyle]} pointerEvents="none">
          <Icon icon={Lock} size={t.icon.tiny} color="inverseInk" />
        </Animated.View>
      </View>

      <Modal
        visible={layerVisible}
        transparent
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => (locked ? dispatch({ type: 'cancel' }) : close())}
      >
        <View ref={setRootNode} style={s.layer} onLayout={onRootLayout}>
          <Pressable style={s.backdrop} accessibilityLabel="Fechar" onPress={() => !locked && close()} />
          {(locked || quick) && (
            <View style={[s.float, { width: bubbleW, left: bubbleLeft }, bubblePos]}>
              <BubbleShell
                tailX={centerX - bubbleLeft}
                placement={placement}
                contentKey={locked ? 'locked' : quick?.kind === 'note' ? 'note' : (view?.kind ?? 'none')}
                hideAfter={locked ? undefined : hideAfter}
                onHide={close}
              >
                {locked ? (
                  <ListeningContent text={heard} since={since} locked onCancel={() => dispatch({ type: 'cancel' })} onSend={() => dispatch({ type: 'send' })} />
                ) : quick?.kind === 'note' ? (
                  <NoteContent message={quick.message} />
                ) : quick && view ? (
                  <QuickContent
                    view={view}
                    asked={quick.asked}
                    mood={smiling ? 'feliz' : 'normal'}
                    onExpand={expand}
                    onClose={close}
                    onConfirm={(yes) => chat.pending?.answer(yes)}
                    onUndo={undo}
                  />
                ) : null}
              </BubbleShell>
            </View>
          )}
          {burst && (
            <LockBurst
              from={{ x: burst.from.x, y: burst.from.y - rootY }}
              to={{ x: burst.to.x, y: burst.to.y - rootY }}
              onDone={() => {
                setBurst(null);
                if (current.current.phase === 'locked') setBadge(true);
              }}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // no web largo o conteúdo da tela vem depois no DOM: o balão precisa ficar por cima
  slot: { alignItems: 'center', justifyContent: 'center', zIndex: t.layer.float },
  wrap: { width: t.glife.button, height: t.glife.button },
  slotPill: { flex: 1, minWidth: t.space[0] },
  wrapPill: { width: '100%', height: t.size.readerPill },
  fill: { flex: 1 },
  pill: {
    flex: 1,
    backgroundColor: t.colors.accent,
    boxShadow: t.colors.shadow.fab,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
    paddingLeft: t.space[2],
    paddingRight: t.space[5],
  },
  pillFace: { width: t.size.readerPillMascot, height: t.size.readerPillMascot, borderRadius: t.radius.full, backgroundColor: t.colors.onAccentSoft, alignItems: 'center', justifyContent: 'center' },
  lifted: { transform: [{ translateY: -t.glife.lift }] },
  knob: {
    width: t.glife.button,
    height: t.glife.button,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: t.colors.shadow.fab,
  },
  ring: { position: 'absolute', width: t.glife.button, height: t.glife.button, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  ping: { position: 'absolute', width: t.glife.button, height: t.glife.button, borderRadius: t.glife.buttonRadius, backgroundColor: t.colors.accent },
  badge: {
    position: 'absolute',
    top: -t.glife.badgeOffset,
    right: -t.glife.badgeOffset,
    width: t.glife.badge,
    height: t.glife.badge,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.inverse,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: t.colors.shadow.level1,
  },
  float: { position: 'absolute', zIndex: t.layer.float },
  layer: { flex: 1 },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
}));
