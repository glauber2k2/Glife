// Peças dos assistentes em etapas (protótipo telas-guiadas: "Novo ativo" e "Nova conta"): moldura com cabeçalho,
// "Etapa n de N" e barra de etapas; conteúdo que entra deslizando do lado certo; opções selecionáveis de tamanho fixo;
// revisão com lápis por linha; confirmação com ondas, confetes e visto que se desenha.
import { useFocusEffect } from 'expo-router';
import { Check, ChevronLeft, Pencil, Radio as RadioIcon, X, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Platform, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  Keyframe,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { BackHeader, Button, Card, Icon, IconButton, ModuleIcon, Radio, Screen, riseIn, Tag, Text, makeStyles, moduleColors, planHues, shakeSteps, usePress, useReduceMotion, useTheme, useToast, type ModuleKey, usePane, WindowFooter } from '@/shared/ui';

// ---------- Estado das etapas ----------

/** Etapa atual e o lado de onde a próxima entra (avançar = da direita; voltar = da esquerda). */
export function useWizard<S extends string>(first: S): { step: S; direction: 1 | -1; go: (next: S) => void; back: (prev: S) => void } {
  const [state, setState] = useState<{ step: S; direction: 1 | -1 }>({ step: first, direction: 1 });
  const go = useCallback((next: S) => setState({ step: next, direction: 1 }), []);
  const back = useCallback((prev: S) => setState({ step: prev, direction: -1 }), []);
  return { step: state.step, direction: state.direction, go, back };
}

// ---------- Moldura ----------

export function WizardShell(p: {
  title: string;
  /** etapas numeradas; 0 esconde a barra e o "Etapa n de N" (tela Pronto) */
  total: number;
  /** 1-based */
  current: number;
  /** muda a cada etapa: o conteúdo entra deslizando */
  stepKey: string;
  direction: 1 | -1;
  /** cabeçalho e voltar do Android (enquanto a tela está em foco) */
  onBack: () => void;
  /** gravando: voltar (cabeçalho e Android) não faz nada até terminar */
  locked?: boolean;
  /** X em vez de chevron (1ª etapa e Pronto) */
  closeIcon?: boolean;
  footer: ReactNode;
  children: ReactNode;
}) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const onBack = useRef(p.onBack);
  const locked = useRef(!!p.locked);
  useEffect(() => {
    onBack.current = p.onBack;
    locked.current = !!p.locked;
  });

  // Voltar do sistema volta uma etapa (quem chama decide sair na primeira); gravando, fica onde está.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!locked.current) onBack.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );

  // A etapa de abertura não desliza (a tela já entra empurrando); depois da primeira troca, todas deslizam.
  const [opening, setOpening] = useState<string | null>(p.stepKey);
  const moved = opening !== p.stepKey;
  if (opening !== null && moved) setOpening(null);
  const { stepKey, direction } = p;
  const entering = useMemo(() => {
    if (!moved) return undefined;
    // Web: riseIn esmaece (o Keyframe não aparece lá); reduzir movimento: só esmaecer de 160 ms.
    if (reduceMotion) return riseIn(0, t.motion.reduced);
    if (Platform.OS === 'web') return riseIn(0, t.motion.standard);
    return new Keyframe({
      0: { opacity: 0, transform: [{ translateX: direction * t.space[8] }] },
      100: { opacity: 1, transform: [{ translateX: 0 }] },
    }).duration(t.motion.gentle);
    // stepKey: cada etapa ganha a sua entrada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moved, reduceMotion, direction, stepKey, t]);

  const numbered = p.total > 0;
  return (
    // Cabeçalho, rodapé e teclado ficam; só o conteúdo troca, e a rolagem volta ao topo.
    <Screen
      footer={p.footer}
      scrollKey={p.stepKey}
      header={
        <BackHeader
          title={p.title}
          subtitle={numbered ? `Etapa ${p.current} de ${p.total}` : undefined}
          left={<IconButton icon={p.closeIcon ? X : ChevronLeft} label={p.closeIcon ? 'Fechar' : 'Voltar'} disabled={p.locked} onPress={p.onBack} />}
        />
      }
    >
      {numbered && <StepBar total={p.total} current={p.current} />}
      <Animated.View key={p.stepKey} entering={entering} style={s.content}>
        {p.children}
      </Animated.View>
    </Screen>
  );
}

/** Barra de segmentos: os anteriores cheios; o atual se preenche da esquerda. */
export function StepBar({ total, current }: { total: number; current: number }) {
  const s = useStyles();
  return (
    <View
      style={s.bar}
      accessibilityRole="progressbar"
      accessibilityLabel={`Etapa ${current} de ${total}`}
      accessibilityValue={{ min: 1, max: total, now: current }}
    >
      {Array.from({ length: total }, (_, i) => (
        <StepSegment key={i} state={i + 1 < current ? 'done' : i + 1 === current ? 'current' : 'todo'} />
      ))}
    </View>
  );
}

function StepSegment({ state }: { state: 'done' | 'current' | 'todo' }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const fill = useSharedValue(state === 'done' ? 1 : 0);
  const [a, b, c, d] = t.easing.standard;
  useEffect(() => {
    const to = state === 'todo' ? 0 : 1;
    fill.set(reduceMotion ? to : withTiming(to, { duration: t.motion.emphasis, easing: Easing.bezier(a, b, c, d) }));
  }, [state, fill, reduceMotion, t, a, b, c, d]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.get() }] }));
  return (
    <View style={s.segment}>
      <Animated.View style={[s.segmentFill, style]} />
    </View>
  );
}

