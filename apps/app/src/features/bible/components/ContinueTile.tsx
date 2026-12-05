// "Continuar lendo" do início da Bíblia (layout padrão): atalho em arte no tom da Bíblia, 156 de altura, com o
// capítulo em destaque, o versículo onde parou e uma barra do quanto do capítulo já foi lido.
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Text, makeStyles, moduleColors, moduleHue, usePress, useTheme } from '@/shared/ui';

export interface ContinueTileProps {
  /** "Continuar lendo" ou "Começar a leitura" */
  caption: string;
  /** "Romanos 8" */
  title: string;
  verse: number;
  /** versículos do capítulo (null enquanto o texto carrega) */
  total: number | null;
  /** minutos estimados de leitura do capítulo */
  minutes?: number | null;
  /** já leu algo (sem leitura, a barra começa vazia) */
  started: boolean;
  onPress: () => void;
}

export function ContinueTile({ caption, title, verse, total, minutes, started, onPress }: ContinueTileProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const c = moduleColors(moduleHue.bible, t.scheme);
  const progress = total && started ? Math.min(1, verse / total) : 0;
  const pct = `${Math.round(progress * 100)}%`;
  const detail = total
    ? `Versículo ${verse} de ${total}${minutes ? ` · ${minutes} min` : ''}`
    : `Versículo ${verse}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${caption} ${title}, ${detail.toLowerCase()}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.tile, { backgroundColor: c.soft }, press.style]}>
        <View style={s.texts}>
          <Text variant="overline" style={[s.soft, { color: c.strong }]}>
            {caption}
          </Text>
          <Text variant="screenTitle" numberOfLines={1} adjustsFontSizeToFit style={[s.title, { color: c.strong }]}>
            {title}
          </Text>
          <Text variant="overline" numeric style={[s.soft, s.regular, { color: c.strong }]}>
            {detail}
          </Text>
        </View>
        <View style={s.progress} accessibilityLabel={`${pct} do capítulo`}>
          <View style={[s.track, { backgroundColor: c.mid }]}>
            <View style={[s.fill, { width: `${progress * 100}%`, backgroundColor: c.strong }]} />
          </View>
          <Text variant="headerCaption" numeric style={[s.pct, { color: c.strong }]}>
            {pct}
          </Text>
        </View>
        <View pointerEvents="none" style={s.art}>
          <Svg width={t.size.continueArt} height={t.size.continueArt * (40 / 56)} viewBox="0 0 56 40">
            <Path d="M28 9 C20 3 9 3 2 6 V35 C9 32 20 32 28 38Z" fill={c.wash} />
            <Path d="M28 9 C36 3 47 3 54 6 V35 C47 32 36 32 28 38Z" fill={c.mid} />
            <Path d="M28 9 V38" stroke={c.strong} strokeWidth={1.5} />
            <Path d="M39 2 h6 v20 l-3 -3 l-3 3z" fill={c.strong} />
            <Path d="M8 14 h12 M8 19 h12 M8 24 h9" stroke={c.strong} strokeWidth={1.5} strokeLinecap="round" opacity={0.35} />
          </Svg>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  tile: {
    height: t.size.continueTile,
    overflow: 'hidden',
    borderRadius: t.radius.artTile,
    paddingVertical: t.space[4],
    paddingHorizontal: t.space[4.5],
    justifyContent: 'space-between',
  },
  texts: { gap: t.space[0.5], maxWidth: '62%' },
  soft: { opacity: t.opacity.caption },
  regular: { fontFamily: t.type.caption.font },
  title: { fontFamily: t.type.dayStat.font, fontSize: t.type.screenTitle.fontSize + t.space[0.5] },
  progress: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  track: { flex: 1, height: t.size.readProgress, borderRadius: t.radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full },
  pct: { fontFamily: t.type.tag.font },
  art: { position: 'absolute', right: t.space[3.5], top: t.space[4.5] },
}));
