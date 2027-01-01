// Conferência do que veio no arquivo: cada conta pode ficar de fora com um toque. A senha nunca aparece aqui.
import type { ImportRow } from '@glife/domain/vault';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Button, Icon, ListGroup, Section, Text, makeStyles, resolveSpring, usePress, useReduceMotion, useTheme } from '@/shared/ui';

import { ItemIcon } from './Secret';

/** Listas longas entram aos poucos: cada linha é uma tela a mais para desenhar. */
const PAGE = 60;

export interface PickableRow extends ImportRow {
  /** posição no arquivo */
  at: number;
}

interface ImportRowsProps {
  title: string;
  text?: string;
  rows: readonly PickableRow[];
  off: ReadonlySet<number>;
  onToggle: (at: number) => void;
}

export function ImportRows({ title, text, rows, off, onToggle }: ImportRowsProps) {
  const [shown, setShown] = useState(PAGE);
  if (!rows.length) return null;
  const hidden = rows.length - shown;
  return (
    <Section title={title}>
      {!!text && (
        <Text variant="caption" tone="tertiary">
          {text}
        </Text>
      )}
      <ListGroup still>
        {rows.slice(0, shown).map((r) => (
          <Row key={r.at} row={r} on={!off.has(r.at)} onPress={() => onToggle(r.at)} />
        ))}
      </ListGroup>
      {hidden > 0 && <Button label={`Mostrar mais ${Math.min(PAGE, hidden)}`} variant="ghost" selfAlign="center" onPress={() => setShown(shown + PAGE)} />}
    </Section>
  );
}

function Row({ row: { content }, on, onPress }: { row: ImportRow; on: boolean; onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const reduceMotion = useReduceMotion();
  const k = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const spring = resolveSpring('standard', reduceMotion);
    const to = on ? 1 : 0;
    k.set(spring ? withSpring(to, spring) : to);
  }, [k, on, reduceMotion]);
  const mark = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, k.get())), transform: [{ scale: Math.max(0, k.get()) }] }));
  const name = content.name || 'Sem nome';
  const where = content.kind === 'note' ? 'Nota segura' : content.username || content.sites[0] || 'Sem usuário';
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${name}, ${where}`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.row, press.style]}>
        <ItemIcon content={content} />
        <View style={s.texts}>
          <Text variant="rowTitle" numberOfLines={1}>
            {name}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {where}
          </Text>
        </View>
        <View style={s.box}>
          <Animated.View style={[s.fill, mark]}>
            <Icon icon={Check} size={t.icon.small} color="onAccent" />
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow, paddingVertical: t.space[2] },
  texts: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  box: { width: t.size.photoBadge, height: t.size.photoBadge, borderRadius: t.radius.full, borderWidth: t.size.radioBorder, borderColor: t.colors.border },
  fill: { position: 'absolute', left: -t.size.radioBorder, top: -t.size.radioBorder, width: t.size.photoBadge, height: t.size.photoBadge, borderRadius: t.radius.full, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center' },
}));
