import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { View } from 'react-native';

import { IconButton } from './IconButton';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';

export interface ToolbarStepperProps {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  prevLabel?: string;
  nextLabel?: string;
}

/** Faixa de ferramentas "troca de mês": botões redondos de 36 nas pontas e o período centrado (15/600). */
export function ToolbarStepper({ label, onPrev, onNext, canPrev = true, canNext = true, prevLabel = 'Mês anterior', nextLabel = 'Próximo mês' }: ToolbarStepperProps) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.row}>
      <IconButton icon={ChevronLeft} label={prevLabel} size={t.size.stepButton} disabled={!canPrev} onPress={onPrev} />
      <Text variant="emphasis" align="center" numberOfLines={1} style={s.label} accessibilityLiveRegion="polite">
        {label}
      </Text>
      <IconButton icon={ChevronRight} label={nextLabel} size={t.size.stepButton} disabled={!canNext} onPress={onNext} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  label: { flex: 1, minWidth: 0, fontSize: t.type.item.fontSize },
}));
