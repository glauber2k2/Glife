// Página de autorização do conector MCP (claude.ai → Supabase Auth → aqui). Só no web: no aparelho, pede para abrir
// o link no navegador. Versão básica; protótipo pendente (PENDENCIAS.md).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { Alert, Button, Card, Reveal, Spinner, Text, makeStyles, useTheme, useFrame } from '@/shared/ui';

import { AuthScreen, Lockup } from '../components/AuthLayout';
import { CONSENT_ACCESS_TEXT, consentEntry, decideConsent, loadConsent, type ConsentView } from '../data/consentFlow';
import { useAuth } from '../hooks/AuthProvider';
import { useOAuthConsentContext } from '../hooks/OAuthConsentProvider';

const INVALID_TEXT = 'Endereço de autorização inválido. Volte ao Claude e conecte de novo.';

const PHRASE = { title: 'Você decide quem entra.', text: 'Cada conexão mostra o que pode ver e pode ser cortada quando quiser.' };

export function OAuthConsentScreen() {
  const { wide } = useFrame();
  const s = useStyles();
  const t = useTheme();
  const router = useRouter();
  const stage = useAuth().state?.stage;
  const { service, pending } = useOAuthConsentContext();
  const { authorization_id: rawId } = useLocalSearchParams<{ authorization_id?: string }>();
  const [view, setView] = useState<ConsentView | { kind: 'loading' }>({ kind: 'loading' });
  const [busy, setBusy] = useState<'allow' | 'deny' | null>(null);

  const entry = stage ? consentEntry(stage, rawId) : null;
  const id = entry && entry.kind !== 'invalid' ? entry.id : null;

  useEffect(() => {
    if (!entry || Platform.OS !== 'web') return;
    if (entry.kind === 'login') {
      pending.save(entry.id);
      router.replace(entry.to);
    } else if (entry.kind === 'load') {
      let alive = true;
      void loadConsent(service, entry.id).then((v) => {
        if (!alive) return;
        if (v.kind === 'redirect') window.location.assign(v.url);
        else setView(v);
      });
      return () => {
        alive = false;
      };
    }
    // `entry` muda a cada render; o que importa é a etapa e o id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.kind, id, service, pending, router]);

  const decide = async (allow: boolean) => {
    if (!id || busy) return;
    setBusy(allow ? 'allow' : 'deny');
    const r = await decideConsent(service, id, allow);
    if (r.kind === 'redirect') window.location.assign(r.url);
    else {
      setBusy(null);
      setView(r);
    }
  };

  let body;
  if (Platform.OS !== 'web') body = <Alert tone="info">Abra este link no navegador para autorizar o acesso.</Alert>;
  else if (entry?.kind === 'invalid') body = <Alert tone="danger">{INVALID_TEXT}</Alert>;
  else if (view.kind === 'error') body = <Alert tone="danger">{view.message}</Alert>;
  else if (view.kind === 'ask')
    body = (
      <Card gap={t.space[3]}>
        <Text variant="title" accessibilityRole="header">
          {view.clientName} quer acessar seu Glife
        </Text>
        <Text tone="secondary">{CONSENT_ACCESS_TEXT}.</Text>
        <Text variant="small" tone="tertiary">
          Você pode cortar esse acesso quando quiser em Ajustes → Segurança → Conexões.
        </Text>
        <View style={s.actions}>
          <Button label="Permitir" onPress={() => void decide(true)} loading={busy === 'allow'} disabled={!!busy} fullWidth />
          <Button label="Negar" variant="secondary" onPress={() => void decide(false)} loading={busy === 'deny'} disabled={!!busy} fullWidth />
        </View>
      </Card>
    );
  else body = <Spinner />;

  return (
    <AuthScreen phrase={PHRASE}>
      {!wide && <View style={s.top} />}
      <Reveal>
        <Lockup size={t.type.wordmarkSmall.fontSize} />
        <View style={s.body}>{body}</View>
      </Reveal>
    </AuthScreen>
  );
}

const useStyles = makeStyles((t) => ({
  top: { height: t.touch.minTarget },
  body: { marginTop: t.space[6] },
  actions: { gap: t.space[3], marginTop: t.space[3] },
}));
