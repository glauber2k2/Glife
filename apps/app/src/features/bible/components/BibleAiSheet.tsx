// Folha viva do Glife na Bíblia (protótipo Main.dc.html): responde sem sair da leitura usando a conversa real
// via `GlifeChatPort` (sem importar `features/ai`). Cinco estados animados do mascote, chip de contexto removível,
// sugestões 2×2, versículos tocáveis na resposta, Salvar nota, Copiar, Gerar outra, ditado por voz e política de
// confirmação/Desfazer nas ações que gravam.
import { getBook } from '@glife/domain/bible';
import * as Clipboard from 'expo-clipboard';
import { router, type Href } from 'expo-router';
import {
  BookOpen,
  CircleCheck,
  Compass,
  Copy,
  Heart,
  Lightbulb,
  Link2,
  Mic,
  RotateCw,
  ScrollText,
  Send,
  ShieldQuestion,
  Square,
  StickyNote,
  Target,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useGlifeChatPort, type GlifeChatAction, type GlifeVoiceSession } from '@/shared/lib/glifeChatPort';
import { AI_MESSAGE_MAX } from '@/shared/navigation/askGlifeAi';
import {
  Alert,
  Button,
  Card,
  Icon,
  Mascot,
  ModuleIcon,
  Reveal,
  SurfaceProvider,
  Text,
  makeStyles,
  moduleColors,
  moduleHue,
  noFocusRing,
  usePress,
  useReduceMotion,
  useTheme,
  useToast,
} from '@/shared/ui';

import { useBibleText } from '../hooks/BibleData';
import type { BibleAiContext } from './bibleAiContext';
import {
  buildGlifeNoteDraft,
  deriveGlifePhase,
  extractBibleRefs,
  glifeFollowUps,
  glifeMascotActivity,
  glifeStatusText,
  glifeSuggestions,
  type GlifeSuggestion,
} from './glifeBibleHelpers';

export interface BibleAiSheetProps {
  context?: BibleAiContext | null;
  initialQuestion?: string;
  onClose(): void;
}

const SUG_ICONS: Record<GlifeSuggestion['icon'], LucideIcon> = {
  bulb: Lightbulb,
  compass: Compass,
  heart: Heart,
  link: Link2,
  scroll: ScrollText,
  target: Target,
};

