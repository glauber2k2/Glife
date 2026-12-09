import { useIsFocused } from 'expo-router';
import type { CSSProperties, ReactNode } from 'react';

import { SceneFocusProvider } from '../ui/toastClearance';

const sceneStyle: CSSProperties = { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 };

/** aria-hidden retira a cena do leitor de tela; inert também bloqueia foco por Tab e interação. */
export function NavigationScene({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return <NavigationSceneContent focused={focused}>{children}</NavigationSceneContent>;
}

/** Separado do contexto do Router para verificar o bloqueio com o motor de navegação real. */
export function NavigationSceneContent({ children, focused }: { children: ReactNode; focused: boolean }) {
  return (
    <div style={sceneStyle} inert={!focused} aria-hidden={!focused || undefined}>
      <SceneFocusProvider focused={focused}>{children}</SceneFocusProvider>
    </div>
  );
}

export function navigationSceneLayout({ children }: { children: ReactNode }) {
  return <NavigationScene>{children}</NavigationScene>;
}
