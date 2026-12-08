import type { Note } from '@glife/domain/notes';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { View } from 'react-native';

import { relativeDay } from '@/shared/lib/dates';
import { NavigationSource } from '@/shared/navigation/NavigationSource';
import { noteTransitionSource } from '@/shared/navigation/routeMotion';
import { Button, ListGroup, SectionHeader, Text, makeStyles } from '@/shared/ui';

import { openNote, useCreateNote } from '../hooks/useNoteActions';
import { noteExcerpt } from './excerpt';
import { PinnedNoteCard } from './PinnedNoteCard';

/** Bloco "Notas" do Início (Cobalto): fixadas em grade de cartões no tom das notas, recentes numa lista. */
export function TodayNotesBlock({ notes }: { notes: Note[] }) {
  const s = useStyles();
  const create = useCreateNote();
  const pinned = notes.filter((n) => n.pinned);
  const recent = notes.filter((n) => !n.pinned);
  const source = noteTransitionSource;
  const open = (note: Note) => openNote(note.id, { source: source(note.id), note });
  return (
    <View style={s.section}>
      <SectionHeader title="Notas" actionLabel={notes.length ? 'Ver todas' : undefined} onAction={() => router.navigate('/notas')} />
      {notes.length === 0 ? (
        <ListGroup>
          <View style={s.empty}>
            <Text variant="small" tone="tertiary" style={s.grow}>
              Nenhuma nota ainda.
            </Text>
            <Button label="Nova nota" icon={Plus} variant="secondary" size="sm" selfAlign="center" onPress={() => void create({})} />
          </View>
        </ListGroup>
      ) : (
        <>
          {pinned.length > 0 && (
            <View style={s.grid}>
              {pinned.map((n) => (
                <PinnedNoteCard key={n.id} note={n} transitionId={source(n.id)} onPress={() => open(n)} />
              ))}
            </View>
          )}
          {recent.length > 0 && (
            <ListGroup>
              {recent.map((n) => (
                <NavigationSource
                  key={n.id}
                  id={source(n.id)}
                  accessibilityRole="button"
                  accessibilityLabel={n.title || 'Sem título'}
                  onPress={() => open(n)}
                  style={s.row}
                >
                  <View style={s.texts}>
                    <Text variant="item" numberOfLines={1} tone={n.title ? 'primary' : 'tertiary'}>
                      {n.title || 'Sem título'}
                    </Text>
                    {!!noteExcerpt(n.body_md) && (
                      <Text variant="caption" tone="tertiary" numberOfLines={1}>
                        {noteExcerpt(n.body_md)}
                      </Text>
                    )}
                  </View>
                  <Text variant="micro" tone="tertiary" numeric>
                    {relativeDay(n.updated_at)}
                  </Text>
                </NavigationSource>
              ))}
            </ListGroup>
          )}
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  empty: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow, paddingVertical: t.space[2] },
  grow: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow, paddingVertical: t.space[2.5] },
  texts: { flex: 1, minWidth: 0, gap: t.space[0.5] },
}));
