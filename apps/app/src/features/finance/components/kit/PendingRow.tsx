// Linha de "A confirmar" (protótipo v2, Início): ícone, título, meta e valor em cima; embaixo, recuada até o texto, a
// etiqueta (Hoje/Atrasado), o botão tonal "Confirmar" e o "…" que abre a folha de ações.
import { Ellipsis, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Button, IconButton, ModuleIcon, Tag, Text, makeStyles, useTheme, type TagTone, type TextTone } from '@/shared/ui';

export interface PendingRowProps {
  icon: LucideIcon;
  hue?: number;
  title: string;
  meta: string;
  value: string;
  valueTone: TextTone;
  tag: { label: string; tone: TagTone };
  onConfirm: () => void;
  onMore: () => void;
}

export function PendingRow(p: PendingRowProps) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.row}>
      <View style={s.top}>
        <ModuleIcon icon={p.icon} hue={p.hue} tone={p.hue === undefined ? 'neutral' : 'module'} />
        <View style={s.texts}>
          <Text variant="item" numberOfLines={1}>
            {p.title}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {p.meta}
          </Text>
        </View>
        <Text variant="amount" tone={p.valueTone} numeric numberOfLines={1}>
          {p.value}
        </Text>
      </View>
      <View style={s.bottom}>
        <Tag label={p.tag.label} tone={p.tag.tone} />
        <View style={s.grow} />
        <Button label="Confirmar" variant="secondary" size="sm" selfAlign="center" haptic onPress={p.onConfirm} />
        <IconButton icon={Ellipsis} label={`Mais opções de ${p.title}`} variant="soft" size={t.size.iconButtonSmall} color="textSecondary" onPress={p.onMore} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { gap: t.space[2.5], paddingVertical: t.space[3.5] },
  top: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  texts: { flex: 1, minWidth: 0, gap: t.space[0.5] + t.hairline },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingLeft: t.size.rowInsetIcon },
  grow: { flex: 1 },
}));
