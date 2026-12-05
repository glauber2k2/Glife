import type { Href } from 'expo-router';
import { ChevronDown, ChevronLeft, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { goBackOr } from '../navigation/backNavigation';

import { Button } from './Button';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { usePress } from './usePress';

export interface BackHeaderProps {
  /** título central (16/600); vazio deixa só o voltar */
  title?: string;
  /** linha pequena sob o título; sem ela, mostra a origem (`backLabel`) quando houver */
  subtitle?: string;
  /** de onde se veio (ex.: "Início", "Agenda"): o leitor de tela anuncia e aparece sob o título */
  backLabel?: string;
  /** para onde ir quando não há histórico (tela aberta direto pelo endereço) */
  fallback?: Href;
  /** até 2 ações circulares à direita (42 px); a última é sempre o menu (…) */
  right?: ReactNode;
  /** substitui o voltar (ex.: fechar) */
  left?: ReactNode;
  onBack?: () => void;
  /** torna o título clicável (ex.: "Romanos 8 ⌄" abre a folha de capítulos) */
  onTitlePress?: () => void;
  titleAccessibilityLabel?: string;
  titleChevron?: boolean;
}

/**
 * Cabeçalho de detalhe do layout padrão (56): voltar à esquerda, título 16 centrado com a origem embaixo e até 2
 * ações à direita. As laterais têm a mesma largura (92) para o título ficar no centro.
 */
export function BackHeader({
  title,
  subtitle,
  backLabel = 'Voltar',
  fallback = '/',
  right,
  left,
  onBack,
  onTitlePress,
  titleAccessibilityLabel,
  titleChevron = false,
}: BackHeaderProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(!onTitlePress);
  const origin = subtitle ?? (backLabel !== 'Voltar' ? backLabel : undefined);
  const titleInner = (
    <>
      {!!title && (
        <View style={s.titleRow}>
          <Text variant="emphasis" align="center" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          {titleChevron && <Icon icon={ChevronDown} size={t.icon.tiny} color="textTertiary" />}
        </View>
      )}
      {!!origin && (
        <Text variant="headerCaption" tone="tertiary" align="center" numberOfLines={1}>
          {origin}
        </Text>
      )}
    </>
  );
  return (
    <View style={s.bar}>
      <View style={s.side}>
        {left ?? <IconButton icon={ChevronLeft} label={backLabel} onPress={onBack ?? (() => goBackOr(fallback))} />}
      </View>
      <View style={s.center}>
        {onTitlePress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={titleAccessibilityLabel ?? title}
            hitSlop={t.touch.hitSlop}
            onPress={onTitlePress}
            onPressIn={press.onPressIn}
            onPressOut={press.onPressOut}
            style={s.titleButton}
          >
            <Animated.View style={[s.titleButtonInner, press.style]}>{titleInner}</Animated.View>
          </Pressable>
        ) : (
          titleInner
        )}
      </View>
      <View style={[s.side, s.right]}>{right}</View>
    </View>
  );
}

/** Nome do design system. */
export const TopBar = BackHeader;

export interface CreateHeaderProps {
  title: string;
  onSave: () => void;
  saving?: boolean;
  /** "Salvar" */
  saveLabel?: string;
  disabled?: boolean;
  /** há mudanças: fechar pergunta antes de descartar */
  dirty?: boolean;
  fallback?: Href;
  onClose?: () => void;
}

/**
 * Cabeçalho de criação e edição (56): fechar (X) à esquerda, título centrado, Salvar em pílula cobalto de 36 à
 * direita. Fechar com mudanças pergunta antes de descartar.
 */
export function CreateHeader({ title, onSave, saving, saveLabel = 'Salvar', disabled, dirty, fallback = '/', onClose }: CreateHeaderProps) {
  const s = useStyles();
  const [asking, setAsking] = useState(false);
  const close = onClose ?? (() => goBackOr(fallback));
  return (
    <View style={s.bar}>
      <View style={s.side}>
        <IconButton icon={X} label="Fechar sem salvar" onPress={() => (dirty ? setAsking(true) : close())} />
      </View>
      <View style={s.center}>
        <Text variant="emphasis" align="center" numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <View style={[s.side, s.right]}>
        <Button label={saveLabel} size="sm" selfAlign="center" haptic loading={saving} disabled={disabled} onPress={onSave} />
      </View>
      <Dialog
        visible={asking}
        onClose={() => setAsking(false)}
        title="Descartar alterações?"
        message="O que você escreveu aqui não será salvo."
        actions={
          <>
            <Button label="Continuar" variant="neutral" grow onPress={() => setAsking(false)} />
            <Button
              label="Descartar"
              variant="danger"
              grow
              onPress={() => {
                setAsking(false);
                close();
              }}
            />
          </>
        }
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { flexDirection: 'row', alignItems: 'center', height: t.layout.headerDetail },
  side: { minWidth: t.layout.headerSide, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  right: { justifyContent: 'flex-end' },
  center: { flex: 1, minWidth: 0, alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], maxWidth: '100%' },
  titleButton: { maxWidth: '100%' },
  titleButtonInner: { alignItems: 'center', maxWidth: '100%' },
}));
