// Testar a restauração: escolhe o arquivo (ou usa o último backup), pede a senha-mestra ou o kit e só compara.
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { FileUp, HardDrive } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { scryptKdf } from '@/shared/lib/scrypt/scryptKdf';
import { Alert, Button, Input, ListGroup, NavRow, SegmentedControl, Sheet, Text, useToast } from '@/shared/ui';

import { testRestore, type RestoreVerdict } from '../data/restoreTest';
import { vaultDevice } from '../data/vaultDevice';
import { useVault } from '../hooks/VaultProvider';
import { SecretInput } from './Secret';

const WAYS = [
  { value: 'master', label: 'Senha-mestra' },
  { value: 'kit', label: 'Kit' },
] as const;
type Way = (typeof WAYS)[number]['value'];
interface Chosen {
  name: string;
  read(): Promise<string>;
}

export function RestoreTestSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Testar a restauração">
      {visible && <Test />}
    </Sheet>
  );
}

function Test() {
  const toast = useToast();
  const { repo, snapshot, backup, prompt, touch } = useVault();
  const [file, setFile] = useState<Chosen | null>(null);
  const [way, setWay] = useState<Way>('master');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState<RestoreVerdict | null>(null);

  const latest = backup?.latest;
  useEffect(() => {
    let active = true;
    void latest?.().then((uri) => active && uri && setFile((f) => f ?? { name: 'O último backup', read: () => vaultDevice.files!.read(uri) }));
    return () => {
      active = false;
    };
  }, [latest]);

  const pick = async () => {
    try {
      const res = await prompt(() => DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' }));
      const asset = res.canceled ? undefined : res.assets[0];
      if (!asset) return;
      const web = asset.file;
      setFile({ name: asset.name, read: () => (Platform.OS === 'web' && web ? web.text() : new File(asset.uri).text()) });
      setVerdict(null);
    } catch {
      toast({ message: 'Não deu para abrir este arquivo.' });
    }
  };
  const run = async () => {
    const vaultId = snapshot.record?.id;
    if (!file || !secret || !vaultId || busy) return;
    setBusy(true);
    setVerdict(null);
    touch();
    try {
      const text = await file.read().catch(() => null);
      if (text === null) {
        setVerdict({ tone: 'danger', title: 'O arquivo não pôde ser lido', text: 'Ele pode ter sido apagado ou movido. Faça um backup novo.', proven: false });
        return;
      }
      const result = await testRestore({ text, secret: way === 'kit' ? { kit: secret } : { master: secret }, kdf: scryptKdf, vaultId, items: await repo.items() });
      if (result.proven) {
        setSecret('');
        await backup?.tested();
      }
      setVerdict(result);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Text tone="secondary">O Glife abre o arquivo como se este aparelho fosse novo e compara com o cofre. Nada é alterado.</Text>
      <ListGroup>
        <NavRow icon={file ? HardDrive : FileUp} label={file?.name ?? 'Escolher o arquivo'} meta={file ? 'Toque para escolher outro' : 'cofre-a ou cofre-b'} tall onPress={() => void pick()} />
      </ListGroup>
      <SegmentedControl
        label="Abrir com"
        shape="block"
        options={WAYS}
        value={way}
        onChange={(next) => {
          setWay(next);
          setSecret('');
          setVerdict(null);
        }}
      />
      {way === 'master' ? (
        <SecretInput label="Senha-mestra" value={secret} onChangeText={setSecret} returnKeyType="go" onSubmitEditing={() => void run()} />
      ) : (
        <Input label="Código do kit" value={secret} onChangeText={setSecret} autoCapitalize="characters" autoCorrect={false} spellCheck={false} autoComplete="off" importantForAutofill="no" returnKeyType="go" onSubmitEditing={() => void run()} />
      )}
      {verdict && (
        <Alert tone={verdict.tone} title={verdict.title}>
          {verdict.text}
        </Alert>
      )}
      <Button label="Testar" fullWidth flat loading={busy} disabled={!file || !secret} onPress={() => void run()} />
    </>
  );
}
