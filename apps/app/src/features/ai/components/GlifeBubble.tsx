// Balão minimalista do botão da Glife IA (protótipo "Glife IA Central"): mostra a transcrição enquanto ouve e,
// depois do pedido por voz, a resposta resumida, o "Confirmar?" ou a ação feita (com Desfazer). O botão expandir
// abre a conversa completa. A pontinha aponta para o botão do mascote.
import { ArrowUp, CircleCheck, Lock, Maximize2, Mic, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Button, Icon, IconButton, Mascot, Text, makeStyles, useReduceMotion, useTheme, type MascotActivity, type MascotMood } from '@/shared/ui';

import type { AiActionEntry } from '../executor';
import type { QuickView } from './quickReply';

/** Mascote num quadradinho tonal: a cara da Glife nas mensagens e no balão. */
export function GlifeAvatar({ activity = 'rest', mood }: { activity?: MascotActivity; mood?: MascotMood }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.avatar}>
      <Mascot size={t.glife.bubbleAvatar - t.space[2]} eyes={t.colors.tonal} activity={activity} mood={mood} />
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
    v.set(withDelay(index * t.motion.tap, withRepeat(withSequence(withTiming(1, { duration: step }), withTiming(0, { duration: step }), withTiming(0, { duration: t.glife.dots - 2 * step })), -1)));
  }, [v, index, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.opacity.faint + (1 - t.opacity.faint) * v.get(),
    transform: [{ translateY: -t.space[1] * v.get() }],
  }));
  return <Animated.View style={[s.typingDot, style]} />;
}

/** Três pontinhos de "digitando". */
export function TypingDots() {
  const s = useStyles();
  return (
    <View style={s.typing} accessibilityLabel="A Glife IA está digitando">
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} />
      ))}
    </View>
  );
}

function WaveBar({ index }: { index: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const v = useSharedValue(t.glife.waveMin / t.glife.waveMax);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = t.easing.loop;
    v.set(withDelay((index * t.motion.dotStagger * 3) % t.glife.wave, withRepeat(withTiming(1, { duration: t.glife.wave, easing: Easing.bezier(a, b, c, d) }), -1, true)));
  }, [v, index, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: v.get() }] }));
  return <Animated.View style={[s.waveBar, style]} />;
}

function Wave() {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.wave} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: t.glife.waveBars }, (_, i) => (
        <WaveBar key={i} index={i} />
      ))}
    </View>
  );
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const sec = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <Text variant="caption" tone="tertiary" numeric>
      {`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`}
    </Text>
  );
}

export interface BubbleShellProps {
  children: ReactNode;
  /** posição horizontal da pontinha, a partir da esquerda do balão */
  tailX: number;
  /** `top`: o balão fica abaixo do botão (web largo) e a pontinha aponta para cima */
  placement?: 'bottom' | 'top';
  /** troca de conteúdo: muda a chave e o conteúdo novo esmaece para dentro */
  contentKey: string;
  /** some sozinho depois de N ms (uma barrinha fina mostra o tempo; tocar recomeça) */
  hideAfter?: number;
  onHide?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function BubbleShell({ children, tailX, placement = 'bottom', contentKey, hideAfter, onHide, style }: BubbleShellProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(0);
  const swap = useSharedValue(1);
  const left = useSharedValue(1);
  const [touches, setTouches] = useState(0);

  useEffect(() => {
    shown.set(reduceMotion ? withTiming(1, { duration: t.motion.reduced }) : withSpring(1, t.spring.emphasis));
  }, [shown, reduceMotion, t]);
  useEffect(() => {
    swap.set(0);
    swap.set(withTiming(1, { duration: reduceMotion ? t.motion.reduced : t.motion.standard }));
  }, [contentKey, swap, reduceMotion, t]);
  useEffect(() => {
    if (!hideAfter || !onHide) return;
    left.set(1);
    left.set(withTiming(0, { duration: hideAfter, easing: Easing.linear }));
    const id = setTimeout(onHide, hideAfter);
    return () => clearTimeout(id);
  }, [hideAfter, onHide, contentKey, touches, left]);

  const up = placement === 'top';
  const enter = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (up ? -1 : 1) * t.space[3.5] * (1 - shown.get()) }, { scale: t.glife.knobFrom + (1 - t.glife.knobFrom) * shown.get() }],
  }));
  const content = useAnimatedStyle(() => ({ opacity: swap.get(), transform: [{ translateY: t.space[1] * (1 - swap.get()) }] }));
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: left.get() }] }));

  return (
    <Animated.View style={[s.shell, up ? s.originTop : s.originBottom, enter, style]} onTouchStart={() => setTouches((n) => n + 1)}>
      <View style={[s.tail, up ? s.tailTop : s.tailBottom, { left: tailX - t.space[3.5] / 2 }]} />
      <View style={s.card}>
        <Animated.View style={[s.content, content]}>{children}</Animated.View>
        {hideAfter ? <Animated.View style={[s.timer, bar]} /> : null}
      </View>
    </Animated.View>
  );
}

