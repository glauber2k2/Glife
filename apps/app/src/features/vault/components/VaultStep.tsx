// Moldura das telas de criar e recuperar o cofre: no celular, tela com voltar; em telas largas, o painel com a frase.
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { BackHeader, FocusLayout, IconButton, Reveal, Screen, Text, makeStyles, useFrame, type FocusPhrase } from '@/shared/ui';

import { useSecureScreen } from '../hooks/useSecureScreen';

export const PHRASES = {
  only: { title: 'Só você abre este cofre.', text: 'As senhas são cifradas no aparelho. O servidor guarda só um texto embaralhado.' },
  ways: { title: 'Mais de um jeito de voltar.', text: 'A senha-mestra, a digital neste aparelho e o kit impresso. Basta um deles.' },
} as const satisfies Record<string, FocusPhrase>;

interface VaultStepProps {
  phrase: FocusPhrase;
  title: string;
  text?: string;
  /** passo atual de 4 */
  step?: number;
  onBack?: () => void;
  /** ao mudar, volta ao topo e anima a entrada */
  id: string;
  children: ReactNode;
}

const STEPS = [1, 2, 3, 4];

export function VaultStep({ phrase, title, text, step, onBack, id, children }: VaultStepProps) {
  const s = useStyles();
  const { wide } = useFrame();
  useSecureScreen();
  const body = (
    <View key={id} style={s.body}>
      <Reveal>
        {!!step && (
          <View style={s.steps} accessible accessibilityRole="image" accessibilityLabel={`Passo ${step} de 4`}>
            {STEPS.map((n) => (
              <View key={n} style={[s.step, n <= step && s.stepOn]} />
            ))}
          </View>
        )}
        <View style={s.titles}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {!!text && <Text tone="secondary">{text}</Text>}
        </View>
        {children}
      </Reveal>
    </View>
  );
  if (!wide)
    return (
      <Screen scrollKey={id} header={<BackHeader title="Senhas" left={onBack ? undefined : <View style={s.noBack} />} onBack={onBack} />}>
        {body}
      </Screen>
    );
  return (
    <FocusLayout phrase={phrase}>
      {onBack && (
        <View style={s.back}>
          <IconButton icon={ChevronLeft} label="Voltar" onPress={onBack} />
        </View>
      )}
      {body}
    </FocusLayout>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space[5] },
  titles: { gap: t.space[1.5] },
  steps: { flexDirection: 'row', gap: t.space[1.5] },
  step: { flex: 1, height: t.size.trackThin, borderRadius: t.radius.full, backgroundColor: t.colors.border },
  stepOn: { backgroundColor: t.colors.accent },
  back: { alignItems: 'flex-start', marginBottom: t.space[4] },
  noBack: { width: t.size.iconButton },
}));
