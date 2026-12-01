import { Easing, ReduceMotion } from 'react-native-reanimated';
import type { ScreenStyleInterpolator } from 'react-native-screen-transitions';
import type { BlankStackNavigationOptions } from 'react-native-screen-transitions/expo-router';

import type { Theme } from '../ui/theme';
import { screenMotion } from '../ui/theme/tokens';
import { isBackParams } from './navigationMotion';
import { getNavigationSource, getRouteMotion, navigationFrame, type RouteMotion } from './routeMotion';

/** Construído uma vez por tema/preferência; o motor anima na UI, sem atrasar a navegação. */
export function createScreenTransitions(theme: Theme, reduceMotion: boolean) {
  const backgroundColor = theme.colors.bg;
  const radius = theme.radius.card;
  const openEasing = Easing.bezier(...theme.easing.enter);
  const closeEasing = Easing.bezier(...theme.easing.exit);
  const durations: Record<RouteMotion, number> = {
    fade: theme.motion.standard,
    detail: theme.motion.push,
    form: theme.motion.sheetIn,
    overlay: theme.motion.sheetIn,
    reader: theme.motion.standard,
    conversation: theme.motion.gentle,
    zoom: theme.motion.push,
  };

  const screenStyleInterpolator: ScreenStyleInterpolator = (props) => {
    'worklet';
    const profile = (props.active.meta?.motion ?? 'detail') as RouteMotion;
    const direction = props.active.meta?.direction === -1 ? -1 : 1;
    const source = props.active.meta?.source;
    if (!reduceMotion && profile === 'zoom' && typeof source === 'string') {
      const bound = props.bounds(source);
      // Origem fora da lista, rota direta ou medição não pronta: nunca deixar a tela invisível.
      const sourceBounds = bound.link()?.source?.bounds;
      if (sourceBounds && sourceBounds.width > 0 && sourceBounds.height > 0) {
        return bound.navigation.zoom({
          target: 'fullscreen',
          borderRadius: 0,
          backgroundScale: screenMotion.backgroundScale,
          backdropColor: backgroundColor,
          backdropOpacity: screenMotion.zoomBackdrop,
        });
      }
    }
    const { opacity, translateX, translateY, scale } = navigationFrame(
      profile, props.progress, props.layouts.screen.width, props.layouts.screen.height, direction, reduceMotion,
    );
    const depth = reduceMotion ? 0 : Math.max(0, Math.min(1, props.progress - 1));
    return {
      content: {
        style: {
          backgroundColor,
          opacity,
          borderRadius: depth * radius,
          overflow: 'hidden',
          transform: [{ translateX }, { translateY }, { scale }],
        },
      },
    };
  };

  return ({ route }: { route: { name: string; params?: object } }): BlankStackNavigationOptions => {
    const profile = getRouteMotion(route.name, route.params);
    const direction = isBackParams(route.params) ? -1 : 1;
    const gestures = !reduceMotion && (profile === 'detail' || profile === 'zoom');
    return {
      inactiveBehavior: 'hide',
      gestureEnabled: gestures,
      gestureDirection: { gesture: 'horizontal', area: 'edge' },
      meta: { motion: profile, direction, source: getNavigationSource(route.params) },
      transitionSpec: {
        // Nossa preferência já converte o movimento em fade; não deixar o SO pular o fade de 160 ms.
        open: { duration: reduceMotion ? theme.motion.reduced : durations[profile], easing: openEasing, reduceMotion: ReduceMotion.Never },
        close: { duration: reduceMotion ? theme.motion.reduced : theme.motion.standard, easing: closeEasing, reduceMotion: ReduceMotion.Never },
      },
      screenStyleInterpolator,
    };
  };
}
