import { Ellipsis, type LucideIcon } from 'lucide-react-native';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { SurfaceProvider } from './surface';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { useReduceMotion } from './theme/ThemeProvider';
import { usePress } from './usePress';

export interface OverflowMenuItem {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  /** destrutivo: vai por último, separado por uma linha, em vermelho (quem chama pede confirmação) */
  destructive?: boolean;
  /** linha separadora antes do item */
  separated?: boolean;
}

/** O que dá para medir na janela (View nativa ou do web). */
interface Measurable {
  measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void;
}

export interface OverflowMenuProps {
  items: OverflowMenuItem[];
  /** "Mais opções" */
  label?: string;
}

/**
 * Menu de opções (…) do cabeçalho: sai do botão, alinhado à direita, 2 px abaixo do cabeçalho, e cresce do canto em
 * 240 ms. Itens de 48 com ícone de 20 cinza; até 6. Toque fora fecha.
 */
export function OverflowMenu({ items, label = 'Mais opções' }: OverflowMenuProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const anchor = useRef<Measurable | null>(null);
  const setAnchor = useCallback((node: Measurable | null) => {
    anchor.current = node;
  }, []);
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ top: 0, right: 0 });
  const p = useSharedValue(0);

  useEffect(() => {
    if (!open) return;
    const [a, b, c, d] = t.easing.enter;
    p.set(0);
    p.set(withTiming(1, { duration: reduceMotion ? t.motion.reduced : t.motion.standard, easing: Easing.bezier(a, b, c, d) }));
  }, [open, p, reduceMotion, t]);

  const show = () => {
    anchor.current?.measureInWindow((x, y, w, h) => {
      // O cabeçalho tem 56; o botão de 42 fica centrado nele: o menu sai 2 px abaixo da borda do cabeçalho.
      const below = (t.layout.headerDetail - t.size.iconButton) / 2 + t.layout.menuGap;
      // Perto do rodapé (menu de uma linha), abre para cima em vez de sair da janela.
      const tall = items.length * t.size.menuItem + t.space[6];
      const top = y + h + below;
      setPlace({ top: top + tall > height ? Math.max(t.space[3], y - tall) : top, right: Math.max(t.layout.gutter, width - (x + w)) });
      setOpen(true);
    });
  };
  const ordered = [...items.filter((i) => !i.destructive), ...items.filter((i) => i.destructive)];
  const box = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: reduceMotion ? [] : [{ scale: t.pressScale.pop + (1 - t.pressScale.pop) * p.get() }],
  }));

  return (
    <View ref={setAnchor as never} collapsable={false}>
      <IconButton icon={Ellipsis} label={label} variant={open ? 'tonal' : 'card'} onPress={show} />
      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" style={s.backdrop} onPress={() => setOpen(false)} />
        <Animated.View accessibilityRole="menu" style={[s.menu, { top: place.top, right: place.right }, box]}>
          <SurfaceProvider value="card">
            {ordered.map((item, i) => (
              <Fragment key={item.label}>
                {(item.separated || (item.destructive && i > 0 && !ordered[i - 1]?.destructive)) && <View style={s.sep} />}
                <MenuRow
                  item={item}
                  onPress={() => {
                    setOpen(false);
                    item.onPress();
                  }}
                />
              </Fragment>
            ))}
          </SurfaceProvider>
        </Animated.View>
      </Modal>
    </View>
  );
}

function MenuRow({ item, onPress }: { item: OverflowMenuItem; onPress: () => void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable accessibilityRole="menuitem" accessibilityLabel={item.label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      {({ pressed }) => (
        <Animated.View style={[s.row, pressed && s.rowPressed, press.style]}>
          <Icon icon={item.icon} color={item.destructive ? 'danger' : 'textTertiary'} />
          <Text tone={item.destructive ? 'danger' : 'primary'} style={s.rowText} numberOfLines={1}>
            {item.label}
          </Text>
        </Animated.View>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  backdrop: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0] },
  menu: {
    position: 'absolute',
    width: t.size.overflowMenu,
    padding: t.space[1.5],
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.menu,
    boxShadow: t.colors.shadow.level3,
    transformOrigin: 'top right',
  },
  row: { height: t.size.menuItem, flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingHorizontal: t.space[3], borderRadius: t.radius.segmentTrack },
  rowPressed: { backgroundColor: t.colors.soft },
  rowText: { flex: 1, fontSize: t.type.item.fontSize },
  sep: { height: t.hairline, backgroundColor: t.colors.hairline, marginVertical: t.space[1.5], marginHorizontal: t.space[2.5] },
}));
