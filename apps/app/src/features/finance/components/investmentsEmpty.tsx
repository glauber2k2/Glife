// Investimentos · começo (protótipo telas-guiadas, "investimentos-inicio"): primeira visita, sem nenhum ativo.
// Topo com o mascote num anel de 4 arcos que se desenha em sequência, "Como funciona" em 3 passos, os tipos para
// começar (o toque já abre o cadastro no Ativo), prévia esmaecida do painel, mercado em alta e o aviso.
import type { AssetKind } from '@glife/domain/finance';
import type { MarketItem } from '@glife/domain/quotes';
import { Calculator, Plus, Search, Shapes, ShieldCheck, Sparkles, Timer, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Card, Icon, Mascot, ModuleIcon, Section, Tag, Text, assetHue, makeStyles, riseIn, useReduceMotion, useTheme } from '@/shared/ui';

import { KIND_ICONS } from './assetKindIcons';
import { isAuto, KIND_INFO } from './assetWizard';
import { MarketRankingCard } from './investmentCards';
import { ringArcs } from './ringArcs';
import { OptionTile, QuoteBadge, WizardTip } from './wizard';

/** Os 6 tipos do protótipo, na ordem da grade (poupança e "outro" ficam no link "Outro tipo"). */
const START_KINDS: readonly AssetKind[] = ['treasury', 'fixed_income', 'stocks', 'reits', 'crypto', 'funds'];
const GRID_ROWS = [0, 2, 4] as const;
const STEPS: readonly { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Shapes, title: 'Escolha o tipo', text: 'Tesouro, CDB, ação, FII, cripto ou previdência.' },
  { icon: Search, title: 'Ache o ativo', text: 'Digite o nome ou o código: o preço do dia aparece na hora.' },
  { icon: Calculator, title: 'Diga quanto tem', text: 'Quantidade e preço pago. O resto a Glife calcula.' },
];
/** Pesos do anel (e da divisão na prévia) e o tipo cuja cor de gráfico pinta cada arco. */
const SHARES = [40, 24, 18, 18] as const;
const ARC_KINDS = ['fixed_income', 'reits', 'crypto', 'funds'] as const;
/** Alturas (em %) das barras da prévia do painel. */
const BARS = [30, 36, 34, 42, 47, 45, 53, 58, 56, 64, 70, 78] as const;

