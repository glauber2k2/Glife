// Nova senha, nova nota segura e edição: escolhe o formulário pelo tipo do item.
import { useLocalSearchParams } from 'expo-router';

import { BackHeader, EmptyState, Screen } from '@/shared/ui';

import { LoginForm } from '../components/LoginForm';
import { NoteForm } from '../components/NoteForm';
import { useVault } from '../hooks/VaultProvider';

export function VaultFormScreen() {
  const { id, tipo } = useLocalSearchParams<{ id?: string; tipo?: string }>();
  const { entries } = useVault();
  const entry = (id && entries?.find((e) => e.id === id)) || null;
  if (id && !entry?.content)
    return (
      <Screen header={<BackHeader fallback="/senhas" />}>
        {entries && <EmptyState title="Não dá para editar" message="Este item não está no cofre ou não pôde ser aberto." mood="pensando" />}
      </Screen>
    );
  const note = entry ? entry.content?.kind === 'note' : tipo === 'nota';
  const Form = note ? NoteForm : LoginForm;
  return <Form key={id ?? 'nova'} entry={entry} />;
}
