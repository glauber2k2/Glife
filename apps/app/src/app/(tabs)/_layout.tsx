import { Tabs } from 'expo-router/js-tabs';
import { BookOpen, CalendarCheck, House, StickyNote } from 'lucide-react-native';

import { TabBar, tabIcon } from '@/shared/navigation/TabBar';
import { tabSceneLayout } from '@/shared/navigation/TabScene';
import { TopNav, useTopNavigation } from '@/shared/navigation/TopNav';

/**
 * Abas do layout padrão: cinco vagas fixas, Início · Agenda · + · Notas · Bíblia. O + abre a folha Criar.
 * Finanças, Investimentos, Dieta, Compras, IA e Caixa de entrada ficam nos atalhos em arte do Início.
 */
export default function TabsLayout() {
  // Web largo: abas no topo (64 px); no Android e em janelas estreitas, a barra flutuante embaixo.
  const top = useTopNavigation();
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'none', tabBarPosition: top ? 'top' : 'bottom' }}
      screenLayout={tabSceneLayout}
      tabBar={(props) => (top ? <TopNav {...props} /> : <TabBar {...props} />)}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: tabIcon(House) }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda', tabBarIcon: tabIcon(CalendarCheck) }} />
      <Tabs.Screen name="notas" options={{ title: 'Notas', tabBarIcon: tabIcon(StickyNote) }} />
      <Tabs.Screen name="biblia" options={{ title: 'Bíblia', tabBarIcon: tabIcon(BookOpen) }} />
    </Tabs>
  );
}
