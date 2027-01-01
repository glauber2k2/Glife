// Antes do que não tem volta ou muda quem abre o cofre: confirma com a digital ou, sem ela, com a senha-mestra.
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { Button, Sheet, Text } from '@/shared/ui';

import { Problem, SecretInput } from '../components/Secret';
import { openProblemText } from '../data/vaultText';
import { useVault } from './VaultProvider';

export function useOwnerCheck(): { confirm(reason: string): Promise<boolean>; element: ReactNode } {
  const { session, biometricsOn } = useVault();
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const [master, setMaster] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const answer = useRef<((ok: boolean) => void) | null>(null);

  const finish = (ok: boolean) => {
    answer.current?.(ok);
    answer.current = null;
    setOpen(false);
    setMaster('');
  };

  const confirm = useCallback(
    async (why: string) => {
      if (await biometricsOn()) {
        const r = await session.openWithBiometrics();
        if (r.ok) return true;
      }
      setReason(why);
      setProblem(null);
      setMaster('');
      setOpen(true);
      return new Promise<boolean>((resolve) => (answer.current = resolve));
    },
    [session, biometricsOn],
  );

  const submit = async () => {
    if (!master || busy) return;
    setBusy(true);
    const r = await session.confirmMaster(master);
    setBusy(false);
    if (r.ok) finish(true);
    else setProblem(openProblemText(r, 'master'));
  };

  const element = (
    <Sheet visible={open} onClose={() => finish(false)} title="Confirme que é você">
      <Text tone="secondary">{reason}</Text>
      <SecretInput label="Senha-mestra" value={master} onChangeText={setMaster} autoFocus returnKeyType="go" onSubmitEditing={() => void submit()} />
      {problem && <Problem>{problem}</Problem>}
      <Button label="Confirmar" fullWidth flat loading={busy} disabled={!master} onPress={() => void submit()} />
    </Sheet>
  );
  return { confirm, element };
}
