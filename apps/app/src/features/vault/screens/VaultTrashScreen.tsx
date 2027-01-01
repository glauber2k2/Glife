// Lixeira do cofre: 30 dias, ainda cifrada. Excluir de vez pede a digital ou a senha-mestra.
import { RotateCcw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { Alert, BackHeader, Button, EmptyState, IconButton, ListGroup, Screen, Text, makeStyles, useToast } from '@/shared/ui';

import { ItemIcon } from '../components/Secret';
import { trashText } from '../data/vaultText';
import { useOwnerCheck } from '../hooks/useOwnerCheck';
import { useVault, type VaultEntry } from '../hooks/VaultProvider';
import { entryTitle } from './VaultListScreen';

export function VaultTrashScreen() {
  const s = useStyles();
  const toast = useToast();
  const owner = useOwnerCheck();
  const { entries, repo, snapshot } = useVault();
  const [busy, setBusy] = useState(false);
  const items = entries?.filter((e) => e.item.deletedAt) ?? null;
  const canChange = !snapshot.readOnly;

  const restore = (e: VaultEntry) =>
    repo.restore([e.id]).then(
      () => toast({ message: 'De volta ao cofre', icon: RotateCcw }),
      (err: unknown) => toast({ message: errorText(err) }),
    );
  const purge = async (ids: string[]) => {
    const why = ids.length === 1 ? 'O item e as versões dele serão apagados de vez, em todos os aparelhos. Não dá para desfazer.' : `Os ${ids.length} itens e as versões deles serão apagados de vez, em todos os aparelhos. Não dá para desfazer.`;
    if (!(await owner.confirm(why))) return;
    setBusy(true);
    try {
      await repo.purge(ids);
      toast({ message: 'Apagado de vez', icon: Trash2 });
    } catch (e) {
      toast({ message: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<BackHeader title="Lixeira" subtitle="Senhas" backLabel="Senhas" fallback="/senhas" />}>
      {items?.length === 0 && <EmptyState title="Lixeira vazia" message="O que você excluir do cofre fica aqui por 30 dias." mood="dormindo" />}
      {!!items?.length && (
        <>
          <Alert tone="neutral">O que está aqui continua cifrado e some depois de 30 dias. Se o backup estiver parado, nada some.</Alert>
          <ListGroup still>
            {items.map((e) => (
              <View key={e.id} style={s.row}>
                <ItemIcon content={e.content} />
                <View style={s.texts}>
                  <Text variant="item" numberOfLines={1}>
                    {entryTitle(e)}
                  </Text>
                  <Text variant="caption" tone="tertiary" numeric>
                    {trashText(e.item.deletedAt!)}
                  </Text>
                </View>
                {canChange && (
                  <>
                    <Button label="Restaurar" variant="neutral" size="sm" selfAlign="center" disabled={busy} onPress={() => void restore(e)} />
                    <IconButton icon={Trash2} label="Apagar de vez" variant="ghost" color="danger" disabled={busy} onPress={() => void purge([e.id])} />
                  </>
                )}
              </View>
            ))}
          </ListGroup>
          {canChange && items.length > 1 && <Button label="Esvaziar lixeira" icon={Trash2} variant="danger" selfAlign="center" loading={busy} onPress={() => void purge(items.map((e) => e.id))} />}
        </>
      )}
      {owner.element}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], minHeight: t.size.navRow, paddingVertical: t.space[3] },
  texts: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
}));
