// Linha de lista do módulo Bíblia (protótipo Bíblia, 06/12/2026): bloco de ícone 40 r13 com fundo e cor livres
// (grifo na cor dele, nota em amarelo, sublinhado no cinza), título 15/500, apoio 13 numa linha e chevron.
// Vive num ListGroup (passe `leading` para a divisória recuar até o texto).
import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Text, makeStyles, usePress, useTheme, usePane, useRowHover } from '@/shared/ui';

export interface BibleRowLead {
  icon: LucideIcon;
  /** só quando o fundo diz algo (cor do grifo, capítulo lido); sem ele, neutro */
  bg?: string;
  fg: string;
}

export interface BibleRowProps {
  /** bloco do ícone; também diz ao ListGroup para recuar a divisória */
  leading?: BibleRowLead;
  /** conteúdo próprio no lugar do bloco (anel, rádio, abreviação) */
  lead?: ReactNode;
  title: string;
  meta?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** 72 px (planos) em vez de 64 */
  tall?: boolean;
  titleStyle?: object;
  /** no lugar do apoio (ex.: barra de progresso do download) */
  below?: ReactNode;
  /** linha que escolhe uma opção (ex.: tradução em uso) */
  radio?: { checked: boolean };
  /** item aberto ao lado da lista */
  selected?: boolean;
}

export function BibleRow({ leading, lead, title, meta, trailing, onPress, accessibilityLabel, tall, titleStyle, below, radio, selected }: BibleRowProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(!onPress);
  const { flat } = usePane();
  const hover = useRowHover();
  const body = (
    <Animated.View style={[s.row, tall && s.tall, flat && s.pane, press.style]}>
      {lead ??
        (leading && (
          <View style={[s.block, { backgroundColor: leading.bg ?? t.colors.bg }]}>
            <Icon icon={leading.icon} size={t.icon.block} rawColor={leading.fg} />
          </View>
        ))}
      <View style={s.texts}>
        <Text variant="rowTitle" numberOfLines={1} style={titleStyle}>
          {title}
        </Text>
        {below}
        {!below && !!meta && (
          <Text variant="rowMeta" tone="tertiary" numeric numberOfLines={1}>
            {meta}
          </Text>
        )}
      </View>
      {trailing}
      {!trailing && onPress && <View style={flat && !hover && s.quiet}><Icon icon={ChevronRight} size={t.icon.small} color="textQuaternary" /></View>}
    </Animated.View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole={radio ? 'radio' : 'button'} accessibilityState={radio ? { checked: radio.checked } : selected === undefined ? undefined : { selected }} accessibilityLabel={accessibilityLabel ?? (meta ? `${title}, ${meta}` : title)}>
      {body}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.listRow, paddingVertical: t.space[3] },
  tall: { minHeight: t.size.holdingRow },
  pane: { minHeight: t.pane.rowIcon, paddingVertical: t.space[2] },
  quiet: { opacity: t.opacity.hidden },
  block: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.icon, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
}));
