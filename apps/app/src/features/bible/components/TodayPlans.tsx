// "Plano de hoje" na raiz da Bíblia (protótipo Main.dc.html): cartão branco único com título do plano, dia atual,
// grade de células em 8 colunas (lido · hoje · a ler), divisória recuada e linha da leitura de hoje com checkbox
// otimista e botão tonal "Ler". Também prepara o capítulo do plano por trás para abrir sem espera.
import { dayLabel, parseOsis, planStatus } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { Target } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { errorText } from '@/shared/lib/errorText';
import { Button, Checkbox, ModuleIcon, SectionHeader, Text, makeStyles, moduleColors, moduleHue, usePress, useTheme, useToast } from '@/shared/ui';

import { useBibleText, usePlansMaybe } from '../hooks/BibleData';
import { usePlanViews, type PlanView } from '../hooks/usePlanStatuses';
import { useChapter } from '../hooks/useChapter';
import { buildPlanGridCells } from './homeTips';
import { planChapterHref } from './navigation';
import { nextUnread } from './planMath';
import { readMinutes } from './readerChrome';

export function TodayPlans() {
  const s = useStyles();
  const { views, today, loading } = usePlanViews();
  const active = views.filter((v) => !v.done && !v.status.paused);
  const primary = active[0] ?? null;

  if (loading) return null;

  return (
    <View style={s.root}>
      <SectionHeader title="Plano de hoje" actionLabel="Ver planos" onAction={() => router.push('/biblia/planos' as Href)} />
      {primary ? <ActivePlanHomeCard view={primary} today={today} /> : <EmptyPlanHomeCard />}
    </View>
  );
}

