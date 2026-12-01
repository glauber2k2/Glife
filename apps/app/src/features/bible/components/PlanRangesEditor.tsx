import { dayLabel, getBook, parseOsis, type PlanRange } from '@glife/domain/bible';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, IconButton, ListGroup, NavRow, Text, makeStyles } from '@/shared/ui';

import { BooksSheet } from './BooksSheet';

export type DraftPlanRange = PlanRange & { id: number };
type Endpoint = keyof PlanRange;

export function PlanRangesEditor({ ranges, onChange }: { ranges: DraftPlanRange[]; onChange: (next: DraftPlanRange[]) => void }) {
  const s = useStyles();
  const [picker, setPicker] = useState<{ id: number; endpoint: Endpoint; visible: boolean } | null>(null);
  const selecting = ranges.find((range) => range.id === picker?.id);
  const ref = selecting && picker ? parseOsis(selecting[picker.endpoint]) : null;
  const initialBook = ref ?? (selecting ? parseOsis(selecting.from) : null);
  const testament = initialBook ? getBook(initialBook.book)?.testament : undefined;

  const open = (id: number, endpoint: Endpoint) => setPicker({ id, endpoint, visible: true });
  const add = () => {
    const id = Math.max(0, ...ranges.map((range) => range.id)) + 1;
    onChange([...ranges, { id, from: '', to: '' }]);
    open(id, 'from');
  };
  const move = (index: number, offset: -1 | 1) => {
    const next = [...ranges];
    const target = index + offset;
    [next[index], next[target]] = [next[target]!, next[index]!];
    onChange(next);
  };

  return (
    <View style={s.block}>
      {ranges.map((range, i) => (
        <ListGroup key={range.id}>
          <View style={s.heading}>
            <Text variant="item" style={s.title}>Trecho {i + 1}</Text>
            <View style={s.controls}>
              <IconButton icon={ArrowUp} label={`Subir trecho ${i + 1}`} variant="soft" disabled={i === 0} onPress={() => move(i, -1)} />
              <IconButton icon={ArrowDown} label={`Descer trecho ${i + 1}`} variant="soft" disabled={i === ranges.length - 1} onPress={() => move(i, 1)} />
              <IconButton icon={Trash2} label={`Remover trecho ${i + 1}`} variant="soft" color="danger" onPress={() => onChange(ranges.filter((x) => x.id !== range.id))} />
            </View>
          </View>
          <NavRow label="Livro e capítulo inicial" meta={range.from ? dayLabel([range.from]) : 'Escolher onde começa'} wrapMeta onPress={() => open(range.id, 'from')} />
          <NavRow label="Livro e capítulo final" meta={range.to ? dayLabel([range.to]) : 'Escolher onde termina'} wrapMeta onPress={() => open(range.id, 'to')} />
        </ListGroup>
      ))}
      <Button label="Adicionar trecho" variant="secondary" icon={Plus} onPress={add} />
      {selecting && picker && (
        <BooksSheet
          key={`${picker.id}:${picker.endpoint}`}
          visible={picker.visible}
          current={ref}
          testament={testament}
          onClose={() => setPicker({ ...picker, visible: false })}
          onSelectChapter={(book, chapter) => onChange(ranges.map((range) =>
            range.id === picker.id ? { ...range, [picker.endpoint]: `${book}.${chapter}` } : range,
          ))}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space[3] },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], paddingVertical: t.space[3] },
  title: { flex: 1, minWidth: t.space[0] },
  controls: { flexDirection: 'row', gap: t.space[2] },
}));
