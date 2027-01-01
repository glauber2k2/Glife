// Exportar: o arquivo cifrado sai na hora; a planilha aberta explica o risco e pede a digital ou a senha-mestra.
import { buildBackup, toCsv } from '@glife/domain/vault';
import { FileText, Lock } from 'lucide-react-native';
import { useState } from 'react';

import { Alert, Button, ListGroup, NavRow, Sheet, Text, useToast } from '@/shared/ui';

import { EXPORT_NAMES, saveChecked } from '../data/exportFile';
import { vaultDevice } from '../data/vaultDevice';
import { useOwnerCheck } from '../hooks/useOwnerCheck';
import { useVault } from '../hooks/VaultProvider';

export function ExportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const owner = useOwnerCheck();
  const { entries, repo, snapshot, prompt, touch } = useVault();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const alive = entries?.filter((e) => !e.item.deletedAt) ?? [];
  const contents = alive.flatMap((e) => (e.content ? [e.content] : []));
  const unread = alive.length - contents.length;
  const close = () => {
    setOpen(false);
    onClose();
  };

  const save = async (name: string, make: () => Promise<string> | string) => {
    if (busy) return;
    setBusy(true);
    touch();
    try {
      const text = await make();
      const { files } = vaultDevice;
      if (!files) {
        vaultDevice.download(name, text);
        toast({ message: 'Arquivo baixado' });
      } else {
        const outcome = await prompt(() => saveChecked(files, name, text));
        if (outcome === 'cancel') return;
        toast({ message: outcome === 'ok' ? 'Arquivo salvo e conferido' : 'O arquivo não foi salvo inteiro. Apague e tente de novo.' });
      }
    } catch {
      toast({ message: 'Não deu para exportar agora. Tente de novo.' });
    } finally {
      setBusy(false);
      close();
    }
  };
  const sealed = () => void save(EXPORT_NAMES.sealed, async () => buildBackup(snapshot.record!, await repo.items(), new Date()));
  const csv = async () => {
    close();
    if (await owner.confirm('A planilha sai com as senhas abertas.')) await save(EXPORT_NAMES.csv, () => toCsv(contents));
  };

  return (
    <>
      <Sheet visible={visible} onClose={close} title={open ? 'Exportar planilha' : 'Exportar senhas'}>
        {open ? (
          <>
            <Alert tone="warning" title="Este arquivo não tem proteção">
              Quem abrir vê todas as senhas. Use para passar a outro gerenciador e apague em seguida.
            </Alert>
            {unread > 0 && <Text tone="secondary">{unread === 1 ? '1 item não abriu e fica de fora.' : `${unread} itens não abriram e ficam de fora.`}</Text>}
            <Button label={contents.length === 1 ? 'Exportar 1 item' : `Exportar ${contents.length} itens`} fullWidth flat haptic disabled={!contents.length} onPress={() => void csv()} />
            <Button label="Voltar" variant="neutral" fullWidth flat onPress={() => setOpen(false)} />
          </>
        ) : (
          <ListGroup>
            <NavRow icon={Lock} label="Arquivo cifrado" meta="Abre no Glife, com a senha-mestra ou o kit" wrapMeta tall onPress={sealed} />
            <NavRow icon={FileText} label="Planilha aberta (CSV)" meta="Para levar a outro gerenciador" wrapMeta tall onPress={() => setOpen(true)} />
          </ListGroup>
        )}
      </Sheet>
      {owner.element}
    </>
  );
}
