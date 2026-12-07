// Planos de leitura (protótipo Bíblia, 06/12/2026): faixa Em andamento · N / Concluídos · N; cada plano com o anel de
// progresso, "Dia N de D · leitura" e a etiqueta do dia (Hoje, Feito, 1 de 2; concluídos: Refazer). Modelos começam
// num toque; o Glife sugere montar um plano; o CTA fixo cria um plano personalizado.
import { PLAN_TEMPLATES, chapterCount } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { BookMarked, Ellipsis, Plus, ScrollText, Sparkles, Sun } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { aiContext } from '@/shared/lib/aiPrompt';
import { errorText } from '@/shared/lib/errorText';
import { askGlifeAi } from '@/shared/navigation/askGlifeAi';
import { Button, EmptyState, IconButton, ListGroup, ProgressRing, SectionHeader, SegmentedControl, Text, makeStyles, moduleColors, moduleHue, useTheme, useToast } from '@/shared/ui';

import { BibleRow } from '../components/BibleRow';
import { BibleScaffold } from '../components/BibleScaffold';
import { GlifeTip } from '../components/GlifeTip';
import { nextHue, paceLabel, startDate } from '../components/planMath';
import { PopMenu } from '../components/PopMenu';
import { usePlansMaybe } from '../hooks/BibleData';
import { usePlanViews, type PlanView } from '../hooks/usePlanStatuses';

const TEMPLATE_ICON = { ano: BookMarked, nt: ScrollText, ev30: Sun } as const;
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DEFAULT_TIME = '06:30';

export function PlansScreen() {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const repo = usePlansMaybe()?.repo;
  const { views, today, loading } = usePlanViews();
  const [tab, setTab] = useState<'on' | 'done'>('on');
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const active = views.filter((v) => !v.done);
  const done = views.filter((v) => v.done);
  const list = tab === 'on' ? active : done;
  const pink = moduleColors(moduleHue.bible, t.scheme);
  const fail = (what: string) => (e: unknown) => toast({ message: `Não deu para ${what}: ${errorText(e)}` });

  const restart = (v: PlanView) =>
    repo
      ?.restart(v.plan.id, today)
      .then((p) => {
        toast({ message: `“${p.name}” recomeçou hoje` });
        router.push(`/biblia/planos/${p.id}` as Href);
      })
      .catch(fail('recomeçar o plano'));
  const startTemplate = async (id: (typeof PLAN_TEMPLATES)[number]['id']) => {
    const tpl = PLAN_TEMPLATES.find((x) => x.id === id);
    if (!repo || !tpl) return;
    setBusy(id);
    try {
      const hue = nextHue(active.map((v) => v.plan.color_hue));
      const p = await repo.create({ name: tpl.name, groups: [...tpl.groups], days: tpl.days, weekdays: ALL_DAYS, start_date: startDate('tomorrow', today), reminder_time: DEFAULT_TIME, color_hue: hue });
      toast({ message: `Plano “${p.name}” começa amanhã` });
      router.push(`/biblia/planos/${p.id}` as Href);
    } catch (e) {
      fail('começar o plano')(e);
    } finally {
      setBusy(null);
    }
  };
  const askPlan = () => {
    aiContext.set({ label: 'Bíblia toda', topic: 'bible', attachments: [] });
    askGlifeAi('Monte um plano de leitura da Bíblia para mim');
  };

  return (
    <BibleScaffold
      title="Planos"
      origin="Bíblia"
      actions={<IconButton icon={Ellipsis} label="Mais opções" onPress={() => setMenu(true)} />}
      strip={
        <SegmentedControl
          tonal
          shape="block"
          compact
          label="Planos"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'on', label: `Em andamento · ${active.length}` },
            { value: 'done', label: `Concluídos · ${done.length}` },
          ]}
        />
      }
      footer={<Button label="Criar plano" icon={Plus} fullWidth haptic onPress={() => router.push('/biblia/planos/novo?modelo=custom' as Href)} />}
      overlay={<PopMenu visible={menu} onClose={() => setMenu(false)} items={[{ label: 'Montar com o Glife', icon: Sparkles, onPress: askPlan }]} />}
    >
      {list.length > 0 ? (
        <ListGroup>
          {list.map((v) => (
            <PlanRow key={v.plan.id} view={v} today={today} onRestart={() => void restart(v)} />
          ))}
        </ListGroup>
      ) : (
        !loading && <EmptyState compact message={tab === 'on' ? 'Nenhum plano em andamento. Comece por um modelo ou crie o seu.' : 'Planos concluídos aparecem aqui.'} />
      )}

      <View style={s.section}>
        <SectionHeader title="Modelos" meta="Comece em 1 toque" />
        <ListGroup>
          {PLAN_TEMPLATES.map((tpl) => {
            const ch = chapterCount(tpl.groups);
            return (
              <BibleRow
                key={tpl.id}
                leading={{ icon: TEMPLATE_ICON[tpl.id], bg: pink.soft, fg: pink.strong }}
                title={tpl.name}
                meta={`${tpl.days} dias · ${paceLabel(ch, tpl.days)}`}
                trailing={<Button label="Começar" variant="secondary" size="sm" selfAlign="center" loading={busy === tpl.id} disabled={busy !== null || !repo} onPress={() => void startTemplate(tpl.id)} />}
              />
            );
          })}
        </ListGroup>
      </View>

      <GlifeTip text="Diga quanto tempo você tem por dia e o que quer ler. Eu monto o plano e cuido dos lembretes." action="Montar com o Glife" onAction={askPlan} />
    </BibleScaffold>
  );
}

