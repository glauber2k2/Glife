// Tela "Novo plano" / "Editar plano" fiel ao protótipo Main.dc.html: sobe de baixo com CreateHeader (X · título ·
// Salvar), nome do plano, chips "O que ler · N capítulos" (grupos ou trechos personalizados), linha de 2 colunas
// Duração (dias) + Começa, cartão resumo ao vivo (ritmo + data de término + min/dia) e cartão de opções (lembrete
// diário com horário e dias da semana). "Dividir por tempo" fica escondido até a migração do banco hospedado.
import { PLAN_GROUPS, PLAN_TEMPLATES, chapterCount, dayLabel, expandPlanSource, planStatus, schedule, type PlanGroup, type PlanRule } from '@glife/domain/bible';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Bell, Check, Plus, Target } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { errorText } from '@/shared/lib/errorText';
import {
  Card,
  CreateHeader,
  EmptyState,
  Icon,
  Input,
  ListGroup,
  ModuleIcon,
  Screen,
  Switch,
  Text,
  TimeInput,
  WeekdayPicker,
  makeStyles,
  moduleHue,
  usePress,
  useTheme,
  useToast,
} from '@/shared/ui';

import { initialPlanContent, maskToWeekdays, nextHue, paceLabel, shortDate, startDate, weekdaysToMask, type StartOption } from '../components/planMath';
import { PlanRangesEditor, type DraftPlanRange } from '../components/PlanRangesEditor';
import { usePlansMaybe } from '../hooks/BibleData';
import { usePlanViews, type PlanView } from '../hooks/usePlanStatuses';

const PLANS_HREF = '/biblia/planos' as Href;
const ALL_DAYS = 0b1111111;
const DEFAULT_TIME = '07:00';
const START_ORDER: readonly StartOption[] = ['today', 'tomorrow', 'monday'];
const START_LABELS: Record<StartOption, string> = { today: 'Hoje', tomorrow: 'Amanhã', monday: 'Segunda' };

export function PlanEditScreen() {
  const { modelo, id } = useLocalSearchParams<{ modelo?: string; id?: string }>();
  const { views, today, loading } = usePlanViews();
  const editing = id ? views.find((v) => v.plan.id === id) : undefined;
  if (id && !editing && loading) {
    return (
      <Screen header={<CreateHeader title="Editar plano" onSave={() => {}} disabled fallback={PLANS_HREF} />}>
        {null}
      </Screen>
    );
  }
  if (id && !editing) {
    return (
      <Screen header={<CreateHeader title="Plano" onSave={() => {}} disabled fallback={PLANS_HREF} />}>
        <EmptyState title="Plano não encontrado" message="Ele pode ter sido excluído." mood="pensando" />
      </Screen>
    );
  }
  return <PlanForm key={editing?.plan.id ?? modelo ?? 'novo'} editing={editing} template={modelo} views={views} today={today} />;
}

