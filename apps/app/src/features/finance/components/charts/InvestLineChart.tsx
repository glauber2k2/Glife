// Linha de Investimentos: uma ou mais séries na mesma escala (a primeira cheia com área leve, as outras tracejadas),
// linha de referência (preço médio), marcas (aportes) e o ponto de hoje. Desenha-se da esquerda; tocar ou arrastar
// troca o número do cabeçalho pelo do dia sob o dedo. Dias sem dado (null) ficam fora do traço.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path } from 'react-native-svg';

import { Text, makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

import { dayMonth, monthAbbr } from './chartFormat';
import { lineGeometry, nearestValid, pathOf } from './investGeometry';
import { ScrubLayer, ScrubLine, useScrub } from './scrub';

export interface InvestSeries {
  values: readonly (number | null)[];
  color: string;
  area?: boolean;
  dashed?: boolean;
  label: string;
}

export interface InvestLineChartProps {
  series: readonly InvestSeries[];
  dates: readonly string[];
  reference?: { value: number; label: string } | null;
  /** índices com marca (aportes) */
  marks?: readonly number[];
  height?: number;
  /** valor curto na escala à direita */
  formatTick: (v: number) => string;
  /** cabeçalho: recebe o índice do dia tocado, ou null para mostrar o período */
  header: (index: number | null) => ReactNode;
  accessibilityLabel: string;
  resetKey: string;
}

export function InvestLineChart({ series, dates, reference, marks = [], height: h, formatTick, header, accessibilityLabel, resetKey }: InvestLineChartProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const height = h ?? t.size.investLine;
  const pad = t.size.chartLinePad;

  const g = useMemo(
    () => lineGeometry(series.map((x) => x.values), { width, height, pad, reference: reference?.value ?? null }),
    [series, width, height, pad, reference?.value],
  );
  const main = useMemo(() => g.ys[0] ?? [], [g]);
  const pick = useCallback((fx: number) => nearestValid(g.xs, main, fx), [g.xs, main]);
  const scrub = useScrub(pick, resetKey);
  // Os dados podem encolher com o dedo no gráfico (atualização por trás).
  const index = scrub.index !== null && scrub.index < dates.length ? scrub.index : null;

  const reveal = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    const [x1, y1, x2, y2] = t.easing.standard;
    reveal.set(0);
    reveal.set(reduceMotion ? 1 : withTiming(1, { duration: t.motion.grow, easing: Easing.bezier(x1, y1, x2, y2) }));
  }, [resetKey, reduceMotion, reveal, t]);
  const mask = useAnimatedStyle(() => ({ width: reveal.get() * (width + 2 * pad) }));

  const first = main.findIndex((y) => y !== null);
  const lastIndex = main.length - 1;
  const lastY = main[lastIndex] ?? null;

  return (
    <View style={s.root}>
      {header(index)}
      <View style={s.plotRow}>
      <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={[s.plot, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && first >= 0 && (
          <Animated.View style={[s.mask, { height }, mask]}>
            {/* Folga dos lados: o ponto de hoje e as marcas na ponta aparecem inteiros. */}
            <Svg width={width + 2 * pad} height={height} viewBox={`${-pad} 0 ${width + 2 * pad} ${height}`} style={s.svg}>
              {g.ticks.map((k) => (
                <Line key={k.value} x1={0} x2={width} y1={k.y} y2={k.y} stroke={t.colors.hairline} strokeWidth={t.hairline} />
              ))}
              {series.map((x, k) => {
                const ys = g.ys[k]!;
                const d = pathOf(g.xs, ys);
                const start = ys.findIndex((y) => y !== null);
                return (
                  <G key={x.label}>
                    {x.area && start >= 0 && <Path d={`${d}L${width} ${height}L${g.xs[start]!} ${height}Z`} fill={x.color} fillOpacity={t.opacity.area} />}
                    <Path
                      d={d}
                      fill="none"
                      stroke={x.color}
                      strokeWidth={t.size.chartStroke}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      strokeDasharray={x.dashed ? `${t.size.dashOn * 2} ${t.size.dashOff * 2}` : undefined}
                    />
                  </G>
                );
              })}
              {g.refY !== null && (
                <Line x1={0} x2={width} y1={g.refY} y2={g.refY} stroke={t.colors.textTertiary} strokeWidth={t.hairline} strokeDasharray={`${t.size.dashOn * 2} ${t.size.dashOff * 2}`} />
              )}
              {marks.map((i) => (main[i] !== null && main[i] !== undefined ? <Circle key={i} cx={g.xs[i]} cy={main[i]!} r={t.size.investMark} fill={t.colors.card} stroke={series[0]!.color} strokeWidth={t.size.chartStroke} /> : null))}
              {lastY !== null && <Circle cx={g.xs[lastIndex]} cy={lastY} r={t.size.chartDot + 0.5} fill={series[0]!.color} stroke={t.colors.card} strokeWidth={t.size.chartStroke} />}
            </Svg>
          </Animated.View>
        )}
        {index !== null && width > 0 && (
          <>
            <ScrubLine x={g.xs[index]!} top={0} height={height} />
            {series.map((x, k) =>
              g.ys[k]![index] !== null && g.ys[k]![index] !== undefined ? (
                <View key={x.label} pointerEvents="none" style={[s.marker, { backgroundColor: x.color, left: g.xs[index]! - t.size.scrubDot / 2, top: g.ys[k]![index]! - t.size.scrubDot / 2 }]} />
              ) : null,
            )}
          </>
        )}
        <ScrubLayer layer={scrub.layer} />
      </View>
      <View style={s.scale}>
        {g.ticks.map((k) => (
          <Text key={k.value} variant="tab" tone="tertiary" numeric numberOfLines={1} style={[s.tick, { top: k.y - t.type.tab.lineHeight / 2 }]}>
            {formatTick(k.value)}
          </Text>
        ))}
      </View>
      </View>
      <View style={s.axis}>
        {axisDates(dates).map((i) => (
          <Text key={i} variant="tab" tone="tertiary" numeric>
            {i === dates.length - 1 ? 'Hoje' : axisLabel(dates, i)}
          </Text>
        ))}
      </View>
      {reference && (
        <View style={s.refLine}>
          <View style={s.refDash} />
          <Text variant="caption" tone="secondary" numeric>
            {reference.label}
          </Text>
        </View>
      )}
    </View>
  );
}