function PlanRow({ view, today, onRestart }: { view: PlanView; today: string; onRestart(): void }) {
  const s = useStyles();
  const t = useTheme();
  const { plan, status } = view;
  const cur = status.current;
  const pct = Math.round(status.progress * 100);
  const tag = view.done
    ? null
    : status.paused
      ? { label: 'Pausado', bg: t.colors.bg, fg: t.colors.textSecondary }
      : status.todayDone
        ? { label: 'Feito', bg: moduleColors(moduleHue.finance, t.scheme).soft, fg: t.colors.success }
        : cur && status.readToday.length > 0
          ? { label: `${status.readToday.length} de ${cur.refs.length}`, bg: t.colors.bg, fg: t.colors.textSecondary }
          : cur && cur.date === today
            ? { label: 'Hoje', bg: t.colors.tonal, fg: t.colors.tonalInk }
            : null;
  return (
    <BibleRow
      tall
      lead={
        <ProgressRing value={status.progress} size={t.size.planRing} stroke={t.size.planRingStroke} tone={pct >= 100 ? 'success' : 'accent'}>
          <Text variant="tag" numeric>
            {pct}%
          </Text>
        </ProgressRing>
      }
      title={plan.name}
      meta={view.done ? `${plan.days} dias · concluído` : cur ? `Dia ${cur.n} de ${plan.days} · ${cur.label}` : `${plan.days} dias`}
      trailing={
        view.done ? (
          <Pressable onPress={onRestart} accessibilityRole="button" accessibilityLabel={`Refazer ${plan.name}`} hitSlop={t.touch.hitSlop} style={({ pressed }) => [s.tag, { backgroundColor: t.colors.bg }, pressed && s.pressed]}>
            <Text variant="tagSmall" tone="secondary">
              Refazer
            </Text>
          </Pressable>
        ) : tag ? (
          <View style={[s.tag, { backgroundColor: tag.bg }]}>
            <Text variant="tagSmall" numeric style={{ color: tag.fg }}>
              {tag.label}
            </Text>
          </View>
        ) : undefined
      }
      onPress={() => router.push(`/biblia/planos/${plan.id}` as Href)}
    />
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  pressed: { opacity: t.opacity.pressed },
  tag: { height: t.size.pillSmall, paddingHorizontal: t.space[2.5], borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center' },
}));
