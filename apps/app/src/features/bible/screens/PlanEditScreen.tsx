// Criar ou editar um plano (protótipo Bíblia, 06/12/2026): cabeçalho de criação (X fecha sem salvar · título ·
// Salvar), nome, o que ler (modelo, grupos de livros ou sequência de trechos), Duração e Começa lado a lado, dias de
// leitura, o resumo (capítulos por dia e o término) e o lembrete. Na edição, a origem e o início ficam fixos e o
// resumo avisa se dias passados vão ficar perdidos.
import { PLAN_GROUPS, PLAN_TEMPLATES, chapterCount, dayLabel, expandPlanSource, planStatus, schedule, type PlanGroup, type PlanRule } from '@glife/domain/bible';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Bell, CalendarRange, Check } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { formatDateInput, parseDateInput } from '@/shared/lib/calendarInput';
import { errorText } from '@/shared/lib/errorText';
import { BackHeader, Button, Card, Chip, DateInput, EmptyState, Icon, Input, ListGroup, Screen, Slider, Switch, Text, TimeInput, WeekdayPicker, makeStyles, moduleColors, moduleHue, useTheme, useToast } from '@/shared/ui';

import { BibleScaffold } from '../components/BibleScaffold';

import { initialPlanContent, longDate, maskToWeekdays, nextHue, shortDate, weekdaysToMask } from '../components/planMath';
import { PlanRangesEditor, type DraftPlanRange } from '../components/PlanRangesEditor';
import { usePlansMaybe } from '../hooks/BibleData';
import { usePlanViews, type PlanView } from '../hooks/usePlanStatuses';

const PLANS_HREF = '/biblia/planos' as Href;
const ALL_DAYS = 0b1111111;
const DEFAULT_TIME = '06:30';
/** matiz do bloco do lembrete (como no protótipo) */
const REMINDER_HUE = 25;
type TemplateId = 'custom' | (typeof PLAN_TEMPLATES)[number]['id'];

export function PlanEditScreen() {
  const { modelo, id } = useLocalSearchParams<{ modelo?: string; id?: string }>();
  const { views, today, loading } = usePlanViews();
  const editing = id ? views.find((v) => v.plan.id === id) : undefined;
  if (id && !editing && loading) return <Screen header={<BackHeader title="Editar plano" fallback={PLANS_HREF} />}>{null}</Screen>;
  if (id && !editing)
    return (
      <Screen header={<BackHeader title="Plano" fallback={PLANS_HREF} />}>
        <EmptyState title="Plano não encontrado" message="Ele pode ter sido excluído." mood="pensando" />
      </Screen>
    );
  // a key recria o formulário quando o plano editado chega do banco
  return <PlanForm key={editing?.plan.id ?? modelo ?? 'novo'} editing={editing} template={modelo} views={views} today={today} />;
}

