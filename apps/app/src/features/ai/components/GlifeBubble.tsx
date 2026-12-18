// Balão do botão da Glife IA (protótipo de 04/12/2026): "Estou ouvindo" com o trilho de travar dentro do balão,
// "Gravação travada" com Cancelar e Enviar, "Só um instante…" com a pergunta por voz e a resposta com os cartões
// (ação com Desfazer/Refazer, número ou lista), o expandir e o fechar. A pontinha aponta para o botão do mascote.
import { ArrowUp, ChevronUp, Lock, Maximize2, Mic, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Button, Icon, IconButton, Mascot, Text, makeStyles, useReduceMotion, useTheme, type MascotActivity, type MascotMood } from '@/shared/ui';

import type { AiActionEntry } from '../executor';
import { AiCard } from './AiCards';
import type { QuickView } from './quickReply';

/** Mascote num bloco tonal: a cara do Glife no balão (40) e nas mensagens da conversa (32). */
export function GlifeAvatar({ activity = 'rest', mood, size = 'bubble', lookUp }: { activity?: MascotActivity; mood?: MascotMood; size?: 'bubble' | 'chat'; lookUp?: number }) {
  const s = useStyles();
  const t = useTheme();
  const chat = size === 'chat';
  return (
    <View style={[s.avatar, chat ? s.avatarChat : s.avatarBubble]}>
      <Mascot size={chat ? t.glife.chatMascot : t.glife.bubbleMascot} eyes={t.colors.tonal} activity={activity} mood={mood} lookUp={lookUp} />
    </View>
  );
}

function Dot({ index }: { index: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const step = t.glife.dots * t.glife.flyPopAt;
    v.set(withDelay(index * t.motion.dotStagger, withRepeat(withSequence(withTiming(1, { duration: step }), withTiming(0, { duration: step }), withTiming(0, { duration: t.glife.dots - 2 * step })), -1)));
  }, [v, index, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.opacity.faint + (1 - t.opacity.faint) * v.get(),
    transform: [{ translateY: -t.space[1] * v.get() }],
  }));
  return <Animated.View style={[s.typingDot, style]} />;
}

/** Três pontinhos de "pensando". */
export function TypingDots() {
  const s = useStyles();
  return (
    <View style={s.typing} accessibilityLabel="O Glife está pensando">
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} />
      ))}
    </View>
  );
}

function WaveBar({ index, compact }: { index: number; compact: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const g = t.glife;
  const reduceMotion = useReduceMotion();
  const v = useSharedValue<number>(g.waveFrom);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = t.easing.loop;
    // cada barra com o seu tempo (como no protótipo): parece voz, não um metrônomo
    const duration = g.wave * g.waveSpread[index % g.waveSpread.length]!;
    v.set(withDelay((index * t.motion.dotStagger) % g.wave, withRepeat(withTiming(1, { duration, easing: Easing.bezier(a, b, c, d) }), -1, true)));
  }, [v, index, reduceMotion, t, g]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: v.get() }] }));
  return <Animated.View style={[s.waveBar, compact && s.waveBarCompact, style]} />;
}

/** Ondas do "ouvindo": 28 barrinhas de ponta a ponta no balão; `compact`, 14 barrinhas de 20 no compositor. */
export function Wave({ compact = false }: { compact?: boolean }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={compact ? s.waveCompact : s.wave} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: compact ? t.glife.composerWaves : t.glife.waveBarsBubble }, (_, i) => (
        <WaveBar key={i} index={i} compact={compact} />
      ))}
    </View>
  );
}

export function Blink({ style }: { style: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    const half = t.glife.blink / 2;
    v.set(withRepeat(withSequence(withTiming(1, { duration: 0 }), withDelay(half, withTiming(0, { duration: 0 })), withDelay(half, withTiming(1, { duration: 0 }))), -1));
  }, [v, reduceMotion, t]);
  const anim = useAnimatedStyle(() => ({ opacity: v.get() }));
  return <Animated.View style={[style, anim]} />;
}