export function BibleAiSheet({ context = null, initialQuestion = '', onClose }: BibleAiSheetProps) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= t.layout.contentMaxWidth + 2 * t.layout.gutterWeb;

  const port = useGlifeChatPort();
  const { last } = useBibleText();
  const [activeContext, setActiveContext] = useState<BibleAiContext | null>(context);
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [justFinished, setJustFinished] = useState(false);
  const [rec, setRec] = useState<Promise<GlifeVoiceSession | null> | null>(null);
  const recRef = useRef(rec);
  const scrollRef = useRef<ScrollViewInstance>(null);

  // A folha mostra apenas as mensagens trocadas desde que foi aberta.
  const [startIndex] = useState(() => port?.messages.length ?? 0);
  const sessionMessages = useMemo(() => (port ? port.messages.slice(startIndex) : []), [port, startIndex]);

  // Animação de entrada da folha (400 ms) e do véu.
  const sheetY = useSharedValue(reduceMotion ? 0 : height);
  const scrimAlpha = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    const [a, b, c, d] = t.easing.enter;
    sheetY.set(
      reduceMotion
        ? 0
        : withTiming(0, { duration: t.motion.sheetIn, easing: Easing.bezier(a, b, c, d) }),
    );
    scrimAlpha.set(reduceMotion ? 1 : withTiming(1, { duration: t.motion.standard }));
  }, [sheetY, scrimAlpha, reduceMotion, t]);

  const sheetAnim = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetY.get() }],
  }));
  const scrimAnim = useAnimatedStyle(() => ({ opacity: scrimAlpha.get() }));

  useEffect(() => {
    recRef.current = rec;
  }, [rec]);
  useEffect(() => () => void recRef.current?.then((v) => v?.cancel()), []);

  const busy = port?.status === 'submitted' || port?.status === 'streaming';
  const lastMsg = sessionMessages[sessionMessages.length - 1];
  const streamingHasText = !!lastMsg && lastMsg.role === 'assistant' && lastMsg.text.trim().length > 0;
  const thinking = busy && !streamingHasText;

  // Quando uma resposta termina, comemora por 2,2 s (olhos sorrindo + pulinho).
  const prevBusy = useRef(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (prevBusy.current && !busy && streamingHasText) {
      timer = setTimeout(() => {
        setJustFinished(false);
      }, t.motion.glifeHappy);
    }
    prevBusy.current = busy;
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [busy, streamingHasText, t.motion.glifeHappy]);

  // Flag derivada para o sorriso imediato ao concluir uma resposta.
  const [happyTick, setHappyTick] = useState(0);
  const wasBusyForHappy = useRef(false);
  useEffect(() => {
    if (wasBusyForHappy.current && !busy && streamingHasText) {
      const startId = setTimeout(() => setJustFinished(true), 0);
      const endId = setTimeout(() => setJustFinished(false), t.motion.glifeHappy);
      wasBusyForHappy.current = false;
      return () => {
        clearTimeout(startId);
        clearTimeout(endId);
      };
    }
    wasBusyForHappy.current = busy;
    return undefined;
  }, [busy, streamingHasText, happyTick, t.motion.glifeHappy]);

  const sendQuestion = useCallback(
    (rawText: string) => {
      const clean = rawText.trim().slice(0, AI_MESSAGE_MAX);
      if (!clean || !port || busy) return;
      setDraft('');
      setJustFinished(false);
      setHappyTick((n) => n + 1);
      port.send(clean, activeContext?.attachments ?? []);
    },
    [port, busy, activeContext],
  );

  // Se a folha abriu já com uma pergunta pronta (Busca, Plano…), envia na hora.
  const autoSent = useRef(false);
  useEffect(() => {
    const q = initialQuestion.trim();
    if (!q || autoSent.current || !port || busy) return;
    autoSent.current = true;
    const id = setTimeout(() => {
      port.send(q, activeContext?.attachments ?? []);
    }, 60);
    return () => clearTimeout(id);
  }, [initialQuestion, port, busy, activeContext]);

  const startDictation = () => {
    if (!port) return;
    setDraft('');
    setRec(
      port
        .startVoice(setDraft, (message) => toast({ message }))
        .then((r) => {
          if (r.session) return r.session;
          setRec(null);
          toast({
            message:
              r.status === 'denied'
                ? 'Sem acesso ao microfone. Digite a pergunta.'
                : 'Ditado indisponível aqui. Digite a pergunta.',
          });
          return null;
        }),
    );
  };

  const finishDictation = () => {
    const pending = rec;
    setRec(null);
    void pending?.then(async (v) => {
      if (!v) return;
      const said = (await v.finish()).trim();
      if (said) sendQuestion(said);
      else setDraft('');
    });
  };

  const cancelDictation = () => {
    const pending = rec;
    setRec(null);
    setDraft('');
    void pending?.then((v) => v?.cancel());
  };

  const phase = deriveGlifePhase({
    status: port?.status ?? 'ready',
    streamingHasText,
    focused,
    hasDraft: draft.trim().length > 0,
    listening: rec !== null,
    justFinished,
  });
  const mascotActivity = glifeMascotActivity(phase);
  const statusText = glifeStatusText(phase, activeContext?.label ?? null);

  const resumeLabel = last ? `${getBook(last.book)?.name ?? last.book} ${last.chapter}` : undefined;
  const suggestions = useMemo(() => glifeSuggestions(activeContext !== null, resumeLabel), [activeContext, resumeLabel]);
  const followUps = useMemo(() => glifeFollowUps(activeContext !== null), [activeContext]);
  const bibleColors = moduleColors(moduleHue.bible, t.scheme);

  const greet = activeContext
    ? `Oi! Estou com ${activeContext.label} aberto aqui. Quer que eu explique, conte o contexto ou mostre onde mais a Bíblia fala disso?`
    : 'Oi! Pergunte qualquer coisa sobre a Bíblia. Eu procuro, explico e, se quiser, guardo nas suas notas.';

  const ctxLabel = activeContext ? `${activeContext.label} · ${activeContext.translation}` : 'Bíblia toda';
  const showFollow = sessionMessages.some((m) => m.role === 'assistant' && m.text.trim()) && !busy && !port?.pending;

  const saveAsNote = (answerText: string) => {
    const { title, body } = buildGlifeNoteDraft(answerText, activeContext?.label ?? null);
    onClose();
    router.push({ pathname: '/nota/nova', params: { titulo: title, corpo: body } });
  };

  const copyAnswer = async (answerText: string) => {
    await Clipboard.setStringAsync(answerText);
    toast({ message: 'Resposta copiada' });
  };

  const openRef = (href: string) => {
    onClose();
    router.push(href as Href);
  };

  const handleClose = () => {
    cancelDictation();
    onClose();
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={handleClose} statusBarTranslucent>
      <KeyboardAvoidingView style={[s.flex, wide && s.flexWide]} behavior="padding">
        <Animated.View style={[s.scrim, scrimAnim]}>
          <Pressable style={s.scrimHit} accessibilityLabel="Fechar o Glife" onPress={handleClose} />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel="Pergunte ao Glife"
          style={[s.sheet, wide && s.sheetWide, { marginTop: wide ? t.space[0] : insets.top + t.space[6] }, sheetAnim]}
        >
          <SurfaceProvider value="card">
            {!wide && <View style={s.grabber} />}

            <View style={s.header}>
              <View style={s.avatar}>
                <Mascot size={t.size.glifeMascotCard} activity={mascotActivity} eyes={t.colors.tonal} />
              </View>
              <View style={s.grow}>
                <Text variant="heading">Glife</Text>
                <View style={s.statusRow} accessibilityLiveRegion="polite">
                  <View style={[s.statusDot, phase === 'think' || phase === 'type' ? s.dotActive : s.dotReady]} />
                  <Text variant="caption" tone="tertiary" numberOfLines={1}>
                    {statusText}
                  </Text>
                </View>
              </View>
              <CloseCircleButton onPress={handleClose} />
            </View>

            <View style={s.ctxBar}>
              <View style={[s.ctxChip, { backgroundColor: bibleColors.soft }]}>
                <BookOpen size={t.icon.small} color={bibleColors.strong} strokeWidth={t.icon.strokeWidth} />
                <Text variant="tag" numberOfLines={1} style={[s.ctxText, { color: bibleColors.strong }]}>
                  {ctxLabel}
                </Text>
                {activeContext && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Perguntar sem trecho"
                    hitSlop={t.space[2]}
                    onPress={() => setActiveContext(null)}
                    style={s.ctxClear}
                  >
                    <X size={t.icon.tiny} color={bibleColors.strong} strokeWidth={t.icon.strokeWidth} />
                  </Pressable>
                )}
              </View>
            </View>

            <View style={s.hairline} />

            <ScrollView
              ref={scrollRef}
              style={s.viewport}
              contentContainerStyle={s.chatContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
            >
              <MessageRise>
                <View style={s.glBubble}>
                  <Text variant="item" style={s.bubbleText}>
                    {greet}
                  </Text>
                </View>
              </MessageRise>

              {sessionMessages.length === 0 && (
                <View style={s.sugGrid}>
                  <Reveal duration={t.motion.expand} itemStyle={s.sugSlot}>
                    {suggestions.map((item) => (
                      <SuggestionCard
                        key={item.key}
                        icon={SUG_ICONS[item.icon]}
                        label={item.label}
                        onPress={() => sendQuestion(item.label)}
                      />
                    ))}
                  </Reveal>
                </View>
              )}

              {sessionMessages.map((m, idx) => {
                const isLast = idx === sessionMessages.length - 1;
                if (m.role === 'user') {
                  return (
                    <MessageRise key={m.id}>
                      <View style={s.meBubble}>
                        <Text variant="item" tone="onAccent" style={s.meText}>
                          {m.text}
                        </Text>
                      </View>
                    </MessageRise>
                  );
                }
                if (!m.text.trim() && !m.actions.length) return null;
                const isTyping = isLast && port?.status === 'streaming';
                const done = !isLast || !busy;
                const refs = done ? extractBibleRefs(m.text) : [];
                return (
                  <MessageRise key={m.id}>
                    <View style={s.replyCol}>
                      {!!m.text.trim() && (
                        <View style={s.glBubble}>
                          <Text variant="item" style={s.bubbleText}>
                            {m.text}
                            {isTyping && <BlinkingCaret />}
                          </Text>
                        </View>
                      )}
                      {m.actions.map((action) => (
                        <InlineActionRow
                          key={action.id}
                          action={action}
                          onUndo={async () => {
                            const r = await port?.undo(action.id);
                            toast({ message: r?.ok ? 'Ação desfeita' : (r?.reason ?? 'Não deu para desfazer.') });
                          }}
                        />
                      ))}
                      {done && refs.length > 0 && (
                        <View style={s.refsWrap}>
                          {refs.map((r) => (
                            <RefPill
                              key={r.osis}
                              label={r.label}
                              bg={bibleColors.soft}
                              fg={bibleColors.strong}
                              onPress={() => openRef(r.href)}
                            />
                          ))}
                        </View>
                      )}
                      {done && !!m.text.trim() && (
                        <View style={s.actionsRow}>
                          <SaveNotePill onPress={() => saveAsNote(m.text)} />
                          <SmallIconAction icon={Copy} label="Copiar resposta" onPress={() => void copyAnswer(m.text)} />
                          <SmallIconAction
                            icon={RotateCw}
                            label="Gerar outra resposta"
                            onPress={() => sendQuestion('Explique de outro jeito, por favor.')}
                          />
                        </View>
                      )}
                    </View>
                  </MessageRise>
                );
              })}

              {thinking && !port?.pending && (
                <MessageRise>
                  <View style={s.thinkBubble} accessibilityLabel="O Glife está pensando">
                    <ThinkingDots />
                    <Text variant="caption" tone="tertiary">
                      Lendo {activeContext ? activeContext.label : 'a Bíblia'}…
                    </Text>
                  </View>
                </MessageRise>
              )}

              {port?.pending && (
                <Card tone="tonal" padding="sm">
                  <View style={s.confirmCol}>
                    <View style={s.confirmTop}>
                      <ModuleIcon icon={ShieldQuestion} tone="accent" size="sm" />
                      <View style={s.grow}>
                        <Text variant="label" tone="tonal">
                          Confirmar?
                        </Text>
                        <Text variant="small">{port.pending.summary}</Text>
                      </View>
                    </View>
                    <View style={s.confirmBtns}>
                      <Button label="Cancelar" variant="neutral" size="sm" selfAlign="center" onPress={() => port.pending?.answer(false)} />
                      <Button label="Confirmar" size="sm" selfAlign="center" haptic onPress={() => port.pending?.answer(true)} />
                    </View>
                  </View>
                </Card>
              )}

              {port?.error && <Alert tone="danger">{port.error}</Alert>}

              {showFollow && (
                <View style={s.followRow}>
                  {followUps.map((label) => (
                    <FollowUpPill key={label} label={label} onPress={() => sendQuestion(label)} />
                  ))}
                </View>
              )}
            </ScrollView>

            <View style={s.hairline} />

            <View style={[s.composer, { paddingBottom: t.space[5] + (wide ? t.space[0] : insets.bottom) }]}>
              {rec && (
                <Pressable accessibilityRole="button" accessibilityLabel="Cancelar ditado" onPress={cancelDictation} style={s.cancelVoice}>
                  <Icon icon={X} size={t.icon.small} color="textSecondary" />
                </Pressable>
              )}
              <View style={[s.inputWrap, focused && s.inputFocused]}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={rec ? 'Pode falar…' : activeContext ? `Pergunte sobre ${activeContext.label}…` : 'Pergunte sobre a Bíblia…'}
                  placeholderTextColor={t.colors.textTertiary}
                  selectionColor={t.colors.accent}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onSubmitEditing={() => sendQuestion(draft)}
                  returnKeyType="send"
                  maxLength={AI_MESSAGE_MAX}
                  editable={!rec && !busy}
                  accessibilityLabel="Sua pergunta para o Glife"
                  style={[s.input, noFocusRing]}
                />
              </View>
              <SendCircleButton
                mode={busy ? 'stop' : rec ? 'send' : draft.trim() ? 'send' : 'mic'}
                onPress={() => {
                  if (busy) port?.stop();
                  else if (rec) finishDictation();
                  else if (draft.trim()) sendQuestion(draft);
                  else startDictation();
                }}
              />
            </View>
          </SurfaceProvider>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function MessageRise({ children }: { children: ReactNode }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const p = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    const [a, b, c, d] = t.easing.enter;
    p.set(reduceMotion ? 1 : withTiming(1, { duration: t.motion.msgIn, easing: Easing.bezier(a, b, c, d) }));
  }, [p, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: reduceMotion ? [] : [{ translateY: (1 - p.get()) * t.space[2.5] }, { scale: 0.98 + 0.02 * p.get() }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function ThinkingDots() {
  const s = useStyles();
  return (
    <View style={s.dotsRow}>
      <BounceDot delay={0} />
      <BounceDot delay={150} />
      <BounceDot delay={300} />
    </View>
  );
}

function BounceDot({ delay }: { delay: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    v.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(withTiming(1, { duration: t.glife.dots * 0.3 }), withTiming(0, { duration: t.glife.dots * 0.7 })),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(v);
  }, [v, delay, reduceMotion, t.glife.dots]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.3 + 0.7 * v.get(),
    transform: [{ translateY: -3 * v.get() }],
  }));
  return <Animated.View style={[s.dotBall, style]} />;
}

