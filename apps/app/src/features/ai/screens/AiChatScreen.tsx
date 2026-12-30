// Glife AI (tela /ia, protótipo de 04/12/2026): cabeçalho com o mascote, presença e frase de estado; conversa com
// etiqueta de data, balões cobalto (você) e brancos (Glife, com cartões de ação, número ou lista e Desfazer/Refazer);
// segurar um balão do Glife abre Salvar nota · Copiar · Gerar outra. O compositor flutua embaixo: escreve, ou segura
// para falar (subir trava). O texto sai mascarado (agentTransport) e volta com os dados reais. A conversa é salva no
// aparelho e sincronizada (useAgentChat); Conversas antigas e Ajustes ficam no cabeçalho.
import { parseAttachmentPart } from '@glife/domain/ai';
import { localNow } from '@glife/domain/time';
import type { UIMessage } from 'ai';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { BookOpen, History, SquarePen, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { aiContext } from '@/shared/lib/aiPrompt';
import { goBackOr } from '@/shared/navigation/backNavigation';
import { Alert, Icon, Mascot, Text, makeStyles, moduleColors, moduleHue, useReduceMotion, useTheme, useToast, type MascotActivity, BackHeader, IconButton, Pane, usePane } from '@/shared/ui';
import { widgetStore } from '@/shared/widgets';

import { useAiChat } from '../AiChatProvider';
import { voice, type VoiceSession } from '../data/speech';
import type { AiActionEntry } from '../executor';
import { AiCard } from '../components/AiCards';
import { AttachmentChips, AttachmentTag, useAttachments } from '../components/Attachments';
import { ChatHeader } from '../components/ChatHeader';
import { chatDateTag, chatStatus } from '../components/chatLabels';
import { chatCommands, contextChipLabel, pendingContextAttachments } from '../components/chatContext';
import { CommandSuggestions } from '../components/CommandSuggestions';
import { Composer, useComposerHold } from '../components/Composer';
import { ConfirmCard } from '../components/ConfirmCard';
import { Blink, GlifeAvatar, TypingDots } from '../components/GlifeBubble';
import { ReplyMarkdown } from '../components/ReplyMarkdown';
import { useConversations } from '../hooks/useConversations';
import type { HoldEffect } from '../components/holdGesture';
import { ReplyActionsSheet } from '../components/ReplyActionsSheet';

const MESSAGE_MAX = 2000;

const haptic = (style: Haptics.ImpactFeedbackStyle) => {
  if (Platform.OS !== 'web') void Haptics.impactAsync(style).catch(() => undefined);
};

const textOf = (m: UIMessage) =>
  m.parts
    .map((p) => (p.type === 'text' && !parseAttachmentPart(p.text) ? p.text : ''))
    .join('')
    .trim();

/** caixa tonal com o mascote, flutuando de leve (estado vazio) */
function EmptyHello() {
  const s = useStyles();
  const t = useTheme();
  const g = t.glife;
  const reduceMotion = useReduceMotion();
  const lift = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = t.easing.loop;
    lift.set(withRepeat(withTiming(1, { duration: g.float, easing: Easing.bezier(a, b, c, d) }), -1, true));
  }, [lift, reduceMotion, g, t]);
  const floating = useAnimatedStyle(() => ({ transform: [{ translateY: -g.floatLift * lift.get() }] }));
  return (
    <View style={s.empty}>
      <Animated.View style={[s.emptyBox, floating]}>
        <Mascot size={g.emptyMascot} color={t.colors.accent} eyes={t.colors.tonal} activity="peek" />
      </Animated.View>
      <Text variant="aiEmptyTitle" align="center" accessibilityRole="header">
        Oi! Eu sou o Glife.
      </Text>
      <Text tone="secondary" align="center" style={s.emptyText}>
        Anoto, lembro, somo seus gastos e acho qualquer coisa no seu Glife. É só pedir.
      </Text>
    </View>
  );
}

export function AiChatScreen() {
  return (
    <Pane>
      <Chat />
    </Pane>
  );
}

