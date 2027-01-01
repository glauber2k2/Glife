// Menu do tablet em diante: trilho de 76 (600–1359 e quando recolhido) ou barra de 244 com nomes (a partir de 1360).
// Uma pílula tonal desliza até o item aberto; o Criar é o único botão cheio.
import { router, type Href } from 'expo-router';
import { BookOpen, CalendarDays, House, Images, KeyRound, PanelLeft, Plus, Salad, Search, ShoppingBasket, SlidersHorizontal, StickyNote, TrendingUp, Wallet, type LucideIcon } from 'lucide-react-native';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconButton, Mascot, Text, makeStyles, shellMetrics, useFrame, usePress, useReduceMotion, useShell, useTheme } from '@/shared/ui';

import { CreateSheet } from './CreateSheet';
import { NAV_ITEMS, type NavItem, type NavKey } from './sideNavItems';

const ICONS: Record<Exclude<NavKey, 'ai'>, LucideIcon> = {
  home: House,
  agenda: CalendarDays,
  notes: StickyNote,
  bible: BookOpen,
  finance: Wallet,
  investments: TrendingUp,
  shopping: ShoppingBasket,
  diet: Salad,
  gallery: Images,
  vault: KeyRound,
  settings: SlidersHorizontal,
};

/** Troca de módulo: aba volta para a base da pilha; espaço abre por cima dela, sem empilhar um sobre o outro. */
function open(item: NavItem, onTabs: boolean) {
  const href = item.href as Href;
  if (!onTabs) router.dismissTo(href);
  else if (item.group === 'main') router.navigate(href);
  else router.push(href);
}

export interface SideNavProps {
  active: NavKey;
  /** a rota atual é uma das abas (base da pilha) */
  onTabs: boolean;
  /** uma janela de criação está aberta: o menu escurece junto e o toque a fecha */
  veiled: boolean;
}

export function SideNav({ active, onTabs, veiled }: SideNavProps) {
  const s = useStyles();
  const t = useTheme();
  const frame = useFrame();
  const shell = useShell();
  const insets = useSafeAreaInsets();
  const [creating, setCreating] = useState(false);
  const [boxes, setBoxes] = useState<Partial<Record<NavKey, { y: number; height: number }>>>({});
  const named = frame.kind === 'sidebar' && !shell.folded;
  const { gap, nav } = shellMetrics(frame, shell.folded);
  const search = () => router.push('/busca');

  const row = (item: NavItem) => (
    <Item
      key={item.key}
      item={item}
      named={named}
      short={frame.short}
      active={item.key === active}
      onPress={() => open(item, onTabs)}
      onBox={(y, height) => setBoxes((b) => (b[item.key]?.y === y && b[item.key]?.height === height ? b : { ...b, [item.key]: { y, height } }))}
    />
  );
  const group = (g: NavItem['group']) => NAV_ITEMS.filter((i) => i.group === g).map(row);

  return (
    <View
      style={[
        s.host,
        { width: (nav + gap * 2) * t.scale + insets.left, paddingLeft: gap * t.scale + insets.left, paddingRight: gap * t.scale, paddingTop: gap * t.scale + insets.top, paddingBottom: gap * t.scale + insets.bottom },
      ]}
    >
      <View style={s.card} role="navigation" aria-label="Menu principal">
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, named ? s.contentNamed : s.contentRail]}>
          <Pill box={boxes[active]} named={named} />
          {named ? (
            <View style={s.brand}>
              <Mascot size={t.size.tag} />
              <Text variant="wordmarkSmall" style={s.brandText}>
                Glife
              </Text>
              <IconButton icon={PanelLeft} label="Recolher menu" variant="ghost" onPress={() => shell.setFolded(true)} />
            </View>
          ) : frame.kind === 'sidebar' ? (
            <IconButton icon={PanelLeft} label="Expandir menu" variant="ghost" onPress={() => shell.setFolded(false)} />
          ) : (
            <View style={s.brandRail}>
              <Mascot size={t.size.tag} />
            </View>
          )}
          {named ? (
            <Hover accessibilityRole="search" label="Buscar (Ctrl K)" onPress={search} style={s.search}>
              <Icon icon={Search} size={t.icon.small} color="textTertiary" />
              <Text variant="small" tone="tertiary" style={s.grow}>
                Buscar
              </Text>
              <Text variant="mono" tone="quaternary">
                Ctrl K
              </Text>
            </Hover>
          ) : (
            <IconButton icon={Search} label="Buscar" variant="ghost" onPress={search} />
          )}
          <Create named={named} open={creating} onPress={() => setCreating(true)} />
          {group('main')}
          {named ? (
            <Text variant="caption" tone="tertiary" style={s.group}>
              Espaços
            </Text>
          ) : (
            <View style={s.line} />
          )}
          {group('spaces')}
          <View style={s.spacer} />
          {group('end')}
        </ScrollView>
      </View>
      <CreateSheet visible={creating} onClose={() => setCreating(false)} />
      {veiled && <Veil onPress={shell.closeWindow} />}
    </View>
  );
}

