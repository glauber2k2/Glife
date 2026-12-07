// Esqueleto das telas de detalhe da Bíblia (Padrões do módulo, protótipo de 06/12/2026): cabeçalho fixo (voltar ou
// fechar, título 16 centrado com a origem embaixo, até 2 ações) → faixa de ferramentas opcional (segmentos ou busca)
// → conteúdo rolável (16 abaixo do cabeçalho, margem 20, 24 entre blocos) → rodapé fixo opcional (CTA).
// Ao rolar, o cabeçalho ganha só uma linha de 1 px.
import type { Href } from 'expo-router';
import { ChevronDown, ChevronLeft, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBackOr } from '@/shared/navigation/backNavigation';
import { EdgeFade, Icon, IconButton, Reveal, Text, makeStyles, useTheme } from '@/shared/ui';

export interface BibleScaffoldProps {
  title: string;
  /** de onde veio (linha pequena sob o título) */
  origin?: string;
  /** criação: X fecha sem salvar (no lugar do voltar) */
  modal?: boolean;
  fallback?: Href;
  onBack?: () => void;
  /** toque no título (ex.: escolher capítulo); mostra a seta para baixo */
  onTitlePress?: () => void;
  titleLabel?: string;
  /** até 2 ações à direita; o "…" é sempre a última */
  actions?: ReactNode;
  /** faixa de ferramentas sob o cabeçalho */
  strip?: ReactNode;
  /** rodapé fixo (CTA) */
  footer?: ReactNode;
  /** sem a cascata de entrada (listas que mudam muito, como a busca) */
  still?: boolean;
  /** folhas e menus por cima da tela */
  overlay?: ReactNode;
  children: ReactNode;
}

export function BibleScaffold({ title, origin, modal, fallback = '/biblia', onBack, onTitlePress, titleLabel, actions, strip, footer, still, overlay, children }: BibleScaffoldProps) {
  const s = useStyles();
  const t = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const web = Platform.OS === 'web' && width >= t.layout.contentMaxWidth;
  const bottomInset = web ? t.space[0] : insets.bottom;
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y > 0;
    if (y !== scrolled) setScrolled(y);
  };
  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      <BibleHeader title={title} origin={origin} modal={modal} fallback={fallback} onBack={onBack} onTitlePress={onTitlePress} titleLabel={titleLabel} actions={actions} strip={strip} scrolled={scrolled} />
      <KeyboardAwareScrollView
        onScroll={onScroll}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.content, web && s.contentWeb, strip ? s.underStrip : null, { paddingBottom: (footer ? t.layout.footerSpace : t.space[10]) + bottomInset }]}
      >
        <View style={s.column}>{still ? children : <Reveal>{children}</Reveal>}</View>
      </KeyboardAwareScrollView>
      {footer && <EdgeFade height={t.layout.fadeCta + bottomInset} />}
      {footer && <View style={[s.footer, web && s.footerWeb, { paddingBottom: t.space[5] + bottomInset }]}>{footer}</View>}
      {overlay}
    </SafeAreaView>
  );
}

export type BibleHeaderProps = Pick<BibleScaffoldProps, 'title' | 'origin' | 'modal' | 'fallback' | 'onBack' | 'onTitlePress' | 'titleLabel' | 'actions' | 'strip'> & {
  /** rolou: ganha a linha de 1 px */
  scrolled: boolean;
};

/** Cabeçalho fixo das telas de detalhe (também usado pelo leitor). */
export function BibleHeader({ title, origin, modal, fallback = '/biblia', onBack, onTitlePress, titleLabel, actions, strip, scrolled }: BibleHeaderProps) {
  const s = useStyles();
  const t = useTheme();
  const { width } = useWindowDimensions();
  const web = Platform.OS === 'web' && width >= t.layout.contentMaxWidth;
  const back = onBack ?? (() => goBackOr(fallback));
  const heading = (
    <>
      <View style={s.titleRow}>
        <Text variant="emphasis" numberOfLines={1} accessibilityRole="header" style={s.shrink}>
          {title}
        </Text>
        {onTitlePress && <Icon icon={ChevronDown} size={t.icon.small - t.space[0.5]} color="textTertiary" />}
      </View>
      {!!origin && (
        <Text variant="note" tone="tertiary" numberOfLines={1}>
          {origin}
        </Text>
      )}
    </>
  );
  return (
    <View style={[s.header, scrolled && s.headerLine]}>
      <View style={[s.bar, web && s.web]}>
        <View style={s.side}>
          <IconButton icon={modal ? X : ChevronLeft} label={modal ? 'Fechar sem salvar' : origin ? `Voltar para ${origin}` : 'Voltar'} onPress={back} />
        </View>
        {onTitlePress ? (
          <Pressable style={s.center} onPress={onTitlePress} accessibilityRole="button" accessibilityLabel={titleLabel ?? title}>
            {heading}
          </Pressable>
        ) : (
          <View style={s.center}>{heading}</View>
        )}
        <View style={[s.side, s.right]}>{actions}</View>
      </View>
      {strip && <View style={[s.strip, web && s.web]}>{strip}</View>}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  header: { backgroundColor: t.colors.bg, paddingTop: t.space[2], zIndex: t.layer.float },
  headerLine: { boxShadow: `0px 1px 0px ${t.colors.hairline}` },
  bar: { height: t.layout.headerHeight, paddingHorizontal: t.layout.gutter, flexDirection: 'row', alignItems: 'center' },
  web: { width: '100%', maxWidth: t.layout.contentMaxWidth + t.layout.gutterWeb * 2, alignSelf: 'center' },
  side: { width: t.size.iconButton * 2 + t.space[2], flexDirection: 'row', gap: t.space[2] },
  right: { justifyContent: 'flex-end' },
  center: { flex: 1, minWidth: t.space[0], alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  strip: { paddingHorizontal: t.layout.gutter, paddingBottom: t.space[4] },
  content: { flexGrow: 1, paddingHorizontal: t.layout.gutter, paddingTop: t.space[4], paddingBottom: t.space[10] },
  contentWeb: { paddingHorizontal: t.layout.gutterWeb },
  underStrip: { paddingTop: t.space[0] },
  column: { width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center', gap: t.layout.blockGap },
  footer: { position: 'absolute', left: t.space[0], right: t.space[0], bottom: t.space[0], paddingHorizontal: t.layout.gutter, paddingBottom: t.space[5], paddingTop: t.space[4] },
  footerWeb: { alignSelf: 'center', width: '100%', maxWidth: t.layout.contentMaxWidth + t.layout.gutterWeb * 2, paddingHorizontal: t.layout.gutterWeb },
}));
