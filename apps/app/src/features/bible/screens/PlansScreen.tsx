// Tela "Planos de leitura" fiel ao protótipo Main.dc.html: cabeçalho de detalhe (Planos de leitura · Bíblia + …),
// faixa de segmentos (Em andamento · N / Concluídos · N), lista com anel de 44 px e etiqueta de estado, seção
// "Modelos" com botão tonal "Começar", cartão tonal do Glife e CTA fixo "Criar plano" no rodapé.
import { PLAN_TEMPLATES, chapterCount } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { Bell, BookOpen, Plus, ScrollText, Sparkles, Sun, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { errorText } from '@/shared/lib/errorText';
import {
  BackHeader,
  Button,
  EmptyState,
  ListGroup,
  Mascot,
  ModuleIcon,
  OverflowMenu,
  ProgressRing,
  Reveal,
  Screen,
  SectionHeader,
  SegmentedControl,
  Sheet,
  Switch,
  Text,
  makeStyles,
  moduleHue,
  usePress,
  useTheme,
  useToast,
  type OverflowMenuItem,
} from '@/shared/ui';

import { BibleAiSheet } from '../components/BibleAiSheet';
import { paceLabel } from '../components/planMath';
import { usePlansMaybe } from '../hooks/BibleData';
import { usePlanViews, type PlanView } from '../hooks/usePlanStatuses';

const TEMPLATE_ICON: Record<(typeof PLAN_TEMPLATES)[number]['id'], LucideIcon> = {
  ano: BookOpen,
  nt: ScrollText,
  ev30: Sun,
};
const DEFAULT_REMINDER = '07:00';

export function PlansScreen() {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const repo = usePlansMaybe()?.repo;
  const { views, today, loading } = usePlanViews();
  const [tab, setTab] = useState<'on' | 'done'>('on');
  const [glifeAsk, setGlifeAsk] = useState<string | null>(null);
  const [remindersOpen, setRemindersOpen] = useState(false);

  const active = views.filter((v) => !v.done);
  const done = views.filter((v) => v.done);

  const restartDone = (v: PlanView) =>
    repo
      ?.restart(v.plan.id, today)
      .then((p) => {
        toast({ message: `Plano “${p.name}” reiniciado no dia 1` });
        router.push(`/biblia/planos/${p.id}` as Href);
      })
      .catch((e: unknown) => toast({ message: `Não deu para refazer o plano: ${errorText(e)}` }));

  const menuItems: OverflowMenuItem[] = [
    { label: 'Lembretes de leitura', icon: Bell, onPress: () => setRemindersOpen(true) },
    { label: 'Montar com o Glife', icon: Sparkles, onPress: () => setGlifeAsk('Monte um plano de leitura da Bíblia para mim') },
  ];

  const list = tab === 'on' ? active : done;

  return (
    <Screen
      header={
        <BackHeader
          title="Planos de leitura"
          backLabel="Bíblia"
          fallback="/biblia"
          right={<OverflowMenu items={menuItems} />}
        />
      }
      toolbar={
        <SegmentedControl
          shape="toolbar"
          label="Planos"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'on', label: `Em andamento · ${active.length}` },
            { value: 'done', label: `Concluídos · ${done.length}` },
          ]}
        />
      }
      footer={
        <Button
          label="Criar plano"
          icon={Plus}
          fullWidth
          haptic
          onPress={() => router.push('/biblia/planos/novo' as Href)}
        />
      }
    >
      <Reveal duration={t.motion.expand}>
        <View key="list">
          {list.length > 0 ? (
            <ListGroup>
              {list.map((v) => (
                <PlanRow key={v.plan.id} view={v} onRestart={() => void restartDone(v)} />
              ))}
            </ListGroup>
          ) : (
            !loading && (
              <EmptyState
                compact
                message={
                  tab === 'on'
                    ? 'Nenhum plano em andamento. Comece por um modelo ou crie o seu.'
                    : 'Planos concluídos aparecem aqui.'
                }
              />
            )
          )}
        </View>

        <View key="templates" style={s.section}>
          <SectionHeader title="Modelos" meta="Comece em 1 toque" />
          <ListGroup>
            {PLAN_TEMPLATES.map((tpl) => {
              const ch = chapterCount(tpl.groups);
              return (
                <View key={tpl.id} style={s.tplRow}>
                  <ModuleIcon icon={TEMPLATE_ICON[tpl.id]} hue={moduleHue.bible} />
                  <View style={s.grow}>
                    <Text variant="item" numberOfLines={1}>
                      {tpl.name}
                    </Text>
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {tpl.days} dias · {paceLabel(ch, tpl.days)}
                    </Text>
                  </View>
                  <Button
                    label="Começar"
                    variant="secondary"
                    size="sm"
                    selfAlign="center"
                    onPress={() => router.push(`/biblia/planos/novo?modelo=${tpl.id}` as Href)}
                  />
                </View>
              );
            })}
          </ListGroup>
        </View>

        <View key="glife" style={s.glifeBox} accessibilityLabel="Sugestão do Glife">
          <Mascot size={t.size.glifeMascotInline} activity="peek" eyes={t.colors.tonal} />
          <View style={s.glifeCol}>
            <Text variant="small" tone="tonal">
              Diga quanto tempo você tem por dia e o que quer ler. Eu monto o plano e cuido dos lembretes.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Montar com o Glife"
              hitSlop={t.touch.hitSlop}
              onPress={() => setGlifeAsk('Monte um plano de leitura da Bíblia para mim')}
              style={s.glifeLinkWrap}
            >
              <Text variant="chip" tone="tonal" style={s.glifeLink}>
                Montar com o Glife
              </Text>
            </Pressable>
          </View>
        </View>
      </Reveal>

      <Sheet visible={remindersOpen} onClose={() => setRemindersOpen(false)} title="Lembretes de leitura">
        {active.length > 0 ? (
          <ListGroup>
            {active.map((v) => (
              <View key={v.plan.id} style={s.remRow}>
                <ModuleIcon icon={Bell} hue={moduleHue.agenda} />
                <View style={s.grow}>
                  <Text variant="item" numberOfLines={1}>
                    {v.plan.name}
                  </Text>
                  <Text variant="caption" tone="tertiary" numberOfLines={1}>
                    {v.plan.reminder_time ? `Todos os dias às ${v.plan.reminder_time}` : 'Desligado'}
                  </Text>
                </View>
                <Switch
                  label={`Lembrete de ${v.plan.name}`}
                  value={v.plan.reminder_time !== null}
                  onChange={(on) =>
                    void repo
                      ?.update(v.plan.id, { reminder_time: on ? DEFAULT_REMINDER : null })
                      .catch((e: unknown) => toast({ message: `Não deu para mudar o lembrete: ${errorText(e)}` }))
                  }
                />
              </View>
            ))}
          </ListGroup>
        ) : (
          <EmptyState compact message="Crie um plano para configurar lembretes diários." />
        )}
      </Sheet>

      {glifeAsk !== null && <BibleAiSheet initialQuestion={glifeAsk} onClose={() => setGlifeAsk(null)} />}
    </Screen>
  );
}

