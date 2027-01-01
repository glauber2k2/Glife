// Atalho em arte do Início (layout padrão): bloco r22 no tom suave do módulo, nome e apoio no tom forte e uma
// ilustração no canto, desenhada com três tons do mesmo matiz (forte, intermediário e quase branco).
import type { ReactNode } from 'react';
import { Pressable, View, type DimensionValue } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { Text, makeStyles, moduleColors, useTheme, usePress, type ModuleColors } from '@/shared/ui';

export type TileArt = 'finance' | 'investments' | 'inbox' | 'diet' | 'shopping' | 'gallery' | 'vault' | 'ai';

export interface ArtTileProps {
  title: string;
  /** linha de apoio (ex.: "Saldo do mês") */
  caption?: string;
  /** número em destaque (só no atalho grande) */
  value?: string;
  hue: number;
  art: TileArt;
  /** atalho grande (2 × 2) */
  large?: boolean;
  height: DimensionValue;
  onPress: () => void;
  accessibilityLabel?: string;
}

export function ArtTile({ title, caption, value, hue, art, large, height, onPress, accessibilityLabel }: ArtTileProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const c = moduleColors(hue, t.scheme);
  const small = !large && !caption;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, caption, value].filter(Boolean).join(', ')}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[s.cell, { height }]}
    >
      <Animated.View style={[s.tile, small && s.tileSmall, { backgroundColor: c.soft }, press.style]}>
        <Text variant={small ? 'tileTitleSmall' : 'tileTitle'} style={{ color: c.strong }} numberOfLines={1}>
          {title}
        </Text>
        {!!caption && (
          <Text variant="micro" numeric numberOfLines={1} style={[s.caption, large && s.captionLarge, { color: c.strong }]}>
            {caption}
          </Text>
        )}
        {!!value && (
          <Text variant="tileValue" numeric numberOfLines={1} style={{ color: c.strong }}>
            {value}
          </Text>
        )}
        <View pointerEvents="none" style={[s.art, art === 'finance' ? s.bleed : art === 'investments' || art === 'ai' ? s.wide : s.corner]}>
          {drawArt(art, c)}
        </View>
      </Animated.View>
    </Pressable>
  );
}


