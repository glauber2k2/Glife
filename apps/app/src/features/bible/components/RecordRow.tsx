// Linha de um registro da Bíblia (protótipo Bíblia, 06/12/2026): bloco do tipo (grifo no fundo da cor, sublinhado com o
// traço na cor, nota em amarelo), a referência (ou o título da nota) e o trecho do versículo (ou "Nota · referência").
import { formatRef, parseOsis, type BibleRecord, type HighlightColor } from '@glife/domain/bible';
import { Highlighter, StickyNote, Underline } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { moduleColors, moduleHue, useTheme } from '@/shared/ui';

import { useBibleText } from '../hooks/BibleData';
import { BibleRow } from './BibleRow';
import { rangeLabel } from './passageLabel';

const COLOR_NAMES: Record<HighlightColor, string> = { yellow: 'amarelo', green: 'verde', blue: 'azul', pink: 'rosa', orange: 'laranja' };
/** matiz de cada cor de marcação (protótipo): o ícone do grifo usa o tom forte dela */
const HIGHLIGHT_HUE: Record<HighlightColor, number> = { yellow: 95, green: 150, blue: 250, pink: 350, orange: 55 };

/** Texto dos versículos na tradução escolhida (vazio enquanto carrega ou se a tradução não tem o trecho). */
function useExcerpt(book: string, chapter: number, verses: readonly number[]): string {
  const { text, translation } = useBibleText();
  const [excerpt, setExcerpt] = useState({ key: '', text: '' });
  const key = verses.join(',');
  const selection = `${translation.id}/${book}/${chapter}/${key}`;
  useEffect(() => {
    // Listas podem ter centenas de registros. Só o leitor carrega capítulos online ao abrir uma referência.
    if (translation.source === 'online') return;
    let active = true;
    void text.chapter(translation.id, book, chapter).then(
      (vs) => active && setExcerpt({ key: selection, text: (vs ?? []).filter((_, i) => key.split(',').includes(String(i + 1))).join(' ') }),
      () => active && setExcerpt({ key: selection, text: '' }),
    );
    return () => {
      active = false;
    };
  }, [text, translation.id, translation.source, book, chapter, key, selection]);
  return translation.source !== 'online' && excerpt.key === selection ? excerpt.text : '';
}

export function RecordRow({ record, onPress }: { record: BibleRecord; onPress(): void }) {
  const t = useTheme();
  const ref = record.kind === 'note' ? parseOsis(record.ref) : null;
  const book = record.kind === 'note' ? (ref?.book ?? '') : record.book;
  const chapter = record.kind === 'note' ? (ref?.chapter ?? 1) : record.chapter;
  const verses = record.kind === 'note' ? (ref?.verse ? [ref.verse] : []) : record.verses;
  const excerpt = useExcerpt(book, chapter, verses);
  const label = record.kind === 'note' ? (ref ? formatRef(ref, 'name') : record.ref) : rangeLabel(book, chapter, verses);
  const kindLabel = record.kind === 'note' ? 'Nota' : `${record.kind === 'underline' ? 'Sublinhado' : 'Grifo'} ${COLOR_NAMES[record.color]}`;
  const notes = moduleColors(moduleHue.notes, t.scheme);
  const leading =
    record.kind === 'note'
      ? { icon: StickyNote, bg: notes.soft, fg: notes.strong }
      : record.kind === 'underline'
        ? { icon: Underline, bg: t.colors.bg, fg: t.colors.highlightLine[record.color] }
        : { icon: Highlighter, bg: t.colors.highlight[record.color], fg: moduleColors(HIGHLIGHT_HUE[record.color], t.scheme).strong };
  const title = record.kind === 'note' ? record.title || label : label;
  const meta = record.kind === 'note' ? `Nota · ${label}${record.extra > 0 ? ` e mais ${record.extra}` : ''}` : excerpt || kindLabel;
  return <BibleRow leading={leading} title={title} meta={meta} onPress={onPress} accessibilityLabel={`${kindLabel}, ${title}, ${meta}`} />;
}
