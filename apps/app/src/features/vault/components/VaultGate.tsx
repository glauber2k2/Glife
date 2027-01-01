// Porta das telas do cofre: nada aparece sem ele aberto. Ao trancar, o que estava na tela sai da árvore (e da memória).
import { Redirect, router, useIsFocused } from 'expo-router';
import { Fingerprint, Lock } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { BackHeader, Button, ModuleIcon, Reveal, Screen, Text, makeStyles, useTheme } from '@/shared/ui';

import { openProblemText } from '../data/vaultText';
import { useVault, useVaultMaybe } from '../hooks/VaultProvider';
import { useSecureScreen } from '../hooks/useSecureScreen';
import { Problem, SecretInput } from './Secret';

export function VaultGate({ children }: { children: ReactNode }) {
  return useVaultMaybe() && <Gate>{children}</Gate>;
}

function Gate({ children }: { children: ReactNode }) {
  const s = useStyles();
  const { snapshot, touch } = useVault();
  useSecureScreen();
  // A digital só sobe sozinha ao entrar em Senhas. Se o cofre trancou com a tela à vista, espera o toque.
  const [wasOpen, setWasOpen] = useState(false);
  if (snapshot.state === 'open' && !wasOpen) setWasOpen(true);
  // Digitar também conta como mexer (no site, o toque não pega o teclado).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.addEventListener('keydown', touch, true);
    return () => document.removeEventListener('keydown', touch, true);
  }, [touch]);
  switch (snapshot.state) {
    case 'loading':
      return <Screen header={<BackHeader title="Senhas" />}>{null}</Screen>;
    case 'none':
      return <Redirect href="/senhas/criar-cofre" />;
    case 'locked':
      return <Locked quiet={wasOpen} />;
    case 'open':
      return (
        <View
          style={s.fill}
          onStartShouldSetResponderCapture={() => {
            touch();
            return false;
          }}
        >
          {children}
        </View>
      );
  }
}

function Locked({ quiet }: { quiet: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const { session, biometricsOn, appLocked } = useVault();
  const focused = useIsFocused();
  const [finger, setFinger] = useState(false);
  const [master, setMaster] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const withFinger = async () => {
    setProblem(null);
    const r = await session.openWithBiometrics();
    if (r.ok) return;
    setProblem(openProblemText(r, 'biometrics'));
    setFinger(await biometricsOn());
  };
  const asked = useRef(quiet || appLocked || !focused);
  useEffect(() => {
    let active = true;
    void biometricsOn().then((on) => {
      if (!active) return;
      setFinger(on);
      if (!on || asked.current) return;
      asked.current = true;
      void session.openWithBiometrics().then((r) => active && !r.ok && setProblem(openProblemText(r, 'biometrics')));
    });
    return () => {
      active = false;
    };
  }, [biometricsOn, session]);

  const submit = async () => {
    if (!master || busy) return;
    setBusy(true);
    setProblem(null);
    const r = await session.openWithMaster(master).catch(() => ({ ok: false, reason: 'error' }) as const);
    setBusy(false);
    if (!r.ok) setProblem(r.reason === 'error' ? 'Não deu para abrir neste aparelho agora. Tente de novo.' : openProblemText(r, 'master'));
  };

  return (
    <Screen header={<BackHeader title="Senhas" backLabel="Voltar" fallback="/" />} maxWidth={t.layout.authMaxWidth}>
      <View style={s.locked}>
        <Reveal>
          <ModuleIcon icon={Lock} module="vault" size="lg" />
          <View style={s.titles}>
            <Text variant="title" accessibilityRole="header">
              Cofre trancado
            </Text>
            <Text tone="secondary">{finger ? 'Use a digital ou a senha-mestra.' : 'Use a senha-mestra.'}</Text>
          </View>
          {finger && <Button label="Abrir com a digital" icon={Fingerprint} fullWidth flat haptic onPress={() => void withFinger()} />}
          <SecretInput label="Senha-mestra" value={master} onChangeText={setMaster} returnKeyType="go" onSubmitEditing={() => void submit()} />
          {problem && <Problem>{problem}</Problem>}
          <Button label="Abrir" variant={finger ? 'secondary' : 'primary'} fullWidth flat haptic loading={busy} disabled={!master} onPress={() => void submit()} />
          <Button label="Esqueci a senha-mestra" variant="ghost" size="sm" onPress={() => router.push('/senhas/recuperar')} />
        </Reveal>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  locked: { gap: t.space[4] },
  titles: { gap: t.space[1.5] },
}));