function PlanForm({ editing, template, views, today }: { editing: PlanView | undefined; template: string | undefined; views: PlanView[]; today: string }) {
  const s = useStyles();
  const toast = useToast();
  const repo = usePlansMaybe()?.repo;
  const t = useTheme();
  const first = initialPlanContent(template);

  const [tpl, setTpl] = useState<TemplateId>(first.template);
  const [sourceType, setSourceType] = useState<'groups' | 'ranges'>(first.sourceType);
  const [name, setName] = useState(editing?.plan.name ?? first.name);
  const [groups, setGroups] = useState<PlanGroup[]>(first.groups);
  const [draftRanges, setDraftRanges] = useState<DraftPlanRange[]>(first.ranges);
  const [rawDays, setDays] = useState<number | null>(editing?.plan.days ?? first.days);
  const [mask, setMask] = useState(editing ? weekdaysToMask(editing.plan.weekdays) : ALL_DAYS);
  const [start, setStart] = useState(today);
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
  const rule: PlanRule = useMemo(
    () => ({ ...source, days, weekdays: maskToWeekdays(mask), start_date: editing?.plan.start_date ?? start, pauses: editing?.plan.pauses ?? [] }),
    [source, days, mask, start, editing],
  );
  const valid = name.trim().length > 0 && !error && rawDays !== null && mask !== 0;
  const end = valid ? schedule(rule, today).at(-1)?.date : undefined;
  const newlyMissed = editing && valid ? planStatus(rule, editing.reads, today).missedDays.length - editing.status.missedDays.length : 0;

  const pickTemplate = (next: Exclude<TemplateId, 'custom'>) => {
    setTpl(next);
    setSourceType('groups');
    const t = PLAN_TEMPLATES.find((x) => x.id === next);
    if (t) {
      setName(t.name);
      setGroups([...t.groups]);
      setDays(t.days);
      setMask(ALL_DAYS);
    }
  };
  const toggleGroup = (g: PlanGroup) => {
    setTpl('custom');
    setGroups((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));
  };
  const pickCustom = () => {
    setTpl('custom');
    setSourceType('ranges');
    setDraftRanges((current) => current.length ? current : initialPlanContent().ranges);
    if (PLAN_TEMPLATES.some((item) => item.name === name)) setName(initialPlanContent().name);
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

  const pink = moduleColors(moduleHue.bible, t.scheme);
  const reminderColors = moduleColors(REMINDER_HUE, t.scheme);
  const save = <Button label="Salvar" size="sm" selfAlign="center" haptic loading={busy} disabled={!valid || busy || !repo} onPress={() => void submit()} />;

  return (
    <BibleScaffold title={editing ? 'Editar plano' : 'Novo plano'} origin={editing ? editing.plan.name : 'Planos'} modal fallback={PLANS_HREF} actions={save}>
      {!editing && (
        <View style={s.block}>
          <Text variant="caption" tone="secondary" style={s.label}>
            Começar de um modelo
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
            <Chip label="Personalizado" selected={tpl === 'custom'} onPress={pickCustom} />
            {PLAN_TEMPLATES.map((x) => (
              <Chip key={x.id} label={x.name} selected={tpl === x.id} onPress={() => pickTemplate(x.id)} />
            ))}
          </ScrollView>
        </View>
      )}
      <Input label="Nome do plano" value={name} onChangeText={setName} maxLength={60} />
      {!editing && (
        <View style={s.block}>
          <Text variant="caption" tone="secondary" style={s.label}>
            O que ler · {chapters} {chapters === 1 ? 'capítulo' : 'capítulos'}
          </Text>
          <View style={s.wrap}>
            <Chip label="Grupos de livros" size="sm" selected={sourceType === 'groups'} onPress={() => setSourceType('groups')} />
            <Chip label="Livros e capítulos" size="sm" selected={sourceType === 'ranges'} onPress={pickCustom} />
          </View>
          {sourceType === 'ranges' ? (
            <>
              <Text variant="small" tone="secondary">Monte a sua ordem de leitura. Por exemplo: Mateus 1 até Marcos 3, depois Gênesis 1 até Êxodo 5.</Text>
              <PlanRangesEditor ranges={draftRanges} onChange={setDraftRanges} />
              {error && draftRanges.length > 0 && draftRanges.every((range) => range.from && range.to) && (
                <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">{error}</Text>
              )}
            </>
          ) : (
            <View style={s.wrap}>
              {PLAN_GROUPS.map((g) => (
                <Chip key={g.code} icon={groups.includes(g.code) ? Check : undefined} label={`${g.name} · ${chapterCount([g.code])}`} selected={groups.includes(g.code)} onPress={() => toggleGroup(g.code)} />
              ))}
            </View>
          )}
        </View>
      )}
      {editing?.plan.ranges && (
        <View style={s.block}>
          <Text variant="caption" tone="secondary" style={s.label}>Sequência de trechos</Text>
          <ListGroup>
            {editing.plan.ranges.map(({ from, to }, i) => (
              <View key={from} style={s.range}>
                <Text variant="item">{i + 1}. {dayLabel([from])}{from !== to ? ` a ${dayLabel([to])}` : ''}</Text>
              </View>
            ))}
          </ListGroup>
        </View>
      )}
      <View style={s.block}>
        <View style={s.pair}>
          <View style={s.half}>
            <Input
              label="Duração (dias)"
              value={rawDays === null ? '' : String(days)}
              onChangeText={(value) => {
                const digits = value.replace(/\D/g, '');
                setDays(digits ? Math.max(1, Number(digits)) : null);
              }}
              keyboardType="number-pad"
              maxLength={4}
              editable={chapters > 0}
            />
          </View>
          <View style={s.half}>
            {editing ? (
              <Input label="Começou" value={shortDate(editing.plan.start_date)} readOnly />
            ) : (
              <DateInput
                label="Começa"
                value={formatDateInput(start)}
                onChange={(v) => {
                  const iso = parseDateInput(v);
                  if (iso) setStart(iso < today ? today : iso);
                }}
                hint={start === today ? 'Hoje' : undefined}
              />
            )}
          </View>
        </View>
        {maxDays > 1 && <Slider label="Ajustar duração" valueText={`${days} dias`} value={days} min={1} max={maxDays} step={1} onChange={setDays} />}
      </View>
      <View style={s.block}>
        <Text variant="caption" tone="secondary" style={s.label}>
          Dias de leitura
        </Text>
        <WeekdayPicker value={mask} onChange={setMask} />
      </View>

      <Card style={s.summary}>
        <View style={[s.block40, { backgroundColor: pink.soft }]}>
          <Icon icon={CalendarRange} size={t.icon.block} rawColor={pink.strong} />
        </View>
        <View style={s.grow} accessibilityLiveRegion="polite">
          <Text variant="emphasis" numeric>
            {valid ? perDay(chapters, days) : 'Escolha o que ler'}
          </Text>
          <Text variant="caption" tone="tertiary" numeric>
            {end ? `${chapters} capítulos · termina em ${longDate(end)}` : '—'}
          </Text>
          {newlyMissed > 0 && (
            <Text variant="caption" tone="warning">
              {newlyMissed} {newlyMissed === 1 ? 'dia passado vai ficar perdido' : 'dias passados vão ficar perdidos'} com essa mudança.
            </Text>
          )}
        </View>
      </Card>

      <ListGroup>
        <View style={s.reminder}>
          <View style={[s.block40, { backgroundColor: reminderColors.soft }]}>
            <Icon icon={Bell} size={t.icon.block} rawColor={reminderColors.strong} />
          </View>
          <View style={s.grow}>
            <Text variant="item">Lembrete diário</Text>
            <Text variant="caption" tone="tertiary">
              {reminder ? `Às ${reminder}, com o trecho do dia` : 'Desligado'}
            </Text>
          </View>
          <Switch label="Lembrete diário" value={reminder !== null} onChange={(on) => setReminder(on ? DEFAULT_TIME : null)} />
        </View>
        {reminder !== null && (
          <View style={s.time}>
            <TimeInput label="Horário" value={reminder} onChange={setReminder} />
          </View>
        )}
      </ListGroup>
    </BibleScaffold>
  );
}

/** "≈ 3 capítulos por dia" (resumo do novo plano). */
function perDay(chapters: number, days: number): string {
  const per = chapters / Math.max(1, days);
  if (per < 1) return `1 capítulo a cada ${Math.round(1 / per)} dias`;
  if (per === 1) return '1 capítulo por dia';
  const half = Math.round(per * 2) / 2;
  return `${Number.isInteger(per) ? '' : '≈ '}${String(half).replace('.', ',')} capítulos por dia`;
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space[2.5] },
  label: { paddingHorizontal: t.space[1], fontFamily: t.type.item.font },
  row: { gap: t.space[2] },
  range: { minHeight: t.size.listRowSmall, justifyContent: 'center', paddingVertical: t.space[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  pair: { flexDirection: 'row', gap: t.space[3] },
  half: { flex: 1, minWidth: t.space[0] },
  summary: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5] },
  block40: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.icon, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.listRow, paddingVertical: t.space[3] },
  time: { paddingBottom: t.space[3] },
}));