function drawArt(art: TileArt, c: ModuleColors): ReactNode {
  const ink = c.strong;
  switch (art) {
    case 'finance':
      return (
        <Svg width={140} height={104} viewBox="0 0 140 104">
          <G transform="rotate(-9 60 56)">
            <Rect x={8} y={26} width={100} height={62} rx={12} fill={c.mid} />
            <Rect x={8} y={40} width={100} height={10} fill={ink} opacity={0.22} />
            <Rect x={20} y={60} width={18} height={13} rx={3} fill={c.wash} />
            <Rect x={76} y={66} width={22} height={5} rx={2.5} fill={c.wash} opacity={0.8} />
          </G>
          <Rect x={94} y={90} width={40} height={9} rx={2} fill={ink} />
          <Ellipse cx={114} cy={90} rx={20} ry={6} fill={c.mid} />
          <Rect x={94} y={80} width={40} height={9} rx={2} fill={ink} />
          <Ellipse cx={114} cy={80} rx={20} ry={6} fill={c.mid} />
          <Rect x={94} y={70} width={40} height={9} rx={2} fill={ink} />
          <Ellipse cx={114} cy={70} rx={20} ry={6} fill={c.wash} />
          <Ellipse cx={114} cy={70} rx={9} ry={2.6} fill={ink} opacity={0.25} />
        </Svg>
      );
    case 'investments':
      return (
        <Svg width={80} height={42} viewBox="0 0 96 50">
          <Path d="M0 46 L16 36 L30 40 L46 24 L62 28 L78 12 L92 6 L92 50 L0 50Z" fill={c.mid} />
          <Path d="M0 46 L16 36 L30 40 L46 24 L62 28 L78 12 L92 6" fill="none" stroke={ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx={92} cy={6} r={4} fill={c.wash} stroke={ink} strokeWidth={2} />
        </Svg>
      );
    case 'inbox':
      return (
        <Svg width={56} height={40} viewBox="0 0 56 40">
          <Rect x={12} y={2} width={28} height={19} rx={3} fill={c.mid} transform="rotate(-8 26 11)" />
          <Rect x={18} y={7} width={28} height={18} rx={3} fill={c.wash} />
          <Path d="M18 9 L32 17 L46 9" fill="none" stroke={ink} strokeWidth={1.5} strokeLinejoin="round" opacity={0.45} />
          <Path d="M2 21 H17 L21 27 H35 L39 21 H54 V34 A4 4 0 0 1 50 38 H6 A4 4 0 0 1 2 34Z" fill={ink} />
        </Svg>
      );
    case 'diet':
      return (
        <Svg width={56} height={40} viewBox="0 0 56 40">
          <Ellipse cx={19} cy={13} rx={10} ry={5} fill={c.mid} transform="rotate(-28 19 13)" />
          <Ellipse cx={36} cy={12} rx={10} ry={5} fill={c.mid} transform="rotate(24 36 12)" />
          <Circle cx={27} cy={14} r={5} fill={c.wash} />
          <Path d="M2 18 H54 A26 20 0 0 1 2 18Z" fill={ink} />
          <Path d="M10 24 H46" stroke={c.soft} strokeWidth={1.5} strokeLinecap="round" opacity={0.35} />
        </Svg>
      );
    case 'shopping':
      return (
        <Svg width={56} height={40} viewBox="0 0 56 40">
          <Path d="M16 18 C16 4 40 4 40 18" fill="none" stroke={ink} strokeWidth={3} strokeLinecap="round" />
          <Rect x={18} y={9} width={9} height={13} rx={2} fill={c.wash} />
          <Circle cx={35} cy={14} r={6} fill={c.mid} />
          <Path d="M5 18 H51 L46 38 H10Z" fill={ink} />
          <Path d="M20 23 V33 M28 23 V33 M36 23 V33" stroke={c.soft} strokeWidth={1.5} strokeLinecap="round" opacity={0.35} />
        </Svg>
      );
    case 'gallery':
      return (
        <Svg width={56} height={40} viewBox="0 0 56 40">
          <Rect x={20} y={3} width={32} height={26} rx={5} fill={c.mid} transform="rotate(9 36 16)" />
          <Rect x={4} y={8} width={38} height={30} rx={5} fill={c.wash} />
          <Circle cx={14} cy={18} r={3.5} fill={c.mid} />
          <Path d="M7 35 L18 24 L25 30 L31 25 L39 33 V32 A3 3 0 0 1 36 35Z" fill={ink} strokeLinejoin="round" />
        </Svg>
      );
    case 'vault':
      return (
        <Svg width={56} height={40} viewBox="0 0 56 40">
          <Path d="M30 16 H54 V24 H50 V31 H43 V24 H30Z" fill={c.mid} />
          <Circle cx={17} cy={20} r={14} fill={ink} />
          <Circle cx={17} cy={20} r={5} fill={c.wash} />
        </Svg>
      );
    case 'ai':
      return (
        <Svg width={84} height={40} viewBox="0 0 96 46">
          <Rect x={0} y={12} width={60} height={30} rx={14} fill={c.wash} />
          <Path d="M12 38 L8 46 L20 40Z" fill={c.wash} />
          <Circle cx={18} cy={27} r={3} fill={ink} />
          <Circle cx={30} cy={27} r={3} fill={ink} opacity={0.6} />
          <Circle cx={42} cy={27} r={3} fill={ink} opacity={0.3} />
          <Path d="M80 2 C81 12 84 15 94 16 C84 17 81 20 80 30 C79 20 76 17 66 16 C76 15 79 12 80 2Z" fill={ink} />
          <Path d="M66 30 C66.5 35 68 36.5 73 37 C68 37.5 66.5 39 66 44 C65.5 39 64 37.5 59 37 C64 36.5 65.5 35 66 30Z" fill={c.mid} />
        </Svg>
      );
  }
}

const useStyles = makeStyles((t) => ({
  cell: { flex: 1, minWidth: 0 },
  tile: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: t.radius.artTile,
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[3.5],
    alignItems: 'flex-start',
  },
  tileSmall: { paddingHorizontal: t.space[2.5] },
  caption: { opacity: t.opacity.caption },
  captionLarge: { marginTop: t.space[0.5] },
  art: { position: 'absolute' },
  /** onde cada arte encosta no atalho (medidas do protótipo) */
  bleed: { right: -t.space[1.5], bottom: -t.space[1] },
  wide: { right: t.space[2.5], bottom: t.space[2] },
  corner: { right: t.space[2], bottom: t.space[1.5] },
}));