export function WizardTitle({ title, sub }: { title: string; sub?: string }) {
  const s = useStyles();
  return (
    <View style={s.title}>
      <Text variant="title2" accessibilityRole="header">
        {title}
      </Text>
      {!!sub && (
        <Text variant="small" tone="tertiary">
          {sub}
        </Text>
      )}
    </View>
  );
}

// ---------- Opções ----------

interface OptionProps {
  icon: LucideIcon;
  hue?: number;
  module?: ModuleKey;
  title: string;
  sub?: string;
  onPress: () => void;
}

/** Opção em linha (bloco de ícone, textos, selo e rádio). O contorno de seleção já está reservado: nada se mexe. */
export function OptionCard(p: OptionProps & { right?: ReactNode; selected: boolean }) {
  const s = useStyles();
  const { flat } = usePane();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: p.selected }}
      accessibilityLabel={p.sub ? `${p.title}, ${p.sub}` : p.title}
      onPress={p.onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.option, flat && s.boxPane, p.selected && s.optionOn, press.style]}>
        <ModuleIcon icon={p.icon} hue={p.hue} module={p.module} />
        <View style={s.optionText}>
          <Text variant="item">{p.title}</Text>
          {!!p.sub && (
            <Text variant="caption" tone="tertiary">
              {p.sub}
            </Text>
          )}
        </View>
        {p.right}
        <Radio selected={p.selected} />
      </Animated.View>
    </Pressable>
  );
}

/** Opção em cartão para grade de 2 colunas (quem chama dá a largura). Check no canto quando escolhida. */
export function OptionTile(p: OptionProps & { badge?: ReactNode; selected?: boolean; /** ocupa a altura da linha da grade */ fill?: boolean }) {
  const s = useStyles();
  const { flat } = usePane();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole={p.selected === undefined ? 'button' : 'radio'}
      accessibilityState={p.selected === undefined ? undefined : { checked: p.selected }}
      accessibilityLabel={p.sub ? `${p.title}, ${p.sub}` : p.title}
      onPress={p.onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={p.fill && s.fill}
    >
      <Animated.View style={[s.tile, flat && s.boxPane, p.fill && s.fill, p.selected && s.optionOn, press.style]}>
        <View style={s.tileTop}>
          <ModuleIcon icon={p.icon} hue={p.hue} module={p.module} />
          <View style={[s.tileCheck, !p.selected && s.hidden]}>
            <Icon icon={Check} size={t.icon.tiny} color="onAccent" />
          </View>
        </View>
        <View style={s.tileText}>
          <Text variant="item">{p.title}</Text>
          {!!p.sub && (
            <Text variant="caption" tone="tertiary">
              {p.sub}
            </Text>
          )}
        </View>
        {p.badge}
      </Animated.View>
    </Pressable>
  );
}

/** Selo da cotação: "Automático" (a Glife busca o preço) ou "Manual" (você atualiza). */
export function QuoteBadge({ auto }: { auto: boolean }) {
  return auto ? <Tag label="Automático" tone="tonal" icon={RadioIcon} /> : <Tag label="Manual" tone="neutral" icon={Pencil} />;
}

/** Dica em bloco branco com ícone cobalto. */
export function WizardTip({ icon, text }: { icon: LucideIcon; text: string }) {
  const s = useStyles();
  const { flat } = usePane();
  const t = useTheme();
  return (
    <View style={[s.tip, flat && s.boxPane]}>
      <View style={s.tipIcon}>
        <Icon icon={icon} size={t.icon.small} color="accentInk" />
      </View>
      <Text variant="caption" tone="secondary" style={s.optionText}>
        {text}
      </Text>
    </View>
  );
}

// ---------- Revisão ----------

