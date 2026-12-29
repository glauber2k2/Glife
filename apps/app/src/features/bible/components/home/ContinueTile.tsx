// "Continuar lendo" no início da Bíblia: bloco cobalto com o capítulo, o versículo onde a leitura parou e a seta.
import { ArrowRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Text, makeStyles, usePress } from '@/shared/ui';

export interface ContinueTileProps {
  /** "Continuar lendo" ou "Começar a leitura" */
  eyebrow: string;
  title: string;
  /** versículo onde parou (null: começo do capítulo) */
  verse: number | null;
  /** texto desse versículo (vazio enquanto carrega) */
  text: string;
  minutes: number | null;
  onPress(): void;
}

export function ContinueTile({ eyebrow, title, verse, text, minutes, onPress }: ContinueTileProps) {
  const s = useStyles();
  const press = usePress();
  const where = verse ? `Você parou no versículo ${verse}` : minutes ? `Cerca de ${minutes} min` : 'Abrir capítulo';
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${eyebrow} ${title}, ${where}`}>
      <Animated.View style={[s.tile, press.style]}>
        <Text variant="chip" style={s.soft}>
          {eyebrow}
        </Text>
        <Text variant="continueTitle" style={s.ink} numberOfLines={1}>
          {title}
        </Text>
        {!!text && (
          <Text variant="scriptureCard" style={s.ink} numberOfLines={3}>
            “{text.trim()}”
          </Text>
        )}
        <View style={s.foot}>
          <Text variant="chip" numeric style={[s.ink, s.grow]} numberOfLines={1}>
            {where}
          </Text>
          <Icon icon={ArrowRight} color="onAccent" />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  tile: { borderRadius: t.radius.card, padding: t.space[5], gap: t.space[2], backgroundColor: t.colors.accent },
  ink: { color: t.colors.onAccent },
  soft: { color: t.colors.onAccent, opacity: t.opacity.soft },
  foot: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], marginTop: t.space[2] },
  grow: { flex: 1, minWidth: t.space[0] },
}));