function BlinkingCaret() {
  const t = useTheme();
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setOn((v) => !v), t.motion.caret / 2);
    return () => clearInterval(id);
  }, [t.motion.caret]);
  return (
    <Text variant="item" tone="accent" style={{ opacity: on ? t.opacity.full : t.opacity.hidden }}>
      {' ▍'}
    </Text>
  );
}

function CloseCircleButton({ onPress }: { onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.closeBtn, press.style]}>
        <Icon icon={X} size={t.icon.small} color="text" />
      </Animated.View>
    </Pressable>
  );
}

function SuggestionCard({ icon: IconComp, label, onPress }: { icon: LucideIcon; label: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.sugCard, press.style]}>
        <View style={s.sugIcon}>
          <IconComp size={t.icon.blockSmall} color={t.colors.tonalInk} strokeWidth={t.icon.strokeWidth} />
        </View>
        <Text variant="small" style={s.sugText}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function RefPill({ label, bg, fg, onPress }: { label: string; bg: string; fg: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${label}`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.refPill, { backgroundColor: bg }, press.style]}>
        <BookOpen size={t.icon.tiny} color={fg} strokeWidth={t.icon.strokeWidth} />
        <Text variant="tag" style={{ color: fg }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function SaveNotePill({ onPress }: { onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Salvar nota" onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.savePill, press.style]}>
        <Icon icon={StickyNote} size={t.icon.small} color="tonalInk" />
        <Text variant="chip" tone="tonal" style={s.saveLabel}>
          Salvar nota
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function SmallIconAction({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.smallAction, press.style]}>
        <Icon icon={icon} size={t.icon.blockSmall} color="textTertiary" />
      </Animated.View>
    </Pressable>
  );
}

function FollowUpPill({ label, onPress }: { label: string; onPress(): void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.followPill, press.style]}>
        <Text variant="chip" tone="accent">
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function InlineActionRow({ action, onUndo }: { action: GlifeChatAction; onUndo(): Promise<void> }) {
  const s = useStyles();
  const [busy, setBusy] = useState(false);
  return (
    <View style={[s.actionCard, action.undone && s.undone]}>
      <ModuleIcon icon={CircleCheck} tone="tonal" size="sm" />
      <Text variant="small" style={s.grow}>
        {action.summary}
      </Text>
      {!action.undone && (
        <Button
          label="Desfazer"
          icon={Undo2}
          variant="secondary"
          size="sm"
          selfAlign="center"
          disabled={busy}
          onPress={() => {
            setBusy(true);
            void onUndo().finally(() => setBusy(false));
          }}
        />
      )}
    </View>
  );
}

function SendCircleButton({ mode, onPress }: { mode: 'send' | 'mic' | 'stop'; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const icon = mode === 'stop' ? Square : mode === 'send' ? Send : Mic;
  const label = mode === 'stop' ? 'Parar resposta' : mode === 'send' ? 'Enviar pergunta' : 'Falar a pergunta';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.sendBtn, press.style]}>
        <Icon icon={icon} size={t.icon.size} color="onAccent" />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1, justifyContent: 'flex-end' },
  flexWide: { justifyContent: 'center', alignItems: 'center', padding: t.space[6] },
  scrim: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0], backgroundColor: t.colors.scrim },
  scrimHit: { flex: 1 },
  sheet: {
    flex: 1,
    backgroundColor: t.colors.card,
    borderTopLeftRadius: t.radius.sheet,
    borderTopRightRadius: t.radius.sheet,
    boxShadow: t.colors.shadow.level3,
    width: '100%',
    maxWidth: t.layout.sheetMaxWidth,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  sheetWide: { borderRadius: t.radius.sheet, maxHeight: '86%' },
  grabber: {
    alignSelf: 'center',
    width: t.size.grabberWidth,
    height: t.size.grabberHeight,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.track,
    marginTop: t.space[2],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    paddingHorizontal: t.space[5],
    paddingTop: t.space[2.5],
    paddingBottom: t.space[3],
  },
  avatar: {
    width: t.size.glifeAvatar,
    height: t.size.glifeAvatar,
    borderRadius: t.radius.glifeAvatar,
    backgroundColor: t.colors.tonal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1, minWidth: t.space[0], gap: t.hairline },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  statusDot: { width: t.size.statusDot, height: t.size.statusDot, borderRadius: t.radius.full },
  dotReady: { backgroundColor: t.colors.success },
  dotActive: { backgroundColor: t.colors.accent },
  closeBtn: {
    width: t.size.shortcutIcon,
    height: t.size.shortcutIcon,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctxBar: { paddingHorizontal: t.space[5], paddingBottom: t.space[3], flexDirection: 'row' },
  ctxChip: {
    height: t.size.glifeContextChip,
    paddingLeft: t.space[2.5],
    paddingRight: t.space[2],
    borderRadius: t.radius.segment,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
    maxWidth: '100%',
  },
  ctxText: { flexShrink: 1 },
  ctxClear: { width: t.size.tag, height: t.size.tag, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center' },
  hairline: { height: t.hairline, backgroundColor: t.colors.hairline },
  viewport: { flex: 1, minHeight: t.space[0] },
  chatContent: { paddingHorizontal: t.space[5], paddingVertical: t.space[4], gap: t.space[3.5] },
  glBubble: {
    alignSelf: 'flex-start',
    maxWidth: '92%',
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: t.radius.bubbleTail,
    borderTopRightRadius: t.radius.tile,
    borderBottomRightRadius: t.radius.tile,
    borderBottomLeftRadius: t.radius.tile,
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[3.5],
  },
  bubbleText: { fontFamily: t.type.body.font },
  meBubble: {
    alignSelf: 'flex-end',
    maxWidth: '80%',
    backgroundColor: t.colors.accent,
    borderTopLeftRadius: t.radius.tile,
    borderTopRightRadius: t.radius.bubbleTail,
    borderBottomRightRadius: t.radius.tile,
    borderBottomLeftRadius: t.radius.tile,
    paddingVertical: t.space[2.5],
    paddingHorizontal: t.space[3.5],
  },
  meText: { fontFamily: t.type.body.font },
  sugGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1] },
  sugSlot: { width: '50%', padding: t.space[1] },
  sugCard: {
    minHeight: t.size.glifeSuggestionMin,
    borderRadius: t.radius.fieldLarge,
    backgroundColor: t.colors.bg,
    padding: t.space[3],
    justifyContent: 'space-between',
    gap: t.space[2.5],
  },
  sugIcon: {
    width: t.size.moduleIconSmall,
    height: t.size.moduleIconSmall,
    borderRadius: t.radius.iconSmall,
    backgroundColor: t.colors.tonal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sugText: { color: t.colors.text, fontFamily: t.type.item.font },
  replyCol: { alignSelf: 'flex-start', maxWidth: '94%', gap: t.space[2.5] },
  refsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[1.5] },
  refPill: {
    height: t.size.glifeContextChip,
    paddingHorizontal: t.space[2.5],
    borderRadius: t.radius.segment,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
  },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  savePill: {
    height: t.size.shortcutIcon,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.segment,
    backgroundColor: t.colors.tonal,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
  },
  saveLabel: { fontFamily: t.type.tag.font },
  smallAction: {
    width: t.size.shortcutIcon,
    height: t.size.shortcutIcon,
    borderRadius: t.radius.segment,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thinkBubble: {
    alignSelf: 'flex-start',
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: t.radius.bubbleTail,
    borderTopRightRadius: t.radius.tile,
    borderBottomRightRadius: t.radius.tile,
    borderBottomLeftRadius: t.radius.tile,
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[3.5],
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
  },
  dotsRow: { flexDirection: 'row', gap: t.space[1] },
  dotBall: { width: t.size.statusDot, height: t.size.statusDot, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  followRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: t.space[2] },
  followPill: {
    height: t.size.shortcutIcon,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.segment,
    borderWidth: t.size.radioBorder,
    borderColor: t.colors.tonal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCol: { gap: t.space[3] },
  confirmTop: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  confirmBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space[2] },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
    backgroundColor: t.colors.bg,
    borderRadius: t.radius.field,
    padding: t.space[2.5],
  },
  undone: { opacity: t.opacity.disabled },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    paddingHorizontal: t.space[4],
    paddingTop: t.space[2.5],
  },
  cancelVoice: {
    width: t.size.shortcutIcon,
    height: t.size.shortcutIcon,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flex: 1,
    minWidth: t.space[0],
    height: t.size.glifeInput,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.bg,
    paddingHorizontal: t.space[4],
    justifyContent: 'center',
  },
  inputFocused: { boxShadow: `0px 0px 0px ${t.field.ring}px ${t.colors.accent}, 0px 0px 0px ${t.field.ring + t.field.halo}px ${t.colors.tonal}` },
  input: {
    color: t.colors.text,
    fontFamily: t.type.body.font,
    fontSize: t.type.item.fontSize,
  },
  sendBtn: {
    width: t.size.glifeSend,
    height: t.size.glifeSend,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    boxShadow: t.colors.shadow.fab,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
