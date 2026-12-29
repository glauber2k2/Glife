// Linha de Investimentos (protótipo "Glife — Investimentos"): curva suave com poucos pontos, a primeira série cheia com
// área leve e as outras tracejadas, linha do preço médio com etiqueta e o ponto de hoje pulsando. A linha se desenha da
// esquerda; tocar ou arrastar troca o número do cabeçalho pelo do ponto sob o dedo.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedProps, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Text, makeStyles, useReduceMotion, useTheme, useGrowHeight } from '@/shared/ui';

import { axisDay } from './chartFormat';
import { lineGeometry, sampleIndices, smoothPath } from './investGeometry';
import { ScrubLayer, ScrubLine, useScrub } from './scrub';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface InvestSeries {
  values: readonly number[];
  label: string;
}

export interface InvestLineChartProps {
  /** a primeira é a principal; as outras são comparações tracejadas */
  series: readonly InvestSeries[];
  dates: readonly string[];
  reference?: { value: number; label: string } | null;
  /** quantos pontos desenhar */
  points: number;
  /** valor curto na escala à direita */
  formatTick: (v: number) => string;
  /** escala com valores longos ("R$ 17,5 mil") */
  wideScale?: boolean;
  /** cabeçalho: recebe o índice e o nome do ponto tocado, ou null para mostrar o período */
  header: (touched: { index: number; day: string } | null) => ReactNode;
  accessibilityLabel: string;
  resetKey: string;
}

/** Preço médio longe demais da linha achataria o gráfico: só entra até 60% da variação além das pontas. */
const REFERENCE_REACH = 0.6;

export function InvestLineChart({ series, dates, reference, points, formatTick, wideScale, header, accessibilityLabel, resetKey }: InvestLineChartProps) {
  const s = useStyles();
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const box = useGrowHeight(t.size.investLine, t.size.chartPaneMin, t.size.chartPaneMax);
  const height = box.height;

  const idx = useMemo(() => sampleIndices(dates.length, points), [dates.length, points]);
  const sampled = useMemo(() => series.map((x) => idx.map((i) => x.values[i]!)), [series, idx]);
  const main = sampled[0] ?? [];
  const low = Math.min(...main);
  const high = Math.max(...main);
  const reach = (high - low) * REFERENCE_REACH;
  const ref = reference && reference.value >= low - reach && reference.value <= high + reach ? reference : null;
  const g = useMemo(() => lineGeometry(sampled, { width, height, reference: ref?.value ?? null }), [sampled, width, height, ref?.value]);

  const pick = useCallback((fx: number) => Math.round(fx * (idx.length - 1)), [idx.length]);
  const scrub = useScrub(pick, resetKey);
  // Os dados podem encolher com o dedo no gráfico (atualização por trás).
  const touched = scrub.index !== null && scrub.index < idx.length ? scrub.index : null;
  const last = idx.length - 1;
  const at = touched ?? last;
  const day = (i: number) => axisDay(dates[idx[i]!]!, dates[0]!, dates.at(-1)!);

  const line = smoothPath(g.xs, g.ys[0] ?? []);
  const scaleWidth = wideScale ? t.size.chartScaleWide : t.size.chartScale;
  // O Android corta o que passa da borda do desenho: folga dos lados para o ponto de hoje e a onda.
  const bleed = t.space[3.5];
  const dash = [t.size.dashOn + 1, t.size.dashOff].join(' ');

  return (
    <>
      {header(touched === null ? null : { index: idx[touched]!, day: day(touched) })}
      <View style={[s.plotRow, box.style]} onLayout={box.onHeight}>
        <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[s.plot, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && idx.length > 1 && (
            <Svg width={width + 2 * bleed} height={height} viewBox={`${-bleed} 0 ${width + 2 * bleed} ${height}`} style={s.svg}>
              {g.ticks.map((k) => (
                <Line key={k.value} x1={0} x2={width} y1={k.y} y2={k.y} stroke={t.colors.hairline} strokeWidth={t.hairline} />
              ))}
              <Faded key={`area-${resetKey}`} d={`${line}L${width} ${height}L0 ${height}Z`} fill={t.colors.accent} opacity={t.opacity.area} />
              {g.ys.slice(1).map((ys, k) => (
                <Faded key={`${series[k + 1]!.label}-${resetKey}`} d={smoothPath(g.xs, ys)} stroke={t.colors.textQuaternary} width={t.size.caretWidth} dash={dash} opacity={1} />
              ))}
              {g.refY !== null && <Faded key={`ref-${resetKey}`} d={`M0 ${g.refY}H${width}`} stroke={t.colors.textTertiary} width={t.size.caretWidth} dash="4 4" opacity={1} />}
              <Drawn key={resetKey} d={line} length={width * 4} />
              {touched === null && <Pulse cx={g.xs[last]!} cy={g.ys[0]![last]!} />}
              {touched !== null &&
                g.ys.slice(1).map((ys, k) => <Circle key={series[k + 1]!.label} cx={g.xs[at]} cy={ys[at]} r={t.size.dayDot} fill={t.colors.card} stroke={t.colors.textQuaternary} strokeWidth={t.size.chartStroke} />)}
              <Circle cx={g.xs[at]} cy={g.ys[0]![at]} r={t.size.investDot} fill={t.colors.accent} stroke={t.colors.card} strokeWidth={t.size.investDotBorder} />
            </Svg>
          )}
          {touched !== null && width > 0 && <ScrubLine x={g.xs[touched]!} top={0} height={height} />}
          {ref && g.refY !== null && width > 0 && (
            <Text variant="tab" tone="secondary" numeric numberOfLines={1} style={[s.refLabel, { top: g.refY < t.space[6] + t.space[0.5] ? g.refY + t.space[1] : g.refY - t.space[4.5] }]}>
              {ref.label}
            </Text>
          )}
          <ScrubLayer layer={scrub.layer} />
        </View>
        <View style={{ width: scaleWidth }}>
          {g.ticks.map((k) => (
            <Text key={k.value} variant="tab" tone="tertiary" numeric numberOfLines={1} style={[s.tick, { top: k.y - t.type.tab.lineHeight / 2 }]}>
              {formatTick(k.value)}
            </Text>
          ))}
        </View>
      </View>
      <View style={[s.axis, { marginRight: scaleWidth }]}>
        {[...new Set([0, Math.round(last / 3), Math.round((2 * last) / 3), last])].map((i) => (
          <Text key={i} variant="tab" tone="tertiary" numeric style={s.light}>
            {day(i)}
          </Text>
        ))}
      </View>
    </>
  );
}

