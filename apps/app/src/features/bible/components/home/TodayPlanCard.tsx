// "Plano de hoje" no início da Bíblia (protótipo Bíblia, 06/12/2026): nome do plano e "dia N de D", grade de dias
// (lidos na cor do plano, o de hoje no tom médio; 16 por vez, 8 por linha), a leitura do dia com o check que marca
// tudo como lido e o botão Ler. Sem plano em andamento, um convite para criar.
import { dayLabel, type PlanDay } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { errorText } from '@/shared/lib/errorText';
import { Button, Icon, Text, makeStyles, moduleColors, usePress, useTheme, useToast, ListGroup, ProgressRing, usePane } from '@/shared/ui';

import { useBibleText, usePlansMaybe } from '../../hooks/BibleData';
import { useChapter } from '../../hooks/useChapter';
import type { PlanView } from '../../hooks/usePlanStatuses';
import { BibleRow } from '../BibleRow';
import { planChapterHref } from '../navigation';
import { nextUnread } from '../planMath';
import { readMinutes } from '../readerChrome';

/** Dias mostrados por vez na grade. */
export const PLAN_WINDOW = 16;

/** Primeiro dia (1…) do bloco de 16 que contém o dia `n`. */
export function planWindowStart(n: number): number {
  return Math.floor((Math.max(1, n) - 1) / PLAN_WINDOW) * PLAN_WINDOW + 1;
}

export interface PlanCell {
  n: number;
  state: 'done' | 'today' | 'todo';
}

/** Células do bloco de 16 dias em volta do dia atual. */
export function planCells(days: number, current: number, doneDays: readonly number[], todayDone: boolean): PlanCell[] {
  const start = planWindowStart(current);
  const done = new Set(doneDays);
  const out: PlanCell[] = [];
  for (let n = start; n < start + PLAN_WINDOW && n <= days; n++) out.push({ n, state: done.has(n) ? 'done' : n === current && !todayDone ? 'today' : 'todo' });
  return out;
}