function Pill({ box, named }: { box?: { y: number; height: number }; named: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const y = useSharedValue(0);
  const placed = useRef<{ named: boolean } | null>(null);
  const height = named ? (box?.height ?? 0) : t.size.tabIndicatorHeight;
  const target = box ? (named ? box.y : box.y + t.space[0.5]) : null;
  useLayoutEffect(() => {
    if (target === null) return;
    // Primeira medida e troca trilho/barra: já nasce no lugar.
    const jump = !placed.current || placed.current.named !== named || reduceMotion;
    placed.current = { named };
    y.set(jump ? target : withTiming(target, { duration: t.motion.emphasis, easing: Easing.bezier(...t.easing.standard) }));
  }, [target, named, reduceMotion, y, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  if (target === null) return null;
  return <Animated.View pointerEvents="none" style={[s.pill, named ? s.pillNamed : s.pillRail, { height }, style]} />;
}

function Item({ item, named, short, active, onPress, onBox }: { item: NavItem; named: boolean; short: boolean; active: boolean; onPress: () => void; onBox: (y: number, height: number) => void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const [hover, setHover] = useState(false);
  const glyph = item.key === 'ai' ? <Mascot size={t.icon.large} /> : <Icon icon={ICONS[item.key]} color={active ? 'tonalInk' : hover ? 'text' : 'textSecondary'} />;
  return (
    <Pressable
      role="link"
      accessibilityLabel={item.label}
      aria-current={active ? 'page' : undefined}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onLayout={(e) => onBox(e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
      style={[named ? [s.item, short && s.itemShort] : [s.itemRail, short && s.itemRailShort], named && hover && !active && s.hover]}
    >
      <Animated.View style={[named ? s.itemBody : s.itemBodyRail, press.style]}>
        <View style={named ? s.glyph : s.glyphRail}>{glyph}</View>
        {(named || !short) && (
          <Text variant={named ? 'rowTitle' : 'tab'} tone={active ? 'tonal' : hover ? 'primary' : 'secondary'} numberOfLines={1}>
            {item.label}
          </Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

function Create({ named, open: expanded, onPress }: { named: boolean; open: boolean; onPress: () => void }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Criar"
      accessibilityState={{ expanded }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={named ? s.createNamed : s.createRail}
    >
      {({ hovered }: { hovered?: boolean }) => (
        <Animated.View style={[s.create, hovered && s.createHover, press.style]}>
          <Icon icon={Plus} color="onAccent" />
          {named && (
            <Text variant="rowTitle" tone="onAccent">
              Criar
            </Text>
          )}
        </Animated.View>
      )}
    </Pressable>
  );
}

function Hover({ children, label, onPress, style, accessibilityRole }: { children: ReactNode; label: string; onPress: () => void; style: object; accessibilityRole: 'search' | 'button' }) {
  const press = usePress();
  return (
    <Pressable accessibilityRole={accessibilityRole} accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[style, press.style]}>{children}</Animated.View>
    </Pressable>
  );
}

function Veil({ onPress }: { onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const v = useSharedValue(0);
  useLayoutEffect(() => {
    v.set(withTiming(1, { duration: t.motion.standard }));
  }, [v, t]);
  const style = useAnimatedStyle(() => ({ opacity: v.get() }));
  return (
    <Animated.View style={[s.veil, style]}>
      <Pressable accessibilityLabel="Fechar" tabIndex={-1} onPress={onPress} style={s.grow} />
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  host: { flexShrink: 0 },
  card: { flex: 1, borderRadius: t.pane.radius, backgroundColor: t.colors.card, overflow: 'hidden' },
  content: { flexGrow: 1, gap: t.space[0.5] },
  contentNamed: { paddingVertical: t.space[3.5], paddingHorizontal: t.space[3] },
  contentRail: { paddingVertical: t.space[3], alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], height: t.pane.navCreate, paddingLeft: t.space[2], marginBottom: t.space[1] },
  brandText: { flex: 1, fontSize: t.type.wordmarkSmall.fontSize - t.space[0.5] },
  brandRail: { height: t.pane.navSearch, justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], height: t.pane.navSearch, paddingHorizontal: t.space[3.5], borderRadius: t.pane.navPill, backgroundColor: t.colors.bg },
  createNamed: { marginTop: t.space[2], marginBottom: t.space[2.5] },
  createRail: { width: t.pane.navCreate, marginTop: t.space[1], marginBottom: t.space[2.5] },
  create: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[2], height: t.pane.navCreate, borderRadius: t.pane.navPill, backgroundColor: t.colors.accent },
  createHover: { backgroundColor: t.colors.accentPressed },
  pill: { position: 'absolute', top: t.space[0], backgroundColor: t.colors.tonal },
  pillNamed: { left: t.space[3], right: t.space[3], borderRadius: t.pane.navPill },
  pillRail: { alignSelf: 'center', width: t.size.tabIndicatorWidth, borderRadius: t.radius.full },
  item: { height: t.pane.navItem, borderRadius: t.pane.navPill, justifyContent: 'center' },
  itemShort: { height: t.pane.navItemShort },
  itemBody: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], paddingHorizontal: t.space[3.5] },
  glyph: { width: t.icon.large, alignItems: 'center' },
  hover: { backgroundColor: t.colors.bg },
  itemRail: { width: t.pane.rail, height: t.pane.railItem, paddingTop: t.space[0.5] },
  itemRailShort: { height: t.pane.railItemShort - t.space[2] },
  itemBodyRail: { alignItems: 'center', gap: t.space[0.5] },
  glyphRail: { height: t.size.tabIndicatorHeight, justifyContent: 'center' },
  group: { marginTop: t.space[2.5], marginBottom: t.space[1], marginLeft: t.space[3.5] },
  line: { width: t.space[6], height: t.hairline, backgroundColor: t.colors.hairline, marginVertical: t.space[1.5] },
  spacer: { flexGrow: 1 },
  grow: { flex: 1 },
  veil: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0], backgroundColor: t.colors.scrim },
}));
