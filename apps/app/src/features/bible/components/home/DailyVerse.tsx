// "Versículo do dia" no início da Bíblia (protótipo Bíblia, 06/12/2026): um versículo conhecido por dia (a lista gira
// pelo dia do ano), com a referência e a tradução; "Ler capítulo" abre o leitor no versículo.
import { getBook } from '@glife/domain/bible';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';

import { Button, SectionHeader, Text, makeStyles } from '@/shared/ui';

import { useBibleText } from '../../hooks/BibleData';
import { useChapter } from '../../hooks/useChapter';
import { chapterHref } from '../navigation';

/** Versículos do dia (livro, capítulo, versículo). */
export const DAILY_VERSES: readonly (readonly [string, number, number])[] = [
  ['PHP', 1, 21], ['JHN', 3, 16], ['PSA', 23, 1], ['ROM', 8, 28], ['ISA', 41, 10], ['MAT', 11, 28], ['PRO', 3, 5],
  ['JOS', 1, 9], ['PHP', 4, 13], ['LAM', 3, 22], ['PSA', 46, 1], ['2CO', 12, 9], ['JHN', 14, 6], ['EPH', 2, 8],
  ['ROM', 12, 2], ['HEB', 11, 1], ['GAL', 2, 20], ['PSA', 119, 105], ['1JN', 4, 19], ['MAT', 6, 33], ['JER', 29, 11],
  ['ROM', 5, 8], ['ISA', 40, 31], ['PSA', 37, 5], ['JHN', 15, 5], ['COL', 3, 23], ['1PE', 5, 7], ['MIC', 6, 8],
  ['2TI', 1, 7], ['PSA', 91, 1], ['ROM', 8, 39],
];

/** Dia do ano (0…365) da data ISO. */
export function dayOfYear(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000);
}

export function dailyVerse(iso: string): readonly [string, number, number] {
  return DAILY_VERSES[dayOfYear(iso) % DAILY_VERSES.length]!;
}

const DATE = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'numeric' });

export function DailyVerse({ today }: { today: string }) {
  const s = useStyles();
  const { translation } = useBibleText();
  const [book, chapter, verse] = dailyVerse(today);
  const state = useChapter(translation.id, book, chapter);
  const text = state.status === 'ready' ? state.verses[verse - 1] : undefined;
  if (state.status !== 'ready' || !text) return null;
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const label = DATE.format(new Date(y, m - 1, d)).replace('.', '').replace(/^\w/, (c) => c.toUpperCase());
  const ref = `${getBook(book)!.name} ${chapter}:${verse}`;
  return (
    <View style={s.section}>
      <SectionHeader title="Versículo do dia" meta={label} />
      <View style={s.card}>
        <Text variant="quote">“{text.trim()}”</Text>
        <View style={s.foot}>
          <Text variant="small" tone="tertiary" style={s.grow} numberOfLines={1}>
            {ref} · {translation.abbr}
          </Text>
          <Button label="Ler capítulo" variant="ghost" size="sm" selfAlign="center" onPress={() => router.push(`${chapterHref(book, chapter)}?v=${verse}` as Href)} />
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  card: { backgroundColor: t.colors.card, borderRadius: t.radius.card, padding: t.space[4.5], gap: t.space[3] },
  foot: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  grow: { flex: 1, minWidth: t.space[0] },
}));