/** Ouvindo: transcrição ao vivo; travado, ganha Cancelar e Enviar. */
export function ListeningContent({ text, since, locked, onCancel, onSend }: { text: string; since: number; locked: boolean; onCancel?: () => void; onSend?: () => void }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.gap} accessibilityLiveRegion="polite">
      <View style={s.row}>
        <Wave />
        <Text variant="label" tone="secondary">
          Ouvindo
        </Text>
        {locked && (
          <View style={s.lockPill}>
            <Icon icon={Lock} size={t.icon.tiny} color="tonalInk" />
            <Text variant="micro" tone="tonal">
              Travado
            </Text>
          </View>
        )}
        <View style={s.grow} />
        <Elapsed since={since} />
      </View>
      <Text variant="emphasis" tone={text ? 'primary' : 'quaternary'} numberOfLines={4}>
        {text || 'Pode falar…'}
      </Text>
      {locked ? (
        <View style={s.row}>
          <IconButton icon={X} label="Cancelar gravação" variant="soft" onPress={onCancel} />
          <Text variant="caption" tone="tertiary" style={s.grow}>
            Toque em enviar quando terminar
          </Text>
          <IconButton icon={ArrowUp} label="Enviar" variant="accent" onPress={onSend} />
        </View>
      ) : (
        <View style={s.row}>
          <Icon icon={ArrowUp} size={t.icon.tiny} color="textTertiary" />
          <Text variant="caption" tone="tertiary" style={s.grow}>
            Solte para enviar · arraste até o cadeado para travar
          </Text>
        </View>
      )}
    </View>
  );
}

function Header({ onExpand, onClose, mood }: { onExpand: () => void; onClose: () => void; mood?: MascotMood }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.row}>
      <GlifeAvatar mood={mood} />
      <Text variant="label" tone="secondary" style={s.grow}>
        Glife
      </Text>
      <IconButton icon={Maximize2} label="Abrir a conversa completa" variant="soft" size={t.size.iconButtonSmall} onPress={onExpand} />
      <IconButton icon={X} label="Fechar" variant="soft" size={t.size.iconButtonSmall} onPress={onClose} />
    </View>
  );
}

function DoneRow({ entry, onUndo }: { entry: AiActionEntry; onUndo: (e: AiActionEntry) => void }) {
  const s = useStyles();
  const t = useTheme();
  const undone = entry.undone_at !== null;
  return (
    <View style={[s.row, undone && s.faded]}>
      <View style={s.okIcon}>
        <Icon icon={CircleCheck} size={t.icon.small} color="success" />
      </View>
      <Text variant="small" style={s.grow} numberOfLines={2}>
        {undone ? 'Desfeito' : entry.summary}
      </Text>
      {!undone && <Button label="Desfazer" variant="ghost" size="sm" selfAlign="center" onPress={() => onUndo(entry)} />}
    </View>
  );
}

export interface QuickContentProps {
  view: QuickView;
  /** o que foi pedido (mostrado em uma linha enquanto espera) */
  asked: string;
  /** o mascote sorri logo que a resposta chega */
  mood?: MascotMood;
  onExpand: () => void;
  onClose: () => void;
  onConfirm: (yes: boolean) => void;
  onUndo: (entry: AiActionEntry) => void;
}

