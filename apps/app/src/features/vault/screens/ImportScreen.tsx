// Importar senhas: de onde vêm, a senha do arquivo, a conferência e a gravação de tudo de uma vez.
import { ImportError, importPlan, type Found, type ImportRow } from '@glife/domain/vault';
import { router } from 'expo-router';
import { FileUp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';

import { pbkdf2 } from '@/shared/lib/pbkdf2/pbkdf2';
import { scryptKdf } from '@/shared/lib/scrypt/scryptKdf';
import { Alert, BackHeader, Button, Card, Columns, EmptyState, Screen, Section, SegmentedControl, Sheet, Text, makeStyles, usePane } from '@/shared/ui';

import { ImportGuide, SOURCES, type Source } from '../components/ImportGuide';
import { ImportRows } from '../components/ImportRows';
import { VaultedOverlay } from '../components/SavedOverlay';
import { Problem, SecretInput } from '../components/Secret';
import { importProblemText, leftText, needsSecret, openImport, type SecretKind } from '../data/importFile';
import { pickFile } from '../data/pickFile';
import { useVault } from '../hooks/VaultProvider';

const MAX_BYTES = 20_000_000;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** A tela desenha o "aguarde" antes de uma conta pesada. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 50));

interface Review {
  rows: ImportRow[];
  found: Omit<Found, 'items'>;
}

