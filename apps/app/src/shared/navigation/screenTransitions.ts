import { Easing, ReduceMotion } from 'react-native-reanimated';
import type { ScreenStyleInterpolator } from 'react-native-screen-transitions';
import type { BlankStackNavigationOptions } from 'react-native-screen-transitions/expo-router';

import type { Theme } from '../ui/theme';
import { screenMotion } from '../ui/theme/tokens';
import { isBackParams } from './navigationMotion';
import { allowsBackGesture, getNavigationSource, getRouteMotion, isWindowRoute, navigationFrame, type RouteMotion } from './routeMotion';

/** A identidade inicial sobrevive a alterações de tema e de acessibilidade. */
export interface ScreenTransitionLifecycle {
  initialRouteKey?: string;
}

/** Construído uma vez por tema/preferência; o motor anima na UI, sem atrasar a navegação. */
export function createScreenTransitions(theme: Theme, reduceMotion: boolean, lifecycle: ScreenTransitionLifecycle = {}, wide = false) {
  const backgroundColor = theme.colors.bg;
  const radius = theme.radius.card;
  const openEasing = Easing.bezier(...theme.easing.enter);
  const closeEasing = Easing.bezier(...theme.easing.exit);
  const fadeEasing = Easing.bezier(...theme.easing.linear);
  const durations: Record<RouteMotion, number> = {
    fade: theme.motion.standard,
    detail: theme.motion.push,
    form: theme.motion.sheetIn,
    overlay: theme.motion.sheetIn,
    reader: theme.motion.standard,
    conversation: theme.motion.gentle,
    zoom: theme.motion.push,
    push: theme.motion.push,
    rise: theme.motion.sheetIn,
    pane: theme.motion.pane,
    window: theme.motion.standard,
  };

  const screenStyleInterpolator: ScreenStyleInterpolator = (props) => {
    'worklet';
    const profile = (props.active.meta?.motion ?? 'detail') as RouteMotion;
    // A marca inverte a entrada por replace; um pop posterior volta pelo sentido normal do histórico.
    const direction = props.active.closing === 1 ? 1 : props.active.meta?.direction === -1 ? -1 : 1;
    const source = props.active.meta?.source;
    if (!reduceMotion && profile === 'zoom' && typeof source === 'string') {
      const bound = props.bounds(source);
      // zoom() solicita a medição quando só a origem tem Boundary. Consultar o link antes causa espera circular.
      const zoom = bound.navigation.zoom({
        target: 'fullscreen',
        borderRadius: 0,
        backgroundScale: screenMotion.backgroundScale,
        backdropColor: backgroundColor,
        backdropOpacity: screenMotion.zoomBackdrop,
      });
      // Origem fora da lista, rota direta ou medição não pronta: nunca deixar a tela invisível.
      const sourceBounds = bound.link()?.source?.bounds;
      if (sourceBounds && sourceBounds.width > 0 && sourceBounds.height > 0) {
        return zoom;
      }
    }
    const { opacity, translateX, translateY, scale } = navigationFrame(
      profile, props.progress, props.layouts.screen.width, props.layouts.screen.height, direction, reduceMotion,
    );
    const flat = profile === 'pane' || profile === 'window';
    const depth = reduceMotion || flat || profile === 'push' || profile === 'rise' ? 0 : Math.max(0, Math.min(1, props.progress - 1));
    return {
      content: {
        style: {
          // A janela de criação deixa ver a tela de baixo, atrás do véu.
          backgroundColor: profile === 'window' && props.progress <= 1 ? 'transparent' : backgroundColor,
          opacity,
          borderRadius: depth * radius,
          overflow: 'hidden',
          transform: [{ translateX }, { translateY }, { scale }],
        },
      },
    };
  };

  return ({ route }: { route: { name: string; key?: string; params?: object } }): BlankStackNavigationOptions => {
    if (lifecycle.initialRouteKey === undefined && route.key) lifecycle.initialRouteKey = route.key;
    const profile = !wide ? getRouteMotion(route.name, route.params) : isWindowRoute(route.name) ? 'window' : 'pane';
    const direction = isBackParams(route.params) ? -1 : 1;
    const gestures = !reduceMotion && !wide && allowsBackGesture(route.name);
    return {
      // Activity "hide" desconecta efeitos e dispara o cleanup de editores ainda abertos; keep preserva rascunhos.
      inactiveBehavior: 'keep',
      // NavigationScene isola as rotas cobertas. O fundo da transição não intercepta toques da tela visível.
      backdropBehavior: 'passthrough',
      experimental_animateOnInitialMount: route.key !== lifecycle.initialRouteKey,
      gestureEnabled: gestures,
      gestureDirection: { gesture: 'horizontal', area: 'edge' },
      meta: { motion: profile, direction, source: getNavigationSource(route.params) },
      transitionSpec: {
        // Nossa preferência já converte o movimento em fade; não deixar o SO pular o fade de 160 ms.
        open: { duration: reduceMotion ? theme.motion.reduced : durations[profile], easing: profile === 'fade' ? fadeEasing : openEasing, reduceMotion: ReduceMotion.Never },
        close: { duration: reduceMotion ? theme.motion.reduced : profile === 'push' ? theme.motion.push : theme.motion.standard, easing: profile === 'push' ? openEasing : closeEasing, reduceMotion: ReduceMotion.Never },
      },
      screenStyleInterpolator,
    };
  };
}
