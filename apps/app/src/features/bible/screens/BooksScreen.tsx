// Livros (protótipo Bíblia, 06/12/2026): faixa Antigo · 39 / Novo · 27 sob o cabeçalho, grupos (Pentateuco,
// Históricos…) em grade de 2 colunas; o livro onde parou fica tonal com "cap. N". Tocar num livro abre a folha de
// capítulos; escolher o capítulo abre o leitor e fecha o caminho de escolha (voltar não passa de novo por aqui).
import { BIBLE_BOOKS, getBook } from '@glife/domain/bible';
import { router, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { IconButton, SectionHeader, SegmentedControl, Text, makeStyles, usePress, useTheme, Block, frame, useColumns, usePane, usePaneGap } from '@/shared/ui';

import { BibleScaffold } from '../components/BibleScaffold';
import { BOOK_SECTIONS } from '../components/bookSections';
import { chapterRoutes } from '../components/booksNavigation';
import { ChaptersSheet } from '../components/ChaptersSheet';
import { useBibleText } from '../hooks/BibleData';

const COUNT = { AT: BIBLE_BOOKS.filter((b) => b.testament === 'AT').length, NT: BIBLE_BOOKS.filter((b) => b.testament === 'NT').length };

/** grupos de cada coluna, equilibrados pela quantidade de livros */
const COLUMNS = { AT: [[0, 1], [2, 3], [4]], NT: [[0, 1], [2], [3, 4]] } as const;

export function BooksScreen() {
  const { last } = useBibleText();
  const navigation = useNavigation();
  const { selecionado } = useLocalSearchParams<{ selecionado?: string }>();
  const initial = typeof selecionado === 'string' ? (getBook(selecionado) ?? null) : null;
  const [testament, setTestament] = useState<'AT' | 'NT'>(() => initial?.testament ?? (last ? (getBook(last.book)?.testament ?? 'AT') : 'AT'));
  const [book, setBook] = useState<string | null>(initial?.code ?? null);
  const openChapter = (code: string, chapter: number) => {
    setBook(null);
    const state = navigation.getState();
    if (!state) return;
    const routes = chapterRoutes(state.routes, code, chapter);
    navigation.dispatch({ type: 'RESET', payload: { ...state, index: routes.length - 1, routes } });
  };

  return (
    <BibleScaffold
      title="Livros"
      origin="Bíblia"
      actions={<IconButton icon={Search} label="Buscar na Bíblia" onPress={() => router.push('/biblia/busca' as Href)} />}
      strip={
        <SegmentedControl
          tonal
          shape="block"
          compact
          label="Testamento"
          value={testament}
          onChange={setTestament}
          options={[
            { value: 'AT', label: `Antigo · ${COUNT.AT}` },
            { value: 'NT', label: `Novo · ${COUNT.NT}` },
          ]}
        />
      }
      overlay={
        <ChaptersSheet
        book={book}
        visible={book !== null}
        onClose={() => setBook(null)}
        onPick={(n) => book && openChapter(book, n)}
        onChangeBook={() => setBook(null)}
      />
      }
    >
      <BookGroups testament={testament} last={last} onOpen={setBook} />
    </BibleScaffold>
  );
}

/** Os grupos do testamento: três colunas nas telas largas, uma só nas estreitas. */
function BookGroups({ testament, last, onOpen }: { testament: 'AT' | 'NT'; last: { book: string; chapter: number } | null; onOpen(code: string): void }) {
  const s = useStyles();
  const pane = usePane();
  const three = useColumns();
  const gap = usePaneGap();
  const groups = BOOK_SECTIONS.filter((g) => g.testament === testament);
  return (
    <View style={three ? s.columns : { gap }}>
      {(three ? COLUMNS[testament] : [[0, 1, 2, 3, 4]]).map((col, i) => (
        <View key={i} style={[{ gap }, three && s.column, three && i > 0 && s.line]}>
          {col.map((n) => {
            const g = groups[n]!;
            return (
              <Block key={g.name}>
                <SectionHeader title={g.name} meta={`${g.books.length} ${g.books.length === 1 ? 'livro' : 'livros'}`} />
                <View style={s.grid}>
                  {g.books.map((code) => (
                    <BookCell key={code} code={code} wide={!three && pane.flat && pane.width >= frame.twoLists} current={last?.book === code ? last.chapter : null} onPress={() => onOpen(code)} />
                  ))}
                </View>
              </Block>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function BookCell({ code, wide, current, onPress }: { code: string; wide: boolean; current: number | null; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const { flat } = usePane();
  const b = getBook(code)!;
  const on = current !== null;
  return (
    <Pressable style={[s.cellWrap, wide && s.cellQuarter]} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${b.name}, ${on ? `você parou no capítulo ${current}` : `${b.chapters} capítulos`}`}>
      <Animated.View style={[s.cell, flat && s.cellFlat, { backgroundColor: on ? t.colors.tonal : t.colors.card }, press.style]}>
        <Text variant="item" tone={on ? 'tonal' : 'primary'} numberOfLines={1} style={s.name}>
          {b.name}
        </Text>
        <Text variant="noteMedium" tone={on ? 'tonal' : 'primary'} numeric style={s.meta}>
          {on ? `cap. ${current}` : String(b.chapters)}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  columns: { flexDirection: 'row' },
  column: { flex: 1, minWidth: t.space[0], paddingRight: t.pane.gutter },
  line: { paddingLeft: t.pane.gutter, borderLeftWidth: t.hairline, borderLeftColor: t.colors.hairline },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1], rowGap: t.space[2] },
  cellWrap: { width: '50%', paddingHorizontal: t.space[1] },
  cellQuarter: { width: '25%' },
  cellFlat: { height: t.pane.cta, marginLeft: -t.space[3], paddingHorizontal: t.space[3], borderRadius: t.radius.icon },
  cell: { height: t.size.bookCell, borderRadius: t.radius.field, paddingHorizontal: t.space[3.5], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[2] },
  name: { flexShrink: 1 },
  meta: { opacity: t.opacity.meta },
}));
