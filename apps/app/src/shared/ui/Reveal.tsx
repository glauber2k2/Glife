import { Children, Fragment, isValidElement, useEffect, useState, type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, Keyframe, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { BlockContext, useGrowBlock } from './block';
import { InColumns, useColumns } from './pane';
import { useTheme } from './theme';
import { useReduceMotion } from './theme/ThemeProvider';

export interface RevealProps {
  children: ReactNode;
  /** atraso antes do primeiro item (ms), ex.: esperar a saída da etapa anterior */
  delay?: number;
  /** duração de cada entrada (padrão 240; o Início usa 500) */
  duration?: number;
  /** estilo da caixa de cada item (ex.: célula de grade) */
  itemStyle?: StyleProp<ViewStyle>;
}

/**
 * Sobe `offset` px enquanto aparece. Na web só esmaece: o Reanimated 4.7 não registra animações de
 * entrada personalizadas no navegador (Keyframe/withInitialValues) e o item ficaria invisível.
 */
export function riseIn(offset: number, duration: number, delay = 0) {
  if (Platform.OS === 'web') return FadeIn.duration(duration).delay(delay);
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateY: offset }] },
    100: { opacity: 1, transform: [{ translateY: 0 }] },
  })
    .duration(duration)
    .delay(delay);
}

/** Sobe e aparece com a curva de entrada. Valor compartilhado em vez de `entering`: funciona igual no Android e na web. */
function Rise({ children, duration, delay, itemStyle }: { children: ReactNode; duration: number; delay: number; itemStyle?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(reduceMotion ? 1 : 0);
  // Irmão que surge no meio da cascata muda a posição: quem já partiu segue com o atraso inicial.
  const [wait] = useState(delay);
  useEffect(() => {
    const [a, b, c, d] = t.easing.enter;
    shown.set(reduceMotion ? 1 : withDelay(wait, withTiming(1, { duration, easing: Easing.bezier(a, b, c, d) })));
  }, [shown, duration, wait, reduceMotion, t]);
  const { port, style: growth } = useGrowBlock();
  const offset = t.motion.enterOffset;
  const style = useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: offset * (1 - shown.get()) }] }));
  return (
    <BlockContext.Provider value={port}>
      <Animated.View style={[growth, itemStyle, style]}>{children}</Animated.View>
    </BlockContext.Provider>
  );
}

/**
 * Abre os fragmentos: cada bloco de dentro entra (e recebe o espaço entre blocos) por conta própria. `InColumns` que
 * não aparece nesta largura sai da conta, senão a caixa vazia dele dobraria o espaço.
 */
function blocks(children: ReactNode, two: boolean, prefix = ''): { key: string; node: ReactNode }[] {
  return Children.toArray(children).flatMap((node, i) => {
    const key = `${prefix}${isValidElement(node) ? node.key : i}`;
    if (!isValidElement<{ children?: ReactNode; not?: boolean }>(node)) return [{ key, node }];
    if (node.type === InColumns) return two === !!node.props.not ? [] : blocks(node.props.children, two, `${key}/`);
    return node.type === Fragment ? blocks(node.props.children, two, `${key}/`) : [{ key, node }];
  });
}

/**
 * Entrada em cascata: cada filho sobe 18 px e aparece, 70 ms depois do anterior (até o 6º), na duração padrão.
 * Com "reduzir movimento" os filhos aparecem sem animação.
 */
export function Reveal({ children, delay = 0, duration, itemStyle }: RevealProps) {
  const t = useTheme();
  const two = useColumns();
  return (
    <>
      {blocks(children, two).map(({ key, node }, index) => (
        <Rise key={key} itemStyle={itemStyle} duration={duration ?? t.motion.standard} delay={delay + Math.min(index, t.motion.staggerMax - 1) * t.motion.stagger}>
          {node}
        </Rise>
      ))}
    </>
  );
}