/** Começo, terços e fim (só começo e fim em séries curtas). */
const axisDates = (dates: readonly string[]): number[] => {
  const end = dates.length - 1;
  return end < 3 ? [...new Set([0, end])] : [0, Math.round(end / 3), Math.round((2 * end) / 3), end];
};
/** Dia e mês em janelas curtas; mês e ano nas longas. */
const axisLabel = (dates: readonly string[], i: number) => (dates.length > 100 ? `${monthAbbr(dates[i]!.slice(0, 7))}/${dates[i]!.slice(2, 4)}` : dayMonth(dates[i]!));

const useStyles = makeStyles((t) => ({
  root: { gap: t.space[3] },
  plotRow: { flexDirection: 'row', gap: t.space[2] },
  plot: { flex: 1, minWidth: 0 },
  scale: { width: t.size.chartScale },
  tick: { position: 'absolute', right: 0 },
  mask: { position: 'absolute', left: -t.size.chartLinePad, overflow: 'hidden' },
  svg: { overflow: 'visible' },
  refLine: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  refDash: { width: t.space[4], borderTopWidth: t.size.chartStroke, borderStyle: 'dashed', borderColor: t.colors.textTertiary },
  marker: {
    position: 'absolute',
    width: t.size.scrubDot,
    height: t.size.scrubDot,
    borderRadius: t.radius.full,
    borderWidth: t.size.chartStroke,
    borderColor: t.colors.card,
  },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginRight: t.size.chartScale + t.space[2] },
}));
