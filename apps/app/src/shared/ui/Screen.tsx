import { Children, isValidElement, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader, CreateHeader } from './BackHeader';
import { EdgeFade } from './EdgeFade';
import { Text } from './Text';
import { useToastClearance } from './toastClearance';
import { makeStyles, useTheme } from './theme';
import { useReduceMotion } from './theme/ThemeProvider';

export interface ScreenProps {
  /** tela raiz: título 26/600 no cabeçalho fixo */
  title?: string;
  /** contexto pequeno acima do título (data, contagem) */
  eyebrow?: string;
  /** frase curta abaixo do título */
  subtitle?: string;
  children: ReactNode;
  scroll?: boolean;
  /** coluna mais estreita (telas de acesso) */
  maxWidth?: number;
  /** até 2 botões redondos à direita do título (busca sempre primeiro) */
  action?: ReactNode;
  /**
   * Cabeçalho de detalhe ou de criação (BackHeader / CreateHeader), fixo no topo. Um BackHeader ou CreateHeader
   * passado como primeiro filho também sobe para o cabeçalho: ninguém monta topo próprio.
   */
  header?: ReactNode;
  /** faixa de ferramentas presa ao cabeçalho (segmentos, dias, troca de mês): uma por tela, no máximo */
  toolbar?: ReactNode;
  /** tela de aba: deixa espaço e o esmaecido da barra flutuante no rodapé */
  tabBar?: boolean;
  /** espaço entre blocos (padrão 24) */
  gap?: number;
  /** ação principal presa ao rodapé (CTA de 52), fora da rolagem */
  footer?: ReactNode;
  /** Rodapé com campo de mensagem: acompanha o teclado nas plataformas nativas. */
  keyboardFooter?: boolean;
  /** ao mudar, a rolagem volta ao topo (ex.: etapa de um assistente) */
  scrollKey?: string | number;
  /** acompanha a rolagem (ex.: progresso de leitura do capítulo) */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** referência externa para rolar até um ponto (ex.: versículo alvo no leitor) */
  scrollRef?: RefObject<KeyboardAwareScrollViewRef | null>;
}

const isFrameHeader = (node: ReactNode) => isValidElement(node) && (node.type === BackHeader || node.type === CreateHeader);

/**
 * Layout padrão do Cobalto, o mesmo esqueleto para todas as telas: cabeçalho fixo (16 abaixo da borda, no cinza do
 * fundo, com linha de 1 px só quando o conteúdo rola por baixo) → faixa opcional → conteúdo (margem 20, 24 no web;
 * começa 16 abaixo da moldura) → barra de abas ou CTA do rodapé com esmaecido.
 */
