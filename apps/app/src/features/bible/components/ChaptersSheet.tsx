// Folha de capítulos (protótipo Bíblia, 06/12/2026): nome do livro, "N capítulos · você parou no X" e "Trocar livro";
// grade de 6 colunas (onde parou em cobalto, lidos em tonal com um ponto, não lidos no cinza) e a legenda.
import { getBook } from '@glife/domain/bible';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, Sheet, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

import { useBibleText } from '../hooks/BibleData';
import { usePlanViews } from '../hooks/usePlanStatuses';

/** Capítulos lidos de um livro: os marcados em planos e os anteriores a onde parou. */
export function readChapters(book: string, planRefs: Iterable<string>, last: { book: string; chapter: number } | null): Set<number> {
  const out = new Set<number>();
  for (const ref of planRefs) {
    const [b, c] = ref.split('.');
    if (b === book) out.add(Number(c));
  }
  if (last?.book === book) for (let n = 1; n < last.chapter; n++) out.add(n);
  if (last?.book === book) out.delete(last.chapter);
  return out;
}

export function ChaptersSheet({ book, visible, onClose, onPick, onChangeBook }: { book: string | null; visible: boolean; onClose(): void; onPick(chapter: number): void; onChangeBook(): void }) {
  const s = useStyles();
  const t = useTheme();
  const { last } = useBibleText();
  const { views } = usePlanViews();
  // guarda o último livro para a folha descer com o conteúdo (o pai zera `book` ao fechar)
  const [kept, setKept] = useState(book);
  if (book && book !== kept) setKept(book);
  const info = kept ? getBook(kept) : undefined;
  if (!info) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const read = readChapters(info.code, views.flatMap((v) => v.reads.map((r) => r.ref)), last);
  const here = last?.book === info.code ? last.chapter : null;
  const meta = `${info.chapters} ${info.chapters === 1 ? 'capítulo' : 'capítulos'}${here ? ` · você parou no ${here}` : ''}`;
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={s.body}>
        <View style={s.head}>
          <View style={s.grow}>
            <Text variant="heading" accessibilityRole="header">
              {info.name}
            </Text>
            <Text variant="caption" tone="tertiary">
              {meta}
            </Text>
          </View>
          <Button label="Trocar livro" variant="secondary" size="sm" selfAlign="center" onPress={onChangeBook} />
        </View>
        <ScrollView style={s.scroll} contentContainerStyle={s.grid} showsVerticalScrollIndicator={false}>
          {Array.from({ length: info.chapters }, (_, i) => (
            <Cell key={i} n={i + 1} state={i + 1 === here ? 'here' : read.has(i + 1) ? 'read' : 'todo'} book={info.name} onPress={() => onPick(i + 1)} />
          ))}
        </ScrollView>
        <View style={s.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[
            { label: 'Onde parou', color: t.colors.accent },
            { label: 'Lido', color: t.colors.tonal },
            { label: 'Não lido', color: t.colors.bg },
          ].map((l) => (
            <View key={l.label} style={s.legendItem}>
              <View style={[s.swatch, { backgroundColor: l.color }]} />
              <Text variant="note" tone="tertiary">
                {l.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Sheet>
  );
}

function Cell({ n, state, book, onPress }: { n: number; state: 'here' | 'read' | 'todo'; book: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const bg = state === 'here' ? t.colors.accent : state === 'read' ? t.colors.tonal : t.colors.bg;
  const tone = state === 'here' ? 'onAccent' : state === 'read' ? 'tonal' : 'primary';
  return (
    <Pressable
      style={s.cell}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={`${book} ${n}${state === 'here' ? ', onde parou' : state === 'read' ? ', lido' : ''}`}
    >
      <Animated.View style={[s.chapter, { backgroundColor: bg }, press.style]}>
        <Text variant="emphasis" tone={tone} numeric>
          {n}
        </Text>
        <View style={[s.dot, { opacity: state === 'read' ? t.opacity.dot : t.opacity.hidden }]} />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space[4] },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  scroll: { maxHeight: t.layout.pickerListMaxHeight + t.space[12] * 2, flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1], rowGap: t.space[2] },
  cell: { width: `${100 / t.layout.chapterGridColumns}%`, paddingHorizontal: t.space[1] },
  chapter: { height: t.size.chapterCell, borderRadius: t.radius.segmentTrack, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', bottom: t.space[1.5] + t.hairline, width: t.space[1], height: t.space[1], borderRadius: t.radius.full, backgroundColor: t.colors.tonalInk },
  legend: { flexDirection: 'row', gap: t.space[4] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  swatch: { width: t.size.legendSwatch, height: t.size.legendSwatch, borderRadius: t.space[0.5] + t.hairline },
}));
