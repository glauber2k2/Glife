import { Children, createContext, isValidElement, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { BlockContext } from './block';
import { useGrow, usePane } from './pane';
import { SurfaceProvider } from './surface';
import { makeStyles, useFrame, useTheme } from './theme';
import { usePress } from './usePress';

export interface CardProps {
  children: ReactNode;
  /** white (padrão) · tonal (IA, destaque calmo) · inverse (fatura, momentos de destaque) · soft (cartão dentro de cartão) */
  tone?: 'white' | 'tonal' | 'inverse' | 'soft';
  /** respiro interno: 18 (padrão), 16, 14 ou 0 */
  padding?: 'md' | 'sm' | 'tight' | 'none';
  /** espaço entre os filhos */
  gap?: number;
  /** na folha, continua como bloco cinza (grupo de campos, número em destaque) */
  boxed?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Cartão do Cobalto: branco, r24, sem borda e sem sombra. Tocável afunda 0,96. */
export function Card({ children, tone = 'white', padding = 'md', gap, boxed, onPress, accessibilityLabel, style }: CardProps) {
  const s = useStyles();
  const press = usePress(!onPress);
  const { flat } = usePane();
  // Dentro da folha não há caixa sobre caixa: o cartão branco vira só um agrupamento.
  const bare = flat && tone === 'white';
  const body = (
    <SurfaceProvider value={bare && boxed ? 'bg' : 'card'}>
      <View style={[s.card, s[tone], s[padding], bare && (boxed ? s.boxed : s.bare), gap !== undefined && { gap }, !onPress && style, bare && !boxed && s.unpadded]}>{children}</View>
    </SurfaceProvider>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={style}>
      <Animated.View style={press.style}>{body}</Animated.View>
    </Pressable>
  );
}

const ListGroupContext = createContext(false);

/** Linhas dentro de um ListGroup não desenham a própria divisória: o grupo desenha, recuada até o texto. */
export function useInListGroup() {
  return useContext(ListGroupContext);
}

export interface ListGroupProps {
  children: ReactNode;
  /** recuo da divisória: 52 quando as linhas têm ícone de 40 (padrão: detecta pela prop `icon`/`leading` do filho) */
  inset?: number;
  /** linhas com respiro lateral próprio (padding 0 no grupo): seleção que pinta a linha inteira */
  flush?: boolean;
  /** linhas altas (com botões dentro): ficam na altura natural em vez de dividir a sobra da coluna */
  still?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Lista agrupada: cartão com divisórias recuadas até o texto; na folha, linhas soltas que respondem ao mouse. */
export function ListGroup({ children, inset, flush, still, style }: ListGroupProps) {
  const s = useStyles();
  const t = useTheme();
  const { flat, kind } = usePane();
  const grow = useGrow() && !still;
  const block = useContext(BlockContext);
  const rows = Children.toArray(children).filter(Boolean);
  const count = rows.length;
  const id = useId();
  useEffect(() => {
    if (!grow || !block) return;
    block.report(id, count);
    return () => block.report(id, 0);
  }, [grow, block, id, count]);
  const loose = flat && kind !== 'window';
  return (
    <SurfaceProvider value="card">
      <ListGroupContext.Provider value>
        <View style={[loose ? s.loose : s.group, flat && !loose && s.groupWindow, !loose && flush && s.flush, grow && [s.grow, { maxHeight: count * t.pane.rowMax }], style]}>
          {rows.map((row, i) => {
            const props = rowProps(row);
            const left = inset ?? (props.icon || props.leading || props.module ? t.size.rowInsetIcon : t.space[0]);
            const key = isValidElement(row) && row.key != null ? row.key : i;
            if (loose) {
              const before = i > 0 && !!rowProps(rows[i - 1]).selected;
              return (
                <LooseRow key={key} first={i === 0} inset={left} flush={!!flush} props={props} quiet={before} grow={grow}>
                  {row}
                </LooseRow>
              );
            }
            return (
              <View key={key}>
                {i > 0 && <View style={[s.divider, { left: left + (flush ? t.space[4] : t.space[0]) }, flush && s.dividerFlush]} />}
                {row}
              </View>
            );
          })}
        </View>
      </ListGroupContext.Provider>
    </SurfaceProvider>
  );
}

interface RowProps {
  icon?: unknown;
  leading?: unknown;
  module?: unknown;
  selected?: boolean;
  onPress?: unknown;
  onOpen?: unknown;
  onToggle?: unknown;
}

/** Props da linha, mesmo dentro de um embrulho de animação (`<Animated.View><ListItem/></Animated.View>`). */
function rowProps(row: ReactNode): RowProps {
  if (!isValidElement(row)) return {};
  const own = row.props as RowProps & { children?: ReactNode };
  return isValidElement(own.children) && !('title' in own) && !('label' in own) ? (own.children.props as RowProps) : own;
}

const RowHoverContext = createContext(false);
/** O mouse está sobre a linha? Setas e ações secundárias só aparecem então. */
export const useRowHover = () => useContext(RowHoverContext);

function LooseRow({ children, first, inset, flush, props, quiet, grow }: { children: ReactNode; first: boolean; inset: number; flush: boolean; props: RowProps; quiet: boolean; grow: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const { short } = useFrame();
  const [hover, setHover] = useState(false);
  const active = !!(props.onPress ?? props.onOpen ?? props.onToggle);
  return (
    <View
      onPointerEnter={active ? (e) => e.nativeEvent.pointerType === 'mouse' && setHover(true) : undefined}
      onPointerLeave={active ? () => setHover(false) : undefined}
      style={[s.looseRow, short && s.looseRowShort, flush && s.looseFlush, grow && s.looseGrow, hover && s.hover, props.selected && s.selected]}
    >
      {!first && !quiet && !props.selected && <View style={[s.divider, s.dividerLoose, { left: inset + t.pane.rowInset }]} />}
      <RowHoverContext.Provider value={hover}>{children}</RowHoverContext.Provider>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { borderRadius: t.radius.card },
  white: { backgroundColor: t.colors.card },
  tonal: { backgroundColor: t.colors.tonal },
  inverse: { backgroundColor: t.colors.inverse },
  soft: { backgroundColor: t.colors.bg },
  md: { padding: t.space[4.5] },
  sm: { padding: t.space[4] },
  tight: { padding: t.space[3.5] },
  none: { padding: t.space[0] },
  group: {
    backgroundColor: t.colors.card,
    borderRadius: t.radius.card,
    paddingVertical: t.space[1],
    paddingHorizontal: t.space[4],
    overflow: 'hidden',
  },
  bare: { backgroundColor: 'transparent', padding: t.space[0], borderRadius: t.space[0] },
  // vem depois do estilo da tela: respiro de caixa não faz sentido sem caixa
  unpadded: { padding: t.space[0], paddingHorizontal: t.space[0], paddingVertical: t.space[0], paddingTop: t.space[0], paddingBottom: t.space[0], paddingLeft: t.space[0], paddingRight: t.space[0] },
  boxed: { backgroundColor: t.colors.bg, borderRadius: t.radius.tile },
  groupWindow: { backgroundColor: t.colors.bg, borderRadius: t.radius.tile },
  loose: { marginHorizontal: -t.pane.rowInset },
  grow: { flexGrow: 1 },
  looseRow: { minHeight: t.pane.row, justifyContent: 'center', paddingHorizontal: t.pane.rowInset, borderRadius: t.pane.rowRadius },
  looseRowShort: { minHeight: t.pane.rowShort },
  looseFlush: { paddingHorizontal: t.space[0], overflow: 'hidden' },
  looseGrow: { flexGrow: 1 },
  hover: { backgroundColor: t.colors.bg },
  selected: { backgroundColor: t.colors.tonal },
  dividerLoose: { right: t.pane.rowInset },
  flush: { paddingHorizontal: t.space[0] },
  divider: { position: 'absolute', top: t.space[0], right: t.space[0], height: t.hairline, backgroundColor: t.colors.hairline, zIndex: 1 },
  dividerFlush: { right: t.space[4] },
}));