export function Screen({ title, eyebrow, subtitle, children, scroll = true, maxWidth, action, header, toolbar, tabBar, gap, footer, keyboardFooter = false, scrollKey, onScroll: onScrollProp, scrollRef }: ScreenProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const internalScroller = useRef<KeyboardAwareScrollViewRef>(null);
  const scroller = scrollRef ?? internalScroller;
  const [footerHeight, setFooterHeight] = useState(0);
  const scrolled = useRef(false);
  const line = useSharedValue(0);
  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey, scroller]);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const web = Platform.OS === 'web' && width >= t.layout.contentMaxWidth;
  const bottomInset = web ? t.space[0] : insets.bottom;
  const Footer = keyboardFooter && Platform.OS !== 'web' ? KeyboardStickyView : View;
  // O aviso flutua acima do CTA (o topo visível dele fica abaixo do respiro de cima do rodapé).
  useToastClearance(footerHeight - t.space[4], !!footer);

  // Cabeçalho de detalhe/criação escrito como primeiro filho sobe para a moldura fixa.
  let frameHeader = header;
  let body = children;
  if (frameHeader === undefined) {
    const list = Children.toArray(children);
    if (isFrameHeader(list[0])) {
      frameHeader = list[0];
      body = list.slice(1);
    }
  }
  const rootHeader = frameHeader === undefined && (!!title || !!eyebrow);
  const hasFrame = frameHeader !== undefined || rootHeader || !!toolbar;

  const lineStyle = useAnimatedStyle(() => ({ opacity: line.get() }));
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScrollProp?.(e);
    const on = e.nativeEvent.contentOffset.y > t.space[1];
    if (on === scrolled.current) return;
    scrolled.current = on;
    const to = on ? t.opacity.full : t.opacity.hidden;
    line.set(reduceMotion ? to : withTiming(to, { duration: t.motion.tap }));
  };

  const column = [s.column, maxWidth !== undefined && { maxWidth }];
  const frame = hasFrame && (
    <View style={[s.frame, web && s.frameWeb]}>
      <View style={column}>
        {frameHeader !== undefined && <View style={s.detailHeader}>{frameHeader}</View>}
        {rootHeader && (
          <View style={s.rootHeader}>
            <View style={s.titles}>
              {!!eyebrow && (
                <Text variant="overline" tone="tertiary" numberOfLines={1}>
                  {eyebrow}
                </Text>
              )}
              {!!title && (
                <Text variant="screenTitle" accessibilityRole="header" numberOfLines={1}>
                  {title}
                </Text>
              )}
            </View>
            {action}
          </View>
        )}
        {!!toolbar && <View style={s.toolbar}>{toolbar}</View>}
      </View>
      <Animated.View pointerEvents="none" style={[s.line, lineStyle]} />
    </View>
  );

  const content = (
    <View style={[column, s.gap, gap !== undefined && { gap }]}>
      {/* Com cabeçalho de detalhe, um título ainda dado vira a primeira linha do conteúdo. */}
      {!rootHeader && (title || eyebrow) ? (
        <View style={s.titles}>
          {!!eyebrow && (
            <Text variant="overline" tone="tertiary">
              {eyebrow}
            </Text>
          )}
          {!!title && (
            <Text variant="title2" accessibilityRole="header">
              {title}
            </Text>
          )}
        </View>
      ) : null}
      {rootHeader && !!subtitle && (
        <Text variant="small" tone="tertiary">
          {subtitle}
        </Text>
      )}
      {!rootHeader && !!subtitle && !title && (
        <Text variant="small" tone="tertiary">
          {subtitle}
        </Text>
      )}
      {body}
    </View>
  );
  const withTabBar = tabBar && !web;
  const end = footer
    ? Math.max(footerHeight + t.space[4], t.layout.contentEndCta + bottomInset)
    : withTabBar
      ? t.layout.tabBarSpace + bottomInset
      : t.space[10] + bottomInset;
  const pad = [s.scroll, web && s.scrollWeb, !hasFrame && s.noFrame, { paddingBottom: end }];
  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      {frame}
      <View style={s.fill}>
        {scroll ? (
          // Ao focar um campo, rola até ele ficar acima do teclado (com folga para o texto de ajuda).
          <KeyboardAwareScrollView
            ref={scroller}
            contentContainerStyle={pad}
            keyboardShouldPersistTaps="handled"
            bottomOffset={Math.max(t.layout.blockGap * 2, footer ? footerHeight + t.space[4] : 0)}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            {content}
          </KeyboardAwareScrollView>
        ) : (
          <View style={[...pad, s.fill]}>{content}</View>
        )}
        {withTabBar && !footer && <EdgeFade height={t.layout.fadeTabBar + bottomInset} />}
        {footer && <EdgeFade height={Math.max(t.layout.fadeCta + bottomInset, footerHeight + t.space[6])} />}
        {footer && (
          <Footer
            onLayout={({ nativeEvent: { layout: { height } } }) => setFooterHeight((current) => (current === height ? current : height))}
            style={[s.footer, web && s.footerWeb, { paddingBottom: t.space[5] + bottomInset }]}
          >
            {footer}
          </Footer>
        )}
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  fill: { flex: 1 },
  frame: { paddingTop: t.layout.headerTop, paddingHorizontal: t.layout.gutter, backgroundColor: t.colors.bg, zIndex: t.layer.float },
  frameWeb: { paddingHorizontal: t.layout.gutterWeb },
  line: { position: 'absolute', left: t.space[0], right: t.space[0], bottom: -t.hairline, height: t.hairline, backgroundColor: t.colors.hairline },
  rootHeader: { height: t.layout.headerRoot, flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  detailHeader: { minHeight: t.layout.headerDetail, justifyContent: 'center' },
  titles: { flex: 1, minWidth: 0, gap: t.hairline },
  toolbar: { paddingTop: t.space[1], paddingBottom: t.space[3] },
  scroll: { flexGrow: 1, paddingHorizontal: t.layout.gutter, paddingTop: t.layout.contentTop },
  scrollWeb: { paddingHorizontal: t.layout.gutterWeb },
  noFrame: { paddingTop: t.layout.headerTop + t.space[1.5] },
  column: { width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center' },
  gap: { gap: t.layout.blockGap },
  footer: {
    position: 'absolute',
    left: t.space[0],
    right: t.space[0],
    bottom: t.space[0],
    paddingHorizontal: t.layout.gutter,
    paddingTop: t.space[4],
    paddingBottom: t.space[5],
  },
  footerWeb: { alignSelf: 'center', width: '100%', maxWidth: t.layout.contentMaxWidth, paddingHorizontal: t.layout.gutterWeb },
}));
