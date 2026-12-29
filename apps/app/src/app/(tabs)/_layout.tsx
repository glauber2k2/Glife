import { Tabs } from 'expo-router/js-tabs';
import { BookOpen, CalendarCheck, House, StickyNote } from 'lucide-react-native';

import { GlifeAiButton } from '@/features/ai';
import { TabBar, tabIcon } from '@/shared/navigation/TabBar';
import { tabSceneLayout } from '@/shared/navigation/sceneLayout';
import { useFrame } from '@/shared/ui';

/**
 * Abas: Início · Agenda · Glife (mascote no centro: toque abre a conversa, segure fala) · Notas · Bíblia.
 * Finanças, Investimentos, Dieta, Compras, IA e Caixa de entrada ficam nos atalhos em arte do Início.
 */
export default function TabsLayout() {
  // Do tablet em diante o menu lateral (AppShell) assume; no celular, a barra flutuante embaixo.
  const { wide } = useFrame();
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'none' }}
      screenLayout={tabSceneLayout}
      tabBar={(props) => (wide ? null : <TabBar {...props} center={<GlifeAiButton />} />)}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: tabIcon(House) }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda', tabBarIcon: tabIcon(CalendarCheck) }} />
      <Tabs.Screen name="notas" options={{ title: 'Notas', tabBarIcon: tabIcon(StickyNote) }} />
      <Tabs.Screen name="biblia" options={{ title: 'Bíblia', tabBarIcon: tabIcon(BookOpen) }} />
    </Tabs>
  );
}
