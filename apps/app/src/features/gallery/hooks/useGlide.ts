import { useReduceMotion, useTheme } from '@/shared/ui';

/** Mudou de lugar ou de tamanho na grade: desliza até lá (null com movimento reduzido). */
export function useGlide() {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  if (reduceMotion) return null;
  return { transitionProperty: ['left', 'top', 'width', 'height'], transitionDuration: t.motion.emphasis, transitionTimingFunction: 'ease-out' as const };
}
