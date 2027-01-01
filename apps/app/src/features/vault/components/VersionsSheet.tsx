// Versões anteriores de um item: ver, copiar e trazer de volta. Restaurar cria uma versão nova; nada é apagado.
import type { SealedItem } from '@glife/domain/vault';
import { Copy, Eye, EyeOff, RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { Button, IconButton, ListGroup, Sheet, Tag, Text, makeStyles, useToast } from '@/shared/ui';

import { capital, whenText } from '../data/vaultText';
import { useSecretCopy } from '../hooks/useSecretCopy';
import { useVault } from '../hooks/VaultProvider';
import { HIDDEN, SecretText } from './Secret';

export function VersionsSheet({ item, visible, onClose }: { item: SealedItem; visible: boolean; onClose: () => void }) {
  const s = useStyles();
  const toast = useToast();
  const copy = useSecretCopy();
  const { session, save, snapshot } = useVault();
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const close = () => {
    setShown(null);
    onClose();
  };
  const restore = async (versionId: string) => {
    const old = item.versions.find((v) => v.id === versionId);
    const content = old && session.openVersion(item, old);
    if (!content) return;
    setBusy(versionId);
    try {
      await save(item.id, content);
      close();
      toast({ message: 'Versão de volta', icon: RotateCcw });
    } catch (e) {
      toast({ message: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet visible={visible} onClose={close} title="Versões" subtitle="Nada é apagado quando você troca uma senha.">
      <ListGroup still>
        {item.versions.map((v, i) => {
          const content = session.openVersion(item, v);
          const open = shown === v.id;
          return (
            <View key={v.id} style={s.row}>
              <View style={s.top}>
                <View style={s.texts}>
                  <Text variant="item">{capital(whenText(v.createdAt))}</Text>
                  {content && content.username !== '' && (
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {content.username}
                    </Text>
                  )}
                </View>
                {i === 0 ? (
                  <Tag label="Em uso" tone="success" />
                ) : (
                  content && !snapshot.readOnly && <Button label="Restaurar" variant="neutral" size="sm" selfAlign="center" loading={busy === v.id} disabled={busy !== null} onPress={() => void restore(v.id)} />
                )}
              </View>
              {!content ? (
                <Text variant="small" tone="tertiary">
                  Não deu para abrir esta versão.
                </Text>
              ) : (
                content.password !== '' && (
                  <View style={s.secret}>
                    <View style={s.texts}>{open ? <SecretText value={content.password} /> : <Text variant="secret">{HIDDEN}</Text>}</View>
                    <IconButton icon={open ? EyeOff : Eye} label={open ? 'Ocultar senha desta versão' : 'Mostrar senha desta versão'} variant="ghost" onPress={() => setShown(open ? null : v.id)} />
                    <IconButton icon={Copy} label="Copiar senha desta versão" variant="ghost" onPress={() => void copy('Senha copiada', content.password)} />
                  </View>
                )
              )}
            </View>
          );
        })}
      </ListGroup>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  row: { paddingVertical: t.space[3], gap: t.space[1] },
  top: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.buttonSmall },
  texts: { flex: 1, minWidth: t.space[0] },
  secret: { flexDirection: 'row', alignItems: 'center' },
}));
