// Item aberto: copiar e mostrar cada campo, detalhes e versões. A senha volta a ficar oculta ao sair da tela.
import { appPackage, strength } from '@glife/domain/vault';
import { router } from 'expo-router';
import { Copy, Eye, EyeOff, Globe, History, Pencil, Star, StarOff, Trash2, Unlink } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, View } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { useDetailBack, useDetailId } from '@/shared/navigation/Split';
import { Alert, BackHeader, Button, Card, Columns, EmptyState, IconButton, ListGroup, NavRow, OverflowMenu, Screen, Section, Text, makeStyles, useToast } from '@/shared/ui';

import { HIDDEN, SecretText } from '../components/Secret';
import { STRENGTH } from '../components/Strength';
import { VersionsSheet } from '../components/VersionsSheet';
import { whenText } from '../data/vaultText';
import { useSecretCopy } from '../hooks/useSecretCopy';
import { useVault, type VaultEntry } from '../hooks/VaultProvider';
import { entryTitle } from './VaultListScreen';

export function VaultItemScreen() {
  const id = useDetailId();
  const { entries } = useVault();
  const entry = entries?.find((e) => e.id === id);
  if (!entries) return <Screen header={<BackHeader fallback="/senhas" />}>{null}</Screen>;
  if (!entry)
    return (
      <Screen header={<BackHeader fallback="/senhas" />}>
        <EmptyState title="Não está no cofre" message="Este item foi excluído de vez ou ainda não chegou neste aparelho." mood="pensando" />
      </Screen>
    );
  return <Item key={id} entry={entry} />;
}

