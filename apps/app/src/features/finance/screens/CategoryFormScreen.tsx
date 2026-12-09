// Categoria (protótipo v2, `is.categoria`): prévia, nome, tipo, cor (8 bolinhas), ícone (grade de 6) e orçamento mensal.
// A prévia mostra o chip como vai aparecer nos lançamentos e pula com uma mola curta ao trocar ícone ou cor.
// Orçamento a partir do mês atual; zero tira a categoria do bloco de orçamento. Arquivar em vez de excluir.
import { budgetFor, monthOf, type Category, type CategoryColor, type CategoryKind } from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import { Archive, ArchiveRestore, ChartColumn, Check, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import {
  BackHeader,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  Input,
  ModuleIcon,
  OverflowMenu,
  Reveal,
  Screen,
  SectionHeader,
  SegmentedControl,
  Text,
  type OverflowMenuItem,
  makeStyles,
  moduleColors,
  resolveSpring,
  useReduceMotion,
  useTheme,
  useToast,
} from '@/shared/ui';

import { categoryHue, categoryIcon } from '../components/categories';
import {
  CATEGORY_COLOR_CHOICES,
  CATEGORY_ICON_CHOICES,
  CATEGORY_ICON_NAMES,
  CATEGORY_NAME_LIMIT,
  categoryFormFrom,
  emptyCategoryForm,
  readCategoryForm,
  type CategoryForm,
} from '../components/categoryForm';
import { failureReason } from '../components/errors';
import { todayIso } from '../components/format';
import { InfoNote } from '../components/kit';
import { MoneyField } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { goBackOr } from '@/shared/navigation/backNavigation';

const KINDS = [
  { value: 'expense', label: 'Gasto' },
  { value: 'income', label: 'Receita' },
] as const;

const COLOR_NAMES: Record<CategoryColor, string> = {
  slate: 'Ardósia',
  steel: 'Aço',
  sage: 'Sálvia',
  sand: 'Areia',
  clay: 'Argila',
  rose: 'Rosa',
  plum: 'Ameixa',
  teal: 'Azul-petróleo',
};

export function CategoryFormScreen() {
  const { id, tipo } = useLocalSearchParams<{ id: string; tipo?: string }>();
  const { data } = useFinance();
  if (!data) return <Screen>{null}</Screen>;
  const isNew = id === 'novo';
  const category = isNew ? null : (data.categories.find((c) => c.id === id && c.deleted_at === null) ?? null);
  if (!isNew && !category) {
    return (
      <Screen header={<BackHeader title="Categoria" fallback="/financas/categorias" />}>
        <EmptyState title="Não encontrada" message="Esta categoria não existe mais." mood="pensando" />
      </Screen>
    );
  }
  return <CategoryEditor key={id} category={category} initialKind={tipo === 'income' ? 'income' : 'expense'} />;
}

function CategoryEditor({ category, initialKind }: { category: Category | null; initialKind: CategoryKind }) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const month = monthOf(todayIso());
  const { data } = useFinance();
  const { saveCategory, archiveCategory, unarchiveCategory } = useFinanceActions();
  const currentBudget = category ? budgetFor(category.id, month, data?.budgets ?? []) : null;
  const [form, setForm] = useState<CategoryForm>(() => (category ? categoryFormFrom(category, currentBudget) : emptyCategoryForm(initialKind)));
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<CategoryForm>) => setForm((f) => ({ ...f, ...patch }));

  // Tipo fixo quando já há lançamentos ou recorrências: mudar deixaria o histórico incoerente.
  const used =
    !!category &&
    ((data?.transactions ?? []).some((tx) => tx.deleted_at === null && tx.category_id === category.id) ||
      (data?.rules ?? []).some((r) => r.deleted_at === null && r.category_id === category.id));

  const back = () => {
    goBackOr('/financas/categorias');
  };

  const save = async () => {
    const read = readCategoryForm(form);
    if (!read.ok) {
      toast({ message: read.error });
      return;
    }
    setSaving(true);
    try {
      await saveCategory(category?.id ?? null, read.value, month);
      toast({ message: 'Categoria salva' });
      back();
    } catch (e) {
      console.warn('Falha ao salvar a categoria', e);
      toast({ message: `Não foi possível salvar: ${failureReason(e, 'confira o nome e o valor.')}` });
    } finally {
      setSaving(false);
    }
  };

  const reactivate = async () => {
    if (!category) return;
    try {
      await unarchiveCategory(category.id);
      toast({ message: 'Categoria de volta às escolhas' });
    } catch (e) {
      console.warn('Falha ao reativar a categoria', e);
      toast({ message: `Não foi possível reativar: ${failureReason(e)}` });
    }
  };

  const archive = async () => {
    if (!category) return;
    try {
      const undo = await archiveCategory(category.id);
      toast({
        message: 'Categoria arquivada · o histórico continua',
        icon: Archive,
        actionLabel: 'Desfazer',
        onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)),
      });
      back();
    } catch (e) {
      console.warn('Falha ao arquivar a categoria', e);
      toast({ message: `Não foi possível arquivar: ${failureReason(e)}` });
    }
  };

  const menu: OverflowMenuItem[] = category
    ? [
        {
          label: 'Ver gráfico',
          icon: ChartColumn,
          onPress: () => router.push({ pathname: '/financas/grafico/[categoria]', params: { categoria: category.id } }),
        },
        category.archived
          ? { label: 'Reativar categoria', icon: ArchiveRestore, onPress: () => void reactivate(), separated: true }
          : { label: 'Arquivar categoria', icon: Archive, onPress: () => void archive(), separated: true, destructive: true },
      ]
    : [];
  const strongOf = (color: CategoryColor) => moduleColors(categoryHue(color)!, t.scheme);

  return (
    <Screen
      header={
        <BackHeader
          title={category ? 'Editar categoria' : 'Nova categoria'}
          subtitle="Categoria"
          left={<IconButton icon={X} label="Fechar" onPress={back} />}
          right={menu.length ? <OverflowMenu label="Mais opções da categoria" items={menu} /> : undefined}
        />
      }
      footer={<Button label="Salvar" fullWidth haptic loading={saving} disabled={!form.name.trim()} onPress={() => void save()} />}
    >
      <Reveal>
        <Preview name={form.name.trim() || 'Nome da categoria'} kind={form.kind} icon={form.icon} color={form.color} />

        <Card>
          <View style={s.form}>
            <Input label="Nome" value={form.name} onChangeText={(name) => set({ name })} placeholder="Ex.: Viagens" maxLength={CATEGORY_NAME_LIMIT} />
            <View style={s.field}>
              <Text variant="label" tone="secondary">
                Tipo
              </Text>
              {used ? (
                <Text variant="small" tone="secondary">
                  {`${form.kind === 'income' ? 'Receita' : 'Gasto'} · já tem lançamentos, o tipo não muda.`}
                </Text>
              ) : (
                <SegmentedControl label="Tipo" options={KINDS} value={form.kind} onChange={(kind) => set({ kind })} />
              )}
            </View>
          </View>
        </Card>

        <View style={s.block}>
          <SectionHeader title="Cor" />
          <Card>
            <View style={s.colors}>
              {CATEGORY_COLOR_CHOICES.map((color) => {
                const on = form.color === color;
                const c = strongOf(color);
                return (
                  <View key={color} style={s.colorCell}>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`Cor ${COLOR_NAMES[color]}`}
                      onPress={() => set({ color })}
                      style={({ pressed }) => [
                        s.dot,
                        { backgroundColor: c.strong, boxShadow: `0px 0px 0px ${t.field.ring}px ${t.colors.card}, 0px 0px 0px ${t.field.ring * 2}px ${on ? c.strong : 'transparent'}` },
                        pressed && s.pressed,
                      ]}
                    >
                      <View style={!on && s.hidden}>
                        <Icon icon={Check} size={t.icon.tiny} color="onAccent" />
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </Card>
        </View>

        <View style={s.block}>
          <SectionHeader title="Ícone" />
          <Card>
            <View style={s.icons}>
              {CATEGORY_ICON_CHOICES.map((name) => {
                const on = form.icon === name;
                const c = strongOf(form.color);
                return (
                  <View key={name} style={s.iconCell}>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`Ícone ${CATEGORY_ICON_NAMES[name]}`}
                      onPress={() => set({ icon: name })}
                      style={({ pressed }) => [s.iconBtn, { backgroundColor: on ? c.soft : t.colors.bg }, pressed && s.pressed]}
                    >
                      <Icon icon={categoryIcon(name)} size={t.icon.small + t.space[0.5]} color="textSecondary" rawColor={on ? c.strong : undefined} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </Card>
        </View>

        {form.kind === 'expense' && (
          <Card>
            <MoneyField
              label="Orçamento mensal"
              cents={form.budgetCents}
              onChange={(budgetCents) => set({ budgetCents })}
              hint="Opcional, vale a partir deste mês. Zero tira a categoria do orçamento."
            />
          </Card>
        )}

        {category?.archived && <InfoNote>Categoria arquivada: fora das escolhas, mas os lançamentos antigos continuam com ela.</InfoNote>}
      </Reveal>
    </Screen>
  );
}

/** Prévia: bloco grande de ícone, nome e tipo; ícone e cor pulam com uma mola curta ao mudar. */
function Preview({ name, kind, icon, color }: { name: string; kind: CategoryKind; icon: string; color: CategoryColor }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue<number>(t.pressScale.rest);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const spring = resolveSpring('tap', reduceMotion);
    if (!spring) return;
    scale.set(withSequence(withTiming(t.pressScale.pop, { duration: t.motion.press }), withSpring(t.pressScale.rest, spring)));
  }, [icon, color, reduceMotion, scale, t.pressScale.pop, t.pressScale.rest, t.motion.press]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Card>
      <View style={s.preview} accessibilityLabel={`Prévia: ${name}`}>
        <Animated.View style={style}>
          <ModuleIcon icon={categoryIcon(icon)} module="finance" hue={categoryHue(color)} size="lg" />
        </Animated.View>
        <Text variant="title" numberOfLines={1} style={s.center}>
          {name}
        </Text>
        <Text variant="micro" tone="tertiary">
          {kind === 'income' ? 'Categoria de receita' : 'Categoria de gasto'}
        </Text>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space[4] },
  field: { gap: t.space[2] },
  block: { gap: t.space[3] },
  colors: { flexDirection: 'row', marginHorizontal: -t.space[1] },
  colorCell: { flex: 1, aspectRatio: 1, padding: t.space[1] },
  dot: { flex: 1, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center' },
  icons: { flexDirection: 'row', flexWrap: 'wrap', margin: -t.space[1] },
  iconCell: { width: `${100 / 6}%`, aspectRatio: 1, padding: t.space[1] },
  iconBtn: { flex: 1, borderRadius: t.radius.icon, alignItems: 'center', justifyContent: 'center' },
  hidden: { opacity: 0 },
  pressed: { opacity: t.opacity.pressed },
  preview: { alignItems: 'center', gap: t.space[2.5], paddingVertical: t.space[1] },
  center: { textAlign: 'center' },
}));
