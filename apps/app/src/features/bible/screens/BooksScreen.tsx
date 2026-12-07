// Livros (protótipo Bíblia, 06/12/2026): faixa Antigo · 39 / Novo · 27 sob o cabeçalho, grupos (Pentateuco,
// Históricos…) em grade de 2 colunas; o livro onde parou fica tonal com "cap. N". Tocar num livro abre a folha de
// capítulos; escolher o capítulo abre o leitor e fecha o caminho de escolha (voltar não passa de novo por aqui).
import { BIBLE_BOOKS, getBook } from '@glife/domain/bible';
import { router, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { IconButton, SectionHeader, SegmentedControl, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

import { BibleScaffold } from '../components/BibleScaffold';
import { BOOK_SECTIONS } from '../components/bookSections';
import { chapterRoutes } from '../components/booksNavigation';
import { ChaptersSheet } from '../components/ChaptersSheet';
import { useBibleText } from '../hooks/BibleData';

const COUNT = { AT: BIBLE_BOOKS.filter((b) => b.testament === 'AT').length, NT: BIBLE_BOOKS.filter((b) => b.testament === 'NT').length };

export function BooksScreen() {
  const s = useStyles();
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
      {BOOK_SECTIONS.filter((g) => g.testament === testament).map((g) => (
        <View key={g.name} style={s.section}>
          <SectionHeader title={g.name} meta={`${g.books.length} ${g.books.length === 1 ? 'livro' : 'livros'}`} />
          <View style={s.grid}>
            {g.books.map((code) => (
              <BookCell key={code} code={code} current={last?.book === code ? last.chapter : null} onPress={() => setBook(code)} />
            ))}
          </View>
        </View>
      ))}
    </BibleScaffold>
  );
}

function BookCell({ code, current, onPress }: { code: string; current: number | null; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const b = getBook(code)!;
  const on = current !== null;
  return (
    <Pressable style={s.cellWrap} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${b.name}, ${on ? `você parou no capítulo ${current}` : `${b.chapters} capítulos`}`}>
      <Animated.View style={[s.cell, { backgroundColor: on ? t.colors.tonal : t.colors.card }, press.style]}>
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
  section: { gap: t.space[3] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1], rowGap: t.space[2] },
  cellWrap: { width: '50%', paddingHorizontal: t.space[1] },
  cell: { height: t.size.bookCell, borderRadius: t.radius.field, paddingHorizontal: t.space[3.5], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[2] },
  name: { flexShrink: 1 },
  meta: { opacity: t.opacity.meta },
}));
