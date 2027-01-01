// A cada 30 dias pede a senha-mestra uma vez, para ela não ser esquecida. Dá para deixar para depois.
import { useEffect, useState } from 'react';

import { router } from 'expo-router';

import { Button, Sheet, Text, useToast } from '@/shared/ui';

import { openProblemText } from '../data/vaultText';
import { useVault } from '../hooks/VaultProvider';
import { Problem, SecretInput } from './Secret';

export function MasterReminder() {
  const toast = useToast();
  const { session } = useVault();
  const [open, setOpen] = useState(false);
  const [master, setMaster] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void session.masterDue().then((due) => active && due && setOpen(true));
    return () => {
      active = false;
    };
  }, [session]);
  const later = () => {
    setOpen(false);
    void session.snoozeMaster();
  };
  const submit = async () => {
    if (!master || busy) return;
    setBusy(true);
    const r = await session.confirmMaster(master);
    setBusy(false);
    if (!r.ok) return setProblem(openProblemText(r, 'master'));
    setOpen(false);
    setMaster('');
    toast({ message: 'Você ainda lembra. Até o mês que vem' });
  };
  return (
    <Sheet visible={open} onClose={later} title="Ainda lembra da senha-mestra?">
      <Text tone="secondary">Faz um mês que você abre o cofre só com a digital. Digite uma vez, para não esquecer.</Text>
      <SecretInput label="Senha-mestra" value={master} onChangeText={setMaster} returnKeyType="go" onSubmitEditing={() => void submit()} />
      {problem && <Problem>{problem}</Problem>}
      <Button label="Conferir" fullWidth flat loading={busy} disabled={!master} onPress={() => void submit()} />
      {problem ? (
        <Button
          label="Esqueci, criar outra"
          variant="neutral"
          fullWidth
          onPress={() => {
            later();
            router.push('/senhas/recuperar');
          }}
        />
      ) : (
        <Button label="Agora não" variant="neutral" fullWidth onPress={later} />
      )}
    </Sheet>
  );
}
