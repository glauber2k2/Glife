// Tela "Livros" fiel ao protótipo Main.dc.html: cabeçalho de detalhe (Livros · Bíblia + lupa), faixa de segmentos
// "Antigo · 39" / "Novo · 27", 5 seções canônicas em grade de 2 colunas (cartão 56 px r16; o livro atual em tonal
// com "cap. N"), e tocar em um livro abre a folha Capítulos por cima da tela.
import { router, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BackHeader, IconButton, Reveal, Screen, SectionHeader, SegmentedControl, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

import { bibleBookSections } from '../components/bookGroups';
import { chapterRoutes } from '../components/booksNavigation';
import { ChaptersSheet } from '../components/ChaptersSheet';
import { readChaptersInBook } from '../components/readerLogic';
import { useBibleText } from '../hooks/BibleData';
import { usePlanViews } from '../hooks/usePlanStatuses';

const TESTAMENTS = [
  { value: 'AT', label: 'Antigo · 39' },
  { value: 'NT', label: 'Novo · 27' },
] as const;

export function BooksScreen() {
  const s = useStyles();
  const t = useTheme();
  const { last } = useBibleText();
  const { views } = usePlanViews();
  const navigation = useNavigation();
  const { selecionado } = useLocalSearchParams<{ selecionado?: string }>();
  const [testament, setTestament] = useState<'AT' | 'NT'>(last && bibleBookSections('NT').some((g) => g.books.some((b) => b.code === last.book)) ? 'NT' : 'AT');
  const [pickedBook, setPickedBook] = useState<string | null>(typeof selecionado === 'string' ? selecionado.toUpperCase() : null);

  const sections = useMemo(() => bibleBookSections(testament), [testament]);
  const readChapters = useMemo(() => (pickedBook ? readChaptersInBook(pickedBook, views) : new Set<number>()), [pickedBook, views]);

  const openChapter = (code: string, chapter: number) => {
    setPickedBook(null);
    const state = navigation.getState();
    if (!state) {
      router.push(`/biblia/${code}/${chapter}` as Href);
      return;
    }
    const routes = chapterRoutes(state.routes, code, chapter);
    navigation.dispatch({ type: 'RESET', payload: { ...state, index: routes.length - 1, routes } });
  };

  return (
    <Screen
      scrollKey={testament}
      header={
        <BackHeader
          title="Livros"
          backLabel="Bíblia"
          fallback="/biblia"
          right={<IconButton icon={Search} label="Buscar na Bíblia" onPress={() => router.push('/biblia/busca' as Href)} />}
        />
      }
      toolbar={
        <SegmentedControl
          shape="toolbar"
          label="Testamento"
          value={testament}
          onChange={setTestament}
          options={TESTAMENTS}
        />
      }
    >
      <Reveal duration={t.motion.expand}>
        {sections.map((group) => (
          <View key={group.title} style={s.section}>
            <SectionHeader title={group.title} meta={group.countLabel} />
            <View style={s.grid}>
              {group.books.map((book) => {
                const isCurrent = last?.book === book.code;
                const meta = isCurrent ? `cap. ${last.chapter}` : String(book.chapters);
                return (
                  <BookCard
                    key={book.code}
                    name={book.name}
                    meta={meta}
                    current={isCurrent}
                    onPress={() => setPickedBook(book.code)}
                  />
                );
              })}
            </View>
          </View>
        ))}
      </Reveal>

      {pickedBook && (
        <ChaptersSheet
          visible
          bookCode={pickedBook}
          currentChapter={last?.book === pickedBook ? last.chapter : null}
          readChapters={readChapters}
          onSelect={(ch) => openChapter(pickedBook, ch)}
          onChangeBook={() => setPickedBook(null)}
          onClose={() => setPickedBook(null)}
        />
      )}
    </Screen>
  );
}

function BookCard({ name, meta, current, onPress }: { name: string; meta: string; current: boolean; onPress(): void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${meta}`}
      accessibilityState={{ selected: current }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.slot}
    >
      <Animated.View style={[s.card, current && s.cardCurrent, press.style]}>
        <Text variant="item" tone={current ? 'tonal' : 'primary'} numberOfLines={1} style={s.name}>
          {name}
        </Text>
        <Text variant="headerCaption" numeric tone={current ? 'tonal' : 'tertiary'} style={s.meta}>
          {meta}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1] },
  slot: { width: '50%', padding: t.space[1] },
  card: {
    height: t.size.bookCard,
    borderRadius: t.radius.field,
    backgroundColor: t.colors.card,
    paddingHorizontal: t.space[3.5],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: t.space[2],
  },
  cardCurrent: { backgroundColor: t.colors.tonal },
  name: { flex: 1, minWidth: t.space[0] },
  meta: { opacity: t.opacity.caption },
}));
