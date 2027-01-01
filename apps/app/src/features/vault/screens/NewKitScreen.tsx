// Kit novo: o antigo só deixa de valer depois de o papel novo ser conferido e o servidor aceitar.
import { KIT_GROUPS, createKit } from '@glife/domain/vault';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { goBackOr } from '@/shared/navigation/backNavigation';
import { useToast } from '@/shared/ui';

import { KitCheck, KitPaper } from '../components/KitSteps';
import { PHRASES, VaultStep } from '../components/VaultStep';
import { randomBytes } from '../data/services';
import { rewrapProblemText } from '../data/vaultText';
import { useOwnerCheck } from '../hooks/useOwnerCheck';
import { useVault, useVaultMaybe } from '../hooks/VaultProvider';

export function NewKitScreen() {
  const vault = useVaultMaybe();
  if (!vault) return null;
  // Trancou no meio: o papel novo ainda não vale, e o antigo continua valendo.
  return vault.snapshot.state === 'open' ? <NewKit /> : <Redirect href="/senhas/seguranca" />;
}

function NewKit() {
  const toast = useToast();
  const { session } = useVault();
  const owner = useOwnerCheck();
  const [kit] = useState(() => createKit(randomBytes));
  const [group, setGroup] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const replace = async () => {
    if (!(await owner.confirm('O kit novo passa a abrir o cofre no lugar do antigo.'))) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await session.replaceKit(kit);
      if (r !== 'ok') return setProblem(rewrapProblemText[r]);
      toast({ message: 'Kit novo valendo. Rasgue o antigo' });
      if (router.canGoBack()) router.back();
      else router.replace('/senhas/seguranca');
    } catch {
      setProblem('O cofre trancou no meio. O kit antigo continua valendo.');
    } finally {
      setBusy(false);
    }
  };

  if (group === null)
    return (
      <VaultStep id="kit" phrase={PHRASES.ways} title="Guarde o kit novo" text="O antigo continua valendo até você conferir este." onBack={() => goBackOr('/senhas/seguranca')}>
        <KitPaper code={kit} onDone={() => setGroup(1 + (randomBytes(1)[0]! % KIT_GROUPS))} />
      </VaultStep>
    );
  return (
    <VaultStep id="conferir" phrase={PHRASES.ways} title="Pegue o papel" text={`Digite o grupo ${group} do código, para ter certeza de que ele ficou guardado.`} onBack={busy ? undefined : () => setGroup(null)}>
      <KitCheck code={kit} group={group} busy={busy} problem={problem} onDone={() => void replace()} onShow={() => setGroup(null)} />
      {owner.element}
    </VaultStep>
  );
}
