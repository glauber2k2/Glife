// Calendário do mês do tablet em diante: `large` ocupa a folha e mostra os itens de cada dia; `mini` acompanha a
// semana na lateral da Agenda, com pontos.
import { monthGrid, type AgendaItem, type YearMonth } from '@glife/domain/agenda';
import type { IsoDate } from '@glife/domain/time';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { longDay } from '@/shared/lib/calendarInput';
import { Text, makeStyles, moduleColors, moduleHue, shellMetrics, useFrame, usePress, useShell, useTheme } from '@/shared/ui';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;
const hueOf = (i: AgendaItem) => (i.kind === 'event' ? moduleHue.agenda : moduleHue.annotations);

export interface MonthCalendarProps {
  month: YearMonth;
  items: readonly AgendaItem[];
  today: IsoDate;
  selected: IsoDate;
  onSelect: (day: IsoDate) => void;
  size: 'mini' | 'large';
}

export function MonthCalendar({ month, items, today, selected, onSelect, size }: MonthCalendarProps) {
  const s = useStyles();
  const t = useTheme();
  const frame = useFrame();
  const shell = useShell();
  const cells = useMemo(() => monthGrid(month, 0), [month]);
  const byDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const i of items) map.set(i.date, [...(map.get(i.date) ?? []), i]);
    return map;
  }, [items]);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));
  const free = frame.height * t.scale - 2 * shellMetrics(frame, shell.folded).gap * t.scale - t.size.monthChrome;
  const height = size === 'mini' ? t.size.monthMini : Math.max(t.size.monthLarge, Math.floor(free / rows.length));
  const lines = Math.max(1, Math.floor((height - t.size.monthLargeHead) / t.type.micro.lineHeight));
  return (
    <View>
      <View style={s.row}>
        {WEEKDAYS.map((d) => (
          <Text key={d} variant="micro" tone="tertiary" align={size === 'mini' ? 'center' : undefined} style={[s.head, size === 'large' && s.headLarge]}>
            {d}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row[0]!.date} style={s.row}>
          {row.map((c) => (
            <Day
              key={c.date}
              date={c.date}
              faded={!c.inMonth}
              today={c.date === today}
              selected={c.date === selected}
              items={byDay.get(c.date) ?? []}
              height={height}
              lines={size === 'large' ? lines : 0}
              onPress={() => onSelect(c.date)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

interface DayProps {
  date: IsoDate;
  faded: boolean;
  today: boolean;
  selected: boolean;
  items: readonly AgendaItem[];
  height: number;
  /** linhas de item que cabem (0 = só pontos) */
  lines: number;
  onPress: () => void;
}

function Day({ date, faded, today, selected, items, height, lines, onPress }: DayProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const [hover, setHover] = useState(false);
  const large = lines > 0;
  const shown = items.length > lines ? items.slice(0, Math.max(0, lines - 1)) : items;
  const filled = today && !large;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${longDay(date)}${items.length ? `, ${items.length} ${items.length === 1 ? 'item' : 'itens'}` : ''}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[s.cell, { height }]}
    >
      <Animated.View style={[s.day, large && s.dayLarge, hover && s.hover, selected && s.selected, filled && s.today, press.style]}>
        <View style={large && today && s.badge}>
          <Text variant={large ? 'caption' : 'small'} numeric tone={today ? 'onAccent' : faded ? 'quaternary' : selected ? 'tonal' : 'primary'} style={(today || selected) && s.strong}>
            {String(Number(date.slice(8, 10)))}
          </Text>
        </View>
        {large ? (
          <View style={s.items}>
            {shown.map((i) => (
              <View key={`${i.kind}:${i.id}:${i.time ?? ''}`} style={s.item}>
                <View style={[s.dot, { backgroundColor: moduleColors(hueOf(i), t.scheme).chart }]} />
                <Text variant="micro" tone={i.done || faded ? 'tertiary' : 'secondary'} numberOfLines={1} style={s.itemText}>
                  {i.title}
                </Text>
              </View>
            ))}
            {items.length > shown.length && <Text variant="micro" tone="tertiary">{`+${items.length - shown.length}`}</Text>}
          </View>
        ) : (
          <View style={s.dots}>
            {[...new Set(items.map(hueOf))].map((h) => (
              <View key={h} style={[s.dot, { backgroundColor: filled ? t.colors.onAccent : moduleColors(h, t.scheme).chart }]} />
            ))}
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row' },
  head: { flex: 1, paddingVertical: t.space[1.5] },
  headLarge: { paddingLeft: t.space[2.5] },
  cell: { flex: 1, minWidth: t.space[0], padding: t.hairline },
  day: { flex: 1, borderRadius: t.radius.field, alignItems: 'center', justifyContent: 'center', gap: t.space[0.5] },
  dayLarge: { alignItems: 'stretch', justifyContent: 'flex-start', padding: t.space[2], gap: t.space[1], overflow: 'hidden' },
  hover: { backgroundColor: t.colors.bg },
  selected: { backgroundColor: t.colors.tonal },
  today: { backgroundColor: t.colors.accent },
  badge: { alignSelf: 'flex-start', minWidth: t.size.monthBadge, height: t.size.monthBadge, marginVertical: -t.space[0.5], marginLeft: -t.space[1], paddingHorizontal: t.space[1], borderRadius: t.radius.full, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center' },
  strong: { fontFamily: t.type.tag.font },
  items: { flex: 1, minHeight: t.space[0] },
  item: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  itemText: { flex: 1 },
  dots: { flexDirection: 'row', gap: t.space[0.5], height: t.size.dayDot },
  dot: { width: t.size.dayDot, height: t.size.dayDot, borderRadius: t.radius.full, flexShrink: 0 },
}));
