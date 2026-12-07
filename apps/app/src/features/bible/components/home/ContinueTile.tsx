// Cartão "Continuar lendo" do início da Bíblia (protótipo Bíblia, 06/12/2026): bloco rosa da Bíblia com o capítulo,
// "Versículo X de Y · N min", barra de progresso com o percentual e o desenho do livro aberto no canto.
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text, makeStyles, moduleColors, moduleHue, usePress, useTheme } from '@/shared/ui';

export interface ContinueTileProps {
  /** "Continuar lendo" ou "Começar a leitura" */
  eyebrow: string;
  title: string;
  /** versículo onde parou (null: começo do capítulo) */
  verse: number | null;
  /** versículos do capítulo (null enquanto carrega) */
  total: number | null;
  minutes: number | null;
  onPress(): void;
}

export function ContinueTile({ eyebrow, title, verse, total, minutes, onPress }: ContinueTileProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const c = moduleColors(moduleHue.bible, t.scheme);
  const pct = total ? Math.round(((verse ?? 0) / total) * 100) : 0;
  const meta = [total ? (verse ? `Versículo ${verse} de ${total}` : `${total} versículos`) : null, minutes ? `${minutes} min` : null].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${eyebrow} ${title}${meta ? `, ${meta}` : ''}`}>
      <Animated.View style={[s.tile, { backgroundColor: c.soft }, press.style]}>
        <View style={s.art} pointerEvents="none">
          <Svg width={t.size.continueArtWidth} height={t.size.continueArtHeight} viewBox="0 0 56 40">
            <Path d="M28 9 C20 3 9 3 2 6 V35 C9 32 20 32 28 38Z" fill={c.paper} />
            <Path d="M28 9 C36 3 47 3 54 6 V35 C47 32 36 32 28 38Z" fill={c.mid} />
            <Path d="M28 9 V38" stroke={c.strong} strokeWidth={t.icon.strokeWidth} />
            <Path d="M39 2 h6 v20 l-3 -3 l-3 3z" fill={c.strong} />
            <Path d="M8 14 h12 M8 19 h12 M8 24 h9" stroke={c.strong} strokeWidth={t.icon.strokeWidth} strokeLinecap="round" opacity={t.opacity.faint} />
          </Svg>
        </View>
        <View style={s.texts}>
          <Text variant="eyebrowMedium" style={[s.soft, { color: c.strong }]}>
            {eyebrow}
          </Text>
          <Text variant="continueTitle" style={{ color: c.strong }} numberOfLines={1}>
            {title}
          </Text>
          {!!meta && (
            <Text variant="rowMeta" numeric style={[s.soft, { color: c.strong }]}>
              {meta}
            </Text>
          )}
        </View>
        <View style={s.progress}>
          <View style={[s.track, { backgroundColor: c.mid }]}>
            <View style={[s.fill, { width: `${pct}%`, backgroundColor: c.strong }]} />
          </View>
          <Text variant="tagSmall" style={{ color: c.strong }} numeric>
            {pct}%
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  tile: {
    height: t.size.continueTile,
    borderRadius: t.radius.artTile,
    paddingVertical: t.space[4],
    paddingHorizontal: t.space[4.5],
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  art: { position: 'absolute', top: t.space[4], right: t.space[4] },
  texts: { gap: t.space[0.5], maxWidth: '68%' },
  soft: { opacity: t.opacity.soft },
  progress: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  track: { flex: 1, height: t.size.continueTrack, borderRadius: t.radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full },
}));
