import { Send } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { AI_MESSAGE_MAX, askGlifeAi } from '@/shared/navigation/askGlifeAi';
import { Alert, Button, Input, Sheet, Text, makeStyles } from '@/shared/ui';

import type { BibleAiContext } from './bibleAiContext';

export interface BibleAiSheetProps {
  context?: BibleAiContext | null;
  initialQuestion?: string;
  onClose(): void;
}

/** Montada por abertura: cancelar descarta a pergunta sem enfileirar uma mensagem. */
export function BibleAiSheet({ context = null, initialQuestion = '', onClose }: BibleAiSheetProps) {
  const s = useStyles();
  const [question, setQuestion] = useState(initialQuestion);
  const submitted = useRef(false);
  const submit = () => {
    if (submitted.current || !question.trim()) return;
    submitted.current = true;
    onClose();
    askGlifeAi(question, context?.attachments ?? []);
  };
  return (
    <Sheet visible onClose={onClose} title="Perguntar ao Glife" subtitle={context ? `${context.label} · ${context.translation}` : 'Bíblia toda'}>
      <ScrollView keyboardShouldPersistTaps="handled" style={s.scroll}>
        <View style={s.body}>
          <Text variant="small" tone="secondary">
            {context ? 'O trecho será enviado junto com sua pergunta.' : 'Pergunte qualquer coisa sobre a Bíblia.'}
          </Text>
          {(context?.notices ?? []).map((notice) => <Alert key={notice} tone="info">{notice}</Alert>)}
          <Input label="Sua pergunta" value={question} onChangeText={setQuestion} maxLength={AI_MESSAGE_MAX} multiline />
          <Button label="Enviar pergunta" icon={Send} disabled={!question.trim()} onPress={submit} />
        </View>
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({ scroll: { flexShrink: 1 }, body: { gap: t.space[4] } }));
