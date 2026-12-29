// Peças visuais antigas das telas de Finanças que seguem em uso: deslize do mês, bloco, contagem do valor, rádio,
// campo de dinheiro e campo de data (o resto foi para o kit do protótipo v2).
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Animated, { FadeIn, Keyframe, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { Button, DateInput, IconButton, Input, Radio, SurfaceProvider, Text, makeStyles, useInListGroup, useReduceMotion, useTheme, usePaneGap } from '@/shared/ui';

import { useMoneyVisibility } from '@/shared/lib/MoneyVisibility';
import { digitsToCents, moneyInputText } from './format';
import { formatDateInput, parseDateInput } from '@/shared/lib/calendarInput';

// ---------- Seletor de mês / fatura ----------

/** Conteúdo do mês: ao trocar, entra deslizando 32 px do lado da seta (no web só esmaece). */
export function MonthSlide({ id, direction, children }: { id: string; direction: number; children: ReactNode }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const gap = usePaneGap();
  // O primeiro mês não desliza (a tela já entra em cascata); só as trocas.
  const [firstId] = useState(id);
  const entering =
    reduceMotion || id === firstId
      ? undefined
      : Platform.OS === 'web'
        ? FadeIn.duration(t.motion.standard)
        : new Keyframe({
            0: {
              opacity: 0,
              transform: [{ translateX: direction * t.space[8] }],
            },
            100: { opacity: 1, transform: [{ translateX: 0 }] },
          }).duration(t.motion.standard);
  return (
    <Animated.View key={id} entering={entering} style={{ flexGrow: 1, gap }}>
      {children}
    </Animated.View>
  );
}

// ---------- Linhas ----------

/** Bloco do Cobalto: cartão branco r24 com título e conteúdo. `divider={false}` deixa o bloco sem cartão. */
export function Block({ children, divider = true, gap }: { children: ReactNode; divider?: boolean; gap?: number }) {
  const s = useStyles();
  if (!divider) return <View style={[s.bare, gap !== undefined && { gap }]}>{children}</View>;
  return (
    <SurfaceProvider value="card">
      <View style={[s.block, gap !== undefined && { gap }]}>{children}</View>
    </SurfaceProvider>
  );
}

// ---------- Orçamento ----------

// ---------- Número que conta ----------

/** Conta do valor anterior até o novo (com "reduzir movimento", troca direto). */
export function useCountUp(value: number, start?: number, duration?: number): number {
  const t = useTheme();
  const ms = duration ?? t.motion.emphasis;
  const reduceMotion = useReduceMotion();
  const { hidden } = useMoneyVisibility();
  const [shown, setShown] = useState(start ?? value);
  const from = useRef(start ?? value);
  useEffect(() => {
    if (reduceMotion || hidden) {
      from.current = value;
      return;
    }
    const start = from.current;
    const t0 = Date.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      const e = 1 - (1 - k) ** 3;
      const v = Math.round(start + (value - start) * e);
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduceMotion, hidden, ms]);
  return reduceMotion || hidden ? value : shown;
}

// ---------- Teclado e campos ----------

/** Campo de dinheiro: digita só números, mostra "R$ 1.234,56". */
export function MoneyField({
  label,
  cents,
  onChange,
  large,
  hint,
  allowNegative,
  negative,
  onNegativeChange,
  placeholder,
  autoFocus,
}: {
  label: string;
  cents: number | null;
  onChange: (cents: number | null) => void;
  large?: boolean;
  hint?: string;
  allowNegative?: boolean;
  negative?: boolean;
  onNegativeChange?: (negative: boolean) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const s = useStyles();
  // Campo de digitação: nunca mascarado.
  const text = moneyInputText(cents, negative);
  return (
    <Input
      label={label}
      hint={hint}
      value={text}
      placeholder={placeholder ?? 'R$ 0,00'}
      autoFocus={autoFocus}
      keyboardType="number-pad"
      inputMode="numeric"
      style={large ? s.largeField : s.numericField}
      onChangeText={(v) => {
        if (allowNegative) onNegativeChange?.(/^\s*[-−]/.test(v));
        const c = digitsToCents(v);
        onChange(v.replace(/\D/g, '') === '' ? null : c);
      }}
    />
  );
}

/** Campo de dia do mês (1 a 31). */
export function DayField({
  label,
  value,
  onChange,
  max = 31,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  max?: number;
  hint?: string;
}) {
  const s = useStyles();
  return (
    <Input
      label={label}
      hint={hint}
      value={value === null ? '' : String(value)}
      keyboardType="number-pad"
      inputMode="numeric"
      maxLength={String(max).length}
      style={s.numericField}
      onChangeText={(v) => {
        const n = Number(v.replace(/\D/g, ''));
        onChange(v.replace(/\D/g, '') === '' ? null : Math.min(max, Math.max(1, n)));
      }}
    />
  );
}

/** Finanças falam em data ISO; o campo compartilhado abre o seletor da plataforma. `hint`: "Hoje", "Ontem"… */
export function DateRow({ label = 'Data', date, hint, onChange }: {
  label?: string;
  date: string;
  hint?: string;
  onChange: (d: string) => void;
}) {
  return <DateInput label={label} hint={hint} value={formatDateInput(date)} onChange={(value) => {
    const iso = parseDateInput(value);
    if (iso) onChange(iso);
  }} />;
}

/** Seletor de categoria sem nenhuma ativa daquele tipo: avisa e leva a criar uma. */
export function NoCategoriesNote({ kind, onCreate }: { kind: 'expense' | 'income'; onCreate: () => void }) {
  const s = useStyles();
  return (
    <View style={s.noCats}>
      <Text variant="small" tone="tertiary" style={s.rowText}>
        {kind === 'income' ? 'Nenhuma categoria de receita ativa.' : 'Nenhuma categoria de gasto ativa.'}
      </Text>
      <Button selfAlign="center" label="Criar categoria" variant="secondary" size="sm" onPress={onCreate} />
    </View>
  );
}

/** Modo "Ordenar": subir e descer a linha (no lugar de arrastar). As pontas ficam apagadas, sem mudar a largura. */
export function OrderArrows({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (delta: -1 | 1) => void }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.arrows}>
      <IconButton
        icon={ChevronUp}
        label={`Subir ${name}`}
        variant="soft"
        size={t.size.iconButtonSmall}
        color="textSecondary"
        disabled={first}
        onPress={() => onMove(-1)}
      />
      <IconButton
        icon={ChevronDown}
        label={`Descer ${name}`}
        variant="soft"
        size={t.size.iconButtonSmall}
        color="textSecondary"
        disabled={last}
        onPress={() => onMove(1)}
      />
    </View>
  );
}