function PlanForm({ editing, template, views, today }: { editing: PlanView | undefined; template: string | undefined; views: PlanView[]; today: string }) {
  const s = useStyles();
  const toast = useToast();
  const repo = usePlansMaybe()?.repo;
  const start = initialPlanContent(template);

  // Ao abrir "Criar plano" direto, começa pelos grupos (padrão rápido do protótipo: Cartas de Paulo ou modelo escolhido).
  const initialMode: 'groups' | 'ranges' = template === 'custom' ? 'ranges' : 'groups';
  const initialGroups: PlanGroup[] = start.groups.length ? start.groups : ['paulo'];
  const initialName = editing?.plan.name ?? (template ? start.name : 'Cartas de Paulo');

  const [sourceType, setSourceType] = useState<'groups' | 'ranges'>(initialMode);
  const [name, setName] = useState(initialName);
  const [groups, setGroups] = useState<PlanGroup[]>(initialGroups);
  const [draftRanges, setDraftRanges] = useState<DraftPlanRange[]>(start.ranges.length ? start.ranges : [{ id: 1, from: '', to: '' }]);
  const [rawDays, setDays] = useState<number | null>(editing?.plan.days ?? start.days);
  const [mask, setMask] = useState(editing ? weekdaysToMask(editing.plan.weekdays) : ALL_DAYS);
  const [when, setWhen] = useState<StartOption>('today');
  const [reminder, setReminder] = useState<string | null>(editing ? editing.plan.reminder_time : DEFAULT_TIME);
  const [busy, setBusy] = useState(false);

  const source = useMemo(() => {
    if (editing) return { groups: editing.plan.groups, ranges: editing.plan.ranges };
    return sourceType === 'ranges'
      ? { groups: [], ranges: draftRanges.map(({ from, to }) => ({ from, to })) }
      : { groups, ranges: null };
  }, [editing, sourceType, groups, draftRanges]);

  const { refs, error } = useMemo(() => expandPlanSource(source), [source]);
  const chapters = refs.length;
  const maxDays = Math.max(1, chapters);
  const days = Math.min(rawDays ?? 1, maxDays);
  const resolvedStart = editing?.plan.start_date ?? startDate(when, today);

  const rule: PlanRule = useMemo(
    () => ({ ...source, days, weekdays: maskToWeekdays(mask), start_date: resolvedStart, pauses: editing?.plan.pauses ?? [] }),
    [source, days, mask, resolvedStart, editing],
  );
  const valid = name.trim().length > 0 && !error && rawDays !== null && mask !== 0;
  const end = valid ? schedule(rule, today).at(-1)?.date : undefined;
  const newlyMissed = editing && valid ? planStatus(rule, editing.reads, today).missedDays.length - editing.status.missedDays.length : 0;
  const minutesPerDay = chapters > 0 ? Math.max(3, Math.round((chapters / days) * 5)) : 0;

  const dirty = editing
    ? name !== editing.plan.name ||
      rawDays !== editing.plan.days ||
      mask !== weekdaysToMask(editing.plan.weekdays) ||
      reminder !== editing.plan.reminder_time
    : name !== initialName || rawDays !== start.days || when !== 'today';

  const toggleGroup = (g: PlanGroup) => {
    setSourceType('groups');
    setGroups((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));
  };

  const cycleStart = () => {
    const idx = START_ORDER.indexOf(when);
    setWhen(START_ORDER[(idx + 1) % START_ORDER.length]!);
  };

  const submit = async () => {
    if (!repo || !valid) return;
    setBusy(true);
    try {
      const weekdays = [...rule.weekdays];
      if (editing) {
        await repo.update(editing.plan.id, { name: name.trim(), days, weekdays, reminder_time: reminder });
        toast({ message: 'Plano salvo' });
        router.back();
      } else {
        const hue = nextHue(views.filter((v) => !v.done).map((v) => v.plan.color_hue));
        const p = await repo.create({ ...source, name: name.trim(), days, weekdays, start_date: rule.start_date, reminder_time: reminder, color_hue: hue });
        toast({ message: `Plano “${p.name}” criado` });
        router.replace(`/biblia/planos/${p.id}` as Href);
      }
    } catch (e) {
      toast({ message: `Não deu para salvar o plano: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={
        <CreateHeader
          title={editing ? 'Editar plano' : 'Novo plano'}
          onSave={() => void submit()}
          saving={busy}
          disabled={!valid || busy || !repo}
          dirty={dirty}
          fallback={PLANS_HREF}
        />
      }
    >
      <Input label="Nome do plano" value={name} onChangeText={setName} maxLength={60} />

      {!editing && (
        <View style={s.block}>
          <Text variant="caption" tone="secondary" style={s.fieldLabel}>
            O que ler · {chapters} {chapters === 1 ? 'capítulo' : 'capítulos'}
          </Text>
          <View style={s.chipsWrap}>
            {PLAN_GROUPS.map((g) => (
              <SelectableGroupChip
                key={g.code}
                label={g.name}
                selected={sourceType === 'groups' && groups.includes(g.code)}
                onPress={() => toggleGroup(g.code)}
              />
            ))}
            <OutlineChip
              label={sourceType === 'ranges' ? 'Usar grupos' : 'Escolher trechos'}
              onPress={() => {
                if (sourceType === 'ranges') setSourceType('groups');
                else setSourceType('ranges');
              }}
            />
          </View>
          {sourceType === 'ranges' && (
            <View style={s.rangesWrap}>
              <Text variant="small" tone="tertiary">
                Monte a ordem exata de livros e capítulos (ex.: Mateus 1 a Marcos 3).
              </Text>
              <PlanRangesEditor ranges={draftRanges} onChange={setDraftRanges} />
              {error && draftRanges.length > 0 && draftRanges.every((r) => r.from && r.to) && (
                <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
                  {error}
                </Text>
              )}
            </View>
          )}
        </View>
      )}

      {editing?.plan.ranges && (
        <View style={s.block}>
          <Text variant="caption" tone="secondary" style={s.fieldLabel}>
            Sequência de trechos
          </Text>
          <ListGroup>
            {editing.plan.ranges.map(({ from, to }, i) => (
              <View key={from} style={s.rangeRow}>
                <Text variant="item">
                  {i + 1}. {dayLabel([from])}
                  {from !== to ? ` a ${dayLabel([to])}` : ''}
                </Text>
              </View>
            ))}
          </ListGroup>
        </View>
      )}

      <View style={s.twoCol}>
        <View style={s.colHalf}>
          <Input
            label="Duração (dias)"
            value={rawDays === null ? '' : String(days)}
            onChangeText={(value) => {
              const digits = value.replace(/\D/g, '').slice(0, 4);
              setDays(digits ? Math.max(1, Number(digits)) : null);
            }}
            keyboardType="number-pad"
            maxLength={4}
            editable={chapters > 0}
          />
        </View>
        <View style={s.colHalf}>
          <StartPickerCard
            label="Começa"
            value={editing ? shortDate(editing.plan.start_date) : `${START_LABELS[when]} · ${shortDate(resolvedStart)}`}
            disabled={!!editing}
            onPress={cycleStart}
          />
        </View>
      </View>

      <Card>
        <View style={s.summaryRow} accessibilityLiveRegion="polite">
          <ModuleIcon icon={Target} hue={moduleHue.bible} />
          <View style={s.grow}>
            <Text variant="emphasis" numeric>
              {chapters > 0 && valid ? paceLabel(chapters, days) : 'Escolha ao menos um livro'}
            </Text>
            <Text variant="caption" tone="tertiary" numeric>
              {end ? `Termina em ${shortDate(end)} · cerca de ${minutesPerDay} min por dia` : 'Defina os livros e a duração'}
            </Text>
          </View>
        </View>
        {newlyMissed > 0 && (
          <Text variant="caption" tone="warning" style={s.missedWarn}>
            {newlyMissed} {newlyMissed === 1 ? 'dia passado vai ficar perdido' : 'dias passados vão ficar perdidos'} com essa mudança.
          </Text>
        )}
      </Card>

      <ListGroup>
        <View style={s.optRow}>
          <ModuleIcon icon={Bell} hue={moduleHue.agenda} />
          <View style={s.grow}>
            <Text variant="item">Lembrete diário</Text>
            <Text variant="caption" tone="tertiary">
              {reminder ? `Às ${reminder}, com o trecho do dia` : 'Desligado'}
            </Text>
          </View>
          <Switch label="Lembrete diário" value={reminder !== null} onChange={(on) => setReminder(on ? DEFAULT_TIME : null)} />
        </View>
        {reminder !== null && (
          <View style={s.extraField}>
            <TimeInput label="Horário do lembrete" value={reminder} onChange={setReminder} />
          </View>
        )}
        <View style={s.extraField}>
          <Text variant="caption" tone="tertiary">
            Dias da semana
          </Text>
          <WeekdayPicker value={mask} onChange={setMask} />
        </View>
      </ListGroup>
    </Screen>
  );
}

function SelectableGroupChip({ label, selected, onPress }: { label: string; selected: boolean; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.groupChip, selected && s.groupChipOn, press.style]}>
        {/* Espaço do check sempre reservado: marcar não mexe no layout */}
        <View style={{ opacity: selected ? t.opacity.full : t.opacity.hidden }}>
          <Icon icon={Check} size={t.icon.tiny} color="tonalInk" />
        </View>
        <Text variant="chip" tone={selected ? 'tonal' : 'secondary'}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function OutlineChip({ label, onPress }: { label: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.outlineChip, press.style]}>
        <Icon icon={Plus} size={t.icon.tiny} color="accentInk" />
        <Text variant="chip" tone="accent">
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function StartPickerCard({ label, value, disabled, onPress }: { label: string; value: string; disabled: boolean; onPress(): void }) {
  const s = useStyles();
  const press = usePress(disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.startCard, disabled && s.disabled, press.style]}>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {label}
        </Text>
        <Text variant="item" numberOfLines={1}>
          {value}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export const PLAN_TEMPLATE_CHAPTERS = PLAN_TEMPLATES.map((tpl) => ({ id: tpl.id, chapters: chapterCount(tpl.groups) }));

const useStyles = makeStyles((t) => ({
  block: { gap: t.space[2.5] },
  fieldLabel: { paddingHorizontal: t.space[1] },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  groupChip: {
    height: t.size.shortcutIcon,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.segment,
    backgroundColor: t.colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
  },
  groupChipOn: { backgroundColor: t.colors.tonal },
  outlineChip: {
    height: t.size.shortcutIcon,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.segment,
    borderWidth: t.size.radioBorder,
    borderColor: t.colors.tonal,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
  },
  rangesWrap: { gap: t.space[3], marginTop: t.space[1] },
  rangeRow: { minHeight: t.size.listRowSmall, justifyContent: 'center', paddingVertical: t.space[2] },
  twoCol: { flexDirection: 'row', gap: t.space[3] },
  colHalf: { flex: 1, minWidth: t.space[0] },
  startCard: {
    height: t.size.field,
    borderRadius: t.radius.field,
    backgroundColor: t.colors.card,
    paddingHorizontal: t.space[3.5],
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.hairline,
  },
  disabled: { opacity: t.opacity.disabled },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5] },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  missedWarn: { marginTop: t.space[2] },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  extraField: { paddingVertical: t.space[3], gap: t.space[2.5] },
}));
