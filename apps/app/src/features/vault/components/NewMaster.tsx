// Escolher a senha-mestra: duas vezes, com sugestão de frase sorteada no aparelho.
import { generatePhrase } from '@glife/domain/vault';
import { CircleCheck, RefreshCw } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Icon, Text, makeStyles, useTheme } from '@/shared/ui';

import { randomBytes } from '../data/services';
import { MASTER_HINT, masterFeedback, masterReady } from '../data/vaultText';
import { Problem, SecretInput } from './Secret';

const WORDS = 5;

export function NewMaster({ action, busy, problem, onDone }: { action: string; busy?: boolean; problem?: string | null; onDone: (master: string) => void }) {
  const s = useStyles();
  const t = useTheme();
  const [master, setMaster] = useState('');
  const [repeat, setRepeat] = useState('');
  const [shown, setShown] = useState(false);
  const [left, setLeft] = useState(false);
  const [suggested, setSuggested] = useState('');
  const feedback = masterFeedback(master);
  const ready = masterReady(master, repeat);
  const suggest = () => {
    const phrase = generatePhrase(WORDS, randomBytes, ' ');
    setMaster(phrase);
    setSuggested(phrase);
    setRepeat('');
    setShown(true);
    setLeft(false);
  };
  return (
    <View style={s.root}>
      <SecretInput label="Senha-mestra" value={master} onChangeText={setMaster} shown={shown} onToggle={setShown} returnKeyType="next" />
      <View style={s.feedback}>
        <View style={s.feedbackText}>
          {feedback?.ok && <Icon icon={CircleCheck} size={t.icon.small} color="success" />}
          <Text variant="caption" tone={feedback?.ok ? 'success' : 'tertiary'} style={s.grow}>
            {feedback?.text ?? MASTER_HINT}
          </Text>
        </View>
        <Button label="Sugerir frase" variant="ghost" size="sm" icon={RefreshCw} selfAlign="center" onPress={suggest} />
      </View>
      {/* A frase não cabe no campo: aparece inteira para copiar no papel, até a hora de repetir. */}
      {shown && !!suggested && master === suggested && (
        <View style={s.phrase}>
          <Text variant="item">{suggested}</Text>
          <Text variant="caption" tone="tertiary">
            Anote num papel até decorar.
          </Text>
        </View>
      )}
      {/* Repetir sem ver a primeira é o que prova que ela ficou na cabeça (ou no papel). */}
      <SecretInput label="Repita a senha-mestra" value={repeat} onChangeText={setRepeat} onFocus={() => setShown(false)} onBlur={() => setLeft(true)} returnKeyType="go" onSubmitEditing={() => ready && !busy && onDone(master)} />
      {left && !!repeat && !ready && feedback?.ok && <Problem>As duas não são iguais.</Problem>}
      {problem && <Problem>{problem}</Problem>}
      <Button label={action} fullWidth flat loading={busy} disabled={!ready} onPress={() => onDone(master)} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space[3.5] },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  feedbackText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], paddingLeft: t.space[1] },
  grow: { flexShrink: 1 },
  phrase: { backgroundColor: t.colors.card, borderRadius: t.radius.field, padding: t.space[4], gap: t.space[1] },
}));
