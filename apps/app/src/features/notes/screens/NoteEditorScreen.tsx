import { parseWikilinks } from '@glife/domain/links';
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, folderPath, type Note, type NoteFolder, type NotePatch } from '@glife/domain/notes';
import type { Tag as TagModel } from '@glife/domain/tags';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Bold,
  Check,
  ChevronLeft,
  Code,
  CloudOff,
  Ellipsis,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  KeyboardOff,
  List,
  Pin,
  PinOff,
  Plus,
  Strikethrough,
  TextQuote,
  Trash2,
  Underline,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useReducer, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLinksData, useOpenAddress, useOpenTarget } from '@/features/links';
import { useSyncOnline } from '@/shared/lib/powersync';
import { useScreenSettled } from '@/shared/navigation/useScreenSettled';
import {
  Button,
  EmptyState,
  Icon,
  IconButton,
  Input,
  ListGroup,
  NavRow,
  Pill,
  Sheet,
  Text,
  makeStyles,
  noFocusRing,
  useReduceMotion,
  useTheme,
} from '@/shared/ui';

import { FolderNameSheet } from '../components/FolderNameSheet';
import { FolderPicker } from '../components/FolderPicker';
import { INLINE_MARKS } from '@/shared/lib/markdown';
import { applyInputText, blockAtOffset, editInputSource, inputText, replaceBlock, sourceOffset, type BlockSession, type SourceEdit } from '../components/documentBlocks';
import { NoteDocument } from '../components/NoteDocument';
import { NoteLinks } from '../components/NoteLinks';
import {
  applyWikilink,
  insertAt,
  prefixLines,
  toggleHeading,
  toggleWrap,
  wikilinkQuery,
  type Edit,
  type Selection,
} from '../components/textEdits';
import { useNoteDraft } from '../hooks/useNoteDraft';
import { cursorIn, editorSelectionReducer, initialEditorSelection } from '../hooks/editorSelection';
import { useNotesData } from '../hooks/NotesData';
import { goBack, openNote, useTrashActions } from '../hooks/useNoteActions';

const BAR_TITLE_AFTER = 70;
type SheetKind = 'mais' | 'pasta' | 'tags' | null;
export function NoteEditorScreen() {
  const { id, nova } = useLocalSearchParams<{ id: string; nova?: string }>();
  return <Editor key={id} id={id} isNew={!!nova} />;
}

