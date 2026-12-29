// Planos: lista e plano aberto; lado a lado em telas largas.
import { Split, type SplitProps } from '@/shared/navigation/Split';

import { PlanDetailScreen } from './PlanDetailScreen';
import { PlansScreen } from './PlansScreen';

const plans: Omit<SplitProps, 'route'> = { name: 'plan', list: <PlansScreen />, detail: () => <PlanDetailScreen />, hint: 'Comece por um modelo ou crie o seu plano.' };
export const PlansRoute = () => <Split {...plans} route="list" />;
export const PlanRoute = () => <Split {...plans} route="detail" />;
