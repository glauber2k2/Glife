import { Check } from 'lucide-react-native';
import { View } from 'react-native';

import { Icon, makeStyles, useTheme } from '@/shared/ui';

/** Círculo de marcar sobre a foto. Só visual: o toque é da foto. */
export function PhotoCheck({ checked }: { checked: boolean }) {
  const s = useStyles();
  const t = useTheme();
  return <View style={[s.mark, checked && s.on]}>{checked && <Icon icon={Check} size={t.icon.small} rawColor={t.colors.onAccent} />}</View>;
}

const useStyles = makeStyles((t) => ({
  mark: {
    width: t.size.photoBadge,
    height: t.size.photoBadge,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: t.size.radioBorder,
    borderColor: t.colors.onPhoto,
    backgroundColor: t.colors.photoMark,
  },
  on: { borderColor: t.colors.accent, backgroundColor: t.colors.accent },
}));
