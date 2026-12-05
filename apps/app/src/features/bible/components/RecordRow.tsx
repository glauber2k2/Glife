// Linha de marcação ou anotação da Bíblia (protótipo Main.dc.html): altura 64, bloco de ícone 40×40 r13
// (nota amarela, grifo na cor suave, sublinhado no fundo com traço colorido), título, trecho/ref e seta à direita.
import { formatRef, parseOsis, type BibleRecord, type HighlightColor } from '@glife/domain/bible';
import { ChevronRight, Highlighter, StickyNote, Underline } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Text, makeStyles, moduleColors, moduleHue, usePress, useTheme } from '@/shared/ui';

import { useBibleText } from '../hooks/BibleData';
import { rangeLabel } from './passageLabel';

const HIGHLIGHT_HUES: Record<HighlightColor, number> = { yellow: 95, green: 150, blue: 250, pink: 350 };

/** Texto dos versículos lido primeiro do cache síncrono (`peek`), sem piscar. */
function useExcerpt(book: string, chapter: number, verses: readonly number[]): string {
  const { chapterCache, translation } = useBibleText();
  const key = verses.join(',');
  const selection = `${translation.id}/${book}/${chapter}/${key}`;
  const cached = book && verses.length ? chapterCache.peek(translation.id, book, chapter) : undefined;
  const pick = (vs: readonly string[] | null | undefined) =>
    vs ? vs.filter((_, i) => verses.includes(i + 1)).join(' ').trim() : '';

  const [loaded, setLoaded] = useState<{ key: string; text: string }>({ key: '', text: '' });
  useEffect(() => {
    if (!book || !verses.length || cached !== undefined || translation.source === 'online') return;
    let active = true;
    void chapterCache.get(translation.id, book, chapter).then(
      (vs) => active && setLoaded({ key: selection, text: pick(vs) }),
      () => active && setLoaded({ key: selection, text: '' }),
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterCache, translation.id, translation.source, book, chapter, key, selection, cached]);

  if (cached !== undefined) return pick(cached);
  return loaded.key === selection ? loaded.text : '';
}

export function RecordRow({ record, onPress }: { record: BibleRecord; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const ref = record.kind === 'note' ? parseOsis(record.ref) : null;
  const book = record.kind === 'note' ? '' : record.book;
  const chapter = record.kind === 'note' ? 1 : record.chapter;
  const verses = record.kind === 'note' ? [] : record.verses;
  const excerpt = useExcerpt(book, chapter, verses);

  const noteRef = ref ? formatRef(ref, 'name') : record.kind === 'note' ? record.ref : '';
  const title = record.kind === 'note' ? record.title : rangeLabel(book, chapter, verses);
  const subtitle =
    record.kind === 'note'
      ? `Nota · ${noteRef}${record.extra > 0 ? ` e mais ${record.extra}` : ''}`
      : excerpt || (record.kind === 'underline' ? 'Sublinhado' : 'Grifo');

  const noteColors = moduleColors(moduleHue.notes, t.scheme);
  const hlInk = record.kind === 'highlight' ? moduleColors(HIGHLIGHT_HUES[record.color], t.scheme).strong : t.colors.text;

  const lead =
    record.kind === 'note' ? (
      <View style={[s.lead, { backgroundColor: noteColors.soft }]}>
        <StickyNote size={t.icon.block} color={noteColors.strong} strokeWidth={t.icon.strokeWidth} />
      </View>
    ) : record.kind === 'underline' ? (
      <View style={[s.lead, { backgroundColor: t.colors.bg }]}>
        <Underline size={t.icon.block} color={t.colors.highlightLine[record.color]} strokeWidth={t.icon.strokeWidth} />
      </View>
    ) : (
      <View style={[s.lead, { backgroundColor: t.colors.highlight[record.color] }]}>
        <Highlighter size={t.icon.block} color={hlInk} strokeWidth={t.icon.strokeWidth} />
      </View>
    );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.row, press.style]}>
        {lead}
        <View style={s.body}>
          <Text variant="item" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <Icon icon={ChevronRight} size={t.icon.small} color="textTertiary" />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  lead: {
    width: t.size.moduleIcon,
    height: t.size.moduleIcon,
    borderRadius: t.radius.icon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
}));
