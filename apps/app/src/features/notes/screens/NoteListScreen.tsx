import type { NoteListQuery } from '@glife/domain/notes';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { Folder, Folders, Hash, ListChecks, Plus, Search, SquarePen, Trash2, X } from 'lucide-react-native';
import { Fragment, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { useLinksData } from '@/features/links';
import { Alert, Button, EmptyState, IconButton, ListGroup, ListItem, OverflowMenu, Reveal, Screen, SearchField, SegmentedControl, Text, makeStyles, type OverflowMenuItem, Block, SectionHeader, useFrame } from '@/shared/ui';

import { useSplit, useSplitItems } from '@/shared/navigation/Split';

import { BulkTagsSheet, MoveNotesSheet } from '../components/BulkSheets';
import { NoteCard } from '../components/NoteCard';
import { NoteRows } from '../components/NoteRows';
import { SelectionBar, type BulkAction } from '../components/SelectionBar';
import { useNotesData } from '../hooks/NotesData';
import { bulkPinTarget, selectionKey, selectionLabel } from '../hooks/selection';
import { useFocusData } from '../hooks/useFocusData';
import { useNoteList } from '../hooks/useNoteList';
import { useCreateNote, useOpenNote } from '../hooks/useNoteActions';
import { useBulkNoteActions, useNoteSelection } from '../hooks/useNoteSelection';

type ListFilter = 'all' | 'pinned' | 'folders';

const LIST_FILTERS: {
  value: ListFilter;
  label: string;
  query: NoteListQuery;
}[] = [
  { value: 'all', label: 'Recentes', query: {} },
  { value: 'pinned', label: 'Fixadas', query: { pinned: true } },
  { value: 'folders', label: 'Pastas', query: {} },
];

const LIST_LIMIT = 200;
const HIDDEN_TAB_BAR = { display: 'none' } as const;

/**
 * Notas do aparelho (funciona sem internet), com acesso a Pastas, Tags e Lixeira.
 * Seleção múltipla: toque longo numa nota ou "Selecionar"; as abas somem e a barra de ações flutua no lugar.
 */
export function NoteListScreen() {
  const s = useStyles();
  const navigation = useNavigation();
  const selection = useNoteSelection();
  const [sheet, setSheet] = useState<'move' | 'tags' | null>(null);
  const [busy, setBusy] = useState(false);
  const { notes, folders } = useNotesData();
  const { tags } = useLinksData();
  const [filter, setFilter] = useState<ListFilter>('all');
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  // `/notas?tag=<id>` (ex.: tag escolhida na busca universal) vira "#nome" no campo de busca.
  const { tag } = useLocalSearchParams<{ tag?: string }>();
  useEffect(() => {
    if (typeof tag !== 'string' || !tag) return;
    let active = true;
    void tags.list().then((all) => {
      const found = all.find((t) => t.id === tag);
      if (!active || !found) return;
      setFilter('all');
      setSearching(true);
      setSearch(`#${found.name}`);
    });
    return () => {
      active = false;
    };
  }, [tags, tag]);
  const term = search.trim();
  // "#nome" na busca acha as notas com a tag (além das que têm o texto); não há chip de tag no filtro.
  const tagTerm = term.startsWith('#') ? term.replace(/^#+/, '').toLowerCase() : null;
  const query = LIST_FILTERS.find((f) => f.value === filter)!.query;
  const { items, failed } = useNoteList({
    ...query,
    search: tagTerm === null ? term : '',
    limit: LIST_LIMIT,
  });
  const create = useCreateNote();
  const openNote = useOpenNote();
  const split = useSplit('note');
  const { wide } = useFrame();

  const { data: side, reload } = useFocusData(async () => {
    const [summaries, trash] = await Promise.all([folders.listSummaries(), notes.countTrash()]);
    return { summaries, folders: summaries.map((f) => f.folder), trash };
  });
  const bulk = useBulkNoteActions(reload);
  const [searchTagged, setSearchTagged] = useState<Set<string>>(new Set());
  useEffect(() => {
    let active = true;
    if (!tagTerm) return;
    void (async () => {
      const matching = (await tags.list()).filter((t) => t.name.toLowerCase().startsWith(tagTerm));
      const ids = await Promise.all(matching.map((t) => tags.entitiesWithTag(t.id, 'note')));
      if (active) setSearchTagged(new Set(ids.flat()));
    })();
    return () => {
      active = false;
    };
  }, [tags, tagTerm, items]);

  // Seleção: as abas somem; o voltar do Android sai da seleção em vez de sair da tela.
  useLayoutEffect(() => {
    navigation.setOptions({
      tabBarStyle: selection.active ? HIDDEN_TAB_BAR : undefined,
    });
  }, [navigation, selection.active]);
  const { active: selecting, cancel } = selection;
  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      cancel();
      return true;
    });
    return () => sub.remove();
  }, [selecting, cancel]);

  const visible = useMemo(() => {
    let list = items;
    if (list && tagTerm !== null) {
      const text = term.toLowerCase();
      list = list.filter((n) => (tagTerm && searchTagged.has(n.id)) || n.title.toLowerCase().includes(text) || n.body_md.toLowerCase().includes(text));
    }
    return list;
  }, [items, tagTerm, term, searchTagged]);
  // Na seleção, uma lista só (fixadas primeiro), como no protótipo.
  const ordered = useMemo(() => (visible ? [...visible.filter((n) => n.pinned), ...visible.filter((n) => !n.pinned)] : []), [visible]);
  const pinned = useMemo(() => ordered.filter((n) => n.pinned), [ordered]);
  const filtered = filter !== 'all' || term !== '';
  const total = items?.length ?? 0;
  // Lado a lado: a primeira nota já vem aberta e a exclusão abre a vizinha.
  useSplitItems(useMemo(() => (split ? ordered.map((n) => n.id) : []), [split, ordered]));
  const folderName = useMemo(() => new Map((side?.folders ?? []).map((f) => [f.id, f.name])), [side]);
  const topFolders = (side?.summaries ?? []).filter((f) => !f.folder.parent_id);
  const folderCount = side?.folders.length ?? 0;
  const eyebrow =
    !items || !side
      ? ' '
      : `${total}${total === LIST_LIMIT ? '+' : ''} ${total === 1 ? 'nota' : 'notas'} · ${folderCount} ${folderCount === 1 ? 'pasta' : 'pastas'}`;
  const menu: OverflowMenuItem[] = [
    { label: 'Nova nota', icon: SquarePen, onPress: () => void create({}) },
    ...(visible?.length
      ? [
          {
            label: 'Selecionar',
            icon: ListChecks,
            onPress: () => selection.start(),
          },
        ]
      : []),
    { label: 'Pastas', icon: Folders, onPress: () => router.push('/pastas') },
    { label: 'Tags', icon: Hash, onPress: () => router.push('/tags') },
    {
      label: side?.trash ? `Lixeira · ${side.trash}` : 'Lixeira',
      icon: Trash2,
      onPress: () => router.push('/lixeira'),
      separated: true,
    },
  ];
  // Mesma lista enquanto a seleção e as notas não mudam (as folhas não recarregam a cada renderização).
  const key = selectionKey(selection.ids);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` resume `selection.ids`
  const chosen = useMemo(() => (visible ?? []).filter((n) => selection.ids.has(n.id)), [visible, key]);

  const finish = async (work: () => Promise<boolean>) => {
    setBusy(true);
    try {
      if (await work()) {
        setSheet(null);
        selection.cancel();
        reload();
      }
    } finally {
      setBusy(false);
    }
  };

  const onBulk = (action: BulkAction) => {
    if (!chosen.length || busy) return;
    if (action === 'move' || action === 'tags') setSheet(action);
    else if (action === 'pin') void finish(() => bulk.pin(chosen));
    else if (action === 'export') void finish(() => bulk.exportMd(chosen));
    else void finish(() => bulk.trash(chosen));
  };

  if (selection.active) {
    return (
      <View style={s.fill}>
        <Screen
          header={
            <View style={s.selectTop}>
              <Button label="Cancelar" variant="ghost" size="sm" selfAlign="center" onPress={selection.cancel} />
              <Text variant="emphasis" numeric accessibilityLiveRegion="polite">
                {selectionLabel(selection.ids.size)}
              </Text>
              <Button label="Todas" variant="ghost" size="sm" selfAlign="center" onPress={() => selection.selectAll(ordered.map((n) => n.id))} />
            </View>
          }
          tabBar
        >
          {ordered.length > 0 && <NoteRows notes={ordered} onOpen={(n) => selection.toggle(n.id)} selection={selection.ids} />}
        </Screen>
        <SelectionBar disabled={!chosen.length || busy} pinLabel={chosen.length && !bulkPinTarget(chosen) ? 'Desafixar' : 'Fixar'} onAction={onBulk} />
        <MoveNotesSheet
          visible={sheet === 'move'}
          folders={side?.folders ?? []}
          onClose={() => setSheet(null)}
          onPick={(f) => void finish(() => bulk.move(chosen, f && { id: f.id, name: f.name }))}
        />
        <BulkTagsSheet
          visible={sheet === 'tags'}
          notes={chosen}
          onClose={() => setSheet(null)}
          onDone={(change) => void finish(() => bulk.applyTags(chosen, change))}
        />
      </View>
    );
  }

  return (
    <Screen
      title="Notas"
      eyebrow={eyebrow}
      tabBar
      action={
        <View style={s.actions}>
          <IconButton
            icon={searching ? X : Search}
            label={searching ? 'Fechar a busca' : 'Buscar notas'}
            variant={searching ? 'tonal' : undefined}
            onPress={() => {
              if (searching) setSearch('');
              else if (filter === 'folders') setFilter('all');
              setSearching(!searching);
            }}
          />
          <OverflowMenu items={menu} />
          {wide && <IconButton icon={Plus} label="Nova nota" variant="tonal" onPress={() => void create({})} />}
        </View>
      }
      toolbar={<SegmentedControl shape="toolbar" label="Filtro das notas" options={LIST_FILTERS} value={filter} onChange={setFilter} />}
    >
      {searching && filter !== 'folders' && <SearchField value={search} onChangeText={setSearch} placeholder="Buscar notas ou #tag" autoFocus />}

      {filter === 'folders' ? (
        !side ? null : topFolders.length === 0 ? (
          <EmptyState compact message="Nenhuma pasta ainda." actionLabel="Ver pastas" onAction={() => router.push('/pastas')} />
        ) : (
          <Reveal key="folders">
            <ListGroup>
              {topFolders.map((f) => (
                <ListItem
                  key={f.folder.id}
                  title={f.folder.name}
                  icon={Folder}
                  module="notes"
                  onPress={() =>
                    router.push({
                      pathname: '/pasta/[id]',
                      params: { id: f.folder.id },
                    })
                  }
                  trailing={
                    <Text variant="caption" tone="tertiary" numeric>
                      {f.notes === 1 ? '1 nota' : `${f.notes} notas`}
                    </Text>
                  }
                />
              ))}
              <ListItem title="Organizar pastas" icon={Folders} onPress={() => router.push('/pastas')} />
            </ListGroup>
          </Reveal>
        )
      ) : failed ? (
        <Alert tone="danger">Não foi possível ler as notas deste aparelho.</Alert>
      ) : visible === null ? null : visible.length === 0 ? (
        filtered ? (
          <EmptyState compact message={term ? 'Nada encontrado.' : 'Nenhuma nota fixada ainda.'} />
        ) : (
          <EmptyState
            title="Sua primeira nota"
            message="Crie sua primeira anotação e eu guardo pra você. Funciona sem internet."
            actionLabel="Escrever nota"
            onAction={() => void create({})}
          />
        )
      ) : split ? (
        <Fragment key={filter}>
          {pinned.length > 0 && filter === 'all' && (
            <Block>
              <SectionHeader title="Fixadas" />
              <NoteRows notes={pinned} openId={split.selected} onOpen={(n) => openNote(n.id, { note: n })} onLongPress={(n) => selection.start(n.id)} />
            </Block>
          )}
          <Block>
            {pinned.length > 0 && filter === 'all' && <SectionHeader title="Recentes" />}
            <NoteRows notes={filter === 'all' ? ordered.slice(pinned.length) : ordered} openId={split.selected} onOpen={(n) => openNote(n.id, { note: n })} onLongPress={(n) => selection.start(n.id)} />
          </Block>
        </Fragment>
      ) : (
        <View key={filter} style={s.grid}>
          <Reveal itemStyle={s.cell}>
            {visible.map((n) => (
              <NoteCard
                key={n.id}
                note={n}
                folder={n.folder_id ? folderName.get(n.folder_id) : undefined}
                onPress={() => openNote(n.id, { note: n })}
                onLongPress={() => selection.start(n.id)}
              />
            ))}
          </Reveal>
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  actions: { flexDirection: 'row', gap: t.space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  cell: { flexBasis: '45%', flexGrow: 1, minWidth: 0 },
  selectTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: t.size.iconButton,
    gap: t.space[2],
  },
}));
