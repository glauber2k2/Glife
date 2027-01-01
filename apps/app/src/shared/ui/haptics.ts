import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Toque leve do aparelho nas ações importantes. No site não faz nada. */
export function tapHaptic() {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}
