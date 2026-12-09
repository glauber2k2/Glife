// Botão da Glife IA no centro da barra (protótipo "Glife IA" de 04/12/2026): toque abre a conversa (/ia); segurar
// ouve e soltar envia; segurar e subir até o cadeado (trilho dentro do balão) trava, e só "Enviar" envia. Pedido por
// voz não sai da tela: um véu escurece o fundo e a resposta volta no balão acima do botão, com os cartões (Desfazer/
// Refazer), o expandir (abre a conversa) e o fechar; a resposta não some sozinha. Quando ela chega o mascote sorri e
// solta faíscas. Uma vez por abertura do app, no Início, o mascote diz "Oi!". As regras do gesto estão em
// holdGesture.ts; o que o balão mostra, em quickReply.ts.
import * as Haptics from 'expo-haptics';
import { router, usePathname } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, View, useWindowDimensions, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { aiContext, aiPrompts, type AiContext } from '@/shared/lib/aiPrompt';
import { AI_MESSAGE_MAX } from '@/shared/navigation/askGlifeAi';
import { GlifeAskText, type GlifeAskProps } from '@/shared/navigation/GlifeAsk';
import { Icon, Mascot, makeStyles, useReduceMotion, useTheme, useToast, type MascotActivity } from '@/shared/ui';

import { useAiChat } from '../AiChatProvider';
import { voice, type VoiceSession } from '../data/speech';
import type { AiActionEntry } from '../executor';
import { BubbleShell, ListeningContent, NoteContent, QuickContent } from './GlifeBubble';
import { GlifeHello } from './GlifeHello';
import { HOLD_MS, holdStep, type HoldEffect, type HoldEvent, type HoldState } from './holdGesture';
import { quickView, type QuickView } from './quickReply';
import { Sparkles } from './Sparkles';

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

/** A saudação aparece uma vez por abertura do app. */
let greeted = false;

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

/** Véu atrás do balão: esmaece para dentro (o toque fora fecha, quando há o que fechar). */
function Scrim({ onPress, style }: { onPress?: () => void; style?: object }) {
  const s = useStyles();
  const t = useTheme();
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(withTiming(1, { duration: t.motion.standard }));
  }, [v, t]);
  const anim = useAnimatedStyle(() => ({ opacity: v.get() }));
  if (!onPress) return <Animated.View pointerEvents="none" style={[s.scrim, style, anim]} />;
  return (
    <Animated.View style={[s.scrim, style, anim]}>
      <Pressable style={s.fill} accessibilityLabel="Fechar o balão do Glife IA" onPress={onPress} />
    </Animated.View>
  );
}

/** "Perguntar ao Glife" largo do leitor da Bíblia: o mesmo gesto, com o contexto da tela indo junto. */
export function GlifePillButton(props: GlifeAskProps) {
  return <GlifeAiButton shape="pill" {...props} />;
}

interface GlifeAiButtonProps extends Partial<GlifeAskProps> {
  /** `top`: no topo do web largo (balão abre para baixo e o arraste para travar é para baixo). */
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
  const pathname = usePathname();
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
  const [frame, setFrame] = useState<Frame | null>(null);
  const [root, setRoot] = useState<{ y: number; h: number } | null>(null);
  const [hello, setHello] = useState(false);
  const [smiling, setSmiling] = useState(false);
  const [smiles, setSmiles] = useState(0);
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
  // a conversa e o balão mais recentes para os efeitos do gesto (atualizados depois de cada render)
  const chatRef = useRef(chat);
  const quickRef = useRef(quick);
  useEffect(() => {
    chatRef.current = chat;
    quickRef.current = quick;
  });

  const measure = useCallback(() => {
    wrapRef.current?.measureInWindow((x, y, w, h) => setFrame({ x, y, w, h }));
  }, []);

