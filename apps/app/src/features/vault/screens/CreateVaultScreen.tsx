// Criar o cofre (protótipo aprovado em 31/12/2026): explica, senha-mestra, kit, confere um grupo do kit, digital.
// O cofre só nasce depois do kit conferido: antes disso, sair daqui não deixa nada para trás.
import { KIT_GROUPS, createKit } from '@glife/domain/vault';
import { router } from 'expo-router';
import { FileText, Fingerprint, HardDrive, KeyRound, Lock, TextCursorInput } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useDismiss } from '@/shared/hooks/useDismiss';
import { goBackOr } from '@/shared/navigation/backNavigation';
import { Alert, Button, ListGroup, ListItem, Mascot, ModuleIcon, Text, makeStyles, useFocusEyes, useTheme, useToast } from '@/shared/ui';

import { KitCheck, KitPaper } from '../components/KitSteps';
import { NewMaster } from '../components/NewMaster';
import { Problem } from '../components/Secret';
import { PHRASES, VaultStep } from '../components/VaultStep';
import { randomBytes } from '../data/services';
import { createProblemText, openProblemText } from '../data/vaultText';
import { useVault, useVaultMaybe } from '../hooks/VaultProvider';

type Step = 'inicio' | 'mestra' | 'kit' | 'conferir' | 'digital' | 'pronto';
const BACK: Partial<Record<Step, Step>> = { mestra: 'inicio', kit: 'mestra', conferir: 'kit' };
const drawGroup = () => 1 + (randomBytes(1)[0]! % KIT_GROUPS);

export function CreateVaultScreen() {
  return useVaultMaybe() && <CreateVault />;
}

function CreateVault() {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const { session, canUseBiometrics, backup, fill } = useVault();
  const [step, setStep] = useState<Step>('inicio');
  const [master, setMaster] = useState('');
  const [kit, setKit] = useState('');
  const [group, setGroup] = useState(1);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const eyes = useFocusEyes();

  const go = (next: Step) => {
    setProblem(null);
    setStep(next);
  };
  const before = BACK[step];
  const back = before ? () => go(before) : step === 'inicio' ? () => goBackOr('/') : undefined;
  useDismiss(!!before && !busy, () => before && go(before));
  useDismiss(step === 'digital' || step === 'pronto', () => router.replace('/senhas'));

  const create = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const r = await session.create(master, kit);
      if (r === 'exists') {
        toast({ message: createProblemText.exists });
        router.replace('/senhas');
        return;
      }
      if (r !== 'ok') return setProblem(createProblemText[r]);
      // Daqui em diante o kit só existe no papel.
      setMaster('');
      setKit('');
      setStep((await canUseBiometrics()) ? 'digital' : 'pronto');
    } catch {
      setProblem('Não deu para criar o cofre neste aparelho. Nada foi criado. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const armFinger = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const r = await session.enableBiometrics();
      if (r === 'ok') go('pronto');
      else setProblem(openProblemText({ ok: false, reason: r }, 'biometrics'));
    } catch {
      // O cofre trancou no meio: ele já existe, é só abrir.
      router.replace('/senhas');
    } finally {
      setBusy(false);
    }
  };

  switch (step) {
    case 'inicio':
      return (
        <VaultStep id={step} phrase={PHRASES.only} title="Suas senhas, no Glife" text="Leva uns três minutos para montar. Tenha papel à mão ou uma impressora." onBack={back}>
          <ListGroup still>
            <ListItem icon={Lock} title="Cifradas aqui no aparelho" subtitle="Nem o servidor nem a Glife IA conseguem ler" />
            <ListItem icon={FileText} title="Com um kit de papel" subtitle="Abre o cofre se você esquecer a senha-mestra" />
            <ListItem icon={HardDrive} title="Com cópia fora do Glife" subtitle="O backup abre mesmo sem o servidor" />
          </ListGroup>
          <Alert tone="warning">Se você perder todos os aparelhos, a senha-mestra e o kit, ninguém consegue abrir o cofre. Nem o Glife.</Alert>
          <Button label="Criar o cofre" fullWidth flat haptic onPress={() => go('mestra')} />
        </VaultStep>
      );
    case 'mestra':
      return (
        <VaultStep id={step} phrase={PHRASES.only} step={1} title="Crie a senha-mestra" text="É a única que você precisa lembrar. Não use a do app nem a da conta." onBack={back}>
          <NewMaster
            action="Continuar"
            onDone={(next) => {
              setMaster(next);
              if (!kit) setKit(createKit(randomBytes));
              go('kit');
            }}
          />
        </VaultStep>
      );
    case 'kit':
      return (
        <VaultStep id={step} phrase={PHRASES.ways} step={2} title="Guarde o seu kit" text="Se esquecer a senha-mestra, este papel abre o cofre. Ele não aparece de novo." onBack={back}>
          <KitPaper
            code={kit}
            onDone={() => {
              setGroup(drawGroup());
              go('conferir');
            }}
          />
        </VaultStep>
      );
    case 'conferir':
      return (
        <VaultStep id={step} phrase={PHRASES.ways} step={3} title="Pegue o papel" text={`Digite o grupo ${group} do código, para ter certeza de que ele ficou guardado.`} onBack={busy ? undefined : back}>
          <KitCheck code={kit} group={group} busy={busy} problem={problem} onDone={() => void create()} onShow={() => go('kit')} />
        </VaultStep>
      );
    case 'digital':
      return (
        <VaultStep id={step} phrase={PHRASES.ways} step={4} title="Abrir com a digital?" text="Ela também serve para criar outra senha-mestra neste aparelho, se você esquecer.">
          {problem && <Problem>{problem}</Problem>}
          <Button label="Usar a digital" icon={Fingerprint} fullWidth flat haptic loading={busy} onPress={() => void armFinger()} />
          <Button label="Agora não" variant="neutral" fullWidth disabled={busy} onPress={() => go('pronto')} />
          <Text variant="caption" tone="tertiary">
            O PIN do celular nunca abre o cofre. Uma digital nova no aparelho pede a senha-mestra de novo.
          </Text>
        </VaultStep>
      );
    case 'pronto':
      return (
        <VaultStep id={step} phrase={PHRASES.only} title="Cofre pronto" text="Falta escolher onde fica o backup. Com ele, as senhas não dependem do servidor.">
          <View style={s.mascot}>
            <Mascot size={t.size.moduleIconLarge} eyes={eyes} mood="feliz" />
          </View>
          <ListGroup still>
            <ListItem leading={<ModuleIcon icon={HardDrive} tone="neutral" />} title={backup ? 'Escolher o lugar do backup' : 'Baixar o backup'} subtitle={backup ? 'Por exemplo, no Google Drive' : 'Guarde o arquivo fora deste computador'} onPress={() => router.replace('/senhas/seguranca')} />
            {fill && <ListItem leading={<ModuleIcon icon={TextCursorInput} tone="neutral" />} title="Ligar o preenchimento" subtitle="Usuário e senha em apps e sites" onPress={() => router.replace('/senhas/preenchimento')} />}
            <ListItem leading={<ModuleIcon icon={KeyRound} tone="neutral" />} title="Guardar a primeira senha" subtitle="O gerador cria uma forte para você" onPress={() => router.replace('/senhas/nova')} />
          </ListGroup>
          <Button label="Abrir o cofre" fullWidth flat haptic onPress={() => router.replace('/senhas')} />
        </VaultStep>
      );
  }
}

const useStyles = makeStyles(() => ({
  mascot: { alignItems: 'flex-start' },
}));