/** Linhas de "Confira antes de salvar": rótulo, valor e lápis que leva à etapa (espaço reservado sem lápis). */
export function ReviewList({ rows }: { rows: readonly { label: string; value: string; onEdit?: () => void }[] }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <Card padding="sm">
      {rows.map((r, i) => (
        <View key={r.label} style={[s.reviewRow, i > 0 && s.reviewDivider]}>
          <Text variant="small" tone="tertiary" style={s.reviewLabel}>
            {r.label}
          </Text>
          <Text variant="item" numeric align="right" style={s.reviewValue}>
            {r.value}
          </Text>
          {r.onEdit ? (
            <IconButton icon={Pencil} label={`Corrigir ${r.label.toLowerCase()}`} variant="soft" size={t.size.iconButtonSmall} color="textSecondary" onPress={r.onEdit} />
          ) : (
            <View style={s.reviewEditSpace} />
          )}
        </View>
      ))}
    </Card>
  );
}

// ---------- Rodapé ----------

/**
 * "Continuar" do rodapé: apagado enquanto a etapa está incompleta, mas tocável — o toque diz o que falta (aviso) e
 * treme uma vez. Leitores de tela ouvem "indisponível" e a dica com o que falta.
 */
export function WizardNext({ label = 'Continuar', ready, missing, onNext }: { label?: string; ready: boolean; missing: string; onNext: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const reduceMotion = useReduceMotion();
  const pane = usePane();
  const window = pane.flat && pane.kind === 'window';
  const shakeX = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shakeX.get() }] }));
  const press = () => {
    if (ready) return onNext();
    toast({ message: missing });
    if (reduceMotion) return;
    const step = t.motion.shake / shakeSteps.length;
    shakeX.set(withSequence(...shakeSteps.map((x) => withTiming(x, { duration: step }))));
  };
  const next = <Button label={label} fullWidth accessibilityState={{ disabled: !ready }} accessibilityHint={ready ? undefined : missing} onPress={press} />;
  const wrap = (button: ReactNode) => <Animated.View style={[!ready && s.waiting, shakeStyle]}>{button}</Animated.View>;
  return window ? <WindowFooter wrap={wrap}>{next}</WindowFooter> : wrap(next);
}

/** Rodapé do Pronto: ação principal em cima e a secundária embaixo, ambas na largura toda (nada corta a 360 dp). */
export function WizardDoneFooter({ primary, secondary }: { primary: { label: string; onPress: () => void }; secondary: { label: string; onPress: () => void } }) {
  const s = useStyles();
  const pane = usePane();
  if (pane.flat && pane.kind === 'window')
    return (
      <View style={s.doneRow}>
        <Button label={secondary.label} variant="neutral" size="compact" selfAlign="center" onPress={secondary.onPress} />
        <Button label={primary.label} size="compact" flat selfAlign="center" onPress={primary.onPress} />
      </View>
    );
  return (
    <View style={s.doneFooter}>
      <Button label={primary.label} fullWidth onPress={primary.onPress} />
      <Button label={secondary.label} variant="secondary" fullWidth onPress={secondary.onPress} />
    </View>
  );
}

// ---------- Pronto ----------

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Visto do Lucide (caixa de 24) e o comprimento do traço, para desenhá-lo. */
const CHECK_PATH = 'M20 6 9 17l-5-5';
const CHECK_VIEWBOX = '0 0 24 24';
const CHECK_LENGTH = 23;

