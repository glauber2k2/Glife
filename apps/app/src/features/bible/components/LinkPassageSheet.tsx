// Folha "Ligar a…" no leitor: busca uma nota ou um evento já existente e grava o vínculo no grafo (`links`),
// com confirmação em aviso e opção Desfazer.
import { CalendarCheck, StickyNote } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useEventLinker, useLinksDataMaybe, useNoteLinker, type EventChoice, type NoteChoice } from '@/features/links';
import { errorText } from '@/shared/lib/errorText';
import { EmptyState, ListGroup, NavRow, SearchField, Sheet, makeStyles, useToast } from '@/shared/ui';

export interface LinkPassageSheetProps {
  visible: boolean;
  /** referência em exibição, ex.: "Romanos 8:28" */
  label: string;
  /** referência OSIS gravada no link, ex.: "ROM.8.28" ou "ROM.8.28-30" */
  osis: string;
  onClose(): void;
  onLinked(): void;
}

export function LinkPassageSheet({ visible, label, osis, onClose, onLinked }: LinkPassageSheetProps) {
  const s = useStyles();
  const toast = useToast();
  const links = useLinksDataMaybe()?.links ?? null;
  const noteLinker = useNoteLinker();
  const eventLinker = useEventLinker();
  const [query, setQuery] = useState('');
  const [notes, setNotes] = useState<NoteChoice[]>([]);
  const [events, setEvents] = useState<EventChoice[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void Promise.all([
      noteLinker ? noteLinker.search(query).catch(() => []) : Promise.resolve([]),
      eventLinker ? eventLinker.search(query).catch(() => []) : Promise.resolve([]),
    ]).then(([n, e]) => {
      if (!active) return;
      setNotes(n.slice(0, 8));
      setEvents(e.slice(0, 6));
    });
    return () => {
      active = false;
    };
  }, [visible, query, noteLinker, eventLinker]);

  const attach = async (type: 'note' | 'event', id: string, title: string) => {
    if (!links || busy) return;
    setBusy(true);
    try {
      const created = await links.add({ type, id }, { target_type: 'bible', target_ref: osis, relation: 'about' });
      setQuery('');
      onLinked();
      toast({
        message: `Ligado a “${title}”`,
        actionLabel: 'Desfazer',
        onAction: () => {
          void links.remove(created.id).catch((e: unknown) => toast({ message: `Não deu para desfazer: ${errorText(e)}` }));
        },
      });
    } catch (e) {
      toast({ message: `Não deu para ligar o trecho: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const hasResults = notes.length > 0 || events.length > 0;

  return (
    <Sheet visible={visible} onClose={onClose} title="Ligar a…" subtitle={label}>
      <View style={s.body}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Buscar nota ou evento" />
        <ScrollView style={s.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {hasResults ? (
            <ListGroup>
              {notes.map((n) => (
                <NavRow
                  key={`note.${n.id}`}
                  icon={StickyNote}
                  module="notes"
                  label={n.title}
                  meta="Nota"
                  onPress={() => void attach('note', n.id, n.title)}
                />
              ))}
              {events.map((e) => (
                <NavRow
                  key={`event.${e.id}`}
                  icon={CalendarCheck}
                  module="agenda"
                  label={e.title}
                  meta={e.meta ?? 'Evento'}
                  onPress={() => void attach('event', e.id, e.title)}
                />
              ))}
            </ListGroup>
          ) : (
            <EmptyState compact message="Nenhuma nota ou evento encontrado." />
          )}
        </ScrollView>
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space[3], flexShrink: 1 },
  list: { maxHeight: t.size.listRow * 5 },
}));