/** Tempo de gravação ("0:07") com a bolinha ao vivo; `bare` sem a cápsula (compositor). */
export function Elapsed({ since, bare = false }: { since: number; bare?: boolean }) {
  const s = useStyles();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const sec = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <View style={bare ? s.timerBare : s.timer}>
      <Blink style={s.liveDot} />
      <Text variant="mono" tone="secondary" numeric>
        {`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}
      </Text>
    </View>
  );
}

export interface BubbleShellProps {
  children: ReactNode;
  /** posição horizontal da pontinha, a partir da esquerda do balão */
  tailX: number;
  /** `top`: o balão fica abaixo do botão (web largo) e a pontinha aponta para cima */
  placement?: 'bottom' | 'top';
  /** troca de conteúdo: muda a chave e o conteúdo novo sobe esmaecendo */
  contentKey: string;
  /** some sozinho depois de N ms (avisos curtos) */
  hideAfter?: number;
  onHide?: () => void;
}

export function BubbleShell({ children, tailX, placement = 'bottom', contentKey, hideAfter, onHide }: BubbleShellProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(0);
  const swap = useSharedValue(1);

  useEffect(() => {
    shown.set(reduceMotion ? withTiming(1, { duration: t.motion.reduced }) : withSpring(1, t.spring.tap));
  }, [shown, reduceMotion, t]);
  useEffect(() => {
    swap.set(0);
    swap.set(withTiming(1, { duration: reduceMotion ? t.motion.reduced : t.motion.standard }));
  }, [contentKey, swap, reduceMotion, t]);
  useEffect(() => {
    if (!hideAfter || !onHide) return;
    const id = setTimeout(onHide, hideAfter);
    return () => clearTimeout(id);
  }, [hideAfter, onHide, contentKey]);

  const up = placement === 'top';
  const enter = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get()),
    transform: [{ translateY: (up ? -1 : 1) * t.space[2.5] * (1 - shown.get()) }, { scale: t.glife.knobFrom + (1 - t.glife.knobFrom) * shown.get() }],
  }));
  const content = useAnimatedStyle(() => ({ opacity: swap.get(), transform: [{ translateY: t.space[1.5] * (1 - swap.get()) }] }));

  return (
    <Animated.View style={[s.shell, up ? s.originTop : s.originBottom, enter]} accessibilityRole="none" accessibilityLabel="Glife IA">
      <View style={[s.tail, up ? s.tailTop : s.tailBottom, { left: tailX - t.glife.bubbleTail / 2 }]} />
      <Animated.View style={content}>{children}</Animated.View>
    </Animated.View>
  );
}

/** Trilho de travar dentro do balão: enche de tonal enquanto o dedo sobe; o cadeado fica cobalto perto do fim. */
function LockHint({ progress }: { progress: number }) {
  const s = useStyles();
  const t = useTheme();
  const g = t.glife;
  const reduceMotion = useReduceMotion();
  const near = progress > g.near;
  const bob = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = t.easing.loop;
    bob.set(withRepeat(withTiming(1, { duration: g.chevron / 2, easing: Easing.bezier(a, b, c, d) }), -1, true));
  }, [bob, reduceMotion, g, t]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ translateY: -t.space[0.5] * bob.get() }] }));
  return (
    <View style={s.track}>
      <View style={[s.trackFill, { width: `${Math.round(progress * 100)}%` }]} />
      <Text variant="caption" tone="tertiary" numberOfLines={1} style={s.grow}>
        {progress > g.hintAt ? 'Continue subindo para travar' : 'Solte para enviar · suba para travar'}
      </Text>
      <Animated.View style={chevron}>
        <Icon icon={ChevronUp} size={t.icon.tiny} color="textTertiary" />
      </Animated.View>
      <View style={[s.trackKnob, near && s.trackKnobNear, { transform: [{ scale: 1 + g.trackKnobGrow * progress }] }]}>
        <Icon icon={Lock} size={t.icon.tiny} color={near ? 'onAccent' : 'tonalInk'} />
      </View>
    </View>
  );
}

/** Ouvindo: "Estou ouvindo" com o trilho; travado, "Gravação travada" com Cancelar e Enviar. */
export function ListeningContent({ text, since, locked, progress = 0, onCancel, onSend }: { text: string; since: number; locked: boolean; progress?: number; onCancel?: () => void; onSend?: () => void }) {
  const s = useStyles();
  return (
    <View style={s.listen} accessibilityLiveRegion="polite">
      <View style={s.row}>
        <GlifeAvatar activity="listening" lookUp={progress} />
        <View style={s.grow}>
          <Text variant="emphasis">{locked ? 'Gravação travada' : 'Estou ouvindo'}</Text>
          <Text variant="caption" tone="tertiary">
            {locked ? 'Pode soltar o dedo, eu continuo ouvindo' : 'Fale com calma, sem pressa'}
          </Text>
        </View>
        <Elapsed since={since} />
      </View>
      <View style={s.heard}>
        <Text variant="aiHeard" tone={text ? 'primary' : 'quaternary'} numberOfLines={4}>
          {text || 'Pode falar…'}
        </Text>
        <Blink style={s.caret} />
      </View>
      <Wave />
      {locked ? (
        <View style={s.actions}>
          <Button label="Cancelar" icon={X} variant="neutral" size="compact" grow onPress={onCancel} />
          <Button label="Enviar" icon={ArrowUp} size="compact" grow haptic onPress={onSend} />
        </View>
      ) : (
        <LockHint progress={progress} />
      )}
    </View>
  );
}

export interface QuickContentProps {
  view: QuickView;
  /** o que foi pedido por voz (bolha cobalto enquanto pensa) */
  asked: string;
  /** o mascote sorri logo que a resposta chega */
  mood?: MascotMood;
  onExpand: () => void;
  onClose: () => void;
  onConfirm: (yes: boolean) => void;
  onUndo: (entry: AiActionEntry) => void;
  onRedo: (entry: AiActionEntry) => void;
}

function Asked({ text }: { text: string }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.asked}>
      <View style={s.askedLabel}>
        <Icon icon={Mic} size={t.icon.tiny} color="onAccent" />
        <Text variant="micro" tone="onAccent" style={s.askedFaded}>
          Por voz
        </Text>
      </View>
      <Text variant="item" tone="onAccent">
        {text}
      </Text>
    </View>
  );
}

/** Depois do pedido: pensando, pergunta ("Confirmar?" ou a da ferramenta), resposta com cartões ou erro. */
export function QuickContent({ view, asked, mood, onExpand, onClose, onConfirm, onUndo, onRedo }: QuickContentProps) {
  const s = useStyles();
  const t = useTheme();
  if (view.kind === 'waiting' && !view.text)
    return (
      <View style={s.listen}>
        <Asked text={asked} />
        <View style={s.rowTight}>
          <GlifeAvatar activity="typing" />
          <View style={s.dotsPill}>
            <TypingDots />
          </View>
          <Text variant="caption" tone="tertiary">
            Só um instante…
          </Text>
        </View>
      </View>
    );
  if (view.kind === 'confirm')
    return (
      <View style={s.listen}>
        <View style={s.rowTop}>
          <GlifeAvatar activity="rest" />
          <View style={[s.grow, s.replyText]}>
            <Text variant="emphasis">{view.ask?.title ?? 'Confirmar?'}</Text>
            <Text variant="small" tone="secondary">
              {view.summary}
            </Text>
          </View>
        </View>
        <View style={s.actions}>
          <Button label={view.ask?.no ?? 'Cancelar'} variant="neutral" size="compact" grow onPress={() => onConfirm(false)} />
          <Button label={view.ask?.yes ?? 'Confirmar'} size="compact" grow haptic onPress={() => onConfirm(true)} />
        </View>
      </View>
    );
  const text = view.kind === 'error' ? view.message : view.text;
  const cards = view.kind === 'reply' ? view.cards : [];
  return (
    <View style={s.listen}>
      <View style={s.rowTop}>
        <GlifeAvatar activity={view.kind === 'waiting' ? 'typing' : 'rest'} mood={mood} />
        <Text variant="aiReply" tone={view.kind === 'error' ? 'danger' : 'primary'} numberOfLines={t.glife.replyLines} style={[s.grow, s.replyText]}>
          {text}
        </Text>
        <View style={s.headActions}>
          <IconButton icon={Maximize2} label="Abrir a conversa" variant="soft" size={t.size.iconButtonSmall} onPress={onExpand} />
          <IconButton icon={X} label="Fechar" variant="soft" size={t.size.iconButtonSmall} onPress={onClose} />
        </View>
      </View>
      {cards.map((c, i) => (
        <AiCard key={c.entry?.id ?? i} card={c} surface="sunken" onUndo={onUndo} onRedo={onRedo} onOpen={onClose} />
      ))}
    </View>
  );
}

/** Aviso curto no balão (não ouvi, microfone negado…). */
export function NoteContent({ message }: { message: string }) {
  const s = useStyles();
  return (
    <View style={s.row}>
      <GlifeAvatar />
      <Text variant="aiReply" style={s.grow}>
        {message}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  shell: { width: '100%', padding: t.space[4], borderRadius: t.radius.card, backgroundColor: t.colors.card, boxShadow: t.colors.shadow.level3 },
  originBottom: { transformOrigin: 'bottom' },
  originTop: { transformOrigin: 'top' },
  tail: {
    position: 'absolute',
    width: t.glife.bubbleTail,
    height: t.glife.bubbleTail,
    borderRadius: t.radius.bubbleTail / 2,
    backgroundColor: t.colors.card,
    transform: [{ rotate: '45deg' }],
  },
  tailBottom: { bottom: -t.glife.bubbleTail / 2 + t.hairline },
  tailTop: { top: -t.glife.bubbleTail / 2 + t.hairline },
  listen: { gap: t.space[3.5] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  rowTight: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[3] },
  grow: { flex: 1, minWidth: t.space[0] },
  replyText: { paddingTop: t.space[2] },
  headActions: { flexDirection: 'row', gap: t.space[1.5] },
  actions: { flexDirection: 'row', gap: t.space[2.5] },
  avatar: { backgroundColor: t.colors.tonal, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  avatarBubble: { width: t.glife.bubbleAvatar, height: t.glife.bubbleAvatar, borderRadius: t.glife.bubbleAvatarRadius },
  avatarChat: { width: t.glife.chatAvatar, height: t.glife.chatAvatar, borderRadius: t.glife.chatAvatarRadius },
  timer: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], height: t.size.pillSmall + t.space[0.5], paddingHorizontal: t.space[2.5], borderRadius: t.radius.full, backgroundColor: t.colors.bg },
  timerBare: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  liveDot: { width: t.glife.liveDot, height: t.glife.liveDot, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  heard: { minHeight: t.glife.heardMin, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  caret: { width: t.glife.caret, height: t.type.aiHeard.lineHeight - t.space[1.5], marginLeft: t.space[0.5], marginBottom: t.space[1], backgroundColor: t.colors.accent },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: t.glife.waveBubble + t.space[1] },
  waveCompact: { flex: 1, minWidth: t.space[0], flexDirection: 'row', alignItems: 'center', gap: t.glife.waveBar, height: t.glife.waveBubble, overflow: 'hidden' },
  waveBarCompact: { height: t.glife.composerWave },
  waveBar: { width: t.glife.waveBar, height: t.glife.waveBubble, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  track: {
    height: t.glife.track,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.bg,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    paddingLeft: t.space[3.5],
    paddingRight: t.space[1],
  },
  trackFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.colors.tonal },
  trackKnob: { width: t.glife.trackKnob, height: t.glife.trackKnob, borderRadius: t.radius.full, backgroundColor: t.colors.tonal, alignItems: 'center', justifyContent: 'center' },
  trackKnobNear: { backgroundColor: t.colors.accent },
  asked: {
    alignSelf: 'flex-end',
    maxWidth: t.glife.askedWidth,
    backgroundColor: t.colors.accent,
    borderTopLeftRadius: t.radius.tile,
    borderTopRightRadius: t.radius.tile,
    borderBottomLeftRadius: t.radius.tile,
    borderBottomRightRadius: t.space[1.5],
    paddingVertical: t.space[2.5],
    paddingHorizontal: t.space[3.5],
    gap: t.space[1],
  },
  askedLabel: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  askedFaded: { opacity: t.opacity.muted },
  dotsPill: {
    height: t.glife.bubbleAvatar,
    paddingHorizontal: t.space[4],
    justifyContent: 'center',
    backgroundColor: t.colors.bg,
    borderTopLeftRadius: t.radius.tile,
    borderTopRightRadius: t.radius.tile,
    borderBottomRightRadius: t.radius.tile,
    borderBottomLeftRadius: t.space[1.5],
  },
  typing: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], height: t.space[5] },
  typingDot: { width: t.space[1.5] + t.hairline, height: t.space[1.5] + t.hairline, borderRadius: t.radius.full, backgroundColor: t.colors.textTertiary },
}));
