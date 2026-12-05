// Folha "Capítulos" (protótipo Main.dc.html): grade de 6 colunas com os capítulos do livro, destacando onde o
// leitor parou (cobalto), o que já foi lido em planos (tonal + ponto) e o não lido, com atalho "Trocar livro".
import { getBook } from '@glife/domain/bible';
import { Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, Sheet, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

export interface ChaptersSheetProps {
  visible: boolean;
  bookCode: string;
  /** capítulo onde parou neste livro (null se não está lendo este livro) */
  currentChapter: number | null;
  /** capítulos deste livro marcados como lidos em algum plano */
  readChapters: ReadonlySet<number>;
  onSelect(chapter: number): void;
  onChangeBook(): void;
  onClose(): void;
}

export function ChaptersSheet({
  visible,
  bookCode,
  currentChapter,
  readChapters,
  onSelect,
  onChangeBook,
  onClose,
}: ChaptersSheetProps) {
  const s = useStyles();
  const book = getBook(bookCode);
  const total = book?.chapters ?? 0;
  const meta =
    `${total} ${total === 1 ? 'capítulo' : 'capítulos'}` +
    (currentChapter ? ` · você parou no ${currentChapter}` : '');

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={s.body}>
        <View style={s.head}>
          <View style={s.headText}>
            <Text variant="heading" numberOfLines={1}>
              {book?.name ?? bookCode}
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {meta}
            </Text>
          </View>
          <Button label="Trocar livro" variant="secondary" size="sm" selfAlign="center" onPress={onChangeBook} />
        </View>

        <ScrollView style={s.scroll} contentContainerStyle={s.grid} showsVerticalScrollIndicator={false}>
          {Array.from({ length: total }, (_, i) => {
            const n = i + 1;
            const current = currentChapter === n;
            const read = !current && readChapters.has(n);
            return (
              <ChapterCell
                key={n}
                bookName={book?.name ?? bookCode}
                chapter={n}
                current={current}
                read={read}
                onPress={() => onSelect(n)}
              />
            );
          })}
        </ScrollView>

        <View style={s.legend}>
          <LegendItem kind="current" label="Onde parou" />
          <LegendItem kind="read" label="Lido" />
          <LegendItem kind="unread" label="Não lido" />
        </View>
      </View>
    </Sheet>
  );
}

function ChapterCell({
  bookName,
  chapter,
  current,
  read,
  onPress,
}: {
  bookName: string;
  chapter: number;
  current: boolean;
  read: boolean;
  onPress(): void;
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const suffix = current ? ', onde parou' : read ? ', lido' : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${bookName} ${chapter}${suffix}`}
      accessibilityState={{ selected: current }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.cellSlot}
    >
      <Animated.View style={[s.cell, current ? s.cellCurrent : read ? s.cellRead : s.cellUnread, press.style]}>
        <Text variant="emphasis" numeric tone={current ? 'onAccent' : read ? 'tonal' : 'primary'} style={s.cellText}>
          {chapter}
        </Text>
        <View
          pointerEvents="none"
          style={[
            s.dot,
            {
              backgroundColor: current ? t.colors.onAccent : t.colors.tonalInk,
              opacity: read ? t.opacity.caption : t.opacity.hidden,
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

function LegendItem({ kind, label }: { kind: 'current' | 'read' | 'unread'; label: string }) {
  const s = useStyles();
  return (
    <View style={s.legendItem}>
      <View style={[s.swatch, kind === 'current' ? s.swatchCurrent : kind === 'read' ? s.swatchRead : s.swatchUnread]} />
      <Text variant="headerCaption" tone="tertiary">
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space[4], flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  headText: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  scroll: { maxHeight: t.size.chapterCell * 7 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1] },
  cellSlot: { width: `${100 / 6}%`, padding: t.space[1] },
  cell: {
    height: t.size.chapterCell,
    borderRadius: t.radius.chapterCell,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellCurrent: { backgroundColor: t.colors.accent },
  cellRead: { backgroundColor: t.colors.tonal },
  cellUnread: { backgroundColor: t.colors.bg },
  cellText: { fontSize: t.type.item.fontSize },
  dot: {
    position: 'absolute',
    bottom: t.space[1.5],
    width: t.size.chapterDot,
    height: t.size.chapterDot,
    borderRadius: t.radius.full,
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[4] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  swatch: { width: t.size.legendSwatch, height: t.size.legendSwatch, borderRadius: t.radius.bar / 2 },
  swatchCurrent: { backgroundColor: t.colors.accent },
  swatchRead: { backgroundColor: t.colors.tonal },
  swatchUnread: { backgroundColor: t.colors.bg },
}));
