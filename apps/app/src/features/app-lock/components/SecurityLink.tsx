import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';

import { useOpenItem } from '@/shared/navigation/Split';
import { NavRow } from '@/shared/ui';

/** Linha de Ajustes que abre Segurança (bloqueio, biometria, senha do app). */
export function SecurityLink({ selected }: { selected?: boolean }) {
  const open = useOpenItem('settings', () => router.push('/seguranca'));
  return <NavRow label="Bloqueio e senha do app" meta="Digital e tempo para bloquear" icon={Lock} selected={selected} onPress={() => open('seguranca')} />;
}
