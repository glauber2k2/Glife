// Tela "Plano (detalhe)" fiel ao protótipo Main.dc.html: cabeçalho de detalhe com menu (…) completo (editar,
// lembrete, pausar/retomar com Desfazer, recuperar dia perdido, recomeçar do dia 1 tudo-ou-nada com Desfazer,
// excluir); cartão de progresso com "Você está no · Dia N de M", grade numerada em 8 colunas (tocar num dia
// perdido abre a recuperação) e Lidos/Sequência/Faltam; Leitura de hoje com checkbox otimista; dica tonal do Glife;
// Próximos dias + Lembrete diário; CTA fixo "Ler …" no rodapé.
import { dayLabel, parseOsis, planStatus, schedule } from '@glife/domain/bible';
import { addDays } from '@glife/domain/time';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import {
  Bell,
  BookOpen,
  CalendarSync,
  ChevronRight,
  Pause,
  Pencil,
  Play,
  RotateCw,
  Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { errorText } from '@/shared/lib/errorText';
import {
  BackHeader,
  Button,
  Card,
  Checkbox,
  Dialog,
  EmptyState,
  Icon,
  ListGroup,
  Mascot,
  ModuleIcon,
  OverflowMenu,
  Reveal,
  Screen,
  SectionHeader,
  Switch,
  Text,
  makeStyles,
  moduleColors,
  moduleHue,
  usePress,
  useTheme,
  useToast,
  type OverflowMenuItem,
} from '@/shared/ui';

import { BibleAiSheet } from '../components/BibleAiSheet';
import { buildPlanGridCells } from '../components/homeTips';
import { planChapterHref } from '../components/navigation';
import { nextUnread, shortDate } from '../components/planMath';
import { readMinutes } from '../components/readerChrome';
import { useBibleText, usePlansMaybe } from '../hooks/BibleData';
import { usePlanViews } from '../hooks/usePlanStatuses';

const PLANS_HREF = '/biblia/planos' as Href;
const NEXT_DAYS = 3;
const DEFAULT_TIME = '07:00';
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function nextDateLabel(iso: string, today: string): string {
  if (iso === addDays(today, 1)) return 'Amanhã';
  const wd = WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
  return `${wd}, ${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
}

export function PlanDetailScreen() {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const repo = usePlansMaybe()?.repo;
  const { translation, chapterCache } = useBibleText();
  const { views, today, loading } = usePlanViews();
  const [confirm, setConfirm] = useState(false);
  const [glifeAsk, setGlifeAsk] = useState<string | null>(null);
  const [optimisticRefs, setOptimisticRefs] = useState<Map<string, boolean>>(new Map());

  const view = views.find((v) => v.plan.id === id);

  if (!view) {
    return (
      <Screen header={<BackHeader title="Plano" backLabel="Planos" fallback={PLANS_HREF} />}>
        {!loading && <EmptyState title="Plano não encontrado" message="Ele pode ter sido excluído." mood="pensando" />}
      </Screen>
    );
  }

  const { plan, status } = view;
  const bibleColors = moduleColors(moduleHue.bible, t.scheme);
  const days = schedule(plan, today);
  const cur = status.current;
  const dbRead = new Set(view.reads.map((r) => r.ref));
  const read = new Set(dbRead);
  for (const [ref, on] of optimisticRefs) {
    if (on) read.add(ref);
    else read.delete(ref);
  }
  const upcoming = cur ? days.filter((d) => d.n > cur.n).slice(0, NEXT_DAYS) : [];
  const oldestMissed = status.missedDays[0];
  const nextRef = cur ? (nextUnread(cur.refs, read, '') ?? cur.refs[0] ?? null) : null;
  const cells = buildPlanGridCells(plan.days, status.doneDays, status.missedDays, cur?.n ?? null, 16);

  const fail = (what: string) => (e: unknown) => toast({ message: `Não deu para ${what}: ${errorText(e)}` });

  const toggleRef = async (ref: string) => {
    if (!repo) return;
    const next = !read.has(ref);
    setOptimisticRefs((m) => new Map(m).set(ref, next));
    try {
      if (next) {
        await repo.markRead(plan.id, [ref], today);
        const after = planStatus(plan, [...view.reads, { ref, read_on: today }], today);
        if (after.completed) await repo.complete(plan.id);
        if (cur && cur.refs.every((r) => r === ref || read.has(r))) {
          toast({
            message: after.completed
              ? `Plano “${plan.name}” concluído`
              : `Dia ${cur.n} concluído · sequência de ${after.streak} ${after.streak === 1 ? 'dia' : 'dias'}`,
          });
        }
      } else {
        await repo.unmarkRead(plan.id, ref);
      }
      setOptimisticRefs((m) => {
        const copy = new Map(m);
        copy.delete(ref);
        return copy;
      });
    } catch (e) {
      setOptimisticRefs((m) => {
        const copy = new Map(m);
        copy.delete(ref);
        return copy;
      });
      fail('marcar a leitura')(e);
    }
  };

  const recoverDay = (dayNum: number) => {
    const day = days.find((d) => d.n === dayNum);
    const ref = day?.refs.find((r) => !read.has(r)) ?? day?.refs[0];
    if (ref) router.push(planChapterHref(plan.id, ref) as Href);
  };

  const togglePause = () => {
    if (!repo) return;
    if (status.paused) {
      void repo
        .resume(plan.id, today)
        .then(() =>
          toast({
            message: 'Plano retomado',
            actionLabel: 'Desfazer',
            onAction: () => void repo.pause(plan.id, today).catch(fail('desfazer')),
          }),
        )
        .catch(fail('retomar o plano'));
    } else {
      void repo
        .pause(plan.id, today)
        .then(() =>
          toast({
            message: 'Plano pausado',
            actionLabel: 'Desfazer',
            onAction: () => void repo.resume(plan.id, today).catch(fail('desfazer')),
          }),
        )
        .catch(fail('pausar o plano'));
    }
  };

  const toggleReminder = (on: boolean) => {
    void repo?.update(plan.id, { reminder_time: on ? DEFAULT_TIME : null }).catch(fail('mudar o lembrete'));
  };

  const restartFromDay1 = () => {
    if (!repo) return;
    void repo
      .restartAndReplace(plan.id, today)
      .then((res) => {
        toast({
          message: `“${plan.name}” recomeçou no dia 1`,
          actionLabel: 'Desfazer',
          onAction: () => {
            void repo
              .undoRestartReplace(res)
              .then(() => router.replace(`/biblia/planos/${res.replacedId}` as Href))
              .catch(fail('desfazer'));
          },
        });
        router.replace(`/biblia/planos/${res.created.id}` as Href);
      })
      .catch(fail('recomeçar o plano'));
  };

  const remove = () => {
    setConfirm(false);
    void repo
      ?.remove(plan.id)
      .then(() => {
        toast({ message: 'Plano excluído' });
        router.back();
      })
      .catch(fail('excluir o plano'));
  };

  const menuItems: OverflowMenuItem[] = [
    { label: 'Editar plano', icon: Pencil, onPress: () => router.push(`/biblia/planos/${plan.id}/editar` as Href) },
    {
      label: plan.reminder_time ? 'Desligar lembrete' : 'Lembrete diário',
      icon: Bell,
      onPress: () => toggleReminder(plan.reminder_time === null),
    },
    ...(!view.done
      ? [{ label: status.paused ? 'Retomar plano' : 'Pausar plano', icon: status.paused ? Play : Pause, onPress: togglePause }]
      : []),
    ...(oldestMissed !== undefined
      ? [{ label: `Recuperar dia ${oldestMissed}`, icon: CalendarSync, onPress: () => recoverDay(oldestMissed) }]
      : []),
    { label: 'Recomeçar do dia 1', icon: RotateCw, onPress: restartFromDay1 },
    { label: 'Excluir plano', icon: Trash2, destructive: true, separated: true, onPress: () => setConfirm(true) },
  ];

  const todayDoneCount = cur ? cur.refs.filter((r) => read.has(r)).length : 0;
  const remainingDays = Math.max(0, plan.days - status.doneDays.length);
  const glifeMessage = cur
    ? status.streak > 1
      ? `${status.streak} dias seguidos, que constância! Quer um resumo de 1 minuto de ${cur.label} antes de ler?`
      : `A leitura de hoje é ${cur.label}. Quer um resumo de 1 minuto antes de começar?`
    : 'Parabéns pela jornada! Quer ajuda para montar o próximo plano?';

  return (
    <Screen
      header={
        <BackHeader
          title={plan.name}
          backLabel="Planos"
          fallback={PLANS_HREF}
          right={<OverflowMenu items={menuItems} />}
        />
      }
      footer={
        nextRef && !view.done ? (
          <Button
            label={`Ler ${dayLabel([nextRef])}`}
            icon={BookOpen}
            fullWidth
            haptic
            onPress={() => router.push(planChapterHref(plan.id, nextRef) as Href)}
          />
        ) : undefined
      }
    >
      <Reveal duration={t.motion.expand}>
        <Card key="hero">
          <View style={s.hero}>
            <View style={s.heroTop}>
              <View style={s.heroLeft}>
                <Text variant="small" tone="tertiary">
                  {view.done ? 'Plano finalizado' : status.paused ? 'Plano pausado' : 'Você está no'}
                </Text>
                <Text variant="title" numeric style={s.heroDay}>
                  {view.done ? 'Concluído' : cur ? `Dia ${cur.n} de ${plan.days}` : `${plan.days} dias`}
                </Text>
              </View>
              <Text variant="caption" tone="tertiary" align="right">
                Termina em{'\n'}
                {shortDate(status.endDate)}
              </Text>
            </View>

            <View style={s.grid} accessibilityLabel={`${status.doneDays.length} de ${plan.days} dias lidos`}>
              {cells.map((c) => {
                const isDone = c.state === 'done';
                const isCur = c.state === 'current';
                const isMissed = c.state === 'missed';
                const box = (
                  <View
                    style={[
                      s.cell,
                      isDone
                        ? { backgroundColor: bibleColors.strong }
                        : isCur
                          ? { backgroundColor: bibleColors.mid }
                          : isMissed
                            ? s.cellMissed
                            : s.cellTodo,
                    ]}
                  >
                    <Text
                      variant="micro"
                      numeric
                      style={[
                        s.cellNum,
                        {
                          color: isDone ? t.colors.card : isCur ? bibleColors.strong : t.colors.textTertiary,
                        },
                      ]}
                    >
                      {c.day}
                    </Text>
                  </View>
                );
                return (
                  <View key={c.day} style={s.cellSlot}>
                    {isMissed ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Recuperar dia ${c.day}`}
                        onPress={() => recoverDay(c.day)}
                      >
                        {box}
                      </Pressable>
                    ) : (
                      box
                    )}
                  </View>
                );
              })}
            </View>

            <View style={s.statsRow}>
              <View style={s.statCol}>
                <Text variant="headerCaption" tone="tertiary">
                  Lidos
                </Text>
                <Text variant="heading" numeric style={s.statVal}>
                  {status.doneDays.length}
                </Text>
              </View>
              <View style={[s.statCol, s.statBorder]}>
                <Text variant="headerCaption" tone="tertiary">
                  Sequência
                </Text>
                <Text variant="heading" numeric style={s.statVal}>
                  {status.streak} {status.streak === 1 ? 'dia' : 'dias'}
                </Text>
              </View>
              <View style={[s.statCol, s.statBorder]}>
                <Text variant="headerCaption" tone="tertiary">
                  Faltam
                </Text>
                <Text variant="heading" numeric style={s.statVal}>
                  {remainingDays}
                </Text>
              </View>
            </View>
          </View>
        </Card>

        {cur && !view.done && (
          <View key="today" style={s.section}>
            <SectionHeader title="Leitura de hoje" meta={`${todayDoneCount} de ${cur.refs.length} lido`} />
            <ListGroup>
              {cur.refs.map((ref) => {
                const isDone = read.has(ref);
                const parsed = parseOsis(ref);
                const cached = parsed ? chapterCache.peek(translation.id, parsed.book, parsed.chapter) : undefined;
                const meta = cached
                  ? `${cached.length} versículos · cerca de ${readMinutes(cached)} min`
                  : 'Abrir no leitor';
                return (
                  <TodayReadingRow
                    key={ref}
                    label={dayLabel([ref])}
                    meta={meta}
                    done={isDone}
                    onToggle={() => void toggleRef(ref)}
                    onOpen={() => router.push(planChapterHref(plan.id, ref) as Href)}
                  />
                );
              })}
            </ListGroup>
          </View>
        )}

        <View key="glife" style={s.glifeBox} accessibilityLabel="Sugestão do Glife">
          <Mascot size={t.size.glifeMascotInline} activity="peek" eyes={t.colors.tonal} />
          <View style={s.glifeCol}>
            <Text variant="small" tone="tonal">
              {glifeMessage}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={cur ? 'Pedir resumo' : 'Montar próximo plano'}
              hitSlop={t.touch.hitSlop}
              onPress={() =>
                setGlifeAsk(
                  cur
                    ? `Faça um resumo de 1 minuto de ${cur.label} antes de eu ler`
                    : 'Monte um novo plano de leitura da Bíblia para mim',
                )
              }
              style={s.glifeLinkWrap}
            >
              <Text variant="chip" tone="tonal" style={s.glifeLink}>
                {cur ? 'Pedir resumo' : 'Montar com o Glife'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View key="upcoming" style={s.section}>
          <SectionHeader title="Próximos dias" />
          <ListGroup>
            {upcoming.map((d) => (
              <View key={d.n} style={s.nextRow}>
                <Text variant="caption" tone="tertiary" numeric style={s.dayCol}>
                  Dia {d.n}
                </Text>
                <Text variant="item" numberOfLines={1} style={s.grow}>
                  {d.label}
                </Text>
                <Text variant="caption" tone="tertiary">
                  {nextDateLabel(d.date, today)}
                </Text>
              </View>
            ))}
            <View style={s.remRow}>
              <ModuleIcon icon={Bell} hue={moduleHue.agenda} />
              <View style={s.grow}>
                <Text variant="item" numberOfLines={1}>
                  Lembrete diário
                </Text>
                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                  {plan.reminder_time ? `Todos os dias às ${plan.reminder_time}` : 'Desligado'}
                </Text>
              </View>
              <Switch label="Lembrete diário" value={plan.reminder_time !== null} onChange={toggleReminder} />
            </View>
          </ListGroup>
        </View>
      </Reveal>

      <Dialog
        visible={confirm}
        onClose={() => setConfirm(false)}
        title="Excluir plano?"
        message={`“${plan.name}” e as leituras marcadas nele vão para a lixeira.`}
        actions={
          <>
            <Button label="Cancelar" variant="neutral" grow onPress={() => setConfirm(false)} />
            <Button label="Excluir" variant="danger" grow onPress={remove} />
          </>
        }
      />

      {glifeAsk !== null && <BibleAiSheet initialQuestion={glifeAsk} onClose={() => setGlifeAsk(null)} />}
    </Screen>
  );
}