export function PlanGrid({ cells, hue, numbers }: { cells: readonly PlanCell[]; hue: number; numbers?: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const c = moduleColors(hue, t.scheme);
  const done = cells.filter((x) => x.state === 'done').length;
  return (
    <View style={s.grid} accessible accessibilityLabel={`${done} de ${cells.length} dias lidos`}>
      {cells.map((cell) => (
        <View key={cell.n} style={s.cellWrap}>
          <View style={[s.cell, { backgroundColor: cell.state === 'done' ? c.strong : cell.state === 'today' ? c.mid : t.colors.track }]}>
            {numbers && (
              <Text variant="tag" numeric style={{ color: cell.state === 'done' ? t.colors.card : cell.state === 'today' ? c.strong : t.colors.textTertiary }}>
                {cell.n}
              </Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Linha da leitura do dia: check (marca o dia todo), referência e tamanho; `action` à direita. */
export function TodayReadingRow({ view, today, day, action, divided }: { view: PlanView; today: string; day: PlanDay; action?: ReactNode; divided?: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const plans = usePlansMaybe();
  const { translation } = useBibleText();
  const single = day.refs.length === 1 ? day.refs[0]! : null;
  const [book, chap] = single ? single.split('.') : ['', '0'];
  const chapter = useChapter(translation.id, single ? book! : '', single ? Number(chap) : 0);
  const read = new Set(view.reads.map((r) => r.ref));
  const allRead = day.refs.every((r) => read.has(r));
  const meta = single && chapter.status === 'ready' ? `${chapter.verses.length} versículos · cerca de ${readMinutes(chapter.verses)} min` : `${day.refs.length} ${day.refs.length === 1 ? 'capítulo' : 'capítulos'}`;
  const toggle = () => {
    const repo = plans?.repo;
    if (!repo) return;
    const op = allRead
      ? Promise.all(day.refs.filter((r) => read.has(r)).map((r) => repo.unmarkRead(view.plan.id, r))).then(() => undefined)
      : repo.markRead(view.plan.id, day.refs.filter((r) => !read.has(r)), today);
    void op.then(
      () => !allRead && toast({ message: `Dia ${day.n} concluído${view.status.streak + 1 > 1 ? ` · sequência de ${view.status.streak + 1} dias` : ''}` }),
      (e: unknown) => toast({ message: `Não deu para marcar a leitura: ${errorText(e)}` }),
    );
  };
  return (
    <View style={[s.row, !divided && s.rowPlain]}>
      {divided && <View style={s.divider} />}
      <Pressable style={s.checkHit} onPress={toggle} accessibilityRole="checkbox" accessibilityState={{ checked: allRead }} accessibilityLabel={`Marcar ${day.label} como lido`}>
        <View style={[s.check, allRead && s.checkOn]}>
          <View style={{ opacity: allRead ? t.opacity.full : t.opacity.hidden }}>
            <Icon icon={Check} size={t.icon.small} color="onAccent" />
          </View>
        </View>
      </Pressable>
      <View style={s.grow}>
        <Text variant="rowTitle" numberOfLines={1} style={allRead && s.strike}>
          {day.label}
        </Text>
        <Text variant="rowMeta" tone="tertiary" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      {action}
    </View>
  );
}

export function TodayPlanCard({ view, today }: { view: PlanView; today: string }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const { flat } = usePane();
  const { plan, status } = view;
  const cur = status.current;
  const n = cur?.n ?? plan.days;
  const read = new Set(view.reads.map((r) => r.ref));
  const next = cur ? (nextUnread(cur.refs, read, '') ?? cur.refs[0]) : null;
  const open = () => router.push(`/biblia/planos/${plan.id}` as Href);
  const readButton = next ? <Button label="Ler" variant="secondary" size="sm" selfAlign="center" onPress={() => router.push(planChapterHref(plan.id, next) as Href)} accessibilityLabel={`Ler ${dayLabel([next])}`} /> : undefined;
  // Na folha, uma linha só: anel com os dias lidos, a leitura de hoje e Ler. A grade de dias fica no plano.
  if (flat)
    return (
      <ListGroup>
        <BibleRow
          tall
          lead={
            <ProgressRing value={status.progress} size={t.size.planRing} stroke={t.size.planRingStroke} tone="accent">
              <Text variant="tag" numeric>
                {Math.round(status.progress * 100)}%
              </Text>
            </ProgressRing>
          }
          title={plan.name}
          meta={status.todayDone ? `Dia ${n} feito` : cur ? `Dia ${n} de ${plan.days}, ${cur.label}` : `${plan.days} dias`}
          trailing={readButton}
          onPress={open}
        />
      </ListGroup>
    );
  return (
    <View style={s.card}>
      <Pressable onPress={open} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${plan.name}, dia ${n} de ${plan.days}`}>
        <Animated.View style={[s.top, press.style]}>
          <View style={s.titleRow}>
            <Text variant="emphasis" numberOfLines={1} style={s.grow}>
              {plan.name}
            </Text>
            <Text variant="caption" tone="tertiary" numeric>
              {status.todayDone ? `dia ${n} feito` : `dia ${n} de ${plan.days}`}
            </Text>
          </View>
          <PlanGrid cells={planCells(plan.days, n, status.doneDays, status.todayDone)} hue={plan.color_hue} />
        </Animated.View>
      </Pressable>
      {cur && (
        <TodayReadingRow
            divided
            view={view}
            today={today}
            day={cur}
            action={readButton}
          />
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.card, borderRadius: t.radius.card, overflow: 'hidden' },
  top: { paddingHorizontal: t.space[4], paddingTop: t.space[4], paddingBottom: t.space[3.5], gap: t.space[3] },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: t.space[3] },
  grid: { maxWidth: t.pane.sideWide, flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[0.5] - t.hairline, rowGap: t.space[1.5] },
  cellWrap: { width: `${100 / t.layout.planGridColumns}%`, paddingHorizontal: t.space[0.5] + t.hairline },
  cell: { aspectRatio: 1, borderRadius: t.radius.cell, alignItems: 'center', justifyContent: 'center' },
  divider: { position: 'absolute', top: t.space[0], left: t.size.holdingInset, right: t.space[0], height: t.hairline, backgroundColor: t.colors.hairline },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.listRow, paddingVertical: t.space[3], paddingHorizontal: t.space[4] },
  rowPlain: { paddingHorizontal: t.space[0] },
  checkHit: { width: t.size.moduleIcon, height: t.size.moduleIcon, alignItems: 'center', justifyContent: 'center' },
  check: { width: t.size.checkbox, height: t.size.checkbox, borderRadius: t.radius.checkbox, borderWidth: t.size.radioBorder, borderColor: t.colors.textTertiary, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: t.colors.accent, borderColor: t.colors.accent },
  grow: { flex: 1, minWidth: t.space[0] },
  strike: { textDecorationLine: 'line-through' },
}));
