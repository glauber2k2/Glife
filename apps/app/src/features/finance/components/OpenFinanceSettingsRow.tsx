// Linha "Open Finance" na seção Dados de Ajustes (injetada pela rota, como a de segurança).
import { router } from 'expo-router';
import { Landmark } from 'lucide-react-native';

import { NavRow } from '@/shared/ui';

import { useOpenFinance } from '../hooks/OpenFinanceData';

export function OpenFinanceSettingsRow() {
  const of = useOpenFinance();
  if (!of) return null;
  const live = of.connections.filter((c) => c.status !== 'disconnected');
  const problem = live.some((c) => c.status === 'error' || c.status === 'expired');
  const meta = live.length === 0 ? 'Traga as compras do banco' : problem ? 'Uma conexão pede atenção' : `${live.map((c) => c.bank_name).join(', ')} · ligado`;
  return <NavRow icon={Landmark} label="Open Finance" meta={meta} onPress={() => router.push('/ajustes/open-finance')} />;
}
