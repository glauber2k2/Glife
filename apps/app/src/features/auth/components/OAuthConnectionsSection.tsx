// Seção "Conexões" de Ajustes → Segurança: apps com acesso OAuth (ex.: o Claude pelo conector MCP) e o botão de
// desconectar. Composta na rota `seguranca.tsx` (a tela de Segurança não conhece a feature de auth).
import type { OAuthGrant } from '@glife/domain/auth';
import { Link2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';

import { Alert, Button, Dialog, ListGroup, ListItem, Section, Text } from '@/shared/ui';

import { CONNECTIONS_EMPTY_TEXT, connectedLabel, revokeConnection, revokeQuestion } from '../data/connections';
import { useOAuthConsent } from '../hooks/OAuthConsentProvider';

const LOAD_FAILED = 'Não foi possível carregar as conexões agora.';

export function OAuthConnectionsSection() {
  const service = useOAuthConsent();
  const [grants, setGrants] = useState<OAuthGrant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<OAuthGrant | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    service.grants().then(
      (g) => {
        setGrants(g);
        setError(null);
      },
      () => setError(LOAD_FAILED),
    );
  }, [service]);
  useEffect(load, [load]);

  const revoke = async () => {
    if (!confirm || !grants) return;
    setBusy(true);
    const r = await revokeConnection(service, grants, confirm.clientId);
    setBusy(false);
    setConfirm(null);
    setGrants(r.grants);
    setError(r.ok ? null : r.message);
  };

  return (
    <Section title="Conexões">
      {error && <Alert tone="danger">{error}</Alert>}
      {grants && grants.length === 0 && (
        <Text variant="small" tone="tertiary">
          {CONNECTIONS_EMPTY_TEXT}
        </Text>
      )}
      {grants && grants.length > 0 && (
        <ListGroup>
          {grants.map((g) => (
            <ListItem
              key={g.clientId}
              icon={Link2}
              title={g.clientName}
              subtitle={connectedLabel(g)}
              trailing={<Button label="Desconectar" variant="ghostDanger" size="sm" selfAlign="center" onPress={() => setConfirm(g)} />}
            />
          ))}
        </ListGroup>
      )}
      <Dialog
        visible={!!confirm}
        onClose={() => setConfirm(null)}
        title="Desconectar app?"
        message={confirm ? revokeQuestion(confirm) : undefined}
        actions={
          <>
            <Button label="Cancelar" variant="neutral" grow onPress={() => setConfirm(null)} />
            <Button label="Desconectar" variant="danger" grow loading={busy} onPress={() => void revoke()} />
          </>
        }
      />
    </Section>
  );
}
