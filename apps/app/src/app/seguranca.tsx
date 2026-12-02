import { SecurityScreen } from '@/features/app-lock';
import { OAuthConnectionsSection } from '@/features/auth';

// Composição na rota: Segurança recebe a seção de apps conectados sem depender da feature de auth.
export default function SegurancaRoute() {
  return <SecurityScreen connections={<OAuthConnectionsSection />} />;
}
