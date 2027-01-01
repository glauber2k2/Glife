// As rotas do cofre, todas atrás da porta. Em telas largas, lista e item ficam lado a lado.
import { Split, type SplitProps } from '@/shared/navigation/Split';

import { VaultGate } from '../components/VaultGate';
import { FillScreen } from './FillScreen';
import { ImportScreen } from './ImportScreen';
import { VaultFormScreen } from './VaultFormScreen';
import { VaultItemScreen } from './VaultItemScreen';
import { VaultListScreen } from './VaultListScreen';
import { VaultSecurityScreen } from './VaultSecurityScreen';
import { VaultTrashScreen } from './VaultTrashScreen';

const pair: Omit<SplitProps, 'route'> = { name: 'vault', list: <VaultListScreen />, detail: () => <VaultItemScreen />, hint: 'Guarde a primeira senha e ela aparece aqui.' };

const gated = (screen: React.ReactNode) =>
  function VaultRoute() {
    return <VaultGate>{screen}</VaultGate>;
  };
export const VaultListRoute = gated(<Split {...pair} route="list" />);
export const VaultItemRoute = gated(<Split {...pair} route="detail" />);
export const VaultFormRoute = gated(<VaultFormScreen />);
export const VaultFillRoute = gated(<FillScreen />);
export const VaultImportRoute = gated(<ImportScreen />);
export const VaultTrashRoute = gated(<VaultTrashScreen />);
export const VaultSecurityRoute = gated(<VaultSecurityScreen />);
