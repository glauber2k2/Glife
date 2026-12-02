import { BIBLE_BOOKS, findBook, type BibleBook } from '@glife/domain/bible';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';

import { BackHeader, Input, ListGroup, NavRow, Screen, SegmentedControl, Text, makeStyles } from '@/shared/ui';

import { chapterHref } from '../components/navigation';
import { useBibleText } from '../hooks/BibleData';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, '');

export function BooksScreen() {
  const s = useStyles();
  const { last } = useBibleText();
  const [testament, setTestament] = useState<'AT' | 'NT'>('AT');
  const [query, setQuery] = useState('');
  const [book, setBook] = useState<BibleBook | null>(null);
  // Voltar do Android retorna à lista antes de fechar esta página.
  useFocusEffect(useCallback(() => {
    if (!book) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setBook(null); return true; });
    return () => sub.remove();
  }, [book]));
  const list = useMemo(() => {
    const q = fold(query);
    if (!q) return BIBLE_BOOKS.filter((b) => b.testament === testament);
    const exact = findBook(query);
    return BIBLE_BOOKS.filter((b) => b === exact || fold(b.name).includes(q) || fold(b.abbr).startsWith(q));
  }, [query, testament]);
  return (
    <Screen scrollKey={book?.code ?? 'books'} header={<BackHeader title={book?.name ?? 'Abrir Bíblia'} fallback="/biblia" backLabel={book ? 'Voltar aos livros' : 'Bíblia'} onBack={book ? () => setBook(null) : undefined} />}>
      {book ? <>
        <Text tone="secondary">Escolha o capítulo</Text>
        <View style={s.grid}>
          {Array.from({ length: book.chapters }, (_, i) => {
            const current = last?.book === book.code && last.chapter === i + 1;
            return <Pressable key={i} style={s.cell} accessibilityRole="button" accessibilityLabel={`Capítulo ${i + 1}`} accessibilityState={{ selected: current }} onPress={() => router.push(chapterHref(book.code, i + 1) as Href)}>
              <View style={[s.chapter, current && s.current]}><Text variant="emphasis" tone={current ? 'onAccent' : 'primary'}>{i + 1}</Text></View>
            </Pressable>;
          })}
        </View>
      </> : <>
        <SegmentedControl label="Testamento" value={testament} onChange={setTestament} options={[{ value: 'AT', label: 'Antigo' }, { value: 'NT', label: 'Novo' }]} />
        <Input label="Buscar livro" placeholder="Salmos, João, Gn…" value={query} onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" />
        <ListGroup>{list.map((b) => <NavRow key={b.code} label={b.name} meta={`${b.chapters} ${b.chapters === 1 ? 'capítulo' : 'capítulos'}`} onPress={() => { setTestament(b.testament); setBook(b); }} />)}</ListGroup>
        {!list.length && <Text tone="tertiary">Nenhum livro com esse nome.</Text>}
      </>}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1] },
  cell: { width: `${100 / t.layout.chapterGridColumns}%`, padding: t.space[1] },
  chapter: { minHeight: t.touch.minTarget, borderRadius: t.radius.field, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.card },
  current: { backgroundColor: t.colors.accent },
}));
