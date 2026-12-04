import type { Note } from '@glife/domain/notes';
import { Pin } from 'lucide-react-native';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { relativeDay } from '@/shared/lib/dates';
import { NavigationSource } from '@/shared/navigation/NavigationSource';
import { Icon, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

import { noteExcerpt } from './excerpt';

/**
 * Nota em cartão da grade (layout padrão): branco r20, título de 2 linhas, trecho de 3 e, no pé, a data e a pasta.
 * Altura mínima de 168 para a grade ficar alinhada. Fixada ganha um alfinete discreto ao lado da data.
 */
export function NoteCard({ note, folder, onPress, onLongPress }: { note: Note; folder?: string; onPress: () => void; onLongPress?: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const excerpt = noteExcerpt(note.body_md);
  const title = note.title || 'Sem título';
  return (
    <NavigationSource
      id={note.id}
      enabled={false}
      accessibilityRole="button"
      accessibilityLabel={[title, note.pinned ? 'fixada' : null, folder].filter(Boolean).join(', ')}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.cell}
    >
      <Animated.View style={[s.card, press.style]}>
        <Text variant="item" numberOfLines={2} style={s.title}>
          {title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={3} style={s.body}>
          {excerpt || ' '}
        </Text>
        <View style={s.foot}>
          <View style={s.when}>
            {note.pinned && <Icon icon={Pin} size={t.icon.tiny} color="textTertiary" />}
            <Text variant="headerCaption" tone="tertiary" numeric numberOfLines={1}>
              {relativeDay(note.updated_at)}
            </Text>
          </View>
          {!!folder && (
            <Text variant="headerCaption" tone="tertiary" numberOfLines={1} style={s.folder}>
              {folder}
            </Text>
          )}
        </View>
      </Animated.View>
    </NavigationSource>
  );
}

const useStyles = makeStyles((t) => ({
  cell: { flex: 1 },
  card: { flex: 1, minHeight: t.size.noteCard, borderRadius: t.radius.tile, backgroundColor: t.colors.card, padding: t.space[4], gap: t.space[2] },
  title: { fontFamily: t.type.emphasis.font, fontSize: t.type.item.fontSize },
  body: { flex: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[1.5] },
  when: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], flexShrink: 0 },
  folder: { flexShrink: 1, textAlign: 'right' },
}));
