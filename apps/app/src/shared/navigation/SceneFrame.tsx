// O que envolve cada tela da pilha: o respiro em volta das folhas e, nas rotas de criação, o véu e a janela centrada.
// A árvore é sempre a mesma, com ou sem menu lateral: redimensionar nunca desmonta a tela.
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { WindowCloseContext, WindowRequestContext } from '../ui/BackHeader';
import { PaneFrame, SceneProvider, WindowSplitContext, shellMetrics, useShell, type PaneInfo } from '../ui/pane';
import { makeStyles, useFrame, useTheme } from '../ui/theme';
import { useReduceMotion } from '../ui/theme/ThemeProvider';
import { frame as limits, pane as sizes } from '../ui/theme/tokens';

import { goBackOr } from './backNavigation';
import { isFocusRoute, isRootRoute, isWindowRoute } from './routeMotion';

export function SceneFrame({ name, children }: { name: string; children: ReactNode }) {
  const window = isWindowRoute(name);
  const scene = useMemo(() => ({ name, window, root: isRootRoute(name) }), [name, window]);
  return (
    <SceneProvider value={scene}>
      {window ? <WindowScene>{children}</WindowScene> : <PageScene name={name}>{children}</PageScene>}
    </SceneProvider>
  );
}

/** Respiro em volta das folhas (as abas têm o próprio, em cada aba). */
export function PageScene({ name, children }: { name: string; children: ReactNode }) {
  const s = useStyles();
  const t = useTheme();
  const shell = useShell();
  const frame = useFrame();
  const on = shell.active && frame.wide && name !== '(tabs)' && !isFocusRoute(name);
  const gap = shellMetrics(frame, shell.folded).gap * t.scale;
  return <View style={[s.fill, on && { paddingVertical: gap, paddingRight: gap }]}>{children}</View>;
}

function WindowScene({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  const s = useStyles();
  const t = useTheme();
  const shell = useShell();
  const frame = useFrame();
  const reduceMotion = useReduceMotion();
  const wide = shell.active && frame.wide;
  const [asked, setAsked] = useState(false);
  const split = asked && wide && frame.width >= limits.roomy;
  const width = Math.min(split ? sizes.windowSplit : sizes.window, frame.width - 2 * sizes.windowMargin);
  const splitHeight = Math.min(sizes.windowSplitHeight, frame.height - 2 * sizes.windowSplitMargin);
  const info = useMemo<PaneInfo>(() => ({ kind: 'window', width: wide ? width : frame.width, flat: wide, fill: split }), [wide, width, frame.width, split]);
  const closer = useRef<(() => void) | null>(null);
  const register = useCallback((close: (() => void) | null) => {
    closer.current = close;
  }, []);
  const close = useCallback(() => (closer.current ?? (() => goBackOr('/')))(), []);
  const { registerWindow } = shell;
  useEffect(() => {
    if (!focused) return;
    registerWindow(close);
    return () => registerWindow(null);
  }, [focused, registerWindow, close]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !wide || !focused) return;
    // As folhas e diálogos abertos por cima da janela tratam o Esc deles antes.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[aria-modal="true"]')) close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [wide, focused, close]);

  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withTiming(1, { duration: reduceMotion ? t.motion.reduced : t.motion.pane, easing: Easing.bezier(...t.easing.enter) }));
  }, [p, reduceMotion, t]);
  const enter = useAnimatedStyle(() => {
    const away = wide && !reduceMotion ? 1 - p.get() : 0;
    return { transform: [{ translateY: away * t.space[5] }, { scale: 1 - away * (1 - t.pressScale.pressed) }] };
  });

  return (
    <WindowCloseContext.Provider value={register}>
      <View style={[s.fill, wide && s.windowHost]}>
        <Pressable
          accessibilityLabel="Fechar"
          aria-hidden={!wide}
          tabIndex={-1}
          onPress={close}
          pointerEvents={wide ? 'auto' : 'none'}
          style={[s.veil, wide && s.veilOn]}
        />
        <Animated.View
          accessibilityViewIsModal={wide}
          style={[wide ? null : s.fill, wide && [s.window, { width: width * t.scale, maxHeight: (frame.height - 2 * sizes.windowMargin) * t.scale }, split && { height: splitHeight * t.scale, maxHeight: splitHeight * t.scale }], enter]}
        >
          <WindowRequestContext.Provider value={close}>
            <WindowSplitContext.Provider value={setAsked}>
              <PaneFrame info={info}>{children}</PaneFrame>
            </WindowSplitContext.Provider>
          </WindowRequestContext.Provider>
        </Animated.View>
      </View>
    </WindowCloseContext.Provider>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  veil: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0] },
  veilOn: { backgroundColor: t.colors.scrim },
  windowHost: { alignItems: 'center', justifyContent: 'center' },
  window: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', borderRadius: t.radius.sheet, backgroundColor: t.colors.card, boxShadow: t.colors.shadow.level3, overflow: 'hidden' },
}));
