// Segurança do cofre (protótipo aprovado em 31/12/2026): primeiro o que evita perder, depois como ele abre.
import { buildBackup } from '@glife/domain/vault';
import { router } from 'expo-router';
import { Download, FileDown, FileText, FileUp, Fingerprint, FolderOpen, HardDrive, KeyRound, RotateCcw, TextCursorInput } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { Alert, BackHeader, Button, Columns, Dialog, ListGroup, NavRow, Screen, Section, SegmentedControl, Switch, Text, useToast } from '@/shared/ui';

import { ExportSheet } from '../components/ExportSheet';
import { RestoreTestSheet } from '../components/RestoreTestSheet';
import { BACKUP_NAMES, backupPlace } from '../data/backup';
import { vaultDevice } from '../data/vaultDevice';
import { PHONE_WARNING, backupOutcomeText, backupText, openProblemText, whenText } from '../data/vaultText';
import { IDLE_MINUTES, useVault, type IdleMinutes } from '../hooks/VaultProvider';

const IDLE = IDLE_MINUTES.map((m) => ({ value: String(m), label: `${m} min` }));

export function VaultSecurityScreen() {
  const toast = useToast();
  const { session, snapshot, repo, backup, canUseBiometrics, biometricsOn, forgetBiometrics, idle, setIdle, fill } = useVault();
  const [testing, setTesting] = useState(false);
  const [kit, setKit] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [working, setWorking] = useState(false);
  const [finger, setFinger] = useState<{ can: boolean; on: boolean }>({ can: false, on: false });
  useEffect(() => {
    let active = true;
    void Promise.all([canUseBiometrics(), biometricsOn()]).then(([can, on]) => active && setFinger({ can, on }));
    return () => {
      active = false;
    };
  }, [canUseBiometrics, biometricsOn]);

  const { record } = snapshot;
  const state = backup?.state ?? null;
  const chosen = !!state?.files.length;
  const place = backupPlace(state?.files[0]?.uri ?? '');

  const whileWorking = async (fn: () => Promise<unknown>) => {
    if (working) return;
    setWorking(true);
    try {
      await fn();
    } catch {
      toast({ message: 'Não deu agora. Tente de novo.' });
    } finally {
      setWorking(false);
    }
  };
  const save = () => whileWorking(async () => toast({ message: backupOutcomeText[await backup!.run()] }));
  const choose = () =>
    whileWorking(async () => {
      if (await backup!.choose()) toast({ message: backupOutcomeText[await backup!.run()] });
    });
  const download = () =>
    whileWorking(async () => {
      if (!record) return;
      vaultDevice.download(BACKUP_NAMES[0], buildBackup(record, await repo.items(), new Date()));
      toast({ message: 'Backup baixado. Guarde fora deste computador' });
    });
  const toggleFinger = (on: boolean) =>
    whileWorking(async () => {
      if (on) {
        const r = await session.enableBiometrics();
        const problem = r === 'ok' ? null : openProblemText({ ok: false, reason: r }, 'biometrics');
        if (problem) toast({ message: problem });
      } else await forgetBiometrics();
      setFinger({ can: finger.can, on: await biometricsOn() });
    });

  return (
    <Screen header={<BackHeader title="Segurança" subtitle="Senhas" backLabel="Senhas" fallback="/senhas" />}>
      <Columns
        side={
          <Section title="Trancar depois de">
            <SegmentedControl label="Trancar depois de" shape="block" options={IDLE} value={String(idle)} onChange={(m) => setIdle(Number(m) as IdleMinutes)} />
            <Text variant="caption" tone="tertiary">
              {backup ? 'Conta o tempo sem mexer. Também tranca ao apagar a tela e junto com o Glife.' : 'Conta o tempo sem mexer. Também tranca junto com o Glife.'}
            </Text>
          </Section>
        }
      >
        <Section title="Para não perder">
          {chosen && place === 'phone' && <Alert tone="warning">{PHONE_WARNING}</Alert>}
          <ListGroup>
            {backup ? (
              <NavRow
                icon={HardDrive}
                label="Backup"
                meta={backupText(state, place)}
                wrapMeta
                tall
                trailing={<Button label={chosen ? 'Fazer agora' : 'Escolher'} variant="neutral" size="sm" selfAlign="center" loading={working} disabled={!state} onPress={() => void (chosen ? save() : choose())} />}
              />
            ) : (
              <NavRow icon={Download} label="Baixar o backup" meta="Um arquivo cifrado, para guardar fora deste computador" wrapMeta tall onPress={() => void download()} />
            )}
            {chosen && <NavRow icon={FolderOpen} label="Trocar o lugar do backup" meta="O Glife revezará dois arquivos lá" tall onPress={() => void choose()} />}
            <NavRow icon={RotateCcw} label="Testar a restauração" meta={state?.lastTestAt ? `Último teste ${whenText(state.lastTestAt)}` : 'Confere se o arquivo abre'} tall onPress={() => setTesting(true)} />
            <NavRow icon={FileText} label="Kit de recuperação" meta={record ? `Criado ${whenText(record.recovery_created_at)}` : undefined} tall onPress={() => setKit(true)} />
          </ListGroup>
          {backup && !chosen && (
            <Text variant="caption" tone="tertiary">
              O Android pergunta duas vezes onde salvar: são dois arquivos que se revezam, para um estar sempre bom. Escolha o Google Drive.
            </Text>
          )}
        </Section>
        <Section title="Importar e exportar">
          <ListGroup>
            {!snapshot.readOnly && <NavRow icon={FileDown} label="Importar senhas" meta="Samsung Pass, Google ou outro" tall onPress={() => router.push('/senhas/importar')} />}
            <NavRow icon={FileUp} label="Exportar senhas" meta="Arquivo cifrado ou planilha" tall onPress={() => setExporting(true)} />
          </ListGroup>
        </Section>
        {fill && (
          <Section title="Em apps e sites">
            <ListGroup>
              <NavRow icon={TextCursorInput} label="Preenchimento" meta={fill.on ? 'Ligado neste aparelho' : 'Usuário e senha com a digital'} tall onPress={() => router.push('/senhas/preenchimento')} />
            </ListGroup>
          </Section>
        )}
        <Section title="Para abrir">
          <ListGroup>
            {(finger.can || finger.on) && (
              <NavRow icon={Fingerprint} label="Usar a digital" meta="Neste aparelho" tall trailing={<Switch label="Usar a digital" value={finger.on} disabled={working} onChange={(on) => void toggleFinger(on)} />} />
            )}
            <NavRow icon={KeyRound} label="Trocar a senha-mestra" meta="Vale para todos os aparelhos" tall onPress={() => router.push({ pathname: '/senhas/recuperar', params: { trocar: '1' } })} />
          </ListGroup>
        </Section>
      </Columns>
      <ExportSheet visible={exporting} onClose={() => setExporting(false)} />
      <RestoreTestSheet visible={testing} onClose={() => setTesting(false)} />
      <Dialog
        visible={kit}
        onClose={() => setKit(false)}
        title="Kit de recuperação"
        message="O código não aparece de novo. Se perdeu o papel, faça outro: o antigo deixa de abrir o cofre, mas ainda abre os backups feitos antes."
        actions={
          <>
            <Button label="Fechar" variant="neutral" grow onPress={() => setKit(false)} />
            <Button
              label="Fazer outro"
              grow
              onPress={() => {
                setKit(false);
                router.push('/senhas/novo-kit');
              }}
            />
          </>
        }
      />
    </Screen>
  );
}