function Item({ entry }: { entry: VaultEntry }) {
  const toast = useToast();
  const copy = useSecretCopy();
  const back = useDetailBack('/senhas');
  const { repo, save, snapshot } = useVault();
  const [shown, setShown] = useState(false);
  const [versions, setVersions] = useState(false);
  const { item, content } = entry;
  const trashed = item.deletedAt !== null;

  const attempt = (fn: () => Promise<unknown>) => fn().catch((e) => toast({ message: errorText(e) }));
  const restore = () => void attempt(() => repo.restore([item.id]));
  const trash = () =>
    void attempt(async () => {
      await repo.trash([item.id]);
      back();
      toast({ message: 'Na lixeira por 30 dias', icon: Trash2, actionLabel: 'Desfazer', onAction: restore });
    });
  const favorite = () => content && void attempt(() => save(item.id, { ...content, favorite: !content.favorite }));

  // Desligar só tira a sugestão naquele app; a versão anterior continua no histórico.
  const unlink = (app: string) =>
    content &&
    void attempt(async () => {
      await save(item.id, { ...content, apps: content.apps.filter((a) => a !== app) });
      toast({ message: 'App desligado desta conta', actionLabel: 'Desfazer', onAction: () => void attempt(() => save(item.id, content)) });
    });

  const edit = !trashed && !snapshot.readOnly && !!content;
  const note = content?.kind === 'note';
  return (
    <Screen
      header={
        <BackHeader
          title={entryTitle(entry)}
          subtitle={note ? 'Nota segura' : content?.sites[0]}
          backLabel="Senhas"
          fallback="/senhas"
          right={
            !trashed &&
            !snapshot.readOnly && (
              <>
                {edit && <IconButton icon={Pencil} label="Editar" onPress={() => router.push({ pathname: '/senhas/[id]/editar', params: { id: item.id } })} />}
                <OverflowMenu
                  items={[
                    ...(content ? [{ label: content.favorite ? 'Tirar das favoritas' : 'Pôr nas favoritas', icon: content.favorite ? StarOff : Star, onPress: favorite }] : []),
                    { label: 'Mover para a lixeira', icon: Trash2, destructive: true, separated: !!content, onPress: trash },
                  ]}
                />
              </>
            )
          }
        />
      }
      footer={
        trashed ? (
          snapshot.readOnly ? undefined : <Button label="Restaurar" icon={History} fullWidth haptic onPress={restore} />
        ) : content?.password ? (
          <Button label={note ? 'Copiar código' : 'Copiar senha'} icon={Copy} fullWidth haptic onPress={() => void copy(note ? 'Código copiado' : 'Senha copiada', content.password)} />
        ) : undefined
      }
    >
      {trashed && <Alert tone="neutral">Este item está na lixeira.</Alert>}
      {entry.onlyHere && <Alert tone="neutral">A última mudança ainda está só neste aparelho, cifrada. O Glife envia sozinho quando der.</Alert>}
      {!content ? (
        <>
          <Alert tone="danger" title="Não deu para abrir este item">
            O registro dele pode ter sido alterado ou vir de uma versão mais nova do Glife. Os outros não foram afetados e nada foi apagado.
          </Alert>
          <ListGroup still>
            <NavRow icon={History} label="Versões" meta={versionsText(item.versions.length)} tall onPress={() => setVersions(true)} />
          </ListGroup>
        </>
      ) : (
        <Columns
          side={
            <>
              <Section title="Detalhes">
                <Card gap={0}>
                  {!!content.password && <Detail label="Força" value={STRENGTH[strength(content.password)].label} tone={STRENGTH[strength(content.password)].tone} />}
                  {!!content.password && <Detail label="Senha trocada" value={whenText(content.passwordChangedAt)} />}
                  <Detail label="Última mudança" value={whenText(item.versions[0]!.createdAt)} />
                </Card>
              </Section>
              <ListGroup still>
                <NavRow icon={History} label="Versões" meta={versionsText(item.versions.length)} tall onPress={() => setVersions(true)} />
              </ListGroup>
            </>
          }
        >
          {(!!content.username || !!content.password || content.sites.length > 0 || content.apps.length > 0) && (
            <ListGroup still>
              {!!content.username && (
                <Field label="Usuário" value={<Text selectable>{content.username}</Text>}>
                  <IconButton icon={Copy} label="Copiar usuário" variant="ghost" onPress={() => void copy('Usuário copiado', content.username)} />
                </Field>
              )}
              {!!content.password && (
                <Field label={note ? 'Código' : 'Senha'} value={shown ? <SecretText value={content.password} /> : <Text variant="secret">{HIDDEN}</Text>}>
                  <IconButton icon={shown ? EyeOff : Eye} label={shown ? 'Ocultar senha' : 'Mostrar senha'} variant="ghost" onPress={() => setShown((v) => !v)} />
                  <IconButton icon={Copy} label="Copiar senha" variant="ghost" onPress={() => void copy(note ? 'Código copiado' : 'Senha copiada', content.password)} />
                </Field>
              )}
              {content.sites.map((site) => (
                <Field key={site} label="Site" value={<Text>{site}</Text>}>
                  <IconButton icon={Globe} label={`Abrir ${site}`} variant="ghost" onPress={() => void Linking.openURL(`https://${site}`).catch(() => toast({ message: 'Não deu para abrir o site.' }))} />
                </Field>
              ))}
              {content.apps.map((app) => (
                <Field key={app} label="App" value={<Text numberOfLines={1}>{appPackage(app)}</Text>}>
                  {edit && <IconButton icon={Unlink} label={`Desligar ${appPackage(app)}`} variant="ghost" onPress={() => unlink(app)} />}
                </Field>
              ))}
            </ListGroup>
          )}
          {!!content.notes && (
            <Section title="Anotação">
              <Card>
                <Text selectable>{content.notes}</Text>
              </Card>
            </Section>
          )}
        </Columns>
      )}
      <VersionsSheet item={item} visible={versions} onClose={() => setVersions(false)} />
    </Screen>
  );
}

const versionsText = (n: number) => (n === 1 ? 'Só a de agora' : n === 2 ? '1 anterior guardada' : `${n - 1} anteriores guardadas`);

function Field({ label, value, children }: { label: string; value: ReactNode; children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.field}>
      <View style={s.fieldText}>
        <Text variant="caption" tone="tertiary">
          {label}
        </Text>
        {value}
      </View>
      <View style={s.fieldActions}>{children}</View>
    </View>
  );
}

function Detail({ label, value, tone }: { label: string; value: string; tone?: 'danger' | 'warning' | 'success' }) {
  const s = useStyles();
  return (
    <View style={s.detail}>
      <Text variant="small" tone="tertiary">
        {label}
      </Text>
      <Text variant="small" tone={tone} numeric align="right" style={s.detailValue}>
        {value}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  field: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size.financeRow, paddingVertical: t.space[2.5] },
  fieldText: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  fieldActions: { flexDirection: 'row' },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: t.space[4], paddingVertical: t.space[1.5] },
  detailValue: { flexShrink: 1 },
}));
