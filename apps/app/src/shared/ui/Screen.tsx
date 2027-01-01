import { Children, isValidElement, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Platform, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackHeader, CreateFooter, WindowFooter, CreateHeader, type CreateHeaderProps } from './BackHeader';
import { EdgeFade } from './EdgeFade';
import { HeaderSlotsContext, PaneHeader, isCta, useCtaInHeader, useToolbarInHeader } from './PaneHeader';
import { Pane, VisibleHeightProvider, usePane, usePaneGap } from './pane';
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

const isFrameHeader = (node: ReactNode) => isValidElement(node) && (node.type === BackHeader || node.type === CreateHeader || (node.type as { frameHeader?: boolean }).frameHeader === true);

/**
 * Layout padrão, o mesmo esqueleto para todas as telas. Celular: cabeçalho fixo (16 abaixo da borda, no cinza do fundo,
 * com linha de 1 px só quando o conteúdo rola por baixo) → faixa opcional → conteúdo (margem 20) → barra de abas ou CTA
 * do rodapé com esmaecido. Tablet em diante: folha branca ao lado do menu, título à esquerda, CTA e ferramentas dentro
 * do cabeçalho. Rota de criação: janela centrada com Cancelar e Salvar no rodapé.
 */
export function Screen(props: ScreenProps) {
  return (
    <Pane>
      <ScreenBody {...props} />
    </Pane>
  );
}

