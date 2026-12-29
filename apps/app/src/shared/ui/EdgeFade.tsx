import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useSurface } from './surface';
import { makeStyles, useTheme } from './theme';

/**
 * Esmaecido do layout padrão: protege o fim do conteúdo atrás da barra de abas (120) ou do CTA do rodapé (112).
 * Vai de transparente até a cor do fundo, cheia a partir de 55% da altura. Não recebe toque.
 */
export function EdgeFade({ height }: { height: number }) {
  const s = useStyles();
  const t = useTheme();
  const fill = useSurface() === 'card' ? t.colors.card : t.colors.bg;
  const id = `fade-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <View pointerEvents="none" style={[s.host, { height }]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={fill} stopOpacity={t.opacity.hidden} />
            <Stop offset={t.layout.fadeSolidAt} stopColor={fill} stopOpacity={t.opacity.full} />
            <Stop offset="1" stopColor={fill} stopOpacity={t.opacity.full} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: t.space[0], right: t.space[0], bottom: t.space[0] },
}));
