// Listas de Finanças com o item aberto ao lado em telas largas.
import { Split, type SplitProps } from '@/shared/navigation/Split';

import { useFinance } from '../hooks/FinanceData';
import { AccountsScreen } from './AccountsScreen';
import { AssetsScreen } from './AssetsScreen';
import { InvestmentAssetScreen } from './InvestmentAssetScreen';
import { InvoiceScreen } from './InvoiceScreen';
import { RecurrenceScreen } from './RecurrenceScreen';
import { RecurrencesScreen } from './RecurrencesScreen';
import { ShoppingListScreen } from './ShoppingListScreen';
import { ShoppingListsScreen } from './ShoppingListsScreen';
import { StatementScreen } from './StatementScreen';

/** Conta abre o extrato; cartão, a fatura. */
function AccountDetail({ id }: { id: string }) {
  const { data } = useFinance();
  return data?.accounts.find((a) => a.id === id)?.kind === 'credit_card' ? <InvoiceScreen /> : <StatementScreen />;
}

const accounts: Omit<SplitProps, 'route'> = { name: 'account', list: <AccountsScreen />, detail: (id) => <AccountDetail id={id} />, hint: 'Adicione a conta que você mais usa para ver o extrato aqui.' };
export const AccountsRoute = () => <Split {...accounts} route="list" />;
export const AccountRoute = () => <Split {...accounts} route="detail" />;

const recurrences: Omit<SplitProps, 'route'> = { name: 'recurrence', list: <RecurrencesScreen />, detail: () => <RecurrenceScreen />, hint: 'Crie uma recorrência para ver os detalhes aqui.' };
export const RecurrencesRoute = () => <Split {...recurrences} route="list" />;
export const RecurrenceRoute = () => <Split {...recurrences} route="detail" />;

const assets: Omit<SplitProps, 'route'> = { name: 'asset', list: <AssetsScreen />, detail: () => <InvestmentAssetScreen />, hint: 'Cadastre um ativo para acompanhar aqui.' };
export const AssetsRoute = () => <Split {...assets} route="list" />;
export const AssetRoute = () => <Split {...assets} route="detail" />;

const shopping: Omit<SplitProps, 'route'> = { name: 'list', list: <ShoppingListsScreen />, detail: () => <ShoppingListScreen />, hint: 'Crie uma lista para ver os itens aqui.' };
export const ShoppingListsRoute = () => <Split {...shopping} route="list" />;
export const ShoppingListRoute = () => <Split {...shopping} route="detail" />;