/** Depois do pedido: digitando, resposta, Confirmar?, ação feita ou erro. */
export function QuickContent({ view, asked, mood, onExpand, onClose, onConfirm, onUndo }: QuickContentProps) {
  const s = useStyles();
  const t = useTheme();
  if (view.kind === 'waiting')
    return (
      <View style={s.gap}>
        <View style={s.row}>
          <Icon icon={Mic} size={t.icon.tiny} color="textTertiary" />
          <Text variant="small" tone="tertiary" numberOfLines={1} style={s.grow}>
            {asked}
          </Text>
        </View>
        <View style={s.row}>
          <GlifeAvatar activity="typing" />
          {view.text ? (
            <Text variant="body" numberOfLines={t.glife.replyLines} style={s.grow}>
              {view.text}
            </Text>
          ) : (
            <TypingDots />
          )}
        </View>
      </View>
    );
  return (
    <View style={s.gap}>
      <Header onExpand={onExpand} onClose={onClose} mood={mood} />
      {view.kind === 'reply' && (
        <Text variant="body" numberOfLines={t.glife.replyLines}>
          {view.text}
        </Text>
      )}
      {view.kind === 'error' && (
        <Text variant="body" tone="danger">
          {view.message}
        </Text>
      )}
      {view.kind === 'confirm' && (
        <>
          <Text variant="label">Confirmar?</Text>
          <Text variant="body">{view.summary}</Text>
          <View style={s.actions}>
            <Button label="Cancelar" variant="neutral" size="sm" grow onPress={() => onConfirm(false)} />
            <Button label="Confirmar" size="sm" grow haptic onPress={() => onConfirm(true)} />
          </View>
        </>
      )}
      {view.kind === 'done' && (
        <>
          {view.entries.map((e) => (
            <DoneRow key={e.id} entry={e} onUndo={onUndo} />
          ))}
          {view.text ? (
            <Text variant="small" tone="secondary" numberOfLines={3}>
              {view.text}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

/** Aviso curto no balão (não ouvi, microfone negado…). */
export function NoteContent({ message }: { message: string }) {
  const s = useStyles();
  return (
    <View style={s.row}>
      <GlifeAvatar />
      <Text variant="body" style={s.grow}>
        {message}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  shell: { width: '100%' },
  originBottom: { transformOrigin: 'bottom' },
  originTop: { transformOrigin: 'top' },
  card: { borderRadius: t.radius.dialog, backgroundColor: t.colors.card, boxShadow: t.colors.shadow.level3, overflow: 'hidden' },
  content: { paddingHorizontal: t.space[4], paddingTop: t.space[3], paddingBottom: t.space[3.5] },
  tail: {
    position: 'absolute',
    width: t.space[3.5],
    height: t.space[3.5],
    borderRadius: t.space[0.5],
    backgroundColor: t.colors.card,
    transform: [{ rotate: '45deg' }],
  },
  tailBottom: { bottom: -t.space[1.5] },
  tailTop: { top: -t.space[1.5] },
  timer: { position: 'absolute', left: t.space[4], right: t.space[4], bottom: 0, height: t.space[0.5], borderRadius: t.radius.full, backgroundColor: t.colors.accent, opacity: t.opacity.muted, transformOrigin: 'left' },
  gap: { gap: t.space[2.5] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  grow: { flex: 1 },
  faded: { opacity: t.opacity.disabled },
  actions: { flexDirection: 'row', gap: t.space[2] },
  avatar: {
    width: t.glife.bubbleAvatar,
    height: t.glife.bubbleAvatar,
    borderRadius: t.radius.icon,
    backgroundColor: t.colors.tonal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  okIcon: { width: t.glife.bubbleAvatar, height: t.glife.bubbleAvatar, borderRadius: t.radius.full, backgroundColor: t.colors.successSoft, alignItems: 'center', justifyContent: 'center' },
  lockPill: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], height: t.size.tag, paddingHorizontal: t.space[2], borderRadius: t.radius.full, backgroundColor: t.colors.tonal },
  wave: { flexDirection: 'row', alignItems: 'center', gap: t.space[0.5] + t.hairline, height: t.glife.waveMax },
  waveBar: { width: t.glife.waveBar, height: t.glife.waveMax, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  typing: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], height: t.space[5] },
  typingDot: { width: t.space[1.5] + t.hairline, height: t.space[1.5] + t.hairline, borderRadius: t.radius.full, backgroundColor: t.colors.textTertiary },
}));