/** Confirmação: duas ondas se abrem, confetes nas cores dos módulos e o visto se desenha. Parado com reduzir movimento. */
export function SuccessBurst({ title, sub }: { title: string; sub?: string }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const wave = useSharedValue(reduceMotion ? 1 : 0);
  const wave2 = useSharedValue(reduceMotion ? 1 : 0);
  const badge = useSharedValue(reduceMotion ? 1 : 0);
  const draw = useSharedValue(reduceMotion ? 1 : 0);
  const [a, b, c, d] = t.easing.enter;

  useEffect(() => {
    if (reduceMotion) return;
    const timing = { duration: t.motion.burst, easing: Easing.bezier(a, b, c, d) };
    wave.set(withTiming(1, timing));
    wave2.set(withDelay(t.motion.tap, withTiming(1, timing)));
    badge.set(withSpring(1, t.spring.emphasis));
    draw.set(withDelay(t.motion.tap, withTiming(1, { duration: t.motion.emphasis, easing: Easing.bezier(a, b, c, d) })));
  }, [reduceMotion, wave, wave2, badge, draw, t, a, b, c, d]);

  const grow = t.size.burst / t.size.burstBadge;
  const waveStyle = useAnimatedStyle(() => ({ opacity: 1 - wave.get(), transform: [{ scale: 1 + (grow - 1) * wave.get() }] }));
  const wave2Style = useAnimatedStyle(() => ({ opacity: 1 - wave2.get(), transform: [{ scale: 1 + (grow - 1) * wave2.get() }] }));
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badge.get() }] }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - draw.get()) }));

  return (
    <View style={s.done}>
      <View style={s.burst} accessible={false} importantForAccessibility="no-hide-descendants">
        {!reduceMotion && (
          <>
            <Animated.View style={[s.wave, waveStyle]} />
            <Animated.View style={[s.wave, wave2Style]} />
            {planHues.map((hue, i) => (
              <Confetti key={hue} index={i} count={planHues.length} color={moduleColors(hue, t.scheme).chart} progress={wave} />
            ))}
          </>
        )}
        <Animated.View style={[s.badge, badgeStyle]}>
          <Svg width={t.size.burstCheck} height={t.size.burstCheck} viewBox={CHECK_VIEWBOX} fill="none">
            <AnimatedPath
              d={CHECK_PATH}
              stroke={t.colors.onAccent}
              strokeWidth={t.icon.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${CHECK_LENGTH} ${CHECK_LENGTH}`}
              animatedProps={checkProps}
            />
          </Svg>
        </Animated.View>
      </View>
      <Text variant="title2" align="center" accessibilityRole="header">
        {title}
      </Text>
      {!!sub && (
        <Text variant="small" tone="tertiary" align="center" style={s.doneSub}>
          {sub}
        </Text>
      )}
    </View>
  );
}

function Confetti({ index, count, color, progress }: { index: number; count: number; color: string; progress: SharedValue<number> }) {
  const s = useStyles();
  const t = useTheme();
  const angle = (2 * Math.PI * index) / count;
  const dx = Math.cos(angle) * t.size.burstReach;
  const dy = Math.sin(angle) * t.size.burstReach;
  const style = useAnimatedStyle(() => {
    const k = progress.get();
    return { opacity: k < 1 ? 1 - k * k : 0, transform: [{ translateX: dx * k }, { translateY: dy * k }] };
  });
  return <Animated.View style={[s.confetti, { backgroundColor: color }, style]} />;
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space[5] },
  bar: { flexDirection: 'row', gap: t.space[1.5] },
  segment: { flex: 1, height: t.size.trackThin, borderRadius: t.radius.full, backgroundColor: t.colors.track, overflow: 'hidden' },
  segmentFill: { flex: 1, borderRadius: t.radius.full, backgroundColor: t.colors.accent, transformOrigin: 'left center' },
  title: { gap: t.space[1.5] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.navRowTall,
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[3.5],
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.card,
    borderWidth: t.size.selectedRing,
    borderColor: 'transparent',
  },
  boxPane: { backgroundColor: t.colors.bg },
  optionOn: { backgroundColor: t.colors.highlightSoft, borderColor: t.colors.accent },
  optionText: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  tile: {
    gap: t.space[2.5],
    padding: t.space[3.5],
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.card,
    borderWidth: t.size.selectedRing,
    borderColor: 'transparent',
  },
  tileText: { gap: t.space[0.5] },
  tileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  tileCheck: {
    width: t.size.moduleIconChip,
    height: t.size.moduleIconChip,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { opacity: t.opacity.hidden },
  fill: { flexGrow: 1 },
  tip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.space[2.5],
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[3.5],
    borderRadius: t.radius.field,
    backgroundColor: t.colors.card,
  },
  tipIcon: { height: t.type.caption.lineHeight, justifyContent: 'center' },
  reviewRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.listRowSmall, paddingVertical: t.space[2] },
  reviewDivider: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  reviewLabel: { width: t.size.reviewLabel, flexShrink: 1 },
  reviewValue: { flex: 1, minWidth: 0 },
  reviewEditSpace: { width: t.size.iconButtonSmall },
  done: { alignItems: 'center', gap: t.space[2], paddingTop: t.space[4] },
  burst: { width: t.size.burst, height: t.size.burst, alignItems: 'center', justifyContent: 'center', marginBottom: t.space[2] },
  wave: {
    position: 'absolute',
    width: t.size.burstBadge,
    height: t.size.burstBadge,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accentSoft,
  },
  confetti: { position: 'absolute', width: t.size.dot, height: t.size.dot, borderRadius: t.radius.full },
  badge: {
    width: t.size.burstBadge,
    height: t.size.burstBadge,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneSub: { maxWidth: t.layout.emptyTextMax },
  waiting: { opacity: t.opacity.disabled },
  doneRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space[2] },
  doneFooter: { gap: t.space[3] },
}));
