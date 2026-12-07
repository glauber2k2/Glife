// Abertura do capítulo no leitor (protótipo Bíblia, 06/12/2026): "ROMANOS · CAPÍTULO" em DM Mono, o número grande em
// peso leve, a medida do capítulo, o ornamento (traço · ponto rosa · traço) e, lendo por um plano, o chip do plano.
import { Target } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Text, makeStyles, moduleColors, moduleHue, usePress, useTheme } from '@/shared/ui';

export interface ChapterHeaderProps {
  book: string;
  chapter: number;
  verses: number | null;
  minutes: number | null;
  /** "Plano Romanos · leitura do dia 8" */
  plan?: { label: string; onPress(): void } | null;
}

export function ChapterHeader({ book, chapter, verses, minutes, plan }: ChapterHeaderProps) {
  const s = useStyles();
  const t = useTheme();
  const pink = moduleColors(moduleHue.bible, t.scheme);
  const press = usePress();
  return (
    <View style={s.root}>
      <View accessibilityRole="header" accessibilityLabel={`${book}, capítulo ${chapter}`} style={s.center}>
        <Text variant="chapterBook" tone="tertiary">
          {book} · Capítulo
        </Text>
        <Text variant="chapterNumber" style={s.number} accessibilityElementsHidden importantForAccessibility="no">
          {chapter}
        </Text>
        {verses !== null && minutes !== null && (
          <Text variant="chapterMeta" tone="tertiary" style={s.meta}>
            {verses} {verses === 1 ? 'versículo' : 'versículos'} · cerca de {minutes} min
          </Text>
        )}
      </View>
      <View style={s.ornament} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={s.line} />
        <View style={[s.dot, { backgroundColor: pink.strong }]} />
        <View style={s.line} />
      </View>
      {plan && (
        <Pressable onPress={plan.onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={plan.label}>
          <Animated.View style={[s.chip, { backgroundColor: pink.soft }, press.style]}>
            <Icon icon={Target} size={t.icon.tiny} rawColor={pink.strong} />
            <Text variant="chip" style={[s.chipText, { color: pink.strong }]} numberOfLines={1}>
              {plan.label}
            </Text>
          </Animated.View>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { alignItems: 'center', paddingTop: t.space[2], paddingBottom: t.space[1] },
  center: { alignItems: 'center' },
  number: { marginTop: t.space[1], marginBottom: t.space[0.5], textAlign: 'center' },
  meta: { marginTop: t.space[1] },
  ornament: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], marginTop: t.space[5], marginBottom: t.space[4] },
  line: { width: t.size.ornamentLine, height: t.hairline, backgroundColor: t.colors.textTertiary, opacity: t.opacity.faint },
  dot: { width: t.size.ornamentDot, height: t.size.ornamentDot, borderRadius: t.radius.full },
  chip: { height: t.space[8], flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], paddingLeft: t.space[2.5], paddingRight: t.space[3], borderRadius: t.radius.full },
  chipText: { fontFamily: t.type.amount.font },
}));