  /** Sorriso com faíscas (resposta chegou ou "Oi!"). */
  const smile = useCallback(() => {
    setSmiling(true);
    setSmiles((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!smiling) return;
    const id = setTimeout(() => setSmiling(false), g.smile);
    return () => clearTimeout(id);
  }, [smiling, smiles, g.smile]);

  // "Oi!" uma vez por abertura do app, só no Início e com o botão parado
  const home = pathname === '/';
  useEffect(() => {
    if (greeted || !home || pill || top) return;
    const show = setTimeout(() => {
      if (current.current.phase !== 'idle' || quickRef.current) return;
      greeted = true;
      setHello(true);
      smile();
    }, g.hello);
    const hide = setTimeout(() => setHello(false), g.helloHide);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
      setHello(false);
    };
  }, [home, pill, top, g, smile]);

  const busy = chat.status === 'submitted' || chat.status === 'streaming';
  const view: QuickView | null =
    quick?.kind === 'asked'
      ? quickView({
          messages: chat.messages,
          from: quick.from,
          busy,
          pending: chat.pending,
          error: chat.error,
          cardsOf: chat.cardsOf,
          unmask: chat.unmask,
        })
      : null;

  // o mascote sorri (e solta faíscas) quando a resposta chega
  const lastKind = useRef<QuickView['kind'] | null>(null);
  useEffect(() => {
    const kind = view?.kind ?? null;
    const arrived = lastKind.current === 'waiting' && kind === 'reply';
    lastKind.current = kind;
    if (!arrived) return;
    haptic(Haptics.ImpactFeedbackStyle.Light);
    smile();
  }, [view?.kind, smile]);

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
          setHello(false);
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
          measure();
          return;
        case 'sendVoice': {
          const pending = session.current;
          session.current = null;
          void pending?.then(async (v) => {
            if (!v) return;
            const text = (await v.finish()).trim();
            if (!text) {
              setQuick({ kind: 'note', message: 'Não ouvi nada. Segure o Glife e fale.' });
              return;
            }
            haptic(Haptics.ImpactFeedbackStyle.Light);
            setQuick({ kind: 'asked', from: chatRef.current.messages.length, asked: text });
            // o assunto da conversa (e o tópico enviado ao servidor) é o da tela de onde se falou
            aiContext.set(contextRef.current);
            aiPrompts.ask({ text: text.slice(0, AI_MESSAGE_MAX), attachments: contextRef.current?.attachments, voice: true });
          });
          return;
        }
        case 'cancelVoice': {
          const pending = session.current;
          session.current = null;
          void pending?.then((v) => v?.cancel());
        }
      }
    },
    [toast, measure, openChat],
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
  const pulse = useSharedValue(0);
  const badgeIn = useSharedValue(0);

  useEffect(() => {
    hold.set(withSpring(listening ? 1 : 0, t.spring.emphasis));
  }, [listening, hold, t]);
  useEffect(() => {
    pulse.set(listening && !reduceMotion ? withRepeat(withTiming(1, { duration: g.pulse }), -1) : 0);
  }, [listening, reduceMotion, pulse, g]);
  useEffect(() => {
    badgeIn.set(locked ? withSpring(1, t.spring.tap) : withTiming(0, { duration: t.motion.tap }));
  }, [locked, badgeIn, t]);

  const dir = top ? 1 : -1;
  // altura do botão (o largo é mais baixo)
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
      setHello(false);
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
  const redo = useCallback(
    (entry: AiActionEntry) => {
      void chatRef.current.redo(entry).then((r) => {
        if (!r.ok) toast({ message: r.reason ?? 'Não deu para refazer.', aboveTabBar: true });
      });
    },
    [toast],
  );
  // avisos curtos somem sozinhos; a resposta fica até fechar
  const hideAfter = quick?.kind === 'note' || view?.kind === 'error' ? g.shortHide : undefined;

  // posição na camada de cima (coordenadas da janela, corrigidas pela origem da camada)
  const fallbackFrame: Frame = { x: winW / 2 - g.button / 2, y: winH - insets.bottom - t.layout.tabBarBottom - t.size.tabBar / 2 - g.button / 2 - g.lift, w: g.button, h: g.button };
  const f = frame ?? fallbackFrame;
  const rootY = root?.y ?? 0;
  const rootH = root?.h ?? winH;
  const centerX = f.x + f.w / 2;
  const bubbleLeft = Math.min(Math.max(centerX - bubbleW / 2, t.layout.gutter), winW - t.layout.gutter - bubbleW);
  const bubblePos = top ? { top: f.y - rootY + f.h + g.bubbleGap } : { bottom: rootH - (f.y - rootY) + g.bubbleGap };
  const layerVisible = locked || quick !== null;

  const onRootLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    rootRef.current?.measureInWindow((_x, y) => setRoot({ y, h }));
    setRoot((r) => r ?? { y: 0, h });
  };

  const activity: MascotActivity = listening ? 'listening' : view?.kind === 'waiting' ? 'typing' : 'peek';
  const mood = smiling ? 'feliz' : 'normal';
  // enquanto o dedo segura, o balão e o véu ficam no lugar (fora da camada de cima, que tomaria o toque)
  const livePos = top ? { top: bh + g.bubbleGap } : { bottom: bh + g.bubbleGap };
  const wholeScreen = { left: -f.x, top: -f.y, width: winW, height: winH };

  return (
    <View style={[s.slot, pill && s.slotPill]}>
      <View ref={setWrap} style={pill ? s.wrapPill : [s.wrap, !top && s.lifted]} onLayout={measure}>
        {recording && (
          <>
            <Scrim style={wholeScreen} />
            <View pointerEvents="none" style={[s.float, { width: bubbleW, left: bubbleLeft - f.x }, livePos]}>
              <BubbleShell tailX={centerX - bubbleLeft} placement={placement} contentKey="listening">
                <ListeningContent text={heard} since={since} locked={false} progress={progress} />
              </BubbleShell>
            </View>
          </>
        )}
        {hello && !recording && (
          <View pointerEvents="none" style={[s.float, { left: t.layout.gutter - f.x }, livePos]}>
            <GlifeHello width={winW - 2 * t.layout.gutter} />
          </View>
        )}
        {!pill && (
          <>
            <PulseRing pulse={pulse} offset={0} />
            <PulseRing pulse={pulse} offset={0.5} />
          </>
        )}
        <View
          {...touch}
          style={pill ? s.fill : undefined}
          accessible
          accessibilityRole="button"
          accessibilityLabel={pill ? `Perguntar ao Glife. ${subtitle ?? ''}` : 'Glife IA. Toque para conversar, segure para falar'}
          accessibilityHint="Toque para abrir a conversa; segure para pedir por voz"
          onAccessibilityTap={openChat}
        >
          {pill ? (
            <Animated.View style={[s.pill, knobStyle]}>
              <View style={s.pillFace}>
                <Mascot size={t.size.readerPillMascot - t.space[2.5]} color={t.colors.onAccent} eyes={t.colors.accent} activity={activity} lookUp={progress} mood={mood} />
              </View>
              <GlifeAskText subtitle={listening ? 'Ouvindo você…' : (subtitle ?? '')} />
            </Animated.View>
          ) : (
            <Animated.View style={[s.knob, knobStyle]}>
              <Mascot size={g.mascot} color={t.colors.onAccent} eyes={t.colors.accent} activity={activity} lookUp={progress} mood={mood} />
            </Animated.View>
          )}
        </View>
        {!pill && <Sparkles spots={g.sparkSpots} run={smiling ? smiles : 0} />}
        <Animated.View style={[s.badge, badgeStyle]} pointerEvents="none">
          <Icon icon={Lock} size={t.icon.tiny} color="accentInk" />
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
          {layerVisible && <Scrim onPress={() => !locked && close()} />}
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
                    mood={mood}
                    onExpand={expand}
                    onClose={close}
                    onConfirm={(yes) => chat.pending?.answer(yes)}
                    onUndo={undo}
                    onRedo={redo}
                  />
                ) : null}
              </BubbleShell>
            </View>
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
  // selo do travado: cartão com cadeado cobalto
  badge: {
    position: 'absolute',
    top: -t.glife.badgeOffset,
    right: -t.glife.badgeOffset,
    width: t.glife.badge,
    height: t.glife.badge,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: t.colors.shadow.level2,
  },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: t.colors.aiScrim },
  float: { position: 'absolute', zIndex: t.layer.float },
  layer: { flex: 1 },
}));
