// Semana inteira em grade de horas (tablet em diante). As linhas de hora dividem a altura da folha: a semana cabe na
// tela sem rolar no notebook e no desktop.
import type { AgendaItem } from '@glife/domain/agenda';
import type { IsoDate } from '@glife/domain/time';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { longDay, weekdayShort } from '@/shared/lib/calendarInput';
import { Text, makeStyles, moduleColors, moduleHue, shellMetrics, useFrame, usePress, useShell, useTheme } from '@/shared/ui';

import { dayBlocks, weekHours, type WeekBlock } from './week';

const weekdayOf = (iso: IsoDate) => new Date(`${iso}T12:00:00Z`).getUTCDay();

export interface WeekGridProps {
  week: readonly IsoDate[];
  events: readonly AgendaItem[];
  now: { date: IsoDate; time: string };
  selected: IsoDate;
  onSelect: (day: IsoDate) => void;
  onOpen: (event: AgendaItem) => void;
}

export function WeekGrid({ week, events, now, selected, onSelect, onOpen }: WeekGridProps) {
  const s = useStyles();
  const t = useTheme();
  const frame = useFrame();
  const shell = useShell();
  const allDay = events.filter((e) => !e.time);
  const { from, to } = weekHours(events);
  const count = to - from;
  // Altura livre da folha: janela menos respiros, cabeçalho da página e cabeçalho dos dias.
  const free = frame.height * t.scale - 2 * shellMetrics(frame, shell.folded).gap * t.scale - t.size.weekChrome - (allDay.length ? t.size.weekAllDay : 0);
  const hour = Math.max(t.size.weekHour, Math.floor(free / count));
  const nowAt = Number(now.time.slice(0, 2)) + Number(now.time.slice(3, 5)) / 60 - from;

  return (
    <View>
      <View style={s.row}>
        <View style={s.gutter} />
        {week.map((d) => (
          <DayHead key={d} date={d} today={d === now.date} selected={d === selected} onPress={() => onSelect(d)} />
        ))}
      </View>
      {allDay.length > 0 && (
        <View style={[s.row, s.allDay]}>
          <View style={s.gutter}>
            <Text variant="micro" tone="tertiary" align="right">
              Dia todo
            </Text>
          </View>
          {week.map((d) => (
            <View key={d} style={s.allDayCell}>
              {allDay
                .filter((e) => e.date === d)
                .slice(0, 2)
                .map((e) => (
                  <Block key={e.id} event={e} onPress={() => onOpen(e)} compact />
                ))}
            </View>
          ))}
        </View>
      )}
      <View style={s.row}>
        <View style={[s.gutter, { height: count * hour }]}>
          {Array.from({ length: count - 1 }, (_, i) => (
            <Text key={i} variant="micro" tone="tertiary" numeric align="right" style={[s.hour, { top: (i + 1) * hour - t.type.micro.lineHeight / 2 }]}>
              {`${String(from + i + 1).padStart(2, '0')}:00`}
            </Text>
          ))}
        </View>
        {week.map((d) => (
          <View key={d} style={[s.day, { height: count * hour }]}>
            {Array.from({ length: count - 1 }, (_, i) => (
              <View key={i} style={[s.line, { top: (i + 1) * hour }]} />
            ))}
            {dayBlocks(
              events.filter((e) => e.date === d),
              from,
            ).map((b) => (
              <Placed key={`${b.event.id}:${b.event.time}`} block={b} hour={hour}>
                <Block event={b.event} onPress={() => onOpen(b.event)} compact={b.height * hour < t.size.weekTwoLines} lines={b.height * hour < t.size.weekTwoLines + t.type.micro.lineHeight ? 1 : 2} />
              </Placed>
            ))}
            {d === now.date && nowAt >= 0 && nowAt <= count && (
              <View pointerEvents="none" style={[s.now, { top: nowAt * hour }]}>
                <View style={s.nowDot} />
              </View>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

function Placed({ block, hour, children }: { block: WeekBlock<AgendaItem>; hour: number; children: React.ReactNode }) {
  const s = useStyles();
  const t = useTheme();
  const share = 100 / block.lanes;
  return (
    <View
      style={[s.placed, { top: block.top * hour + t.hairline, height: Math.max(t.size.weekEventMin, block.height * hour - t.space[0.5]), left: `${block.lane * share}%`, width: `${share}%` }]}
    >
      {children}
    </View>
  );
}

function DayHead({ date, today, selected, onPress }: { date: IsoDate; today: boolean; selected: boolean; onPress: () => void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={`${longDay(date)}${today ? ', hoje' : ''}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.head}
    >
      <Text variant="micro" tone={selected ? 'primary' : 'tertiary'}>
        {weekdayShort(weekdayOf(date))}
      </Text>
      <Animated.View style={[s.number, selected && s.numberOn, today && s.numberToday, press.style]}>
        <Text variant="emphasis" numeric tone={today ? 'onAccent' : selected ? 'tonal' : 'primary'}>
          {String(Number(date.slice(8, 10)))}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function Block({ event, onPress, compact, lines = 1 }: { event: AgendaItem; onPress: () => void; compact?: boolean; lines?: number }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const c = moduleColors(moduleHue.agenda, t.scheme);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[event.title, event.time, event.location].filter(Boolean).join(', ')}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.fill}
    >
      <Animated.View style={[s.block, compact && s.blockCompact, { backgroundColor: c.soft }, press.style]}>
        <Text variant="micro" numberOfLines={lines} style={[s.blockTitle, { color: c.strong }]}>
          {event.title}
        </Text>
        {!compact && !!event.time && (
          <Text variant="micro" numeric numberOfLines={1} style={{ color: c.strong }}>
            {event.time}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row' },
  gutter: { width: t.size.weekGutter, paddingRight: t.space[2] },
  head: { flex: 1, alignItems: 'center', gap: t.space[0.5], paddingBottom: t.space[2] },
  number: { width: t.size.weekDay, height: t.size.weekDay, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center' },
  numberOn: { backgroundColor: t.colors.tonal },
  numberToday: { backgroundColor: t.colors.accent },
  allDay: { minHeight: t.size.weekAllDay, borderTopWidth: t.hairline, borderTopColor: t.colors.hairline, alignItems: 'center' },
  allDayCell: { flex: 1, minWidth: t.space[0], gap: t.space[0.5], paddingHorizontal: t.space[0.5], paddingVertical: t.space[1] },
  hour: { position: 'absolute', right: t.space[2] },
  day: { flex: 1, minWidth: t.space[0], borderLeftWidth: t.hairline, borderLeftColor: t.colors.hairline, borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  line: { position: 'absolute', left: t.space[0], right: t.space[0], height: t.hairline, backgroundColor: t.colors.hairline },
  placed: { position: 'absolute', paddingHorizontal: t.space[0.5] },
  fill: { flex: 1 },
  block: { flex: 1, borderRadius: t.radius.checkbox, paddingHorizontal: t.space[1.5], paddingVertical: t.space[1], overflow: 'hidden' },
  blockCompact: { paddingVertical: t.space[0], justifyContent: 'center', minHeight: t.size.weekEventMin },
  blockTitle: { fontFamily: t.type.tag.font },
  now: { position: 'absolute', left: t.space[0], right: t.space[0], height: t.space[0.5], backgroundColor: t.colors.accent },
  nowDot: { position: 'absolute', left: -t.space[1], top: -t.space[1] + t.hairline, width: t.space[2], height: t.space[2], borderRadius: t.radius.full, backgroundColor: t.colors.accent },
}));
