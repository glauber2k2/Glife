import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/shared/ui';

import { NavigationScene } from './NavigationScene';

/** Alterna as abas imediatamente, mantendo o conteúdo de cada cena montado. */
export function TabScene({ children }: { children: ReactNode }) {
  const s = useStyles();
  return (
    <NavigationScene>
      <View testID="tab-scene" style={s.scene}>
        {children}
      </View>
    </NavigationScene>
  );
}

export function tabSceneLayout({ children }: { children: ReactNode }) {
  return <TabScene>{children}</TabScene>;
}

const useStyles = makeStyles((t) => ({
  scene: { flex: 1, backgroundColor: t.colors.bg },
}));