function ActivePlanHomeCard({ view, today }: { view: PlanView; today: string }) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const headerPress = usePress();
  const plansRepo = usePlansMaybe()?.repo ?? null;
  const { translation, chapterCache } = useBibleText();
  const { plan, status, reads } = view;
  const cur = status.current;
  const firstRef = cur?.refs[0] ?? null;
  const parsedFirst = firstRef ? parseOsis(firstRef) : null;

  // Prepara o capítulo do plano de hoje assim que a raiz da Bíblia abre.
  useEffect(() => {
    if (!parsedFirst) return;
    chapterCache.prefetch(translation.id, parsedFirst.book, parsedFirst.chapter);
  }, [chapterCache, translation.id, parsedFirst]);

  const firstChapter = useChapter(translation.id, parsedFirst?.book ?? 'GEN', parsedFirst?.chapter ?? 1);
  const readSet = new Set(reads.map((r) => r.ref));
  const nextRef = cur ? (nextUnread(cur.refs, readSet, '') ?? cur.refs[0] ?? null) : null;

  const [optimistic, setOptimistic] = useState<{ base: boolean; value: boolean } | null>(null);
  const done = optimistic && optimistic.base === status.todayDone ? optimistic.value : status.todayDone;

  const bibleColors = moduleColors(moduleHue.bible, t.scheme);
  const doneDays = done && cur && !status.doneDays.includes(cur.n) ? [...status.doneDays, cur.n] : status.doneDays;
  const cells = buildPlanGridCells(plan.days, doneDays, status.missedDays, done ? null : (cur?.n ?? null), 16);

  const toggleToday = async () => {
    if (!cur || !plansRepo) return;
    const next = !done;
    setOptimistic({ base: status.todayDone, value: next });
    try {
      if (next) {
        const unread = cur.refs.filter((r) => !readSet.has(r));
        if (unread.length) await plansRepo.markRead(plan.id, unread, today);
        const merged = [...reads, ...unread.map((ref) => ({ ref, read_on: today }))];
        const after = planStatus(plan, merged, today);
        if (after.completed) await plansRepo.complete(plan.id);
        toast({
          message: after.completed
            ? `Plano “${plan.name}” concluído`
            : `Dia ${cur.n} concluído · sequência de ${after.streak} ${after.streak === 1 ? 'dia' : 'dias'}`,
        });
      } else {
        for (const r of cur.refs) await plansRepo.unmarkRead(plan.id, r);
        toast({ message: 'Leitura de hoje desmarcada' });
      }
    } catch (e) {
      setOptimistic(null);
      toast({ message: `Não deu para atualizar o plano: ${errorText(e)}` });
    }
  };

  const singleChapterMeta =
    cur && cur.refs.length === 1 && firstChapter.status === 'ready'
      ? `${firstChapter.verses.length} versículos · cerca de ${readMinutes(firstChapter.verses)} min`
      : cur
        ? `${cur.refs.length} ${cur.refs.length === 1 ? 'capítulo' : 'capítulos'}`
        : '';

  return (
    <View style={s.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${plan.name}, ${done ? `dia ${cur?.n ?? plan.days} feito` : `dia ${cur?.n ?? plan.days} de ${plan.days}`}`}
        onPress={() => router.push(`/biblia/planos/${plan.id}` as Href)}
        onPressIn={headerPress.onPressIn}
        onPressOut={headerPress.onPressOut}
      >
        <Animated.View style={[s.top, headerPress.style]}>
          <View style={s.titleRow}>
            <Text variant="emphasis" numberOfLines={1} style={s.grow}>
              {plan.name}
            </Text>
            <Text variant="caption" tone="tertiary" numeric>
              {done && cur ? `dia ${cur.n} feito` : cur ? `dia ${cur.n} de ${plan.days}` : `${plan.days} dias`}
            </Text>
          </View>
          <View style={s.grid} accessibilityLabel={`${doneDays.length} de ${plan.days} dias lidos`}>
            {cells.map((c) => (
              <View key={c.day} style={s.cellSlot}>
                <View
                  style={[
                    s.cell,
                    c.state === 'done'
                      ? { backgroundColor: bibleColors.strong }
                      : c.state === 'current'
                        ? { backgroundColor: bibleColors.mid }
                        : s.cellTodo,
                  ]}
                />
              </View>
            ))}
          </View>
        </Animated.View>
      </Pressable>

      {cur && (
        <>
          <View style={s.divider} />
          <View style={s.bottomRow}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }}
              accessibilityLabel={`Marcar ${cur.label} como lido`}
              onPress={() => void toggleToday()}
              style={s.checkHit}
            >
              <Checkbox checked={done} square />
            </Pressable>
            <View style={s.grow}>
              <Text variant="item" numberOfLines={1} style={done ? s.strike : undefined}>
                {cur.label}
              </Text>
              {!!singleChapterMeta && (
                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                  {singleChapterMeta}
                </Text>
              )}
            </View>
            {nextRef && (
              <Button
                label="Ler"
                variant="secondary"
                size="sm"
                selfAlign="center"
                onPress={() => router.push(planChapterHref(plan.id, nextRef) as Href)}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

function EmptyPlanHomeCard() {
  const s = useStyles();
  return (
    <View style={s.card}>
      <View style={s.emptyRow}>
        <ModuleIcon icon={Target} hue={moduleHue.bible} />
        <View style={s.grow}>
          <Text variant="item" numberOfLines={1}>
            Comece um plano de leitura
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            Escolha os livros, o ritmo e o lembrete
          </Text>
        </View>
        <Button label="Criar" variant="secondary" size="sm" selfAlign="center" onPress={() => router.push('/biblia/planos/novo' as Href)} />
      </View>
    </View>
  );
}

export function planDaySummary(refs: readonly string[]): string {
  return dayLabel(refs);
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space[3] },
  card: {
    backgroundColor: t.colors.card,
    borderRadius: t.radius.card,
    overflow: 'hidden',
  },
  top: { paddingHorizontal: t.space[4], paddingTop: t.space[4], paddingBottom: t.space[3.5], gap: t.space[3] },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space[3] },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -(t.space[1.5] / 2) },
  cellSlot: { width: `${100 / 8}%`, padding: t.space[1.5] / 2 },
  cell: { aspectRatio: 1, borderRadius: t.radius.planCell },
  cellTodo: { backgroundColor: t.colors.track },
  divider: { height: t.hairline, backgroundColor: t.colors.hairline, marginLeft: t.size.holdingInset },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
  },
  checkHit: { width: t.size.moduleIcon, height: t.size.moduleIcon, alignItems: 'center', justifyContent: 'center' },
  strike: { textDecorationLine: 'line-through', color: t.colors.textTertiary },
}));
