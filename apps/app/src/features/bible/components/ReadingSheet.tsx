// Folha "Leitura" (Aa) fiel ao protótipo Main.dc.html: véu leve para ver o texto mudar atrás da folha, botões A−/A+
// (14..26 px), segmento tonal Compacto/Normal/Amplo, interruptor de números dos versículos e atalho para Traduções.
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, Icon, SegmentedControl, Sheet, Switch, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

import type { ReadingAdjust } from '../data/readingPrefs';
import { LINE_SPACE_LABELS, lineHeightPresetIndex, type LineSpaceIndex } from './readerLogic';

export interface ReadingSheetProps {
  visible: boolean;
  onClose(): void;
  reading: ReadingAdjust;
  translationName: string;
  onChange(patch: Partial<ReadingAdjust>): void;
  onReset(): void;
  onOpenTranslations(): void;
}

const SPACE_OPTIONS = [
  { value: '0', label: LINE_SPACE_LABELS[0] },
  { value: '1', label: LINE_SPACE_LABELS[1] },
  { value: '2', label: LINE_SPACE_LABELS[2] },
] as const;

export function ReadingSheet({
  visible,
  onClose,
  reading,
  translationName,
  onChange,
  onReset,
  onOpenTranslations,
}: ReadingSheetProps) {
  const s = useStyles();
  const t = useTheme();
  const r = t.reading;
  const spIdx = lineHeightPresetIndex(reading.lineHeight);
  const canDown = reading.fontSize > r.fontSize.min;
  const canUp = reading.fontSize < r.fontSize.max;

  return (
    <Sheet visible={visible} onClose={onClose} title="Leitura" aside="Muda na hora, atrás da folha" veil="light">
      <View style={s.body}>
        <View style={s.group}>
          <View style={s.row}>
            <Text variant="item" style={s.grow}>
              Tamanho do texto
            </Text>
            <StepButton
              label="Diminuir texto"
              size="sm"
              disabled={!canDown}
              onPress={() => onChange({ fontSize: Math.max(r.fontSize.min, reading.fontSize - r.fontSize.step) })}
            />
            <Text variant="item" numeric align="center" style={s.sizeValue}>
              {reading.fontSize} px
            </Text>
            <StepButton
              label="Aumentar texto"
              size="lg"
              disabled={!canUp}
              onPress={() => onChange({ fontSize: Math.min(r.fontSize.max, reading.fontSize + r.fontSize.step) })}
            />
          </View>

          <View style={s.divider} />

          <View style={s.segRow}>
            <Text variant="item">Espaço entre as linhas</Text>
            <SegmentedControl
              shape="toolbar"
              label="Espaço entre as linhas"
              value={String(spIdx) as '0' | '1' | '2'}
              onChange={(v) => {
                const next = Number(v) as LineSpaceIndex;
                onChange({ lineHeight: r.lineHeightPresets[next] });
              }}
              options={SPACE_OPTIONS}
            />
          </View>

          <View style={s.divider} />

          <View style={s.row}>
            <Text variant="item" style={s.grow}>
              Números dos versículos
            </Text>
            <Switch label="Números dos versículos" value={reading.verseNumbers} onChange={(verseNumbers) => onChange({ verseNumbers })} />
          </View>

          <View style={s.divider} />

          <TranslationRow name={translationName} onPress={onOpenTranslations} />
        </View>

        <View style={s.actions}>
          <Button label="Restaurar padrão" variant="secondary" onPress={onReset} grow />
          <Button label="Pronto" onPress={onClose} grow />
        </View>
      </View>
    </Sheet>
  );
}

function StepButton({ label, size, disabled, onPress }: { label: string; size: 'sm' | 'lg'; disabled: boolean; onPress(): void }) {
  const s = useStyles();
  const press = usePress(disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.stepBtn, disabled && s.disabled, press.style]}>
        <Text variant={size === 'sm' ? 'caption' : 'heading'} style={s.stepText}>
          A
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function TranslationRow({ name, onPress }: { name: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Tradução: ${name}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.row, press.style]}>
        <Text variant="item" style={s.grow}>
          Tradução
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1} style={s.trMeta}>
          {name}
        </Text>
        <Icon icon={ChevronRight} size={t.icon.small} color="textTertiary" />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space[4] },
  group: {
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.bg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
    minHeight: t.size.navRowTall,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2.5],
  },
  segRow: {
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3.5],
    gap: t.space[2.5],
  },
  divider: {
    height: t.hairline,
    backgroundColor: t.colors.hairline,
    marginLeft: t.space[4],
  },
  grow: { flex: 1, minWidth: t.space[0] },
  stepBtn: {
    width: t.size.readingStepBtn,
    height: t.size.readingStepBtn,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontFamily: t.type.emphasis.font },
  sizeValue: { width: t.space[12], fontFamily: t.type.emphasis.font },
  trMeta: { flexShrink: 1, maxWidth: '50%' },
  actions: { flexDirection: 'row', gap: t.space[3] },
  disabled: { opacity: t.opacity.disabled },
}));
