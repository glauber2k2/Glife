// Sugestões de comandos "/" do estudo bíblico (08/12/2026): flutuam acima do compositor enquanto o texto é "/algo";
// no máximo 5, as que combinam com o que foi digitado. Tocar preenche o campo com o comando e um espaço.
import type { BibleCommand } from '@glife/domain/ai';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text, makeStyles, riseIn, useReduceMotion, useTheme, usePress } from '@/shared/ui';

export function CommandSuggestions({ items, onPick }: { items: readonly BibleCommand[]; onPick: (name: string) => void }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  if (!items.length) return null;
  return (
    <Animated.View
      entering={reduceMotion ? riseIn(0, t.motion.reduced) : riseIn(t.space[1], t.motion.tap)}
      style={s.box}
      accessibilityRole="menu"
      accessibilityLabel="Comandos de estudo"
    >
      {items.map((c, i) => (
        <Row key={c.name} command={c} first={i === 0} onPick={onPick} />
      ))}
    </Animated.View>
  );
}

function Row({ command, first, onPick }: { command: BibleCommand; first: boolean; onPick: (name: string) => void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable
      onPress={() => onPick(command.name)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="menuitem"
      accessibilityLabel={`Usar /${command.name}: ${command.description}`}
    >
      <Animated.View style={[s.row, !first && s.divider, press.style]}>
        <Text variant="emphasis" tone="accent" numberOfLines={1}>
          /{command.name}
        </Text>
        <View style={s.description}>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {command.description}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  box: {
    backgroundColor: t.colors.card,
    borderRadius: t.radius.card,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[1],
    boxShadow: t.colors.shadow.level2,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.touch.minTarget, paddingVertical: t.space[2] },
  divider: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  description: { flex: 1, minWidth: 0 },
}));
