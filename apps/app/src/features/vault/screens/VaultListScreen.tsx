// Lista do cofre (protótipo aprovado em 31/12/2026): favoritas, todas e notas seguras, com busca na hora.
import { isBackupStale, searchItems } from '@glife/domain/vault';
import { router } from 'expo-router';
import { Lock, Plus, ShieldCheck, StickyNote, Trash2, WandSparkles } from 'lucide-react-native';
import { useMemo, useState } from 'react';

import { useOpenItem, useSplit, useSplitItems } from '@/shared/navigation/Split';
import { Alert, BackHeader, Button, EmptyState, IconButton, ListGroup, ListItem, OverflowMenu, Screen, SearchField, Section, Tag, usePane } from '@/shared/ui';

import { GeneratorSheet } from '../components/GeneratorSheet';
import { MasterReminder } from '../components/MasterReminder';
import { ItemIcon } from '../components/Secret';
import { useVault, type VaultEntry } from '../hooks/VaultProvider';

const NAMELESS = 'Sem nome';
export const entryTitle = (e: VaultEntry) => (e.content ? e.content.name || NAMELESS : 'Não deu para abrir');

export function VaultListScreen() {
  const { entries, session, snapshot, backup } = useVault();
  const [query, setQuery] = useState('');
  const [generating, setGenerating] = useState(false);
  const split = useSplit('vault');
  const { flat } = usePane();
  const open = useOpenItem('vault', (id) => router.push({ pathname: '/senhas/[id]', params: { id } }));

  const alive = useMemo(() => entries?.filter((e) => !e.item.deletedAt) ?? null, [entries]);
  const trashed = (entries?.length ?? 0) - (alive?.length ?? 0);
  const found = useMemo(() => searchItems(alive ?? [], query), [alive, query]);
  const groups = [
    { title: 'Favoritas', rows: found.filter((e) => e.content?.favorite) },
    { title: 'Todas', rows: found.filter((e) => !e.content?.favorite && e.content?.kind !== 'note') },
    { title: 'Notas seguras', rows: found.filter((e) => !e.content?.favorite && e.content?.kind === 'note') },
  ].filter((g) => g.rows.length > 0);
  useSplitItems(groups.flatMap((g) => g.rows.map((e) => e.id)));

  const create = () => router.push('/senhas/nova');
  const state = backup?.state;
  const exposed = !!alive?.length && !!state && isBackupStale(state.lastAt, new Date());
  return (
    <Screen
      header={
        <BackHeader
          title="Senhas"
          subtitle="Cofre aberto"
          backLabel="Voltar"
          fallback="/"
          right={
            <>
              <IconButton icon={Lock} label="Trancar o cofre" onPress={session.lock} />
              <OverflowMenu
                items={[
                  ...(snapshot.readOnly ? [] : [{ label: 'Nova nota segura', icon: StickyNote, onPress: () => router.push({ pathname: '/senhas/nova', params: { tipo: 'nota' } }) }]),
                  { label: 'Gerar uma senha', icon: WandSparkles, onPress: () => setGenerating(true) },
                  { label: 'Segurança do cofre', icon: ShieldCheck, onPress: () => router.push('/senhas/seguranca') },
                  { label: trashed ? `Lixeira · ${trashed}` : 'Lixeira', icon: Trash2, separated: true, onPress: () => router.push('/senhas/lixeira') },
                ]}
              />
            </>
          }
        />
      }
      toolbar={alive?.length ? <SearchField value={query} onChangeText={setQuery} placeholder="Senha, site ou e-mail" clearable shape="field" /> : undefined}
      footer={alive?.length && !snapshot.readOnly ? <Button label="Nova senha" icon={Plus} fullWidth onPress={create} /> : undefined}
    >
      {snapshot.readOnly && <Alert tone="warning">Este cofre é de uma versão mais nova do Glife. Dá para ler e copiar; para mudar, atualize o app.</Alert>}
      {!query && exposed && (
        <Alert tone="warning" title={state.lastAt ? 'O backup está parado' : 'Estas senhas ainda não têm backup'} actionLabel={state.files.length ? 'Ver backup' : 'Escolher o lugar'} onAction={() => router.push('/senhas/seguranca')}>
          {state.lastAt ? 'Faz mais de uma semana que nenhuma cópia nova foi salva.' : 'Com uma cópia fora do Glife, elas não dependem do servidor.'}
        </Alert>
      )}
      {alive?.length === 0 && (
        <EmptyState title="O cofre está vazio" message="Guarde a primeira senha. O gerador cria uma forte para você." actionLabel={snapshot.readOnly ? undefined : 'Nova senha'} onAction={create} mood="feliz" />
      )}
      {!!alive?.length && groups.length === 0 && <EmptyState title="Nada com esse nome" message="Procure pelo nome, pelo site ou pelo e-mail da conta." mood="pensando" />}
      {groups.map((g) => (
        <Section key={g.title} title={g.title}>
          <ListGroup still={!flat}>
            {g.rows.map((e) => (
              <ListItem
                key={e.id}
                leading={<ItemIcon content={e.content} />}
                title={entryTitle(e)}
                subtitle={e.content ? (e.content.kind === 'note' ? 'Nota segura' : e.content.username || e.content.sites[0] || 'Sem usuário') : 'Os outros itens não foram afetados'}
                trailing={e.onlyHere ? <Tag label="Só aqui" small /> : undefined}
                selected={split?.selected === e.id}
                onPress={() => open(e.id)}
              />
            ))}
          </ListGroup>
        </Section>
      ))}
      <GeneratorSheet visible={generating} onClose={() => setGenerating(false)} />
      <MasterReminder />
    </Screen>
  );
}
