// Sugestão do Glife dentro das telas da Bíblia (protótipo, 06/12/2026): cartão tonal com o mascote, o texto e um
// link sublinhado ("Montar com o Glife", "Estudar com o Glife").
import { View } from 'react-native';

import { Mascot, Text, makeStyles, useTheme } from '@/shared/ui';

export function GlifeTip({ text, action, onAction }: { text: string; action: string; onAction(): void }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.root} accessibilityLabel="Sugestão do Glife">
      <Mascot size={t.size.iconButtonSmall - t.space[1]} color={t.colors.accent} eyes={t.colors.tonal} />
      <View style={s.body}>
        <Text variant="small" tone="tonal">
          {text}
        </Text>
        <Text variant="chip" tone="tonal" style={s.link} onPress={onAction} accessibilityRole="button">
          {action}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[3], padding: t.space[4], borderRadius: t.radius.tile, backgroundColor: t.colors.tonal },
  body: { flex: 1, minWidth: t.space[0], gap: t.space[2] },
  link: { alignSelf: 'flex-start', fontFamily: t.type.amount.font, textDecorationLine: 'underline', minHeight: t.space[6] },
}));
