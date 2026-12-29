// Detalhe do plano (protótipo Bíblia, 06/12/2026): cartão "Você está no Dia N de D" com o término, a grade numerada
// do bloco de 16 dias e Lidos · Sequência · Faltam; a leitura de hoje (marcar aqui ou abrir no leitor); a sugestão do
// Glife (resumo antes de ler); os próximos dias e o lembrete diário. CTA fixo "Ler …". No "…": editar, lembrete,
// pausar ou retomar, recomeçar do dia 1 e excluir (por último, em vermelho).
import { dayLabel, schedule } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { BookOpen, Bell, BellOff, CalendarSync, ChevronRight, Pause, Pencil, Play, RotateCcw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { aiContext } from '@/shared/lib/aiPrompt';
import { errorText } from '@/shared/lib/errorText';
import { openGlifeAi } from '@/shared/navigation/askGlifeAi';
import { useDetailBack, useDetailId, useSplit } from '@/shared/navigation/Split';
import { BackHeader, Button, Card, Dialog, EmptyState, IconButton, ListGroup, Screen, SectionHeader, Switch, Text, makeStyles, moduleColors, useTheme, useToast, AIInsight, Block, Columns, OverflowMenu, type OverflowMenuItem, ProgressRing, Reveal, useFrame } from '@/shared/ui';

import { referenceAiContext } from '../components/bibleAiContext';
import { BibleRow } from '../components/BibleRow';
import { BibleScaffold } from '../components/BibleScaffold';
import { PlanGrid, planCells, TodayReadingRow } from '../components/home/TodayPlanCard';
import { planChapterHref } from '../components/navigation';
import { dayWhen, longDate } from '../components/planMath';
import { usePlansMaybe } from '../hooks/BibleData';
import { usePlanViews } from '../hooks/usePlanStatuses';

const PLANS_HREF = '/biblia/planos' as Href;
const NEXT_DAYS = 3;
const DEFAULT_TIME = '06:30';
/** matiz do bloco do lembrete (laranja da Agenda, como no protótipo) */
const REMINDER_HUE = 25;

export function PlanDetailScreen() {
  const flat = useFrame().wide;
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const id = useDetailId();
  const split = useSplit('plan');
  const leave = useDetailBack(PLANS_HREF);
  const repo = usePlansMaybe()?.repo;
  const { views, today, loading } = usePlanViews();
  const [confirm, setConfirm] = useState<'remove' | 'restart' | null>(null);
  const view = views.find((v) => v.plan.id === id);

  if (!view)
    return (
      <Screen header={<BackHeader title="Plano" fallback={PLANS_HREF} />}>
        {!loading && <EmptyState title="Plano não encontrado" message="Ele pode ter sido excluído." mood="pensando" />}
      </Screen>
    );

  const { plan, status } = view;
  const days = schedule(plan, today);
  const total = days.length;
  const cur = status.current;
  const read = new Set(view.reads.map((r) => r.ref));
  const upcoming = cur ? days.filter((d) => d.n > cur.n).slice(0, NEXT_DAYS) : [];
  const oldestMissed = status.missedDays[0];
  const nextRef = cur?.refs.find((r) => !read.has(r)) ?? cur?.refs[0] ?? null;
  const reminderColors = moduleColors(REMINDER_HUE, t.scheme);
  const fail = (what: string) => (e: unknown) => toast({ message: `Não deu para ${what}: ${errorText(e)}` });

  const setReminder = (on: boolean) => void repo?.update(plan.id, { reminder_time: on ? DEFAULT_TIME : null }).catch(fail('mudar o lembrete'));
  const recover = () => {
    const day = days.find((d) => d.n === oldestMissed);
    const ref = day?.refs.find((r) => !read.has(r));
    if (ref) router.push(planChapterHref(plan.id, ref) as Href);
  };
  const remove = () => {
    setConfirm(null);
    void repo
      ?.remove(plan.id)
      .then(() => {
        toast({ message: 'Plano excluído' });
        leave();
      })
      .catch(fail('excluir o plano'));
  };
  const restart = () => {
    setConfirm(null);
    void repo
      ?.restart(plan.id, today)
      .then((p) => {
        toast({ message: `“${p.name}” recomeçou do dia 1` });
        if (split) split.select(p.id);
        else router.replace(`/biblia/planos/${p.id}` as Href);
      })
      .catch(fail('recomeçar o plano'));
  };
  const askAboutDay = () => {
    if (!cur) return;
    aiContext.set(referenceAiContext(cur.label));
    openGlifeAi();
  };
  const menuItems: OverflowMenuItem[] = [
    { label: 'Editar plano', icon: Pencil, onPress: () => router.push(`/biblia/planos/${plan.id}/editar` as Href) },
    { label: plan.reminder_time ? 'Desligar lembrete' : 'Lembrete diário', icon: plan.reminder_time ? BellOff : Bell, onPress: () => setReminder(!plan.reminder_time) },
    ...(view.done
      ? []
      : [
          {
            label: status.paused ? 'Retomar plano' : 'Pausar plano',
            icon: status.paused ? Play : Pause,
            onPress: () =>
              void (status.paused ? repo?.resume(plan.id, today) : repo?.pause(plan.id, today))
                ?.then(() => toast({ message: status.paused ? 'Plano retomado' : 'Plano pausado · a sequência fica guardada' }))
                .catch(fail('mudar o plano')),
          },
        ]),
    { label: 'Recomeçar do dia 1', icon: RotateCcw, onPress: () => setConfirm('restart') },
    { label: 'Excluir plano', icon: Trash2, destructive: true, onPress: () => setConfirm('remove') },
  ];
  const grid = <PlanGrid cells={planCells(total, cur?.n ?? total, status.doneDays, status.todayDone)} hue={plan.color_hue} numbers />;
  const streakText = status.streak > 1 ? `${status.streak} dias seguidos, que constância! ` : '';

  return (
    <BibleScaffold
      title={plan.name}
      origin="Planos"
      still
      fallback={PLANS_HREF}
      actions={<OverflowMenu items={menuItems} />}
      footer={nextRef && !view.done ? <Button label={`Ler ${cur && cur.refs.length > 1 && !read.has(cur.refs[0]!) ? cur.label : dayLabel([nextRef])}`} icon={BookOpen} fullWidth haptic onPress={() => router.push(planChapterHref(plan.id, nextRef) as Href)} /> : undefined}
      overlay={
          <Dialog
            visible={confirm !== null}
            onClose={() => setConfirm(null)}
            title={confirm === 'remove' ? 'Excluir plano?' : 'Recomeçar do dia 1?'}
            message={confirm === 'remove' ? `“${plan.name}” e as leituras marcadas nele vão para a lixeira.` : 'O plano começa de novo hoje e as leituras marcadas nele saem da contagem.'}
            actions={
              <>
                <Button label="Cancelar" variant="neutral" grow onPress={() => setConfirm(null)} />
                {confirm === 'remove' ? <Button label="Excluir" variant="danger" grow onPress={remove} /> : <Button label="Recomeçar" grow onPress={restart} />}
              </>
            }
          />
      }
    >
      <Columns
        side={
          flat && (
            <Block>
              <SectionHeader title="Dias" meta={`${status.doneDays.length} de ${total}`} />
              {grid}
            </Block>
          )
        }
      >
        <Reveal>
          <Card style={s.hero} accessibilityLabel="Progresso do plano">
            <View style={s.heroTop}>
              {flat && (
                <ProgressRing value={status.progress} size={t.size.planRingLarge} stroke={t.size.planRingStroke * 2} tone="accent">
                  <Text variant="planStat" numeric>
                    {Math.round(status.progress * 100)}%
                  </Text>
                </ProgressRing>
              )}
              <View style={s.heroDay}>
                <Text variant="small" tone="tertiary">
                  {view.done ? 'Plano' : status.paused ? 'Pausado no' : 'Você está no'}
                </Text>
                <Text variant={flat ? 'balance' : 'planDay'} numeric numberOfLines={1} adjustsFontSizeToFit>
                  {view.done ? 'Concluído' : cur ? `Dia ${cur.n} de ${total}` : `${total} dias`}
                </Text>
                {flat && (
                  <Text variant="caption" tone="tertiary">
                    {`${view.done ? 'Terminou' : 'Termina'} em ${longDate(status.endDate)}`}
                  </Text>
                )}
              </View>
              {!flat && (
                <Text variant="caption" tone="tertiary" align="right">
                  {view.done ? 'Terminou em' : 'Termina em'}
                  {'\n'}
                  {longDate(status.endDate)}
                </Text>
              )}
            </View>
            {!flat && grid}
            <View style={s.stats}>
              <Stat label="Lidos" value={status.doneDays.length} />
              <Stat label="Sequência" value={status.streak} line />
              <Stat label="Faltam" value={Math.max(0, total - status.doneDays.length)} line />
            </View>
            {oldestMissed !== undefined && <Button label={`Recuperar dia ${oldestMissed}`} icon={CalendarSync} size="sm" variant="secondary" onPress={recover} />}
          </Card>

          {cur && !view.done && (
            <Block>
              <SectionHeader title={cur.date === today ? 'Leitura de hoje' : `Próxima leitura · ${dayWhen(cur.date, today)}`} meta={`${cur.refs.length} ${cur.refs.length === 1 ? 'capítulo' : 'capítulos'}`} />
              <ListGroup>
                <TodayReadingRow
                  view={view}
                  today={today}
                  day={cur}
                  action={<IconButton icon={ChevronRight} label={`Ler ${cur.label}`} variant="ghost" color="textTertiary" onPress={() => nextRef && router.push(planChapterHref(plan.id, nextRef) as Href)} />}
                />
              </ListGroup>
            </Block>
          )}

          {cur && !view.done && <AIInsight text={`${streakText}Quer estudar ${cur.label} antes de ler? No Glife, /resumir dá um resumo rápido.`} actionLabel="Estudar com o Glife" onAction={askAboutDay} />}

          <Block>
            {upcoming.length > 0 && <SectionHeader title="Próximos dias" />}
            <ListGroup>
              {upcoming.map((d) => (
                <View key={d.n} style={s.next}>
                  <Text variant="tileTitleSmall" tone="tertiary" numeric numberOfLines={1} style={s.dayCol}>
                    Dia {d.n}
                  </Text>
                  <Text variant="rowTitle" style={s.grow} numberOfLines={1}>
                    {d.label}
                  </Text>
                  <Text variant="rowMeta" tone="tertiary">
                    {dayWhen(d.date, today)}
                  </Text>
                </View>
              ))}
              <BibleRow
                leading={{ icon: Bell, fg: reminderColors.strong }}
                title="Lembrete diário"
                meta={plan.reminder_time ? `${plan.weekdays.length >= 7 ? 'Todos os dias' : 'Nos dias de leitura'} às ${plan.reminder_time}` : 'Desligado'}
                trailing={<Switch label="Lembrete diário" value={plan.reminder_time !== null} onChange={setReminder} />}
              />
            </ListGroup>
          </Block>
        </Reveal>
      </Columns>
    </BibleScaffold>
  );
}

function Stat({ label, value, line }: { label: string; value: number; line?: boolean }) {
  const s = useStyles();
  return (
    <View style={[s.stat, line && s.statLine]}>
      <Text variant="note" tone="tertiary">
        {label}
      </Text>
      <Text variant="planStat" numeric>
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[4], padding: t.space[4.5] },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  heroDay: { gap: t.space[1], flexGrow: 1, flexShrink: 1 },
  stats: { flexDirection: 'row', paddingTop: t.space[3.5], borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  stat: { flex: 1, gap: t.space[0.5], paddingRight: t.space[3] },
  statLine: { paddingLeft: t.space[3], borderLeftWidth: t.hairline, borderLeftColor: t.colors.hairline },
  next: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow, paddingVertical: t.space[2] },
  dayCol: { minWidth: t.space[12] },
  grow: { flex: 1, minWidth: t.space[0] },
}));