function PlanRow({ view, onRestart }: { view: PlanView; onRestart(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const { plan, status } = view;
  const cur = status.current;
  const pct = Math.round(status.progress * 100);
  const meta = view.done
    ? `${plan.days} dias · concluído`
    : cur
      ? `Dia ${cur.n} de ${plan.days} · ${cur.label}`
      : `${plan.days} dias`;

  let badgeLabel: string | null = null;
  let badgeTone: 'tonal' | 'done' | 'neutral' = 'neutral';
  if (view.done) {
    badgeLabel = 'Refazer';
    badgeTone = 'neutral';
  } else if (status.paused) {
    badgeLabel = 'Pausado';
    badgeTone = 'neutral';
  } else if (status.todayDone) {
    badgeLabel = 'Feito';
    badgeTone = 'done';
  } else if (cur && cur.refs.length > 1 && status.readToday.length > 0) {
    badgeLabel = `${status.readToday.length} de ${cur.refs.length}`;
    badgeTone = 'neutral';
  } else if (cur) {
    badgeLabel = 'Hoje';
    badgeTone = 'tonal';
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${plan.name}. ${meta}`}
      onPress={() => (view.done ? onRestart() : router.push(`/biblia/planos/${plan.id}` as Href))}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.planRow, press.style]}>
        <ProgressRing
          value={status.progress}
          size={t.size.planRing}
          stroke={t.size.planRingStroke}
          tone={status.progress >= 1 ? 'success' : 'accent'}
        >
          <Text variant="micro" numeric style={s.ringPct}>
            {pct}%
          </Text>
        </ProgressRing>
        <View style={s.grow}>
          <Text variant="item" numberOfLines={1}>
            {plan.name}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        </View>
        {badgeLabel && (
          <View
            style={[
              s.badge,
              badgeTone === 'tonal' ? s.badgeTonal : badgeTone === 'done' ? s.badgeDone : s.badgeNeutral,
            ]}
          >
            <Text
              variant="headerCaption"
              numeric
              tone={badgeTone === 'tonal' ? 'tonal' : badgeTone === 'done' ? 'success' : 'secondary'}
              style={s.badgeText}
            >
              {badgeLabel}
            </Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.holdingRow,
    paddingVertical: t.space[3],
  },
  tplRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  remRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  ringPct: { color: t.colors.text, fontFamily: t.type.tag.font },
  badge: {
    height: t.size.tagMedium,
    paddingHorizontal: t.space[2.5],
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTonal: { backgroundColor: t.colors.tonal },
  badgeDone: { backgroundColor: t.colors.successSoft },
  badgeNeutral: { backgroundColor: t.colors.bg },
  badgeText: { fontFamily: t.type.tag.font },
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
}));
