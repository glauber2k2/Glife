import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { Sheet, makeStyles } from '@/shared/ui';

/** Os destinos de planejamento ficam juntos, acessíveis pelo cabeçalho. */
export function PlanningMenu({ visible, onClose, children }: { visible: boolean; onClose(): void; children: ReactNode }) {
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title="Planejamento">
      <ScrollView style={s.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({ list: { flexShrink: 1 } }));
