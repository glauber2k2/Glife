import { useState } from 'react';
import { useAnimatedReaction } from 'react-native-reanimated';
import { useScreenAnimation } from 'react-native-screen-transitions';
import { scheduleOnRN } from 'react-native-worklets';

/** Margem do fim da entrada: a mola pode seguir assentando depois de visualmente pronta. */
const SETTLED_PROGRESS = 0.99;

/**
 * Vira `true` (uma vez) quando a tela termina de entrar. Use para montar o que é pesado e não aparece
 * na primeira dobra só depois do deslize: commits grandes no meio da animação derrubam quadros.
 */
export function useScreenSettled(): boolean {
  const animation = useScreenAnimation();
  const [settled, setSettled] = useState(false);
  useAnimatedReaction(
    () => animation.value.current.progress >= SETTLED_PROGRESS,
    (done, before) => {
      if (done && !before) scheduleOnRN(setSettled, true);
    },
  );
  return settled;
}
