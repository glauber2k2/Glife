import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';

import { Button, Section, Text } from '@/shared/ui';

import { useInboxMaybe } from '../hooks/InboxData';

export function TodayInboxBlock() {
  const inbox = useInboxMaybe();
  if (!inbox) return null;
  const count = inbox.entries?.length;
  const summary = count === 0 ? 'Nenhuma captura pendente.'
    : count === 1 ? '1 captura pendente.'
    : count !== undefined ? `${count} capturas pendentes.`
    : undefined;
  return (
    <Section
      title="Caixa de entrada"
      kind="heading"
      action={
        <Button
          label="Anotar algo"
          icon={Plus}
          variant="ghost"
          size="sm"
          selfAlign="center"
          onPress={() => router.push('/caixa-de-entrada')}
        />
      }
    >
      {summary && <Text tone="secondary">{summary}</Text>}
    </Section>
  );
}