/** Linha principal, desenhada da esquerda para a direita. */
function Drawn({ d, length }: { d: string; length: number }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const drawn = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    const [x1, y1, x2, y2] = t.easing.standard;
    drawn.set(reduceMotion ? 1 : withTiming(1, { duration: t.motion.draw, easing: Easing.bezier(x1, y1, x2, y2) }));
  }, [drawn, reduceMotion, t]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.get()) }));
  return <AnimatedPath d={d} fill="none" stroke={t.colors.accent} strokeWidth={t.size.investStroke} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${length} ${length}`} animatedProps={props} />;
}

/** Área e linhas de comparação surgem quando a principal já está a caminho. */
function Faded({ d, fill = 'none', stroke, width, dash, opacity }: { d: string; fill?: string; stroke?: string; width?: number; dash?: string; opacity: number }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(reduceMotion ? opacity : 0);
  useEffect(() => {
    const [x1, y1, x2, y2] = t.easing.ease;
    shown.set(reduceMotion ? opacity : withDelay(t.motion.areaDelay, withTiming(opacity, { duration: t.motion.areaIn, easing: Easing.bezier(x1, y1, x2, y2) })));
  }, [shown, opacity, reduceMotion, t]);
  const props = useAnimatedProps(() => ({ fillOpacity: shown.get(), strokeOpacity: shown.get() }));
  return <AnimatedPath d={d} fill={fill} stroke={stroke} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" animatedProps={props} />;
}

/** Onda que sai do ponto de hoje. Parada ao reduzir movimento. */
function Pulse({ cx, cy }: { cx: number; cy: number }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const wave = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    const [x1, y1, x2, y2] = t.easing.loop;
    wave.set(0);
    wave.set(withRepeat(withTiming(1, { duration: t.motion.pulse, easing: Easing.bezier(x1, y1, x2, y2) }), -1, false));
    return () => cancelAnimation(wave);
  }, [wave, reduceMotion, t]);
  const r = t.size.investDot;
  const from = t.opacity.muted;
  const props = useAnimatedProps(() => ({ r: r * (1 + 1.6 * wave.get()), fillOpacity: from * (1 - wave.get()) }));
  return <AnimatedCircle cx={cx} cy={cy} fill={t.colors.accent} animatedProps={props} />;
}

const useStyles = makeStyles((t) => ({
  plotRow: { flexDirection: 'row' },
  plot: { flex: 1, minWidth: 0 },
  svg: { position: 'absolute', left: -t.space[3.5], top: 0 },
  tick: { position: 'absolute', right: 0, fontFamily: t.type.micro.font },
  refLabel: {
    position: 'absolute',
    left: 0,
    paddingHorizontal: t.space[1.5],
    paddingVertical: t.hairline,
    borderRadius: t.radius.full,
    overflow: 'hidden',
    backgroundColor: t.colors.card,
    fontFamily: t.type.micro.font,
  },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  light: { fontFamily: t.type.micro.font },
}));
