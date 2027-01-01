// Esqueci a senha-mestra: abre com a digital ou com o kit e cria outra. Também troca a senha-mestra com o cofre aberto.
import { router, useLocalSearchParams } from 'expo-router';
import { FileText, Fingerprint } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { goBackOr } from '@/shared/navigation/backNavigation';
import { Alert, Button, Input, ListGroup, ListItem, Text, useToast } from '@/shared/ui';

import { NewMaster } from '../components/NewMaster';
import { Problem } from '../components/Secret';
import { PHRASES, VaultStep } from '../components/VaultStep';
import { openProblemText, rewrapProblemText } from '../data/vaultText';
import { useOwnerCheck } from '../hooks/useOwnerCheck';
import { useVault, useVaultMaybe } from '../hooks/VaultProvider';

type Step = 'como' | 'kit' | 'nova';

export function RecoverScreen() {
  return useVaultMaybe() && <Recover />;
}

function Recover() {
  const toast = useToast();
  const { session, snapshot, biometricsOn } = useVault();
  const owner = useOwnerCheck();
  // `trocar=1`: vem de Segurança do cofre, com ele aberto; quem está mexendo confirma antes de gravar.
  const changing = useLocalSearchParams<{ trocar?: string }>().trocar === '1';
  const open = snapshot.state === 'open';
  const [step, setStep] = useState<Step>(changing && open ? 'nova' : 'como');
  const [finger, setFinger] = useState(false);
  const [kit, setKit] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => void biometricsOn().then(setFinger), [biometricsOn]);
  // Trancou no meio (tempo parado, tela apagada): abre de novo antes de criar a senha.
  const now: Step = step === 'nova' && !open ? 'como' : step;
  const go = (next: Step) => {
    setProblem(null);
    setStep(next);
  };

  const withFinger = async () => {
    setProblem(null);
    const r = await session.openWithBiometrics();
    if (r.ok) go('nova');
    else {
      setProblem(openProblemText(r, 'biometrics'));
      setFinger(await biometricsOn());
    }
  };
  const withKit = async () => {
    setBusy(true);
    setProblem(null);
    const r = await session.openWithKit(kit);
    setBusy(false);
    if (!r.ok) return setProblem(openProblemText(r, 'kit'));
    setKit('');
    go('nova');
  };
  const change = async (master: string) => {
    if (changing && !(await owner.confirm('Use a senha-mestra de agora para trocar pela nova.'))) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await session.changeMaster(master);
      if (r !== 'ok') return setProblem(rewrapProblemText[r]);
      toast({ message: 'Senha-mestra nova em uso' });
      if (changing) goBackOr('/senhas/seguranca');
      else router.replace('/senhas');
    } catch {
      setProblem('O cofre trancou no meio. Nada mudou. Abra de novo.');
    } finally {
      setBusy(false);
    }
  };

  if (now === 'nova')
    return (
      <VaultStep id={now} phrase={PHRASES.ways} title={changing ? 'Troque a senha-mestra' : 'Crie outra senha-mestra'} text="A antiga deixa de valer em todos os aparelhos assim que eles sincronizarem." onBack={busy ? undefined : () => goBackOr('/senhas')}>
        <NewMaster action={changing ? 'Trocar' : 'Salvar e abrir'} busy={busy} problem={problem} onDone={(m) => void change(m)} />
        <Text variant="caption" tone="tertiary">
          Backups feitos antes de hoje continuam abrindo com a senha antiga ou com o kit.
        </Text>
        {owner.element}
      </VaultStep>
    );
  if (now === 'kit')
    return (
      <VaultStep id={now} phrase={PHRASES.ways} title="Digite o código do kit" text="São 9 grupos de 4. Pode digitar sem espaços nem traços." onBack={() => go('como')}>
        <Input
          label="Código do kit"
          value={kit}
          onChangeText={setKit}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          importantForAutofill="no"
          autoFocus
          returnKeyType="go"
          onSubmitEditing={() => void withKit()}
          hint="A câmera do celular lê o QR do papel e mostra o mesmo código."
        />
        {problem && <Problem>{problem}</Problem>}
        <Button label="Continuar" fullWidth flat haptic loading={busy} disabled={!kit.trim()} onPress={() => void withKit()} />
      </VaultStep>
    );
  return (
    <VaultStep id={now} phrase={PHRASES.ways} title="Vamos abrir de outro jeito" text="Depois você cria outra senha-mestra. Nenhuma senha se perde." onBack={() => goBackOr('/senhas')}>
      <ListGroup still>
        {finger && <ListItem icon={Fingerprint} title="Com a digital" subtitle="Neste aparelho, que já está liberado" onPress={() => void withFinger()} />}
        <ListItem icon={FileText} title="Com o kit impresso" subtitle="Em qualquer aparelho" onPress={() => go('kit')} />
      </ListGroup>
      {problem && <Problem>{problem}</Problem>}
      <Alert tone="neutral">{finger ? 'Sem a senha-mestra, a digital e o kit, o cofre não abre.' : 'Se outro aparelho seu abre o cofre com a digital, dá para criar a senha nova por lá.'}</Alert>
    </VaultStep>
  );
}