function Editor({ id, isNew }: { id: string; isNew: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const { notes, folders } = useNotesData();
  const openAddress = useOpenAddress();
  const openTarget = useOpenTarget();
  const { links, tags } = useLinksData();
  const { moveToTrash } = useTrashActions();
  const online = useSyncOnline();
  const settled = useScreenSettled();

  const { note, loaded, schedule, currentBody, flush, state, linkVersion, markRemoved, readError, retryRead } = useNoteDraft(notes, links, id, isNew);
  const title = note?.title ?? '';
  const body = note?.body_md ?? '';
  const [sourceMode, setSourceMode] = useState(false);
  const [session, setSession] = useState<BlockSession | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [newFolder, setNewFolder] = useState(false);
  const [folderList, setFolderList] = useState<NoteFolder[]>([]);
  const [noteTags, setNoteTags] = useState<TagModel[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [scrolled, setScrolled] = useState(false);
  // Seleção crua do campo (o evento nativo pode chegar antes do texto novo); só é limitada ao texto ao usar.
  const [cursor, dispatchCursor] = useReducer(editorSelectionReducer, initialEditorSelection);
  const [bodyFocused, setBodyFocused] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const [suggestions, setSuggestions] = useState<Note[]>([]);

  const editVersion = useRef(0);
  const pageRef = useRef<ComponentRef<typeof View>>(null);
  const bodyRef = useRef<ComponentRef<typeof TextInput>>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearBlur = useCallback(() => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = null;
  }, []);
  const finishBlock = useCallback(() => {
    editVersion.current++;
    bodyRef.current?.blur();
    clearBlur();
    setSession(null);
    setBodyFocused(false);
  }, [clearBlur]);
  useEffect(() => clearBlur, [clearBlur]);
  useEffect(() => {
    if (Platform.OS !== 'web' || !session) return;
    const page = pageRef.current as unknown as HTMLElement;
    page.addEventListener('wheel', finishBlock, { passive: true });
    let touchY = 0;
    const touchStart = (event: TouchEvent) => { touchY = event.touches[0]!.clientY; };
    const touchMove = (event: TouchEvent) => {
      if (Math.abs(event.touches[0]!.clientY - touchY) > t.space[2]) finishBlock();
    };
    page.addEventListener('touchstart', touchStart, { passive: true });
    page.addEventListener('touchmove', touchMove, { passive: true });
    return () => {
      page.removeEventListener('wheel', finishBlock);
      page.removeEventListener('touchstart', touchStart);
      page.removeEventListener('touchmove', touchMove);
    };
  }, [session, finishBlock, t.space]);
  useFocusEffect(useCallback(() => () => {
    finishBlock();
    setSourceMode(false);
    void flush();
  }, [finishBlock, flush]));

  useEffect(() => tags.watchForEntity({ type: 'note', id }, setNoteTags), [tags, id]);
  useEffect(() => {
    void folders.list().then(setFolderList);
  }, [folders, sheet]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => { setKeyboard(false); finishBlock(); });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [finishBlock]);

  const saveNow = (patch: NotePatch) => {
    schedule(patch);
    return flush();
  };

  const range = session
    ? { start: session.blocks[session.index]!.start, end: body.length - session.tailLength }
    : { start: 0, end: body.length };
  const raw = body.slice(range.start, range.end);
  const value = inputText(raw);
  const selection = cursorIn(value, cursor);
  const forcedSelection = cursor.forced && cursorIn(value, { raw: cursor.forced });

  // ---------- [[ sugestões ----------
  const query = bodyFocused ? wikilinkQuery(value, selection.start) : null;
  const q = query?.query ?? null;
  useEffect(() => {
    let active = true;
    if (q === null) return;
    void notes.list({ search: q.trim() || undefined }, { limit: 6 }).then((page) => {
      if (active) setSuggestions(page.items.filter((n) => n.id !== id && n.title.trim()).slice(0, 5));
    });
    return () => {
      active = false;
    };
  }, [notes, q, id]);

  // ---------- edições ----------
  const writeBody = (result: string) => {
    if (result.length > NOTE_BODY_MAX) return false;
    editVersion.current++;
    schedule({ body_md: result });
    return true;
  };
  const updateBody = (next: string, caretAfter?: number) => writeBody(replaceBlock(body, range, applyInputText(raw, next, caretAfter)));

  const applyEdit = (edit: SourceEdit) => {
    if (writeBody(replaceBlock(body, range, edit.raw))) dispatchCursor({ type: 'edit', edit: edit.input });
  };

  const pickSuggestion = async (titleToLink: string, create = false) => {
    if (!query) return;
    clearBlur();
    bodyRef.current?.focus();
    if (create) {
      const version = editVersion.current;
      await notes.create({ title: titleToLink });
      if (editVersion.current !== version) return;
    }
    applyEdit(editInputSource(raw, selection, (text, sel) => applyWikilink(text, sourceOffset(text, query.start), sel.start, titleToLink)));
  };

  const openWikilink = useCallback(async (target: string) => {
    const link = parseWikilinks(`[[${target}]]`)[0];
    if (!link) return;
    const titleToFind = link.target.type === 'note_title' ? link.target.title : link.titleFallback;
    if (titleToFind) {
      const found = await notes.findIdByTitle(titleToFind);
      if (found) return openNote(found);
    }
    if (link.target.type === 'bible') openAddress('bible', link.target.ref);
    else if (link.target.type !== 'note_title') await openTarget(link.target.type, link.target.ref);
  }, [notes, openAddress, openTarget]);

  const startBlock = useCallback((offset: number) => {
    // A nota da lista só desenha; editar espera a leitura gravada (o bloco sairia de um corpo vazio).
    if (!loaded()) return;
    editVersion.current++;
    clearBlur();
    dispatchCursor({ type: 'native', selection: { start: 0, end: 0 } });
    setSession(blockAtOffset(currentBody(), offset));
  }, [clearBlur, currentBody, loaded]);

  const toggleSource = () => {
    finishBlock();
    Keyboard.dismiss();
    setSourceMode(!sourceMode);
    void flush();
  };

  const openSheet = (kind: SheetKind) => {
    Keyboard.dismiss();
    setSheet(kind);
  };

  const addTag = async () => {
    if (!tagDraft.replace(/#/g, '').trim()) return;
    await tags.add({ type: 'note', id }, tagDraft);
    setTagDraft('');
  };

  const trash = async () => {
    if (!(await flush())) return;
    markRemoved();
    setSheet(null);
    goBack();
    await moveToTrash(id);
  };

  // ---------- render ----------
  if (readError) return <SafeAreaView style={s.root}><EmptyState message="Não foi possível carregar a nota deste aparelho." actionLabel="Tentar novamente" onAction={retryRead} /></SafeAreaView>;
  if (note === undefined) return <SafeAreaView style={s.root} />;
  if (note === null) {
    return (
      <SafeAreaView style={s.root}>
        <View style={s.column}>
          <EmptyState message="Esta nota não existe mais neste aparelho." actionLabel="Voltar" onAction={() => goBack()} />
        </View>
      </SafeAreaView>
    );
  }

  const folderName = note.folder_id ? folderPath(folderList, note.folder_id) || 'Sem pasta' : 'Sem pasta';
  const showFormatBar = Platform.OS === 'android' && keyboard && bodyFocused;
  const fadeIn = reduceMotion ? undefined : FadeIn.duration(t.motion.standard);
  const fadeOut = reduceMotion ? undefined : FadeOut.duration(t.motion.tap);
  const Footer = Platform.OS === 'web' ? View : KeyboardStickyView;
  const trimmedQuery = query?.query.trim() ?? '';
  const shown = query ? suggestions : [];
  const canCreate = trimmedQuery !== '' && !shown.some((n) => n.title.toLowerCase() === trimmedQuery.toLowerCase());

  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right', 'bottom']}>
      <View style={s.flex} ref={pageRef}>
        {/* Barra (TopBar do Cobalto): voltar, estado de salvamento (ou o título ao rolar), fixar e mais ações */}
        <View style={[s.barWrap, scrolled && s.barLine]}>
          <View style={[s.column, s.bar]}>
            <IconButton icon={ChevronLeft} label="Voltar" onPress={() => goBack()} />
            <View style={s.barMiddle}>
              {scrolled && state !== 'error' ? (
                <Animated.View key="title" entering={fadeIn} exiting={fadeOut} style={s.barTitle}>
                  <Text variant="emphasis" align="center" numberOfLines={1}>
                    {title || 'Sem título'}
                  </Text>
                </Animated.View>
              ) : (
                <Animated.View key="save" entering={fadeIn} exiting={fadeOut}>
                  <SaveStatus state={state} online={online} retry={() => void flush()} />
                </Animated.View>
              )}
            </View>
            {session && <IconButton icon={Check} label="Concluir edição" variant="ghost" onPress={finishBlock} />}
            <IconButton icon={Code} label={sourceMode ? 'Fechar Markdown integral' : 'Editar Markdown integral'} variant={sourceMode ? 'tonal' : 'ghost'} onPress={toggleSource} />
            <IconButton
              icon={note.pinned ? Pin : PinOff}
              label={note.pinned ? 'Desafixar' : 'Fixar'}
              variant={note.pinned ? 'tonal' : 'card'}
              onPress={() => void saveNow({ pinned: !note.pinned })}
            />
            <IconButton icon={Ellipsis} label="Mais ações" onPress={() => openSheet('mais')} />
          </View>
        </View>

        <KeyboardAwareScrollView
          style={s.flex}
          contentContainerStyle={[s.scroll, !!footerHeight && { paddingBottom: footerHeight + t.space[6] }]}
          bottomOffset={footerHeight + t.space[4]}
          disableScrollOnKeyboardHide
          onScrollBeginDrag={() => { if (session) finishBlock(); }}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={(e) => {
            const past = e.nativeEvent.contentOffset.y > BAR_TITLE_AFTER;
            if (past !== scrolled) setScrolled(past);
          }}
        >
          <View style={s.column}>
            <TextInput
              value={title}
              onChangeText={(v) => {
                const clean = v.replace(/[\r\n]+/g, ' ');
                schedule({ title: clean });
              }}
              placeholder="Título"
              placeholderTextColor={t.colors.textTertiary}
              selectionColor={t.colors.accent}
              accessibilityLabel="Título"
              autoFocus={isNew}
              multiline
              submitBehavior="blurAndSubmit"
              returnKeyType="next"
              onSubmitEditing={() => {
                if (sourceMode || session) bodyRef.current?.focus();
                else startBlock(0);
              }}
              maxLength={NOTE_TITLE_MAX}
              style={[s.title, noFocusRing]}
            />

            {/* Pasta, tags e estado de salvamento numa só linha */}
            <View style={s.meta}>
              <Pill size="sm" icon={Folder} label={folderName} tone="secondary" onPress={() => openSheet('pasta')} />
              {noteTags.map((tag) => (
                <Pill key={tag.id} size="sm" label={`#${tag.name}`} tone="secondary" onPress={() => openSheet('tags')} />
              ))}
              <Pill size="sm" icon={Plus} label="Tag" tone="tertiary" onPress={() => openSheet('tags')} />
            </View>

            <View style={s.pane}>
              <NoteDocument
                body={body}
                value={value}
                sourceMode={sourceMode}
                session={session}
                onBegin={startBlock}
                onWikilink={openWikilink}
                inputRef={bodyRef}
                inputProps={{
                  onChange: (event) => {
                    // Os dois eventos nativos (mudança/seleção) podem chegar em ordens diferentes.
                    // Leia a posição junto da mudança, diretamente do textarea no React Native Web.
                    const caret = Platform.OS === 'web'
                      ? (event.currentTarget as unknown as HTMLTextAreaElement).selectionStart
                      : event.nativeEvent.selection?.start;
                    updateBody(event.nativeEvent.text, caret);
                    dispatchCursor({ type: 'text' });
                  },
                  selection: forcedSelection,
                  onSelectionChange: ({ nativeEvent }) => dispatchCursor({ type: 'native', selection: nativeEvent.selection }),
                  onFocus: () => { clearBlur(); setBodyFocused(true); },
                  onBlur: () => {
                    clearBlur();
                    // Ao tocar uma sugestão no web, o blur chega antes do clique.
                    blurTimer.current = setTimeout(() => { setBodyFocused(false); setSession(null); }, t.motion.standard);
                  },
                  onKeyPress: ({ nativeEvent }) => { if (nativeEvent.key === 'Escape') finishBlock(); },
                }}
              />
              {/* Fim da nota, fora da primeira dobra: consultas e seções só depois do deslize. */}
              {settled && <NoteLinks noteId={id} version={linkVersion} />}
            </View>
          </View>
        </KeyboardAwareScrollView>

        <Footer style={s.footer} onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
          {query && (
            <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(t.motion.tap)} style={s.suggestWrap}>
              <View style={s.suggest}>
                <Text variant="label" tone="tertiary" style={s.suggestLabel}>
                  Ligar a
                </Text>
                {shown.map((n, i) => (
                  <Pressable
                    key={n.id}
                    accessibilityRole="button"
                    onPress={() => void pickSuggestion(n.title)}
                    style={({ pressed }) => [s.suggestRow, (i === 0 || pressed) && s.soft]}
                  >
                    <Icon icon={FileText} size={t.icon.small} color="textSecondary" />
                    <Text variant="body" numberOfLines={1} style={s.suggestTitle}>
                      {n.title}
                    </Text>
                  </Pressable>
                ))}
                {canCreate && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void pickSuggestion(trimmedQuery, true)}
                    style={({ pressed }) => [s.suggestRow, s.suggestCreate, pressed && s.soft]}
                  >
                    <Icon icon={Plus} size={t.icon.small} color="accentInk" />
                    <Text variant="body" tone="accent" numberOfLines={1} style={s.suggestTitle}>
                      {`Nova nota: “${trimmedQuery}”`}
                    </Text>
                  </Pressable>
                )}
                {!shown.length && !canCreate && (
                  <Text variant="small" tone="tertiary" style={s.suggestLabel}>
                    Digite o título de uma nota.
                  </Text>
                )}
              </View>
            </Animated.View>
          )}

          {showFormatBar && (
            <View style={s.formatBar}>
              {/* Rola na horizontal: em 360 dp os botões não cabem todos; "fechar teclado" fica sempre à vista. */}
              <ScrollView horizontal style={s.flex} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={s.formatScroll}>
                {formatActions(raw, selection).map((a) => (
                  <IconButton key={a.label} icon={a.icon} label={a.label} variant="ghost" size={t.touch.minTarget} onPress={() => applyEdit(a.edit())} />
                ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ligar a outra nota"
                  onPress={() => applyEdit(editInputSource(raw, selection, (text, sel) => insertAt(text, sel, '[[')))}
                  style={({ pressed }) => [s.linkButton, query && s.linkButtonActive, pressed && s.soft]}
                >
                  <Text variant="chip" tone={query ? 'accent' : 'primary'}>
                    {'[[ ]]'}
                  </Text>
                </Pressable>
              </ScrollView>
              <IconButton icon={KeyboardOff} label="Fechar teclado" variant="ghost" size={t.touch.minTarget} onPress={finishBlock} />
            </View>
          )}
        </Footer>
      </View>

      {/* Folhas */}
      <Sheet visible={sheet === 'mais'} onClose={() => setSheet(null)}>
        <ListGroup>
          <NavRow icon={FolderInput} label="Mover para pasta" meta={folderName} onPress={() => setSheet('pasta')} />
          <NavRow danger icon={Trash2} label="Mover para a lixeira" onPress={() => void trash()} />
        </ListGroup>
      </Sheet>

      <Sheet visible={sheet === 'pasta'} onClose={() => setSheet(null)} title="Mover para pasta">
        <FolderPicker folders={folderList} selectedId={note.folder_id} onPick={(f) => {
          setSheet(null);
          void saveNow({ folder_id: f?.id ?? null });
        }} footer={<NavRow
            accent
            icon={FolderPlus}
            label="Nova pasta"
            onPress={() => {
              setSheet(null);
              setNewFolder(true);
            }}
          />} />
      </Sheet>

      <Sheet visible={sheet === 'tags'} onClose={() => setSheet(null)} title="Tags">
        <View style={s.tagForm}>
          <View style={s.flex}>
            <Input
              label="Nova tag"
              value={tagDraft}
              onChangeText={setTagDraft}
              autoCapitalize="none"
              returnKeyType="done"
              onSubmitEditing={() => void addTag()}
            />
          </View>
          <Button
            selfAlign="center"
            label="Adicionar"
            variant="secondary"
            disabled={!tagDraft.replace(/#/g, '').trim()}
            onPress={() => void addTag()}
          />
        </View>
        <ListGroup>
          {noteTags.map((tag) => (
            <View key={tag.id} style={s.tagRow}>
              <Text variant="body" style={s.flex}>
                {`#${tag.name}`}
              </Text>
              <IconButton icon={X} label={`Tirar #${tag.name}`} variant="ghost" onPress={() => void tags.remove({ type: 'note', id }, tag.id)} />
            </View>
          ))}
        </ListGroup>
      </Sheet>

      <FolderNameSheet
        visible={newFolder}
        onClose={() => setNewFolder(false)}
        onCreated={(f) => {
          setNewFolder(false);
          void saveNow({ folder_id: f.id });
        }}
      />
    </SafeAreaView>
  );
}

/** "Salvando…" com ponto cinza → "Salvo" com ponto verde; sem conexão, "Salvo no aparelho" com nuvem riscada. */
function SaveStatus({ state, online, retry }: { state: 'saved' | 'pending' | 'error'; online: boolean; retry: () => void }) {
  const s = useStyles();
  const t = useTheme();
  if (state === 'error') return <Text tone="danger" variant="caption" accessibilityRole="button" onPress={retry}>Falha ao salvar. Tentar de novo</Text>;
  const saving = state === 'pending';
  const label = saving ? 'Salvando…' : online ? 'Salvo' : 'Salvo no aparelho';
  return (
    <View style={s.save} accessibilityLiveRegion="polite" accessibilityLabel={label}>
      {online || saving ? <View style={[s.saveDot, saving ? s.saveDotBusy : s.saveDotOk]} /> : <Icon icon={CloudOff} size={t.icon.tiny} color="textTertiary" />}
      <Text variant="caption" tone="tertiary">
        {label}
      </Text>
    </View>
  );
}

/** Botões da barra de formatação, na ordem: título, subtítulo, estilos de trecho, lista e citação. */
function formatActions(body: string, selection: Selection): { label: string; icon: LucideIcon; edit: () => SourceEdit }[] {
  const edit = (transform: (text: string, sel: Selection) => Edit) => () => editInputSource(body, selection, transform);
  const wrap = (mark: string) => edit((text, sel) => toggleWrap(text, sel, mark));
  return [
    { label: 'Título', icon: Heading1, edit: edit((text, sel) => toggleHeading(text, sel, 1)) },
    { label: 'Subtítulo', icon: Heading2, edit: edit((text, sel) => toggleHeading(text, sel, 2)) },
    { label: 'Negrito', icon: Bold, edit: wrap(INLINE_MARKS.bold) },
    { label: 'Itálico', icon: Italic, edit: wrap(INLINE_MARKS.italic) },
    { label: 'Sublinhado', icon: Underline, edit: wrap(INLINE_MARKS.underline) },
    { label: 'Tachado', icon: Strikethrough, edit: wrap(INLINE_MARKS.strike) },
    { label: 'Marca-texto', icon: Highlighter, edit: wrap(INLINE_MARKS.highlight) },
    { label: 'Lista', icon: List, edit: edit((text, sel) => prefixLines(text, sel, '- ')) },
    { label: 'Citação', icon: TextQuote, edit: edit((text, sel) => prefixLines(text, sel, '> ')) },
  ];
}

const useStyles = makeStyles((t) => {
  return {
    root: { flex: 1, backgroundColor: t.colors.bg },
    flex: { flex: 1 },
    soft: { backgroundColor: t.colors.bg },
    column: {
      width: '100%',
      maxWidth: t.layout.contentMaxWidth + 2 * t.layout.gutter,
      alignSelf: 'center',
      paddingHorizontal: t.layout.gutter,
    },
    barWrap: { borderBottomWidth: t.hairline, borderBottomColor: 'transparent' },
    barLine: { borderBottomColor: t.colors.hairline },
    bar: { height: t.size.editorBar, flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
    // alignItems flex-start: a pílula do tipo fica do tamanho do texto (não estica na coluna).
    barMiddle: { flex: 1, minWidth: 0, justifyContent: 'center', alignItems: 'center' },
    barTitle: { alignSelf: 'stretch' },
    pane: { marginTop: t.space[5] },
    scroll: { paddingTop: t.space[2], paddingBottom: t.space[12] },
    title: {
      ...(Platform.OS === 'web' && { fieldSizing: 'content' }),
      fontFamily: t.type.title.font,
      fontSize: t.type.title.fontSize - t.space[1],
      lineHeight: t.type.title.lineHeight - t.space[0.5],
      letterSpacing: t.type.title.letterSpacing,
      color: t.colors.text,
      padding: t.space[0],
    },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space[1.5], marginTop: t.space[2] + t.space[0.5] },
    save: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
    saveDot: { width: t.size.badge - t.space[0.5], height: t.size.badge - t.space[0.5], borderRadius: t.radius.full },
    saveDotBusy: { backgroundColor: t.colors.textQuaternary },
    saveDotOk: { backgroundColor: t.colors.success },
    footer: { position: 'absolute', left: t.space[0], right: t.space[0], bottom: t.space[0] },
    suggestWrap: { paddingHorizontal: t.layout.gutter, paddingBottom: t.space[2] },
    suggest: {
      width: '100%',
      maxWidth: t.layout.contentMaxWidth,
      alignSelf: 'center',
      borderRadius: t.radius.tile,
      backgroundColor: t.colors.card,
      boxShadow: t.colors.shadow.level2,
      paddingVertical: t.space[1.5],
    },
    suggestLabel: { paddingHorizontal: t.space[4], paddingTop: t.space[2], paddingBottom: t.space[1.5] },
    suggestRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: t.space[3],
      minHeight: t.size.navRow,
      marginHorizontal: t.space[1.5],
      paddingHorizontal: t.space[2] + t.space[0.5],
      borderRadius: t.space[3],
    },
    suggestCreate: { marginTop: t.space[1], borderTopWidth: t.hairline, borderTopColor: t.colors.hairline, borderRadius: t.space[0] },
    suggestTitle: { flex: 1, minWidth: 0, fontFamily: t.type.item.font },
    formatBar: {
      height: t.size.formatBar,
      flexDirection: 'row',
      alignItems: 'center',
      gap: t.space[0.5],
      paddingRight: t.space[3],
      borderTopWidth: t.hairline,
      borderTopColor: t.colors.hairline,
      backgroundColor: t.colors.card,
    },
    formatScroll: { flexDirection: 'row', alignItems: 'center', gap: t.space[0.5], paddingLeft: t.space[3], paddingRight: t.space[2] },
    linkButton: {
      height: t.size.pill + t.space[1],
      justifyContent: 'center',
      paddingHorizontal: t.space[3],
      marginLeft: t.space[1],
      borderRadius: t.radius.full,
      backgroundColor: t.colors.bg,
    },
    linkButtonActive: { backgroundColor: t.colors.tonal },
    tagForm: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
    tagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: t.size.navRow,
      paddingVertical: t.space[2],
    },
  };
});
