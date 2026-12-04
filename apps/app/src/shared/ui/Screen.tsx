import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from './Text';
import { makeStyles, useTheme } from './theme';

export interface ScreenProps {
  title?: string;
  /** texto pequeno acima do título (ex.: data de hoje) */
  eyebrow?: string;
  /** frase curta abaixo do título */
  subtitle?: string;
  children: ReactNode;
  scroll?: boolean;
  /** coluna mais estreita (telas de acesso) */
  maxWidth?: number;
  /** ação à direita do título (ex.: botão circular de criar) */
  action?: ReactNode;
  /** TopBar (voltar + título central) no topo da tela, antes do título grande */
  header?: ReactNode;
  /** tela de aba: deixa espaço para a barra flutuante no rodapé */
  tabBar?: boolean;
  /** espaço entre blocos (padrão 24) */
  gap?: number;
  /** conteúdo preso no rodapé (CTA), fora da rolagem */
  footer?: ReactNode;
  /** o conteúdo some aos poucos atrás do rodapé */
  footerFade?: boolean;
  /** Rodapé com campo de mensagem: acompanha o teclado nas plataformas nativas. */
  keyboardFooter?: boolean;
  /** ao mudar, a rolagem volta ao topo (ex.: etapa de um assistente) */
  scrollKey?: string | number;
}

/** Contêiner padrão do Cobalto: fundo cinza, margem de 20 px (24 no web), coluna de 720 px no web, 24 px entre blocos. */
export function Screen({ title, eyebrow, subtitle, children, scroll = true, maxWidth, action, header, tabBar, gap, footer, footerFade, keyboardFooter = false, scrollKey }: ScreenProps) {
  const s = useStyles();
  const t = useTheme();
  const scroller = useRef<KeyboardAwareScrollViewRef>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  const { width } = useWindowDimensions();
  const web = Platform.OS === 'web' && width >= t.layout.contentMaxWidth;
  const Footer = keyboardFooter && Platform.OS !== 'web' ? KeyboardStickyView : View;
  const content = (
    <View style={[s.column, maxWidth !== undefined && { maxWidth }, gap !== undefined && { gap }]}>
      {header}
      {(title || eyebrow) && (
        <View style={s.header}>
          <View style={s.titles}>
            {eyebrow && (
              <Text variant="eyebrow" tone="tertiary">
                {eyebrow}
              </Text>
            )}
            {title && (
              <Text variant="title" accessibilityRole="header">
                {title}
              </Text>
            )}
            {subtitle && (
              <Text variant="small" tone="tertiary">
                {subtitle}
              </Text>
            )}
          </View>
          {action}
        </View>
      )}
      {children}
    </View>
  );
  const pad = [s.scroll, web && s.scrollWeb, tabBar && !web && s.withTabBar,
    !!footer && { paddingBottom: Math.max(footerHeight + t.space[4], tabBar ? t.layout.tabBarSpace : 0) }];
  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      {scroll ? (
        // Ao focar um campo, rola até ele ficar acima do teclado (com folga para o texto de ajuda).
        <KeyboardAwareScrollView
          ref={scroller}
          contentContainerStyle={pad}
          keyboardShouldPersistTaps="handled"
          bottomOffset={Math.max(t.layout.blockGap * 2, footer ? footerHeight + t.space[4] : 0)}
          showsVerticalScrollIndicator={false}
        >
          {content}
        </KeyboardAwareScrollView>
      ) : (
        <View style={[...pad, s.fill]}>{content}</View>
      )}
      {footer && <Footer onLayout={({ nativeEvent: { layout: { height } } }) => setFooterHeight((current) => current === height ? current : height)} style={[s.footer, footerFade && s.footerFade, web && s.footerWeb]}>{footer}</Footer>}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  scroll: { flexGrow: 1, paddingHorizontal: t.layout.gutter, paddingTop: t.space[1.5], paddingBottom: t.space[10] },
  scrollWeb: { paddingHorizontal: t.layout.gutterWeb, paddingTop: t.space[6] },
  withTabBar: { paddingBottom: t.layout.tabBarSpace + t.space[3] },
  fill: { flex: 1 },
  column: { width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center', gap: t.layout.blockGap },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  titles: { flex: 1, gap: t.space[0.5] },
  footer: {
    position: 'absolute',
    left: t.space[0],
    right: t.space[0],
    bottom: t.space[0],
    paddingHorizontal: t.layout.gutter,
    paddingTop: t.space[4],
    paddingBottom: t.space[6],
    backgroundColor: t.colors.bg,
  },
  footerFade: {
    paddingTop: t.space[7],
    backgroundColor: 'transparent',
    backgroundImage: `linear-gradient(to bottom, ${t.colors.bg}00, ${t.colors.bg} 36%)`,
  },
  footerWeb: { alignSelf: 'center', width: '100%', maxWidth: t.layout.contentMaxWidth, paddingHorizontal: t.layout.gutterWeb },
}));
