import { SecurityLink, SecurityScreen } from '@/features/app-lock';
import { AccountSection, OAuthConnectionsSection } from '@/features/auth';
import { OpenFinanceSettingsRow } from '@/features/finance';
import { useSignOutGuard } from '@/features/gallery';
import { AppearanceScreen, ServersScreen, SettingsScreen, SyncScreen } from '@/features/settings';
import { useVaultExit } from '@/features/vault';
import { Split } from '@/shared/navigation/Split';

const detail = (id: string) => (id === 'seguranca' ? <SecurityScreen connections={<OAuthConnectionsSection />} /> : id === 'sincronizacao' ? <SyncScreen /> : id === 'servidores' ? <ServersScreen /> : <AppearanceScreen />);

// Composição na rota: Ajustes recebe as seções de conta, segurança e Open Finance sem depender dessas features.
// Segurança, Sincronização e Servidores têm endereço próprio e, em telas largas, abrem ao lado da mesma lista.
export function SettingsRoute({ open }: { open?: 'seguranca' | 'sincronizacao' | 'servidores' }) {
  // Sair com senhas ou fotos que ainda não subiram pergunta antes.
  const guard = useSignOutGuard();
  const vault = useVaultExit();
  const beforeSignOut = async () => (await vault.confirm()) && (await guard.confirm());
  const list = <SettingsScreen account={<AccountSection beforeSignOut={beforeSignOut} />} security={<SecurityLink />} openFinance={<OpenFinanceSettingsRow />} />;
  return (
    <>
      <Split name="settings" route={open ? 'detail' : 'list'} list={list} detail={(id) => detail(id || (open ?? ''))} param="secao" initial={open ?? 'aparencia'} />
      {vault.element}
      {guard.element}
    </>
  );
}

export default function AjustesRoute() {
  return <SettingsRoute />;
}
