// Folha "Leitura" (Aa, protótipo Bíblia, 06/12/2026): tamanho do texto (A · N px · A), espaço entre as linhas
// (Compacto · Normal · Amplo), números dos versículos e a tradução, num grupo cinza; "Restaurar padrão" e "Pronto".
// O véu é claro: o texto atrás muda na hora.
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, Icon, SegmentedControl, Sheet, Switch, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

import type { ReadingAdjust } from '../data/readingPrefs';
import { lineHeightPreset } from './readerChrome';

export function ReadingSheet({
  visible,
  onClose,
  reading,
  onChange,
  onReset,
  translation,
  onTranslation,
}: {
  visible: boolean;
  onClose(): void;
  reading: ReadingAdjust;
  onChange(patch: Partial<ReadingAdjust>): void;
  onReset(): void;
  /** nome da tradução em uso */
  translation: string;
  onTranslation(): void;
}) {
  const s = useStyles();
  const t = useTheme();
  const r = t.reading;
  const presets = r.lineHeightPresets;
  const size = (step: number) => onChange({ fontSize: Math.min(r.fontSize.max, Math.max(r.fontSize.min, reading.fontSize + step)) });
  return (
    <Sheet visible={visible} onClose={onClose} title="Leitura" subtitle="Muda na hora, atrás da folha" veil="light">
      <View style={s.body}>
        <View style={s.group}>
          <View style={s.row}>
            <Text variant="item" style={s.grow}>
              Tamanho do texto
            </Text>
            <View style={s.stepper}>
              <AButton big={false} label="Diminuir texto" disabled={reading.fontSize <= r.fontSize.min} onPress={() => size(-r.fontSize.step)} />
              <Text variant="amount" numeric align="center" style={s.size} accessibilityLiveRegion="polite">
                {reading.fontSize} px
              </Text>
              <AButton big label="Aumentar texto" disabled={reading.fontSize >= r.fontSize.max} onPress={() => size(r.fontSize.step)} />
            </View>
          </View>
          <View style={[s.column, s.line]}>
            <Text variant="item">Espaço entre as linhas</Text>
            <SegmentedControl
              shape="block"
              compact
              fullWidth
              label="Espaço entre as linhas"
              value={lineHeightPreset(reading.lineHeight, presets)}
              onChange={(label) => {
                const p = presets.find((x) => x.label === label);
                if (p) onChange({ lineHeight: p.value });
              }}
              options={presets.map((p) => ({ value: p.label, label: p.label }))}
            />
          </View>
          <View style={[s.row, s.line]}>
            <Text variant="item" style={s.grow}>
              Números dos versículos
            </Text>
            <Switch label="Números dos versículos" value={reading.verseNumbers} onChange={(verseNumbers) => onChange({ verseNumbers })} />
          </View>
          <Pressable style={({ pressed }) => [s.row, s.line, pressed && s.pressed]} onPress={onTranslation} accessibilityRole="button" accessibilityLabel={`Tradução: ${translation}. Trocar`}>
            <Text variant="item" style={s.grow}>
              Tradução
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1} style={s.value}>
              {translation}
            </Text>
            <Icon icon={ChevronRight} size={t.icon.small} color="textTertiary" />
          </Pressable>
        </View>
        <View style={s.actions}>
          <Button label="Restaurar padrão" variant="secondary" onPress={onReset} grow />
          <Button label="Pronto" onPress={onClose} grow />
        </View>
      </View>
    </Sheet>
  );
}

/** "A" pequeno (diminuir) ou grande (aumentar), em círculo branco de 40. */
function AButton({ big, label, disabled, onPress }: { big: boolean; label: string; disabled: boolean; onPress(): void }) {
  const s = useStyles();
  const press = usePress(disabled);
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}>
      <Animated.View style={[s.a, disabled && s.disabled, press.style]}>
        <Text variant={big ? 'stat' : 'tag'}>A</Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space[4] },
  group: { borderRadius: t.radius.tile, backgroundColor: t.colors.bg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.listRow - t.space[1], paddingHorizontal: t.space[4], paddingVertical: t.space[2] },
  column: { gap: t.space[2.5], paddingHorizontal: t.space[4], paddingVertical: t.space[3.5] },
  line: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  size: { width: t.space[12] },
  value: { flexShrink: 1, maxWidth: '50%' },
  pressed: { opacity: t.opacity.pressed },
  a: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.full, backgroundColor: t.colors.card, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: t.opacity.disabled },
  grow: { flex: 1, minWidth: t.space[0] },
  actions: { flexDirection: 'row', gap: t.space[3] },
}));