export function InvestmentsEmpty(p: { onAdd: (kind?: AssetKind) => void; onOpenMarket: (m: MarketItem) => void }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const rise = (i: number) => (reduceMotion ? riseIn(0, t.motion.reduced) : riseIn(t.motion.enterOffset, t.motion.emphasis, i * t.motion.stagger));

  return (
    <View style={s.root}>
      <Card tone="tonal">
        <View style={s.hero}>
          <Orb />
          <Tag label="Leva 1 minuto" tone="tonal" icon={Timer} />
          <Text variant="title2" align="center" accessibilityRole="header">
            Comece sua carteira
          </Text>
          <Text variant="body" tone="secondary" align="center" style={s.heroText}>
            Cadastre o que você já tem e veja num só lugar quanto rendeu, como está dividido e o que mudou no mês.
          </Text>
        </View>
      </Card>

      <Section title="Como funciona" kind="heading">
        <Card>
          {STEPS.map((x, i) => (
            <Animated.View key={x.title} entering={rise(i)} style={s.step}>
              <View style={s.stepRail}>
                <View style={s.stepNumber}>
                  <Text variant="item" tone="onAccent">
                    {i + 1}
                  </Text>
                </View>
                {i < STEPS.length - 1 && <View style={s.stepLine} />}
              </View>
              <View style={[s.stepText, i < STEPS.length - 1 && s.stepGap]}>
                <Text variant="item">{x.title}</Text>
                <Text variant="caption" tone="tertiary">
                  {x.text}
                </Text>
              </View>
              <View style={s.stepIcon}>
                <Icon icon={x.icon} size={t.icon.large} color="textTertiary" />
              </View>
            </Animated.View>
          ))}
        </Card>
      </Section>

      <Section title="Por onde começar?" kind="heading">
        <View style={s.grid}>
          {GRID_ROWS.map((from) => (
            <View key={from} style={s.gridRow}>
              {START_KINDS.slice(from, from + 2).map((k) => (
                <View key={k} style={s.cell}>
                  <OptionTile
                    fill
                    icon={KIND_ICONS[k]}
                    hue={assetHue[k]}
                    title={KIND_INFO[k].title}
                    sub={KIND_INFO[k].sub}
                    badge={<QuoteBadge auto={isAuto(k)} />}
                    onPress={() => p.onAdd(k)}
                  />
                </View>
              ))}
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Outro tipo de investimento" onPress={() => p.onAdd()} style={s.other}>
          <Icon icon={Plus} size={t.icon.small} color="accentInk" />
          <Text variant="small" tone="accent">
            Outro tipo de investimento
          </Text>
        </Pressable>
      </Section>

      <Section title="Assim vai ficar seu painel" kind="heading">
        <Card>
          <View accessible accessibilityLabel="Prévia do painel, aparece com o primeiro ativo" style={s.ghost}>
            <View style={s.ghostBody} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Text variant="small" tone="tertiary">
                Patrimônio investido
              </Text>
              <View style={[s.block, s.blockValue]} />
              <View style={[s.block, s.blockPill]} />
              <View style={s.bars}>
                {BARS.map((h, i) => (
                  <View key={i} style={s.barSlot}>
                    <View style={[s.bar, { height: `${h}%` }, i === BARS.length - 1 && s.barLast]} />
                  </View>
                ))}
              </View>
              <View style={s.dist}>
                {SHARES.map((w, i) => (
                  <View key={i} style={{ flex: w, backgroundColor: t.colors.chart[ARC_KINDS[i]!] }} />
                ))}
              </View>
            </View>
            <View style={s.ghostCaption} pointerEvents="none">
              <Tag label="Aparece com o primeiro ativo" tone="inverse" icon={Sparkles} large />
            </View>
          </View>
        </Card>
      </Section>

      <Card>
        <MarketRankingCard title="Em alta no mercado" onOpenMarket={p.onOpenMarket} />
      </Card>

      <WizardTip icon={ShieldCheck} text="Os números ajudam a acompanhar a carteira. Não são recomendação de compra ou venda." />
    </View>
  );
}

// ---------- Topo: mascote no anel ----------

function Orb() {
  const s = useStyles();
  const t = useTheme();
  const stroke = t.size.investOrbStroke;
  const r = (t.size.investOrb - stroke) / 2;
  const c = 2 * Math.PI * r;
  const arcs = ringArcs(SHARES, c, stroke + t.size.donutGap);
  return (
    <View style={s.orb} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={t.size.investOrb} height={t.size.investOrb} style={s.orbSvg}>
        <Circle cx={t.size.investOrb / 2} cy={t.size.investOrb / 2} r={r} stroke={t.colors.track} strokeWidth={stroke} fill="none" />
        {arcs.map((a, i) => (
          <OrbArc key={i} index={i} start={a.start} length={a.length} circumference={c} r={r} color={t.colors.chart[ARC_KINDS[i]!]} />
        ))}
      </Svg>
      <View style={s.halo}>
        <Mascot size={t.size.mascot} mood="feliz" />
      </View>
      <FloatingType kind="treasury" style={s.bubbleA} delay={0} />
      <FloatingType kind="reits" style={s.bubbleB} delay={1} />
      <FloatingType kind="crypto" style={s.bubbleC} delay={2} />
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Um arco: se desenha depois do anterior (reduzir movimento: já desenhado). */
function OrbArc(p: { index: number; start: number; length: number; circumference: number; r: number; color: string }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const draw = useSharedValue(reduceMotion ? 1 : 0);
  const [a, b, c, d] = t.easing.standard;
  useEffect(() => {
    if (reduceMotion) {
      draw.set(1);
      return;
    }
    draw.set(withDelay(p.index * t.motion.standard, withTiming(1, { duration: t.motion.grow, easing: Easing.bezier(a, b, c, d) })));
  }, [reduceMotion, draw, p.index, t, a, b, c, d]);
  const { length, circumference, start } = p;
  const props = useAnimatedProps(() => ({
    strokeDasharray: `${length * draw.get()} ${circumference}`,
    strokeDashoffset: -start,
    opacity: draw.get() > 0 ? 1 : 0,
  }));
  const half = t.size.investOrb / 2;
  return <AnimatedCircle cx={half} cy={half} r={p.r} stroke={p.color} strokeWidth={t.size.investOrbStroke} strokeLinecap="round" fill="none" animatedProps={props} />;
}

/** Ícone de tipo que entra com mola e flutua; parado com reduzir movimento. */
function FloatingType(p: { kind: AssetKind; style: ViewStyle; delay: number }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const pop = useSharedValue(reduceMotion ? 1 : 0);
  const lift = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const wait = t.motion.grow + p.delay * t.motion.tap;
    pop.set(withDelay(wait, withSpring(1, t.spring.emphasis)));
    lift.set(withDelay(wait, withRepeat(withSequence(withTiming(-t.space[1.5], { duration: t.motion.float }), withTiming(0, { duration: t.motion.float })), -1)));
    return () => {
      cancelAnimation(pop);
      cancelAnimation(lift);
    };
  }, [reduceMotion, pop, lift, p.delay, t]);
  const style = useAnimatedStyle(() => ({ opacity: pop.get(), transform: [{ scale: pop.get() }, { translateY: lift.get() }] }));
  return (
    <Animated.View style={[p.style, style]}>
      <ModuleIcon icon={KIND_ICONS[p.kind]} hue={assetHue[p.kind]} size="sm" />
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.layout.blockGap },
  hero: { alignItems: 'center', gap: t.space[3], paddingVertical: t.space[2] },
  heroText: { maxWidth: t.layout.emptyTextMax },
  orb: { width: t.size.investOrb, height: t.size.investOrb, alignItems: 'center', justifyContent: 'center', marginVertical: t.space[2] },
  orbSvg: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  halo: {
    width: t.size.investOrb - 2 * (t.size.investOrbStroke + t.space[3]),
    height: t.size.investOrb - 2 * (t.size.investOrbStroke + t.space[3]),
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleA: { position: 'absolute', left: -t.space[10], top: t.space[3] },
  bubbleB: { position: 'absolute', right: -t.space[10], top: t.space[8] },
  bubbleC: { position: 'absolute', left: -t.space[5], bottom: -t.space[1] },
  step: { flexDirection: 'row', gap: t.space[3.5] },
  stepRail: { alignItems: 'center', width: t.size.moduleIconSmall },
  stepNumber: {
    width: t.size.moduleIconSmall,
    height: t.size.moduleIconSmall,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLine: { flex: 1, width: t.size.investStepConnector, marginVertical: t.space[1], borderRadius: t.radius.full, backgroundColor: t.colors.track },
  stepText: { flex: 1, minWidth: 0, gap: t.space[0.5], justifyContent: 'center' },
  stepGap: { paddingBottom: t.space[4] },
  stepIcon: { height: t.size.moduleIconSmall, justifyContent: 'center' },
  grid: { gap: t.space[2.5] },
  gridRow: { flexDirection: 'row', gap: t.space[2.5] },
  cell: { flex: 1, minWidth: 0 },
  other: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: t.space[1], minHeight: t.size.buttonSmall, paddingVertical: t.space[2] },
  ghost: { justifyContent: 'center' },
  ghostBody: { gap: t.space[4], opacity: t.opacity.muted },
  block: { backgroundColor: t.colors.track, borderRadius: t.radius.tile },
  blockValue: { width: t.size.investOrb, height: t.space[8] },
  blockPill: { width: t.size.investOrb / 2, height: t.space[5], borderRadius: t.radius.full },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[1.5], height: t.size.chart },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderRadius: t.size.barRadius, backgroundColor: t.colors.track },
  barLast: { backgroundColor: t.colors.accent },
  dist: { flexDirection: 'row', height: t.size.categoryBar, borderRadius: t.radius.full, overflow: 'hidden', gap: t.space[0.5] },
  ghostCaption: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
}));