/** Linha que pisca de leve no tom de sucesso quando `flash` muda (ex.: saldo ajustado). */
export function FlashRow({ flash, children }: { flash: number; children: ReactNode }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const k = useSharedValue(0);
  useEffect(() => {
    if (!flash) return;
    const half = reduceMotion ? t.motion.reduced : t.motion.emphasis;
    k.set(withSequence(withTiming(t.opacity.full, { duration: half }), withTiming(t.opacity.hidden, { duration: half })));
  }, [flash, reduceMotion, k, t.motion.reduced, t.motion.emphasis, t.opacity.full, t.opacity.hidden]);
  const style = useAnimatedStyle(() => ({ opacity: k.get() }));
  return (
    <View>
      <Animated.View pointerEvents="none" style={[s.flash, style]} />
      {children}
    </View>
  );
}

/** Opção de rádio em linha (folhas de escolha e "Este cartão já está em uso?"). */
export function RadioRow({ title, sub, selected, onPress }: { title: string; sub?: string; selected: boolean; onPress: () => void }) {
  const s = useStyles();
  const inGroup = useInListGroup();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [s.radioRow, !inGroup && s.rowDivider, pressed && s.pressed]}
    >
      <View style={s.rowText}>
        <Text variant="item">{title}</Text>
        {sub ? (
          <Text variant="small" tone="tertiary" numeric>
            {sub}
          </Text>
        ) : null}
      </View>
      <Radio selected={selected} />
    </Pressable>
  );
}

/** Linha com texto e interruptor (É previsto · Repetir). */
export function SwitchRow({ title, sub, control }: { title: string; sub: string; control: ReactNode }) {
  const s = useStyles();
  const inGroup = useInListGroup();
  return (
    <View style={[s.switchRow, !inGroup && s.rowDivider]}>
      <View style={s.rowText}>
        <Text variant="item">{title}</Text>
        <Text variant="caption" tone="tertiary">
          {sub}
        </Text>
      </View>
      {control}
    </View>
  );
}

/** Linha de contagem "− 1 +" (A cada N). */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
}) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.counter} accessibilityLabel={label}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Menos"
        onPress={() => onChange(Math.max(min, value - 1))}
        style={s.counterBtn}
      >
        <Text tone="secondary" style={s.counterSign}>
          −
        </Text>
      </Pressable>
      <Text numeric style={[s.medium, s.counterValue, { minWidth: t.space[6] }]} align="center">
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mais"
        onPress={() => onChange(Math.min(max, value + 1))}
        style={s.counterBtn}
      >
        <Text tone="secondary" style={s.counterSign}>
          +
        </Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: {
    backgroundColor: t.colors.card,
    borderRadius: t.radius.card,
    paddingHorizontal: t.space[4],
    paddingTop: t.space[4],
    paddingBottom: t.space[2],
    gap: t.space[1],
  },
  bare: { gap: t.space[1] },
  rowDivider: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  rowText: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  medium: { fontFamily: t.type.chip.font },
  pressed: { opacity: t.opacity.pressed },
  numericField: { fontVariant: ['tabular-nums'] },
  largeField: {
    fontVariant: ['tabular-nums'],
    fontFamily: t.type.amountField.font,
    fontSize: t.type.amountField.fontSize,
    letterSpacing: t.type.amountField.letterSpacing,
    lineHeight: t.type.amountField.lineHeight,
    minHeight: t.size.fieldLarge,
    paddingTop: t.space[6],
  },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3] + t.space[0.5],
    minHeight: t.size.navRow,
    paddingVertical: t.space[3],
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.navRow,
    paddingVertical: t.space[2],
  },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    height: t.size.buttonSmall + t.space[1],
    backgroundColor: t.colors.bg,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[1],
  },
  counterBtn: {
    width: t.size.pill,
    height: t.size.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: t.radius.full,
  },
  counterSign: { fontSize: t.type.heading.fontSize },
  arrows: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  noCats: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.buttonSmall },
  flash: {
    position: 'absolute',
    top: t.space[0],
    bottom: t.space[0],
    left: -t.space[2],
    right: -t.space[2],
    borderRadius: t.radius.field,
    backgroundColor: t.colors.successSoft,
  },
  counterValue: {},
}));