export function ImportScreen() {
  const s = useStyles();
  const { flat } = usePane();
  const { entries, saveAll, snapshot, prompt, touch } = useVault();
  const [source, setSource] = useState<Source>('samsung');
  const [locked, setLocked] = useState<{ text: string; kind: SecretKind } | null>(null);
  const [asking, setAsking] = useState(false);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const [saved, setSaved] = useState(0);

  const restart = () => {
    setReview(null);
    setOff(new Set());
    setProblem(null);
  };
  const reviewing = !!review;
  useEffect(() => {
    if (!reviewing || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saved) router.dismissTo('/senhas');
      else restart();
      return true;
    });
    return () => sub.remove();
  }, [reviewing, saved]);

  /** Faz uma coisa por vez; a falha vira texto e nada entra pela metade. */
  const attempt = async (kind: SecretKind | null, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    touch();
    try {
      await fn();
    } catch (e) {
      setProblem(e instanceof ImportError ? importProblemText(e.problem, kind) : 'Não deu para ler este arquivo. Nada foi importado.');
    } finally {
      setBusy(false);
    }
  };
  const read = async (text: string, key: string) => {
    await breathe();
    const { items, ...found } = await openImport({ text, secret: key, kdf: scryptKdf, pbkdf2, now: new Date() });
    setReview({ rows: importPlan(items, entries?.filter((e) => !e.item.deletedAt) ?? []), found });
    setAsking(false);
    setLocked(null);
    setSecret('');
  };
  const pick = () =>
    attempt(null, async () => {
      const file = await prompt(pickFile);
      if (!file) return;
      let text: string;
      try {
        if (file.size > MAX_BYTES) throw new ImportError('unknown');
        text = await file.read();
      } finally {
        file.forget();
      }
      const kind = needsSecret(text);
      if (!kind) return read(text, '');
      setLocked({ text, kind });
      setAsking(true);
    });
  const unlock = () => locked && secret && void attempt(locked.kind, () => read(locked.text, secret));
  const stopAsking = () => {
    if (busy) return;
    setAsking(false);
    setLocked(null);
    setSecret('');
    setProblem(null);
  };

  const rows = review?.rows.map((r, at) => ({ ...r, at })).filter((r) => r.state !== 'same') ?? [];
  const chosen = rows.filter((r) => !off.has(r.at));
  const noun = (n: number) => (rows.some((r) => r.content.kind === 'note') ? count(n, 'item', 'itens') : count(n, 'senha', 'senhas'));
  const save = async () => {
    if (busy || !chosen.length) return;
    setBusy(true);
    setProblem(null);
    touch();
    try {
      await breathe();
      await saveAll(chosen.map((r) => r.content));
      setSaved(chosen.length);
    } catch {
      setProblem('Não deu para guardar. Nada foi importado, tente de novo.');
    } finally {
      setBusy(false);
    }
  };
  const toggle = (at: number) =>
    setOff((now) => {
      const next = new Set(now);
      if (!next.delete(at)) next.add(at);
      return next;
    });

  const left = review ? leftText(review.found, review.rows) : [];
  const total = review?.rows.length ?? 0;
  return (
    <View style={s.fill}>
      <Screen
        scrollKey={reviewing ? 'conferir' : 'origem'}
        header={<BackHeader title={reviewing ? 'Conferir' : 'Importar senhas'} subtitle="Senhas" backLabel="Senhas" fallback="/senhas" onBack={reviewing ? restart : undefined} />}
        footer={
          reviewing ? (
            rows.length > 0 && <Button label={chosen.length ? `Importar ${noun(chosen.length)}` : 'Nenhuma escolhida'} fullWidth haptic loading={busy} disabled={!chosen.length} onPress={() => void save()} />
          ) : (
            <Button label="Escolher o arquivo" icon={FileUp} fullWidth haptic loading={busy && !asking} disabled={snapshot.readOnly || !entries} onPress={() => void pick()} />
          )
        }
      >
        {problem && !asking && <Alert tone="danger">{problem}</Alert>}
        {reviewing ? (
          <Columns
            side={
              <Card boxed gap={s.summary.gap}>
                <Text variant="screenTitle" numeric>
                  {count(total, 'item no arquivo', 'itens no arquivo')}
                </Text>
                {left.length ? (
                  left.map((line) => (
                    <Text key={line} variant="small" tone="secondary" numeric>
                      {line}
                    </Text>
                  ))
                ) : (
                  <Text variant="small" tone="secondary">
                    Todas podem entrar. Toque em uma para deixar de fora.
                  </Text>
                )}
              </Card>
            }
            sideFirst
          >
            {!rows.length && <EmptyState title="Nada novo por aqui" message="Tudo o que dava para trazer já está no cofre." actionLabel="Escolher outro arquivo" onAction={restart} mood="feliz" />}
            <ImportRows title="Já existem, com outros dados" text="Entram ao lado das suas. Nada do cofre é trocado." rows={rows.filter((r) => r.state === 'different')} off={off} onToggle={toggle} />
            <ImportRows title="Novas" rows={rows.filter((r) => r.state === 'new')} off={off} onToggle={toggle} />
          </Columns>
        ) : (
          <Columns
            side={
              <Alert tone="neutral" title="Nada sai deste aparelho">
                O Glife lê o arquivo aqui mesmo e mostra tudo antes de guardar. Mantenha as senhas no lugar antigo até conferir.
              </Alert>
            }
          >
            <Section title="De onde vêm">
              <SegmentedControl label="De onde vêm" shape="block" options={SOURCES} value={source} onChange={setSource} />
              <ImportGuide source={source} />
            </Section>
          </Columns>
        )}
        <Sheet visible={asking} onClose={stopAsking} title={locked?.kind === 'backup' ? 'Arquivo cifrado do Glife' : 'Senha do arquivo'}>
          <Text tone="secondary">{locked?.kind === 'backup' ? 'Use a senha-mestra ou o código do kit que valiam quando ele foi feito.' : 'É a que você criou ao exportar do Samsung Pass.'}</Text>
          <SecretInput label={locked?.kind === 'backup' ? 'Senha-mestra ou kit' : 'Senha do arquivo'} value={secret} onChangeText={setSecret} autoFocus returnKeyType="go" onSubmitEditing={unlock} />
          {problem && asking && <Problem>{problem}</Problem>}
          <Button label="Abrir" fullWidth flat haptic loading={busy} disabled={!secret} onPress={unlock} />
        </Sheet>
      </Screen>
      {saved > 0 && (
        <VaultedOverlay title={saved === 1 ? 'Guardada no cofre' : `${noun(saved)} no cofre`} lines={['Confira se está tudo certo. Depois, apague o arquivo exportado.']} from="footer">
          <Button label="Ver as senhas" variant="onAccent" fullWidth={!flat} grow={flat} haptic onPress={() => router.dismissTo('/senhas')} />
        </VaultedOverlay>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  summary: { gap: t.space[2] },
}));
