import type { InboxEntry } from '@glife/domain/inbox';
import { router, useFocusEffect } from 'expo-router';
import { Check, Trash2 } from 'lucide-react-native';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { Alert, BackHeader, Button, Dialog, IconButton, Input, ListGroup, ListItem, Mascot, Screen, Section, Text, makeStyles, useTheme, Columns } from '@/shared/ui';

import { useInboxMaybe } from '../hooks/InboxData';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function InboxCaptureScreen() {
  const inbox = useInboxMaybe();
  return inbox && <Capture inbox={inbox} />;
}

function Capture({ inbox }: { inbox: NonNullable<ReturnType<typeof useInboxMaybe>> }) {
  const s = useStyles();
  const t = useTheme();
  const { session, entries, entriesError, retryEntries } = inbox;
  const { text, saving, error } = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const [removing, setRemoving] = useState<InboxEntry | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState(false);

  useFocusEffect(useCallback(() => {
    void session.load();
    return () => { void session.flush(); };
  }, [session]));

  function cancelRemove() {
    setRemoving(null);
    setRemoveError(false);
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    if (await session.remove(removing.id)) cancelRemove();
    else setRemoveError(true);
    setRemoveBusy(false);
  }

  const pending = (
    <Section title="Pendentes" kind="heading">
        {entriesError && (
          <Alert tone="danger" actionLabel="Tentar novamente" onAction={retryEntries}>
            O armazenamento local não conseguiu listar as capturas.
          </Alert>
        )}
        {entries && (entries.length ? (
          <ListGroup>
            {entries.map((entry) => (
              <ListItem
                key={entry.id}
                title={entry.text}
                titleLines={0}
                trailing={<IconButton icon={Trash2} label="Remover captura" variant="ghost" onPress={() => setRemoving(entry)} />}
              />
            ))}
          </ListGroup>
        ) : <Text tone="tertiary">Nenhuma captura pendente.</Text>)}
      </Section>
  );

  return (
    <Screen header={<BackHeader title="Caixa de entrada" onBack={close} />}>
      <Columns variant="equal" side={pending}>
      <View style={s.head}>
        <Mascot size={t.size.iconButton - t.space[2.5]} />
        <Text variant="heading" accessibilityRole="header" style={s.grow}>
          O que você quer guardar?
        </Text>
      </View>
      {text === null ? (
        error === 'load' ? (
          <Alert tone="danger" actionLabel="Tentar novamente" onAction={() => void session.load()}>
            O armazenamento local não conseguiu abrir o rascunho.
          </Alert>
        ) : (
          <Text tone="tertiary">Abrindo rascunho…</Text>
        )
      ) : (
        <Input
          accessibilityLabel="Texto da captura"
          placeholder="Escreva o que quiser guardar…"
          value={text}
          onChangeText={session.edit}
          onBlur={() => void session.flush()}
          editable={!saving}
          multiline
          autoFocus={!text}
          style={s.field}
        />
      )}
      <View style={s.actions}>
        <Text variant="caption" tone="secondary" style={s.grow}>
          Rascunhos e capturas ficam neste aparelho até você sair da conta.
        </Text>
        <Button
          label="Guardar"
          icon={Check}
          size="compact"
          selfAlign="center"
          haptic
          disabled={!text?.trim()}
          loading={saving}
          onPress={() => void session.keep()}
        />
      </View>
      {error === 'draft' && (
        <Alert tone="danger" actionLabel="Tentar novamente" onAction={() => void session.flush()}>
          O armazenamento local não conseguiu salvar o rascunho. O texto continua aqui.
        </Alert>
      )}
      {error === 'keep' && (
        <Alert tone="danger">O armazenamento local não conseguiu guardar a captura. O texto continua aqui. Toque em Guardar para tentar novamente.</Alert>
      )}
      </Columns>
      <Dialog
        visible={removing !== null}
        onClose={() => { if (!removeBusy) cancelRemove(); }}
        title="Remover captura?"
        actions={
          <>
            <Button label="Cancelar" variant="neutral" grow disabled={removeBusy} onPress={cancelRemove} />
            <Button label="Remover" variant="danger" grow loading={removeBusy} onPress={() => void confirmRemove()} />
          </>
        }
      >
        {removeError && <Alert tone="danger">O armazenamento local não conseguiu remover esta captura. Tente novamente.</Alert>}
      </Dialog>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  grow: { flex: 1, minWidth: 0 },
  field: { minHeight: t.size.captureFieldMinHeight, paddingTop: t.space[3.5] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
}));
