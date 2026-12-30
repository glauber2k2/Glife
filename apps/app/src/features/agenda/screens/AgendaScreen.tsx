// Agenda (protótipo do redesign Cobalto): a semana numa faixa de dias, os lembretes do dia com check e os eventos
// numa linha do tempo com a marca de agora. "+" abre a escolha entre evento e lembrete.
import { agendaBetween, lateReminders, monthGrid, type AgendaItem } from '@glife/domain/agenda';
import { addDays, isoDateSchema, localNow, type IsoDate } from '@glife/domain/time';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { PanResponder, Pressable, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { longDay, weekdayShort } from '@/shared/lib/calendarInput';
import { errorText } from '@/shared/lib/errorText';
import { Button, Icon, IconButton, ListGroup, ListItem, Mascot, Screen, SectionHeader, Text, makeStyles, usePress, useReduceMotion, useTheme, useToast, Block, Columns, useFrame } from '@/shared/ui';

import { MonthCalendar } from '../components/MonthCalendar';
import { sortRows, type Row } from '../components/rows';
import { TaskRow } from '../components/TaskRow';
import { weekStart } from '../components/week';
import { WeekGrid } from '../components/WeekGrid';
import { useAgenda } from '../hooks/AgendaData';

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const weekdayOf = (iso: IsoDate) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "28 de dezembro a 3 de janeiro" (ou "5 a 11 de janeiro" no mesmo mês). */
function weekRange(a: IsoDate, b: IsoDate): string {
  const name = (d: IsoDate) => MONTHS[Number(d.slice(5, 7)) - 1]!;
  const n = (d: IsoDate) => Number(d.slice(8, 10));
  return a.slice(5, 7) === b.slice(5, 7) ? `${n(a)} a ${n(b)} de ${name(b)}` : `${n(a)} de ${name(a)} a ${n(b)} de ${name(b)}`;
}

export function AgendaScreen() {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const reduceMotion = useReduceMotion();
  const { wide } = useFrame();
  const { repo, data } = useAgenda();
  const now = localNow();
  const [day, setDay] = useState<IsoDate>(now.date);
  // `data=` (toque num dia do widget do mês): abre nele uma vez; o endereço fica limpo para o próximo toque.
  const { data: asked } = useLocalSearchParams<{ data?: string }>();
  useEffect(() => {
    if (!asked) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (isoDateSchema.safeParse(asked).success) setDay(asked);
    router.setParams({ data: undefined });
  }, [asked]);
  const start = weekStart(day);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(start, i)), [start]);

  const weekItems = useMemo(() => (data ? agendaBetween(data.events, data.reminders, week[0]!, week[6]!) : []), [data, week]);
  const busy = new Set(weekItems.map((i) => i.date));
  const items = weekItems.filter((i) => i.date === day);
  const isToday = day === now.date;
  const late: Row[] =
    data && isToday
      ? lateReminders(data.reminders, now)
          .filter(({ r }) => r.start_date !== now.date)
          .map(({ r, done }) => ({
            key: `late:${r.id}`,
            late: true,
            item: {
              kind: 'reminder',
              id: r.id,
              date: r.start_date,
              time: r.time,
              end_time: null,
              title: r.title,
              location: null,
              done,
            },
          }))
      : [];
  const reminders: Row[] = sortRows([
    ...late,
    ...items
      .filter((i) => i.kind === 'reminder')
      .map((i) => ({
        key: `${i.kind}:${i.id}:${i.date}:${i.time ?? ''}`,
        item: i,
      })),
  ]);
  const events = items.filter((i) => i.kind === 'event');
  const allDay = events.filter((e) => !e.time);
  const timed = events.filter((e) => e.time);

  /** Marca ou desmarca o lembrete nesta data/horário; diz se gravou. */
  const toggle = async (id: string, date: string, time: string | undefined, done: boolean) => {
    try {
      await (done ? repo.completeReminder(id, date, time) : repo.uncompleteReminder(id, date, time));
      return true;
    } catch (e) {
      toast({ message: errorText(e) });
      return false;
    }
  };
  const open = (i: Pick<AgendaItem, 'kind' | 'id' | 'date'>) =>
    router.push({
      pathname: i.kind === 'event' ? '/agenda/evento/[id]' : '/agenda/lembrete/[id]',
      params: { id: i.id, data: i.date },
    });
  const newEvent = () => router.push({ pathname: '/agenda/evento/novo', params: { data: day } });
  const month = `${capital(MONTHS[Number(day.slice(5, 7)) - 1]!)} de ${day.slice(0, 4)}`;
  const enter = reduceMotion ? undefined : FadeIn.duration(t.motion.standard);

  const dayTitle = isToday
    ? `Hoje, ${longDay(day).split(',')[0]!.toLowerCase()} ${Number(day.slice(8, 10))}`
    : `${capital(longDay(day).split(',')[0]!)}, ${Number(day.slice(8, 10))}`;
  const month1 = day.slice(0, 7);
  const monthItems = useMemo(() => {
    const cells = monthGrid(month1, 0);
    return wide && data ? agendaBetween(data.events, data.reminders, cells[0]!.date, cells[cells.length - 1]!.date) : [];
  }, [wide, data, month1]);
  const eventCount = events.length === 1 ? '1 evento' : `${events.length} eventos`;
  const doneCount = reminders.filter((r) => r.item.done).length;
  /** troca de semana pelo gesto na faixa de dias (arrastar para o lado) */
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > t.space[6] && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > t.space[10]) setDay(addDays(day, g.dx < 0 ? 7 : -7));
    },
  });

  const remindersBlock = (
    <Block>
              <SectionHeader title="Lembretes" meta={`${doneCount} de ${reminders.length}`} />
              <ListGroup>
                {reminders.map((r) => (
                  <TaskRow
                    key={r.key}
                    row={r}
                    onOpen={() => open(r.item)}
                    onToggle={(done) => toggle(r.item.id, r.item.date, r.item.time ?? undefined, done)}
                  />
                ))}
              </ListGroup>
            </Block>
  );

  if (wide) {
    const monthTitle = capital(MONTHS[Number(day.slice(5, 7)) - 1]!);
    return (
      <Screen
        eyebrow={weekRange(week[0]!, week[6]!)}
        title="Agenda"
        action={
          <View style={s.actions}>
            <IconButton icon={ChevronLeft} label="Semana anterior" onPress={() => setDay(addDays(day, -7))} />
            <Button label="Hoje" variant="neutral" size="compact" selfAlign="center" onPress={() => setDay(now.date)} />
            <IconButton icon={ChevronRight} label="Próxima semana" onPress={() => setDay(addDays(day, 7))} />
            <IconButton icon={CalendarDays} label="Ver o mês" onPress={() => router.push('/agenda/mes')} />
            <Button label="Novo evento" icon={Plus} variant="secondary" size="compact" selfAlign="center" onPress={newEvent} />
          </View>
        }
      >
        <Columns
          side={
            <>
              {reminders.length > 0 ? (
                remindersBlock
              ) : (
                <Block>
                  <SectionHeader title="Lembretes" />
                  <Text variant="small" tone="tertiary">
                    {isToday ? 'Nenhum lembrete para hoje.' : 'Nenhum lembrete neste dia.'}
                  </Text>
                </Block>
              )}
              <Block>
                <SectionHeader title={monthTitle} actionLabel="Abrir o mês" onAction={() => router.push('/agenda/mes')} />
                <MonthCalendar size="mini" month={month1} items={monthItems} today={now.date} selected={day} onSelect={setDay} />
              </Block>
            </>
          }
        >
          <Animated.View key={start} entering={enter}>
            <WeekGrid week={week} events={weekItems.filter((i) => i.kind === 'event')} now={now} selected={day} onSelect={setDay} onOpen={open} />
          </Animated.View>
        </Columns>
      </Screen>
    );
  }

  return (
    <Screen
      eyebrow={month}
      title="Agenda"
      tabBar
      action={
        <View style={s.actions}>
          <IconButton icon={Search} label="Buscar" onPress={() => router.push('/busca')} />
          <IconButton icon={CalendarDays} label="Ver o mês" onPress={() => router.push('/agenda/mes')} />
        </View>
      }
      toolbar={
        <Animated.View
          key={start}
          entering={enter}
          style={s.strip}
          accessibilityRole="tablist"
          accessibilityHint="Arraste para o lado para trocar de semana"
          {...swipe.panHandlers}
        >
          {week.map((d) => (
            <DayCell key={d} date={d} selected={d === day} dot={busy.has(d)} onPress={() => setDay(d)} />
          ))}
        </Animated.View>
      }
    >
      {data && reminders.length === 0 && events.length === 0 ? (
        <Animated.View key={`free:${day}`} entering={enter} style={s.free}>
          <Mascot size={t.size.moduleIconLarge} mood="dormindo" float />
          <Text variant="heading" align="center">{`${capital(longDay(day).split(',')[0]!)} livre`}</Text>
          <Text variant="small" tone="tertiary" align="center" style={s.freeText}>
            {`Nada marcado para ${day.slice(8, 10)}/${day.slice(5, 7)}. Quer reservar um tempo para algo?`}
          </Text>
          <View style={s.freeActions}>
            <Button label="Novo evento" variant="secondary" size="compact" selfAlign="center" onPress={newEvent} />
            {!isToday && <Button label="Ir para hoje" variant="ghost" size="compact" selfAlign="center" onPress={() => setDay(now.date)} />}
          </View>
        </Animated.View>
      ) : (
        <Animated.View key={day} entering={enter} style={s.day}>
          <Block>
            <SectionHeader
              title={dayTitle}
              meta={eventCount}
              actionLabel={isToday ? undefined : 'Ir para hoje'}
              onAction={isToday ? undefined : () => setDay(now.date)}
            />
            {events.length > 0 ? (
              <ListGroup>
                {[...allDay, ...timed].map((e) => (
                  <EventRow key={`${e.id}:${e.date}`} item={e} onPress={() => open(e)} />
                ))}
              </ListGroup>
            ) : (
              <Text variant="small" tone="tertiary" style={s.none}>
                Nenhum evento neste dia.
              </Text>
            )}
          </Block>
          {reminders.length > 0 && remindersBlock}
        </Animated.View>
      )}
    </Screen>
  );
}