function TodayReadingRow({
  label,
  meta,
  done,
  onToggle,
  onOpen,
}: {
  label: string;
  meta: string;
  done: boolean;
  onToggle(): void;
  onOpen(): void;
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <View style={s.checkRow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`Marcar ${label} como lido`}
        onPress={onToggle}
        style={s.checkHit}
      >
        <Checkbox checked={done} square />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ler ${label}`}
        onPress={onOpen}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={s.grow}
      >
        <Animated.View style={[s.checkOpen, press.style]}>
          <View style={s.grow}>
            <Text variant="item" numberOfLines={1} style={done ? s.strike : undefined}>
              {label}
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {meta}
            </Text>
          </View>
          <Icon icon={ChevronRight} size={t.icon.small} color="textTertiary" />
        </Animated.View>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[4] },
  heroTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: t.space[3] },
  heroLeft: { flex: 1, minWidth: t.space[0], gap: t.space[1] },
  heroDay: { fontFamily: t.type.dayStat.font, letterSpacing: -1.2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -(t.space[1.5] / 2) },
  cellSlot: { width: `${100 / 8}%`, padding: t.space[1.5] / 2 },
  cell: { aspectRatio: 1, borderRadius: t.radius.planCell, alignItems: 'center', justifyContent: 'center' },
  cellTodo: { backgroundColor: t.colors.track },
  cellMissed: { backgroundColor: t.colors.bg, borderWidth: t.size.radioBorder, borderColor: t.colors.border },
  cellNum: { fontFamily: t.type.tag.font },
  statsRow: {
    flexDirection: 'row',
    paddingTop: t.space[3.5],
    borderTopWidth: t.hairline,
    borderTopColor: t.colors.hairline,
  },
  statCol: { flex: 1, gap: t.space[0.5], paddingRight: t.space[3] },
  statBorder: { paddingLeft: t.space[3], borderLeftWidth: t.hairline, borderLeftColor: t.colors.hairline },
  statVal: { fontFamily: t.type.dayStat.font },
  section: { gap: t.space[3] },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  checkHit: { width: t.size.moduleIcon, height: t.size.moduleIcon, alignItems: 'center', justifyContent: 'center' },
  checkOpen: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  strike: { textDecorationLine: 'line-through', color: t.colors.textTertiary },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  glifeBox: {
    backgroundColor: t.colors.tonal,
    borderRadius: t.radius.tile,
    padding: t.space[4],
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.space[3],
  },
  glifeCol: { flex: 1, minWidth: t.space[0], gap: t.space[2] },
  glifeLinkWrap: { alignSelf: 'flex-start' },
  glifeLink: { fontFamily: t.type.emphasis.font, textDecorationLine: 'underline' },
  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.navRow,
    paddingVertical: t.space[3],
  },
  dayCol: { width: t.size.moduleIcon + t.space[2] },
  remRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.navRow,
    paddingVertical: t.space[3],
  },
}));
