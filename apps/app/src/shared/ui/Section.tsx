import { ChevronRight } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from './Button';
import { BlockContext, useGrowBlock } from './block';
import { Icon } from './Icon';
import { Mascot, type MascotMood } from './Mascot';
import { usePane } from './pane';
import { useSurface } from './surface';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';

export interface SectionProps {
  /** rótulo do grupo */
  title?: string;
  /** ação à direita do título */
  action?: ReactNode;
  /** label — rótulo 12 em caixa alta (Ajustes, formulários) · heading — título 20 de seção (Início, listas) */
  kind?: 'label' | 'heading';
  /** mantido por compatibilidade: o Cobalto separa blocos por espaço, sem linha */
  divider?: boolean;
  children: ReactNode;
}

/** Bloco de tela: título e o conteúdo, normalmente um Card ou ListGroup. Nas colunas da folha, cresce com as linhas. */
export function Section({ title, action, kind = 'label', children }: SectionProps) {
  const s = useStyles();
  const pane = usePane();
  // Em formulários e folhas o título é um rótulo pequeno; nas páginas, título de seção.
  const small = kind === 'label' && (pane.kind === 'window' || pane.kind === 'sheet');
  return (
    <Block>
      {(title || action) && (
        <View style={s.header}>
          {title ? (
            <Text variant={small ? 'overline' : pane.flat ? 'paneSection' : 'heading'} tone={small ? 'secondary' : 'primary'} accessibilityRole="header" style={s.title}>
              {title}
            </Text>
          ) : (
            <View />
          )}
          {action}
        </View>
      )}
      {children}
    </Block>
  );
}

export interface BlockProps {
  children: ReactNode;
  /** ocupa a sobra de altura da coluna mesmo sem lista (gráfico, calendário) */
  fill?: boolean;
}

/** Título + conteúdo com o espaço padrão. Numa coluna alta, a sobra é dividida pelas linhas da lista de dentro. */
export function Block({ children, fill }: BlockProps) {
  const s = useStyles();
  const { flat } = usePane();
  const { port, style } = useGrowBlock(fill);
  return (
    <BlockContext.Provider value={port}>
      <View style={[s.section, flat && s.sectionPane, style]}>{children}</View>
    </BlockContext.Provider>
  );
}

export interface SectionHeaderProps {
  title: string;
  /** ação complementar, independente do link (ex.: ocultar valores) */
  accessory?: ReactNode;
  /** link à direita ("Ver tudo") */
  actionLabel?: string;
  onAction?: () => void;
  /** texto discreto à direita (ex.: total do dia); com ação, vem antes do link */
  meta?: string;
}

const LEADS_TO = /^(Ver|Abrir|Tod[ao]s)\b/;

/** Título de seção. Quando a ação leva a outra tela, o próprio título é o link; outras ações ficam à direita. */
export function SectionHeader({ title, actionLabel, onAction, meta, accessory }: SectionHeaderProps) {
  const s = useStyles();
  const t = useTheme();
  const { flat, kind } = usePane();
  const link = !!onAction && !!actionLabel && LEADS_TO.test(actionLabel);
  const list = kind === 'list';
  const heading = (
    <Text variant={list ? 'caption' : flat ? 'paneSection' : 'heading'} tone={list ? 'tertiary' : 'primary'} accessibilityRole="header" style={s.title}>
      {title}
    </Text>
  );
  return (
    <View style={s.header}>
      {link ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`${title}: ${actionLabel}`} onPress={onAction} hitSlop={t.touch.hitSlop} style={s.titleLink}>
          {heading}
          <Icon icon={ChevronRight} size={t.icon.small} color="textQuaternary" />
        </Pressable>
      ) : (
        heading
      )}
      <View style={s.headerActions}>
        {accessory}
        {meta ? (
          <Text variant="caption" tone="tertiary" numeric numberOfLines={1} style={s.meta}>
            {meta}
          </Text>
        ) : null}
        {actionLabel && onAction && !link && (
          <Pressable accessibilityRole="button" onPress={onAction} hitSlop={t.touch.hitSlop + t.space[1]}>
            <Text variant="small" tone="accent" style={s.link}>
              {actionLabel}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function Divider() {
  const s = useStyles();
  return <View style={s.rule} />;
}

export interface EmptyStateProps {
  message: string;
  /** título curto acima da frase (com o mascote) */
  title?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** compacto: só a frase e um link, sem mascote (dentro de blocos) */
  compact?: boolean;
  mood?: MascotMood;
}

/** Estado vazio: mascote flutuando, título, uma frase gentil e uma ação. */
export function EmptyState({ message, title, actionLabel, onAction, compact, mood }: EmptyStateProps) {
  const s = useStyles();
  const t = useTheme();
  const surface = useSurface();
  const { flat } = usePane();
  if (compact || !title) {
    return (
      <View style={s.mini}>
        <Text variant="small" tone="tertiary" style={s.miniText}>
          {message}
        </Text>
        {actionLabel && onAction && <Button label={actionLabel} variant="ghost" size="sm" onPress={onAction} />}
      </View>
    );
  }
  return (
    <View style={[s.empty, flat && s.emptyPane]}>
      <Mascot size={t.size.mascot} eyes={surface === 'card' ? t.colors.card : t.colors.bg} mood={mood} float />
      <Text variant="heading" align="center" style={s.emptyTitle}>
        {title}
      </Text>
      <Text variant="body" tone="tertiary" align="center" style={s.emptyText}>
        {message}
      </Text>
      {actionLabel && onAction && <Button label={actionLabel} size="compact" selfAlign="center" onPress={onAction} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  sectionPane: { gap: t.space[2] },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: t.space[3], minHeight: t.pane.gapRoomy + t.space[2] },
  titleLink: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], flexShrink: 1, minWidth: 0 },
  meta: { flexShrink: 1 },
  title: { flexShrink: 1 },
  link: { fontFamily: t.type.chip.font },
  rule: { height: t.hairline, backgroundColor: t.colors.hairline, alignSelf: 'stretch' },
  mini: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.space[2], paddingVertical: t.space[1] },
  miniText: { flexShrink: 1 },
  empty: { alignItems: 'center', gap: t.space[2.5], paddingVertical: t.space[7], paddingHorizontal: t.space[3] },
  emptyPane: { flexGrow: 1, justifyContent: 'center' },
  emptyTitle: { marginTop: t.space[1.5] },
  emptyText: { maxWidth: t.layout.emptyTextMax, marginBottom: t.space[1] },
}));
