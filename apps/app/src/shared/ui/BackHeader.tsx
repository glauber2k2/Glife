import type { Href } from 'expo-router';
import { ChevronDown, ChevronLeft, X } from 'lucide-react-native';
import { cloneElement, createContext, useContext, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { goBackOr } from '../navigation/backNavigation';

import { Button, type ButtonProps } from './Button';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { PaneHeader } from './PaneHeader';
import { usePane, useScene, useShell } from './pane';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { usePress } from './usePress';

/** A janela de criação registra como fechar: o toque no véu e o Esc usam o mesmo caminho do X. */
export const WindowCloseContext = createContext<(close: (() => void) | null) => void>(() => {});

/** Fecha a janela aberta (pergunta antes, se houver algo a perder): para o "Cancelar" do rodapé. */
export const WindowRequestContext = createContext<() => void>(() => {});

function useWindowClose(close: () => void) {
  const register = useContext(WindowCloseContext);
  useEffect(() => {
    register(close);
    return () => register(null);
  });
}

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
 * ações à direita. As laterais têm a mesma largura (92) para o título ficar no centro. Na folha (tablet em diante) o
 * título vai para a esquerda e as telas do menu não têm voltar.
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
  const pane = usePane();
  const scene = useScene();
  const shell = useShell();
  const back = onBack ?? (() => goBackOr(fallback));
  useWindowClose(back);
  const origin = subtitle ?? (backLabel !== 'Voltar' ? backLabel : undefined);
  if (pane.flat) {
    const window = pane.kind === 'window';
    // A lista ao lado já é o caminho de volta; a raiz do módulo se troca pelo menu.
    const hidden = pane.kind === 'detail' || (scene.root && shell.active);
    const button = left ?? (hidden ? null : <IconButton icon={window ? X : ChevronLeft} label={window ? 'Fechar' : backLabel} onPress={back} />);
    return (
      <PaneHeader
        title={title}
        eyebrow={origin}
        back={button}
        right={right}
        onTitlePress={onTitlePress}
        titleLabel={titleAccessibilityLabel}
        chevron={titleChevron}
      />
    );
  }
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
        {left ?? <IconButton icon={ChevronLeft} label={backLabel} onPress={back} />}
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

function useDiscard({ dirty, fallback = '/', onClose }: Pick<CreateHeaderProps, 'dirty' | 'fallback' | 'onClose'>) {
  const [asking, setAsking] = useState(false);
  const close = onClose ?? (() => goBackOr(fallback));
  const dialog = (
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
  );
  return { request: () => (dirty ? setAsking(true) : close()), dialog };
}

/**
 * Cabeçalho de criação e edição (56): fechar (X) à esquerda, título centrado, Salvar em pílula cobalto de 36 à
 * direita. Na janela (tablet em diante) o título vai para a esquerda, o X para a direita e o Salvar para o rodapé
 * (`CreateFooter`). Fechar com mudanças pergunta antes de descartar.
 */
export function CreateHeader(props: CreateHeaderProps) {
  const { title, onSave, saving, saveLabel = 'Salvar', disabled } = props;
  const s = useStyles();
  const pane = usePane();
  const { request, dialog } = useDiscard(props);
  useWindowClose(request);
  const x = <IconButton icon={X} label="Fechar sem salvar" onPress={request} />;
  if (pane.flat) {
    const save = pane.kind !== 'window' && <Button label={saveLabel} variant="secondary" size="compact" selfAlign="center" haptic loading={saving} disabled={disabled} onPress={onSave} />;
    return (
      <View>
        <PaneHeader title={title} back={x} right={save || undefined} />
        {dialog}
      </View>
    );
  }
  return (
    <View style={s.bar}>
      <View style={s.side}>{x}</View>
      <View style={s.center}>
        <Text variant="emphasis" align="center" numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <View style={[s.side, s.right]}>
        <Button label={saveLabel} size="sm" selfAlign="center" haptic loading={saving} disabled={disabled} onPress={onSave} />
      </View>
      {dialog}
    </View>
  );
}

/** Rodapé da janela de criação: ação destrutiva à esquerda, Cancelar e Salvar à direita. */
/** Rodapé de janela com ação própria (criar, continuar): "Cancelar" e a ação, à direita. */
export function WindowFooter({ children, wrap = (button) => button }: { children: ReactElement<ButtonProps>; /** embrulho da ação (ex.: tremor de aviso) */ wrap?: (button: ReactNode) => ReactNode }) {
  const s = useStyles();
  const cancel = useContext(WindowRequestContext);
  return (
    <View style={s.footer}>
      <Button label="Cancelar" variant="neutral" size="compact" selfAlign="center" onPress={cancel} />
      {wrap(cloneElement(children, { size: 'compact', fullWidth: false, grow: false, flat: true, selfAlign: 'center' }))}
    </View>
  );
}

export function CreateFooter(props: CreateHeaderProps) {
  const { onSave, saving, saveLabel = 'Salvar', disabled } = props;
  const s = useStyles();
  const { request, dialog } = useDiscard(props);
  return (
    <View style={s.footer}>
      <Button label="Cancelar" variant="neutral" size="compact" selfAlign="center" onPress={request} />
      <Button label={saveLabel} size="compact" flat selfAlign="center" haptic loading={saving} disabled={disabled} onPress={onSave} />
      {dialog}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { flexDirection: 'row', alignItems: 'center', height: t.layout.headerDetail },
  side: { minWidth: t.layout.headerSide, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  right: { justifyContent: 'flex-end' },
  center: { flex: 1, minWidth: 0, alignItems: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: t.space[2] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], maxWidth: '100%' },
  titleButton: { maxWidth: '100%' },
  titleButtonInner: { alignItems: 'center', maxWidth: '100%' },
}));
