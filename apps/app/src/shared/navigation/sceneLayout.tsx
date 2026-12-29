// Como o Router envolve cada tela: isolamento de foco/toque e a moldura da folha ou da janela.
import type { ReactNode } from 'react';

import { NavigationScene } from './NavigationScene';
import { SceneFrame } from './SceneFrame';
import { TabScene } from './TabScene';

interface LayoutProps {
  children: ReactNode;
  route: { name: string };
}

export function navigationSceneLayout({ children, route }: LayoutProps) {
  return (
    <NavigationScene>
      <SceneFrame name={route.name}>{children}</SceneFrame>
    </NavigationScene>
  );
}

export function tabSceneLayout({ children, route }: LayoutProps) {
  return (
    <TabScene>
      <SceneFrame name={`(tabs)/${route.name}`}>{children}</SceneFrame>
    </TabScene>
  );
}