function Chat() {
  const { flat, kind } = usePane();
  const conversations = useConversations().list;
  const s = useStyles();
  const t = useTheme();
  const g = t.glife;
  const chat = useAiChat();
  const toast = useToast();
  const files = useAttachments();
  const [text, setText] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const nearBottom = useRef(true);
  const busy = chat.status === 'submitted' || chat.status === 'streaming';
  // sobre o que é a conversa (ex.: o capítulo do leitor); o X tira o trecho
  const context = useSyncExternalStore(aiContext.subscribe, aiContext.get, aiContext.get);
  const pink = moduleColors(moduleHue.bible, t.scheme);

  // a resposta chegou: o mascote sorri, faíscas no cabeçalho e "Feito. Mais alguma coisa?"
  const [happy, setHappy] = useState(false);
  const [smiling, setSmiling] = useState(false);
  const [sparks, setSparks] = useState(0);
  const wasBusy = useRef(busy);
  useEffect(() => {
    const arrived = wasBusy.current && !busy && !chat.error;
    wasBusy.current = busy;
    if (!arrived) return;
    haptic(Haptics.ImpactFeedbackStyle.Light);
    setHappy(true);
    setSmiling(true);
    setSparks((n) => n + 1);
    const id = setTimeout(() => setSmiling(false), g.smile);
    return () => clearTimeout(id);
  }, [busy, chat.error, g.smile]);

  const send = (value = text, options?: { voice?: boolean }) => {
    const v = value.trim().slice(0, MESSAGE_MAX);
    if ((!v && !files.items.length) || busy || files.reading) return;
    nearBottom.current = true;
    setHappy(false);
    chat.clearError();
    void chat.send(v, [...pendingContextAttachments(context, chat.messages), ...files.items], options);
    setText('');
    files.clear();
  };
  const sendRef = useRef(send);
  useEffect(() => {
    sendRef.current = send;
  });

  // voz: segurar o botão grava, subir trava, soltar (ou Enviar) manda
  const [heard, setHeard] = useState('');
  const [since, setSince] = useState(0);
  const session = useRef<Promise<VoiceSession | null> | null>(null);
  const resetRef = useRef<() => void>(() => undefined);
  const onEffect = useCallback(
    (effect: HoldEffect) => {
      switch (effect) {
        case 'openChat':
          toast({ message: 'Segure para falar. Solte para enviar.' });
          return;
        case 'startVoice':
          haptic(Haptics.ImpactFeedbackStyle.Light);
          nearBottom.current = true;
          setHeard('');
          setSince(Date.now());
          session.current = voice.start(setHeard, (message) => toast({ message })).then((r) => {
            if (r.session) return r.session;
            resetRef.current();
            toast({ message: r.status === 'denied' ? 'Sem acesso ao microfone. Digite o pedido.' : 'Pedido por voz indisponível aqui. Digite o pedido.' });
            return null;
          });
          return;
        case 'lock':
          haptic(Haptics.ImpactFeedbackStyle.Medium);
          return;
        case 'sendVoice': {
          const pending = session.current;
          session.current = null;
          void pending?.then(async (v) => {
            if (!v) return;
            const said = (await v.finish()).trim();
            setHeard('');
            if (said) sendRef.current(said, { voice: true });
            else toast({ message: 'Não ouvi nada. Segure e fale.' });
          });
          return;
        }
        case 'cancelVoice': {
          const pending = session.current;
          session.current = null;
          setHeard('');
          void pending?.then((v) => v?.cancel());
        }
      }
    },
    [toast],
  );
  const hold = useComposerHold(onEffect);
  useEffect(() => {
    resetRef.current = hold.reset;
  }, [hold.reset]);
  useEffect(() => () => void session.current?.then((v) => v?.cancel()), []);
  // Widget "Falar": abre já ouvindo. Só com a chave deste aparelho; um link de fora não liga o microfone.
  const { voz } = useLocalSearchParams<{ voz?: string }>();
  const { dispatch } = hold;
  useEffect(() => {
    if (!voz) return;
    router.setParams({ voz: undefined });
    void widgetStore.isVoiceKey(voz).then((ours) => ours && dispatch({ type: 'listen' }));
  }, [voz, dispatch]);
  const listening = hold.state.phase === 'recording' || hold.state.phase === 'locked';

  // segurar um balão do Glife
  const [menu, setMenu] = useState<{ body: string; last: boolean } | null>(null);
  const saveNote = (body: string) =>
    router.push({ pathname: '/nota/nova', params: { titulo: context ? `Glife · ${context.label}` : 'Conversa com o Glife', corpo: body } });
  const copy = (body: string) =>
    void Clipboard.setStringAsync(body).then(
      () => toast({ message: 'Resposta copiada' }),
      () => toast({ message: 'Não deu para copiar a resposta.' }),
    );
  const lastReply = [...chat.messages].reverse().find((m) => m.role !== 'user');

  const undo = (entry: AiActionEntry) =>
    void chat.undo(entry).then((r) => {
      if (!r.ok) toast({ message: r.reason });
    });
  const redo = (entry: AiActionEntry) =>
    void chat.redo(entry).then((r) => {
      if (!r.ok) toast({ message: r.reason });
    });

  const last = chat.messages[chat.messages.length - 1];
  const thinking = busy && (!last || last.role === 'user' || !last.parts.some((p) => p.type === 'text' && p.text.trim()));
  const hour = new Date().getHours();
  const status = chatStatus({ listening, busy, happy, draft: text.trim().length > 0, hour });
  const activity: MascotActivity = listening ? 'listening' : busy ? 'typing' : 'peek';
  const mood = smiling ? 'feliz' : 'normal';
  const empty = chat.messages.length === 0 && !listening;

  const startNew = () => {
    setHappy(false);
    chat.newConversation();
  };
  return (
    <SafeAreaView style={[s.root, flat && s.rootPane]} edges={flat ? [] : ['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={s.frame} behavior="height" automaticOffset enabled={Platform.OS !== 'web'}>
        {flat ? (
          <View style={s.headPane}>
            <BackHeader
              title={conversations?.find((c) => c.id === chat.conversationId)?.title ?? 'Nova conversa'}
              subtitle={busy ? status : 'Glife IA'}
              fallback="/"
              right={
                <>
                  {kind !== 'detail' && <IconButton icon={History} label="Conversas antigas" onPress={() => router.push('/ia/conversas' as Href)} />}
                  <IconButton icon={SquarePen} label="Nova conversa" onPress={startNew} />
                </>
              }
            />
          </View>
        ) : (
        <ChatHeader
          status={status}
          busy={busy}
          activity={activity}
          mood={mood}
          sparks={sparks}
          onBack={() => goBackOr('/')}
          onSettings={() => router.push('/ia/ajustes' as Href)}
          onHistory={() => router.push('/ia/conversas' as Href)}
          onNew={startNew}
        />
        )}
        <ScrollView
          ref={scroll}
          style={s.viewport}
          contentContainerStyle={[s.messages, empty && s.initialMessages]}
          scrollEnabled={!empty}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          onScroll={(e) => {
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            nearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height <= t.layout.blockGap * 2;
          }}
          scrollEventThrottle={t.motion.tap}
          onLayout={() => nearBottom.current && scroll.current?.scrollToEnd({ animated: false })}
          onContentSizeChange={() => nearBottom.current && scroll.current?.scrollToEnd({ animated: false })}
        >
          {context && (
            <View style={[s.context, { backgroundColor: pink.soft }]}>
              <Icon icon={BookOpen} size={t.icon.small} rawColor={pink.strong} />
              <Text variant="chip" numberOfLines={1} style={[s.contextText, { color: pink.strong }]}>
                {contextChipLabel(context)}
              </Text>
              <Pressable
                onPress={() => aiContext.set(null)}
                accessibilityRole="button"
                accessibilityLabel={context.attachments.length ? 'Perguntar sem trecho' : 'Tirar o assunto'}
                hitSlop={t.touch.hitSlop}
                style={s.contextX}
              >
                <Icon icon={X} size={t.icon.small} rawColor={pink.strong} />
              </Pressable>
            </View>
          )}

          {empty && <EmptyHello />}

          {chat.startedAt && chat.messages.length > 0 && (
            <View style={[s.dateTag, flat && s.tagPane]}>
              <Text variant="caption" tone="tertiary">
                {chatDateTag(chat.startedAt, localNow().date)}
              </Text>
            </View>
          )}

          {chat.messages.map((m) =>
            m.role === 'user' ? (
              <View key={m.id} style={s.mineGroup}>
                {textOf(m) ? (
                  <View style={s.mine}>
                    <Text variant="aiReply" tone="onAccent">
                      {textOf(m)}
                    </Text>
                  </View>
                ) : null}
                {m.parts.map((p, i) => {
                  const file = p.type === 'text' ? parseAttachmentPart(p.text) : null;
                  return file ? <AttachmentTag key={i} name={file.name} size={file.text.length} /> : null;
                })}
                {chat.voiceOf(m.id) ? (
                  <Text variant="caption" tone="tertiary">
                    Por voz
                  </Text>
                ) : null}
              </View>
            ) : (
              <View key={m.id} style={s.glifeRow}>
                <GlifeAvatar size="chat" activity={busy && m === last ? 'typing' : 'rest'} />
                <View style={s.reply}>
                  {m.parts.map((p, i) => {
                    if (p.type !== 'text' || !p.text.trim()) return null;
                    const body = chat.unmask(p.text).trim();
                    const live = busy && m === last;
                    return (
                      <Pressable
                        key={i}
                        disabled={live}
                        onLongPress={() => {
                          haptic(Haptics.ImpactFeedbackStyle.Light);
                          setMenu({ body: chat.unmask(textOf(m)), last: m === lastReply });
                        }}
                        accessibilityHint="Segure para salvar, copiar ou gerar outra"
                        style={({ pressed }) => [s.theirs, flat && s.plain, pressed && s.pressed]}
                      >
                        <ReplyMarkdown markdown={body} />
                      </Pressable>
                    );
                  })}
                  {chat.cardsOf(m).map((card, i) => (
                    <View key={`card-${i}`} style={s.card}>
                      <AiCard card={card} surface="raised" onUndo={undo} onRedo={redo} />
                    </View>
                  ))}
                </View>
              </View>
            ),
          )}

          {listening && (
            <View style={s.mineGroup}>
              <View style={s.live}>
                <Text variant="caption" tone="tonal">
                  {hold.state.phase === 'locked' ? 'Ouvindo · toque em enviar' : 'Ouvindo · solte para enviar'}
                </Text>
                <View style={s.liveText}>
                  <Text variant="aiReply" tone="tonal">
                    {heard}
                  </Text>
                  <Blink style={s.caret} />
                </View>
              </View>
            </View>
          )}

          {chat.pending && <ConfirmCard pending={chat.pending} />}

          {thinking && !chat.pending && (
            <View style={s.glifeRow}>
              <GlifeAvatar size="chat" activity="typing" />
              <View style={[s.dots, flat && s.plain]}>
                <TypingDots />
              </View>
            </View>
          )}

          {chat.limitReached && <Alert tone="info">O Glife fez muitas ações seguidas e parou para você conferir. Diga se quer continuar.</Alert>}

          {chat.error && <Alert tone="danger">{chat.error}</Alert>}
        </ScrollView>
        <View style={s.footer}>
          <CommandSuggestions items={chatCommands(context, text)} onPick={(name) => setText(`/${name} `)} />
          <AttachmentChips items={files.items} onRemove={files.remove} />
          <Composer
            text={text}
            onChangeText={setText}
            onSend={() => send()}
            busy={busy}
            onStop={chat.stop}
            hold={hold.state}
            dispatch={hold.dispatch}
            since={since}
            canSend={!files.reading && (text.trim().length > 0 || files.items.length > 0)}
            onAttach={() => void files.add()}
            attachDisabled={busy || files.full}
            attaching={files.reading}
            maxLength={MESSAGE_MAX}
          />
        </View>
      </KeyboardAvoidingView>
      <ReplyActionsSheet
        visible={!!menu}
        onClose={() => setMenu(null)}
        onSave={() => menu && saveNote(menu.body)}
        onCopy={() => menu && copy(menu.body)}
        onRegenerate={
          menu?.last && !busy
            ? () => {
                chat.clearError();
                void chat.regenerate();
              }
            : undefined
        }
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  rootPane: { backgroundColor: 'transparent' },
  headPane: { paddingTop: t.pane.headerTop, minHeight: t.pane.headerHeight },
  plain: { backgroundColor: 'transparent', paddingHorizontal: t.space[0], paddingVertical: t.space[1], borderRadius: t.space[0] },
  tagPane: { backgroundColor: t.colors.bg },
  frame: { flex: 1, minHeight: 0 },
  viewport: { flex: 1, minHeight: 0 },
  messages: {
    flexGrow: 1,
    width: '100%',
    maxWidth: t.layout.contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: t.layout.gutter,
    paddingTop: t.space[2],
    paddingBottom: t.glife.composerTop,
    gap: t.space[4],
  },
  initialMessages: { flex: 1, minHeight: 0 },
  empty: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center', gap: t.space[3] },
  emptyBox: {
    width: t.glife.emptyBox,
    height: t.glife.emptyBox,
    borderRadius: t.glife.emptyRadius,
    backgroundColor: t.colors.tonal,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space[2],
  },
  emptyText: { maxWidth: t.glife.emptyTextMax },
  context: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
    height: t.space[8],
    paddingLeft: t.space[2.5],
    paddingRight: t.space[1.5],
    borderRadius: t.radius.segment,
    maxWidth: '100%',
  },
  contextText: { flexShrink: 1, fontFamily: t.type.amount.font },
  contextX: { width: t.space[6], height: t.space[6], alignItems: 'center', justifyContent: 'center' },
  dateTag: {
    alignSelf: 'center',
    height: t.glife.dateTag,
    justifyContent: 'center',
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
  },
  mineGroup: { alignItems: 'flex-end', gap: t.space[1] },
  mine: {
    maxWidth: t.glife.bubbleMax,
    backgroundColor: t.colors.accent,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
    borderTopLeftRadius: t.glife.bubbleRadius,
    borderTopRightRadius: t.glife.bubbleRadius,
    borderBottomRightRadius: t.glife.bubbleCorner,
    borderBottomLeftRadius: t.glife.bubbleRadius,
  },
  live: {
    maxWidth: t.glife.bubbleMax,
    backgroundColor: t.colors.tonal,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
    gap: t.space[1],
    borderTopLeftRadius: t.glife.bubbleRadius,
    borderTopRightRadius: t.glife.bubbleRadius,
    borderBottomRightRadius: t.glife.bubbleCorner,
    borderBottomLeftRadius: t.glife.bubbleRadius,
  },
  liveText: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' },
  caret: { width: t.glife.caret, height: t.type.aiReply.lineHeight - t.space[1], marginLeft: t.space[0.5], marginBottom: t.space[0.5], backgroundColor: t.colors.accent },
  glifeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[2] },
  reply: { flex: 1, minWidth: 0, gap: t.space[2], alignItems: 'flex-start' },
  theirs: {
    maxWidth: '100%',
    backgroundColor: t.colors.card,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
    borderTopLeftRadius: t.glife.bubbleRadius,
    borderTopRightRadius: t.glife.bubbleRadius,
    borderBottomRightRadius: t.glife.bubbleRadius,
    borderBottomLeftRadius: t.glife.bubbleCorner,
  },
  card: { alignSelf: 'stretch', maxWidth: t.layout.chatBubbleMaxWidth },
  dots: {
    backgroundColor: t.colors.card,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
    borderTopLeftRadius: t.glife.bubbleRadius,
    borderTopRightRadius: t.glife.bubbleRadius,
    borderBottomRightRadius: t.glife.bubbleRadius,
    borderBottomLeftRadius: t.glife.bubbleCorner,
  },
  pressed: { opacity: t.opacity.pressed },
  footer: { gap: t.space[2], width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center', paddingHorizontal: t.layout.gutter, paddingBottom: t.space[3] },
}));
