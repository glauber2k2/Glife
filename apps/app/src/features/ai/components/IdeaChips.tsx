// Ideias tonais com "+" sob os campos dos Ajustes do Glife: tocar acrescenta o texto ao campo.
import { Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon, Text, makeStyles, useTheme } from '@/shared/ui';

export function IdeaChips({ ideas, onAdd }: { ideas: readonly string[]; onAdd: (idea: string) => void }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.row}>
      {ideas.map((idea) => (
        <Pressable
          key={idea}
          onPress={() => onAdd(idea)}
          accessibilityRole="button"
          accessibilityLabel={`Acrescentar: ${idea}`}
          style={({ pressed }) => [s.chip, pressed && s.pressed]}
        >
          <Icon icon={Plus} size={t.icon.tiny} color="tonalInk" />
          <Text variant="chip" tone="tonal">
            {idea}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], height: t.size.chipSmall, paddingHorizontal: t.space[3], borderRadius: t.radius.full, backgroundColor: t.colors.tonal },
  pressed: { opacity: t.opacity.pressed },
}));