function ScreenBody({ title, eyebrow, subtitle, children, scroll = true, maxWidth, action, header, toolbar, tabBar, gap, footer, keyboardFooter = false, scrollKey, onScroll: onScrollProp, scrollRef }: ScreenProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const internalScroller = useRef<KeyboardAwareScrollViewRef>(null);
  const scroller = scrollRef ?? internalScroller;
  const [footerHeight, setFooterHeight] = useState(0);
  const [areaHeight, setAreaHeight] = useState(0);
  const scrolled = useRef(false);
  const line = useSharedValue(0);
  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey, scroller]);
  const pane = usePane();
  const paneGap = usePaneGap();
  const { flat } = pane;
  const window = pane.kind === 'window' && flat;
  const hug = window && !pane.fill;
  const insets = useSafeAreaInsets();
  const bottomInset = flat ? t.space[0] : insets.bottom;
  const ctaUp = useCtaInHeader() && isCta(footer);
  const toolbarUp = useToolbarInHeader() && !!toolbar;
  // Na janela o rodapé é uma faixa fixa; na folha o CTA sobe e o rodapé some.
  const floating = !!footer && !ctaUp && !window;
  const Footer = keyboardFooter && Platform.OS !== 'web' ? KeyboardStickyView : View;
  // O aviso flutua acima do CTA (o topo visível dele fica abaixo do respiro de cima do rodapé).
  useToastClearance(footerHeight - t.space[4], floating);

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
  const saves = isValidElement(frameHeader) && frameHeader.type === CreateHeader;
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

  const slots = useMemo(() => ({ toolbar: toolbarUp ? toolbar : undefined, cta: ctaUp ? footer : undefined }), [toolbarUp, toolbar, ctaUp, footer]);
  const ownHeader = frameHeader !== undefined && !isFrameHeader(frameHeader);
  const column = [s.column, flat && s.columnPane, maxWidth !== undefined && { maxWidth }];
  const frame = (hasFrame || ctaUp) && (
    <HeaderSlotsContext.Provider value={slots}>
      <View style={[s.frame, flat && s.framePane, window && s.frameWindow]}>
        <View style={column}>
          {frameHeader !== undefined && <View style={[s.detailHeader, flat && s.detailPane, flat && ownHeader && s.gutterPane]}>{frameHeader}</View>}
          {rootHeader && flat && <PaneHeader title={title} eyebrow={eyebrow?.trim() ? eyebrow : undefined} right={action} />}
          {rootHeader && !flat && (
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
          {!!toolbar && !toolbarUp && <View style={[s.toolbar, flat && (pane.kind === 'list' ? s.toolbarList : s.gutterPane)]}>{toolbar}</View>}
        </View>
        <Animated.View pointerEvents="none" style={[s.line, lineStyle]} />
      </View>
    </HeaderSlotsContext.Provider>
  );

  const content = (
    <View style={[column, !window && s.columnFill, { gap: flat ? paneGap : (gap ?? paneGap) }]}>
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
  const withTabBar = tabBar && !flat;
  const end = floating
    ? Math.max(footerHeight + t.space[4], t.layout.contentEndCta + bottomInset)
    : withTabBar
      ? t.layout.tabBarSpace + bottomInset
      : flat
        ? (pane.kind === 'page' ? t.pane.gutter : t.space[5])
        : t.space[10] + bottomInset;
  const pad = [s.scroll, !hasFrame && s.noFrame, flat && s.scrollPane, flat && pane.kind === 'list' && s.scrollList, window && s.scrollWindow, { paddingBottom: end }];
  const visible = flat && scroll && areaHeight > 0 ? areaHeight - t.layout.contentTop - end : 0;
  return (
    <SafeAreaView style={hug ? s.rootWindow : [s.root, flat && s.rootPane]} edges={flat ? [] : ['top', 'left', 'right']}>
      {frame}
      <View style={hug ? s.shrink : s.fill} onLayout={flat && scroll ? (e) => setAreaHeight(e.nativeEvent.layout.height) : undefined}>
        {scroll ? (
          // Ao focar um campo, rola até ele ficar acima do teclado (com folga para o texto de ajuda).
          <KeyboardAwareScrollView
            ref={scroller}
            style={hug && s.shrink}
            contentContainerStyle={pad}
            keyboardShouldPersistTaps="handled"
            bottomOffset={Math.max(t.layout.blockGap * 2, floating ? footerHeight + t.space[4] : 0)}
            showsVerticalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            <VisibleHeightProvider value={visible}>{content}</VisibleHeightProvider>
          </KeyboardAwareScrollView>
        ) : (
          <View style={[...pad, s.fill]}>{content}</View>
        )}
        {withTabBar && !footer && <EdgeFade height={t.layout.fadeTabBar + bottomInset} />}
        {floating && <EdgeFade height={Math.max(t.layout.fadeCta + bottomInset, footerHeight + t.space[6])} />}
        {floating && (
          <Footer
            onLayout={({ nativeEvent: { layout: { height } } }) => setFooterHeight((current) => (current === height ? current : height))}
            style={[s.footer, flat && s.footerPane, { paddingBottom: t.space[5] + bottomInset }]}
          >
            {footer}
          </Footer>
        )}
      </View>
      {window && (footer || saves) && (
        <View style={s.windowFooter}>
          {saves ? <CreateFooter {...(frameHeader as ReactElement<CreateHeaderProps>).props} /> : isCta(footer) ? <WindowFooter>{footer}</WindowFooter> : footer}
        </View>
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  fill: { flex: 1 },
  frame: { paddingTop: t.layout.headerTop, paddingHorizontal: t.layout.gutter, backgroundColor: t.colors.bg, zIndex: t.layer.float },
  rootPane: { backgroundColor: t.colors.card },
  rootWindow: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', minHeight: t.space[0], backgroundColor: t.colors.card },
  shrink: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', minHeight: t.space[0] },
  framePane: { paddingTop: t.pane.headerTop, paddingHorizontal: t.space[0], backgroundColor: t.colors.card },
  frameWindow: { paddingTop: t.space[2.5] },
  gutterPane: { paddingLeft: t.pane.gutter, paddingRight: t.pane.gutter },
  detailPane: { minHeight: t.pane.headerHeight },
  toolbarList: { paddingHorizontal: t.pane.gutterList },
  line: { position: 'absolute', left: t.space[0], right: t.space[0], bottom: -t.hairline, height: t.hairline, backgroundColor: t.colors.hairline },
  rootHeader: { height: t.layout.headerRoot, flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  detailHeader: { minHeight: t.layout.headerDetail, justifyContent: 'center' },
  titles: { flex: 1, minWidth: 0, gap: t.hairline },
  toolbar: { paddingTop: t.space[1], paddingBottom: t.space[3] },
  scroll: { flexGrow: 1, paddingHorizontal: t.layout.gutter, paddingTop: t.layout.contentTop },
  scrollPane: { paddingHorizontal: t.pane.gutter, paddingTop: t.layout.contentTop },
  scrollList: { paddingHorizontal: t.pane.gutterList, paddingTop: t.space[3] },
  scrollWindow: { flexGrow: 0, paddingHorizontal: t.space[6], paddingTop: t.space[3], paddingBottom: t.space[6] },
  noFrame: { paddingTop: t.layout.headerTop + t.space[1.5] },
  column: { width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center' },
  columnPane: { maxWidth: '100%' },
  columnFill: { flexGrow: 1 },
  footer: {
    position: 'absolute',
    left: t.space[0],
    right: t.space[0],
    bottom: t.space[0],
    paddingHorizontal: t.layout.gutter,
    paddingTop: t.space[4],
    paddingBottom: t.space[5],
  },
  footerPane: { paddingHorizontal: t.pane.gutter },
  windowFooter: { paddingHorizontal: t.space[6], paddingTop: t.space[3.5], paddingBottom: t.space[5], borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
}));