function DayCell({ date, selected, dot, onPress }: { date: IsoDate; selected: boolean; dot: boolean; onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const reduceMotion = useReduceMotion();
  const fill = useAnimatedStyle(() => ({
    backgroundColor: withTiming(selected ? t.colors.accent : t.colors.card, {
      duration: reduceMotion ? 0 : t.motion.standard,
    }),
  }));
  const ink = selected ? 'onAccent' : 'primary';
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={longDay(date)}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.dayWrap}
    >
      <Animated.View style={[s.dayCell, fill, selected && s.daySelected, press.style]}>
        <Text variant="caption" tone={ink} style={s.weekday}>
          {weekdayShort(weekdayOf(date))}
        </Text>
        <Text variant="emphasis" tone={ink} numeric style={s.dayNumber}>
          {String(Number(date.slice(8, 10)))}
        </Text>
        <View style={[s.dot, { backgroundColor: selected ? t.colors.onAccent : t.colors.text }, !dot && s.dotHidden]} />
      </Animated.View>
    </Pressable>
  );
}

/** Linha de evento: início e fim numa coluna de 50, título e apoio, chevron. */
function EventRow({ item, onPress }: { item: AgendaItem; onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const meta = [
    item.location,
    item.repeats ? 'Repete' : null,
    item.end_date !== item.date ? `até ${item.end_date.slice(8, 10)}/${item.end_date.slice(5, 7)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <ListItem
      title={item.title}
      subtitle={meta || 'Agenda'}
      onPress={onPress}
      leading={
        <View style={s.when}>
          <Text variant="emphasis" numeric>
            {item.time ?? 'Dia'}
          </Text>
          <Text variant="headerCaption" tone="tertiary" numeric>
            {item.time ? (item.end_time ?? ' ') : 'todo'}
          </Text>
        </View>
      }
      trailing={<Icon icon={ChevronRight} size={t.icon.small + t.space[0.5]} color="textQuaternary" />}
    />
  );
}

const useStyles = makeStyles((t) => ({
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  strip: { flexDirection: 'row', gap: t.space[1.5] },
  dayWrap: { flex: 1, minWidth: 0 },
  dayCell: {
    height: t.size.dayHeight,
    borderRadius: t.radius.day,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[0.5],
  },
  daySelected: { boxShadow: t.colors.shadow.level1 },
  weekday: { opacity: t.opacity.caption },
  dayNumber: { fontSize: t.type.item.fontSize + t.space[0.5] },
  dot: {
    width: t.size.dayDot,
    height: t.size.dayDot,
    borderRadius: t.radius.full,
    opacity: t.opacity.caption,
  },
  dotHidden: { opacity: t.opacity.hidden },
  free: {
    alignItems: 'center',
    gap: t.space[2.5],
    backgroundColor: t.colors.card,
    borderRadius: t.radius.card,
    paddingVertical: t.space[8],
    paddingHorizontal: t.space[5],
  },
  freeText: { maxWidth: t.layout.emptyTextMax - t.space[7] },
  freeActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: t.space[2],
  },
  day: { gap: t.layout.blockGap },
  none: { paddingHorizontal: t.space[1] },
  when: { width: t.size.timelineHour + t.space[0.5] },
}));
