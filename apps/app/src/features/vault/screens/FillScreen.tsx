// Preenchimento (protótipo aprovado em 31/12/2026): cada passo abre a tela certa do Android e mostra o que dá para conferir.
import { CircleCheck, Globe, KeyRound, PanelTop, Smartphone } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Alert, BackHeader, Button, Card, Columns, EmptyState, ListGroup, NavRow, Screen, Section, Switch, Tag, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { openProblemText } from '../data/vaultText';
import { useVault } from '../hooks/VaultProvider';

export function FillScreen() {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const { fill, snapshot, canUseBiometrics } = useVault();
  const [working, setWorking] = useState(false);
  const [tiled, setTiled] = useState(false);
  const header = <BackHeader title="Preenchimento" subtitle="Senhas" backLabel="Segurança" fallback="/senhas/seguranca" />;
  if (!fill) return <Screen header={header}><EmptyState title="Só no celular" message="O Glife preenche senhas nos apps e sites do Android 9 ou mais novo." mood="pensando" /></Screen>;
  const { status, on, device } = fill;
  const expired = !on && !!status?.vaultId && status.vaultId === snapshot.record?.id;

  const toggle = async (next: boolean) => {
    if (working) return;
    setWorking(true);
    try {
      if (!next) return await fill.disable();
      const r = (await canUseBiometrics()) ? await fill.enable() : 'unavailable';
      const problem = r === 'ok' ? null : openProblemText({ ok: false, reason: r }, 'biometrics');
      if (problem) toast({ message: problem });
    } catch {
      toast({ message: 'Não deu agora. Tente de novo.' });
    } finally {
      setWorking(false);
    }
  };
  const go = async (open: () => Promise<boolean>, where: string) => {
    if (!(await open().catch(() => false))) toast({ message: `Não deu para abrir. Procure por ${where}.` });
  };
  const step = (done: boolean, action: ReactNode) => (done ? <View style={s.done}><Tag label="Pronto" tone="success" small /></View> : action);
  const button = (label: string, name: string, onPress: () => void) => <Button label={label} accessibilityLabel={name} variant="secondary" size="sm" selfAlign="center" disabled={!on} onPress={onPress} />;

  return (
    <Screen header={header}>
      <Columns
        side={
          <Section title="Bom saber">
            <Card gap={t.space[3]}>
              <Text variant="small">Alguns apps escondem do Android que o campo é de senha. Neles, nenhum gerenciador aparece sozinho: use o botão do painel rápido.</Text>
              <Text variant="small">Uma conta só aparece no site ou app em que foi guardada. Em outro lugar, toque em Buscar no Glife e escolha: ele confirma e lembra.</Text>
              <Text variant="small">Com o celular desbloqueado, as sugestões mostram seus usuários e e-mails. A senha só sai com a digital.</Text>
              <Text variant="small">As chaves de acesso (passkeys) continuam no gerenciador em que foram criadas.</Text>
            </Card>
          </Section>
        }
      >
        {expired && <Alert tone="warning" title="Ligue de novo">Uma digital nova foi cadastrada neste aparelho, e o Android desligou a chave do preenchimento por segurança.</Alert>}
        <ListGroup>
          <NavRow icon={KeyRound} label="Preencher com a digital" meta="Em apps e sites, neste aparelho" wrapMeta tall trailing={<Switch label="Preencher com a digital" value={on} disabled={working || !status} onChange={(next) => void toggle(next)} />} />
        </ListGroup>
        <Section title="Três passos no Android">
          <ListGroup still>
            <NavRow icon={on && status?.service ? CircleCheck : Smartphone} label="Glife como serviço de senhas" meta="Escolha Glife na lista que abrir" wrapMeta tall trailing={step(on && !!status?.service, button('Abrir', 'Abrir os ajustes de preenchimento do Android', () => void go(device.openSettings, '"preenchimento automático" nos ajustes do Android')))} />
            <NavRow
              icon={tiled ? CircleCheck : PanelTop}
              label="Botão no painel rápido"
              meta={status?.tile === false ? 'Edite o painel do Android e arraste o botão Senhas' : 'Para quando a sugestão não aparecer'}
              wrapMeta
              tall
              trailing={status?.tile === false ? undefined : step(tiled, button('Pôr', 'Pôr o botão Senhas no painel rápido', () => void device.addTile().then(setTiled, () => undefined)))}
            />
            <NavRow icon={on && status?.chrome ? CircleCheck : Globe} label="Chrome" meta={'Marque "Preencher usando outro serviço"'} wrapMeta tall trailing={step(on && !!status?.chrome, button('Abrir', 'Abrir os ajustes do Chrome', () => void go(device.openChrome, '"Serviços de preenchimento" nos ajustes do Chrome')))} />
          </ListGroup>
        </Section>
      </Columns>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({ done: { alignSelf: 'center' } }));
