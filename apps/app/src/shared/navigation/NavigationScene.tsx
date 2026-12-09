import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SceneFocusProvider } from '../ui/toastClearance';
import { makeStyles } from '../ui/theme';

/** Mantém a cena desenhada para a transição, mas só a rota ativa aceita toque ou acessibilidade. */
export function NavigationScene({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  const s = useStyles();
  return (
    <View
      style={s.scene}
      pointerEvents={focused ? 'auto' : 'none'}
      accessibilityElementsHidden={!focused}
      importantForAccessibility={focused ? 'auto' : 'no-hide-descendants'}
    >
      <SceneFocusProvider focused={focused}>{children}</SceneFocusProvider>
    </View>
  );
}

const useStyles = makeStyles(() => ({ scene: { flex: 1 } }));

export function navigationSceneLayout({ children }: { children: ReactNode }) {
  return <NavigationScene>{children}</NavigationScene>;
}
