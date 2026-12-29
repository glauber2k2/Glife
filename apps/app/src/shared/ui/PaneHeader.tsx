// Cabeçalho único das folhas (tablet em diante): voltar, título 22 à esquerda, ferramentas, ações e a ação principal.
import { ChevronDown, ChevronLeft } from 'lucide-react-native';
import { cloneElement, createContext, isValidElement, useContext, type ReactElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Button, type ButtonProps } from './Button';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { usePane } from './pane';
import { Text } from './Text';
import { makeStyles, useFrame, useTheme } from './theme';
import { frame as limits } from './theme/tokens';

interface HeaderSlots {
  toolbar?: ReactNode;
  cta?: ReactNode;
}
/** O que a tela manda para dentro do cabeçalho (ferramentas e ação principal). */
export const HeaderSlotsContext = createContext<HeaderSlots>({});

/** Ação principal do rodapé que, na folha, sobe para o cabeçalho. */
export function isCta(node: ReactNode): node is ReactElement<ButtonProps> {
  return isValidElement(node) && node.type === Button;
}

/** O cabeçalho tem lugar para a ação? No detalhe estreito ela continua no rodapé. */
export function useCtaInHeader(): boolean {
  const { wide } = useFrame();
  const pane = usePane();
  return wide && pane.flat && pane.kind !== 'window' && !(pane.kind === 'detail' && pane.width < limits.rail);
}

/** As ferramentas cabem dentro da linha do título? */
export function useToolbarInHeader(): boolean {
  const { roomy } = useFrame();
  const pane = usePane();
  if (!pane.flat) return false;
  return pane.kind === 'page' ? roomy : pane.kind === 'detail' && pane.width >= limits.columns - limits.rail / 4;
}

export interface PaneHeaderProps {
  title?: string;
  eyebrow?: string;
  back?: ReactNode;
  right?: ReactNode;
  onTitlePress?: () => void;
  titleLabel?: string;
  chevron?: boolean;
}

export function PaneHeader({ title, eyebrow, back, right, onTitlePress, titleLabel, chevron }: PaneHeaderProps) {
  const s = useStyles();
  const t = useTheme();
  const pane = usePane();
  const { toolbar, cta } = useContext(HeaderSlotsContext);
  const list = pane.kind === 'list';
  const window = pane.kind === 'window';
  // Na janela o X fica no canto; a seta (etapa anterior) segue à esquerda.
  const steps = window && isValidElement<{ icon?: unknown }>(back) && back.props.icon === ChevronLeft;
  const titles = (
    <>
      {!!eyebrow && !window && (
        <Text variant="headerCaption" tone="tertiary" numberOfLines={1}>
          {eyebrow}
        </Text>
      )}
      {!!title && (
        <View style={s.titleRow}>
          <Text variant={list || window ? 'heading' : 'paneTitle'} accessibilityRole="header" numberOfLines={1} style={s.shrink}>
            {title}
          </Text>
          {chevron && <Icon icon={ChevronDown} size={t.icon.small} color="textTertiary" />}
        </View>
      )}
    </>
  );
  return (
    <View style={[s.row, window && s.rowWindow, list ? [s.rowList, !!back && s.rowListBack] : !!back && !window && s.rowBack]}>
      {(!window || steps) && back}
      {onTitlePress ? (
        <Pressable accessibilityRole="button" accessibilityLabel={titleLabel ?? title} onPress={onTitlePress} hitSlop={t.touch.hitSlop} style={s.titles}>
          {titles}
        </Pressable>
      ) : (
        <View style={s.titles}>{titles}</View>
      )}
      {!!toolbar && <View style={pane.kind === 'detail' ? s.toolbarSplit : s.toolbar}>{toolbar}</View>}
      {!!right && <View style={s.right}>{right}</View>}
      {isCta(cta) &&
        (list && cta.props.icon ? (
          <IconButton icon={cta.props.icon} label={cta.props.label} variant="tonal" disabled={!!cta.props.disabled} onPress={() => cta.props.onPress?.(undefined as never)} />
        ) : (
          cloneElement(cta, { size: list ? 'sm' : 'compact', variant: 'secondary', fullWidth: false, grow: false, selfAlign: 'center' })
        ))}
      {window && !steps && back}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.pane.headerHeight, paddingLeft: t.pane.gutter, paddingRight: t.pane.headerRight },
  rowBack: { paddingLeft: t.space[4] },
  rowList: { paddingLeft: t.pane.gutterList, paddingRight: t.pane.headerListRight },
  rowListBack: { paddingLeft: t.pane.headerListRight },
  rowWindow: { paddingLeft: t.space[6], paddingRight: t.space[3.5], minHeight: t.pane.windowHeader },
  titles: { flex: 1, minWidth: t.space[0], justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  shrink: { flexShrink: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], flexShrink: 0 },
  toolbar: { width: t.pane.toolbar },
  toolbarSplit: { width: t.pane.toolbarSplit },
}));
