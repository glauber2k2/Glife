import { HIGHLIGHT_COLORS, type HighlightColor } from '@glife/domain/bible';
import type { EntityType } from '@glife/domain/core';
import { markdownToPlain, parseWikilinks } from '@glife/domain/links';
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, folderPath, type NoteFolder, type NotePatch } from '@glife/domain/notes';
import type { Tag as TagModel } from '@glife/domain/tags';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Bell,
  BookOpen,
  Bold,
  CalendarDays,
  Check,
  ChevronLeft,
  ClipboardCopy,
  Code,
  CloudOff,
  Copy,
  Ellipsis,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  KeyboardOff,
  List,
  LayoutGrid,
  Pin,
  PinOff,
  Plus,
  Receipt,
  SquareCode,
  Strikethrough,
  TextQuote,
  Trash2,
  TrendingUp,
  Underline,
  Utensils,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { canSuggest, useLinkSuggestions, useLinkTitles, useLinksData, useOpenAddress, useOpenTarget, type LinkSuggestion } from '@/features/links';
import { errorText } from '@/shared/lib/errorText';
import { useSyncOnline } from '@/shared/lib/powersync';
import { useScreenSettled } from '@/shared/navigation/useScreenSettled';
import { Button, EmptyState, Icon, IconButton, Input, ListGroup, NavRow, Pill, Sheet, Text, makeStyles, noFocusRing, useReduceMotion, useTheme, useToast, Pane, usePane } from '@/shared/ui';
import { widgetStore, widgetsSupported } from '@/shared/widgets';

import { useDetailId, useSplit } from '@/shared/navigation/Split';

import { FolderNameSheet } from '../components/FolderNameSheet';
import { FolderPicker } from '../components/FolderPicker';
import { NoteLinks } from '../components/NoteLinks';
import type { EditorCommand, LinkQuery } from '../editor/commands';
import NoteBodyEditor, { type NoteBodyEditorHandle } from '../editor/NoteBodyEditor';
import { useEditorLook } from '../editor/useEditorLook';
import { useNoteDraft } from '../hooks/useNoteDraft';
import { useNotesData } from '../hooks/NotesData';
import { goBack, useOpenNote, useTrashActions } from '../hooks/useNoteActions';

const BAR_TITLE_AFTER = 70;
type SheetKind = 'mais' | 'pasta' | 'tags' | null;

const COLOR_NAMES: Record<HighlightColor, string> = { yellow: 'amarelo', green: 'verde', blue: 'azul', pink: 'rosa', orange: 'laranja' };

const KIND_ICONS: Partial<Record<EntityType, LucideIcon>> = {
  note: FileText,
  bible: BookOpen,
  event: CalendarDays,
  reminder: Bell,
  tx: Receipt,
  asset: TrendingUp,
  meal: Utensils,
  meal_plan: Utensils,
};

export function NoteEditorScreen() {
  const { nova } = useLocalSearchParams<{ nova?: string }>();
  const id = useDetailId();
  return (
    <Pane>
      <Editor key={id} id={id} isNew={nova === id} />
    </Pane>
  );
}

function Editor({ id, isNew }: { id: string; isNew: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const { flat, kind } = usePane();
  const beside = kind === 'detail';
  const openNote = useOpenNote();
  const leave = useSplit('note')?.leave ?? goBack;
  const look = useEditorLook();
  const toast = useToast();
  const reduceMotion = useReduceMotion();
  const { notes, folders } = useNotesData();
  const openAddress = useOpenAddress();
  const openTarget = useOpenTarget();
  const { links, tags } = useLinksData();
  const { moveToTrash } = useTrashActions();
  const online = useSyncOnline();
  const settled = useScreenSettled();

  const { note, loaded, schedule, flush, state, linkVersion, markRemoved, readError, retryRead } = useNoteDraft(notes, links, id, isNew);
  const title = note?.title ?? '';
  const body = note?.body_md ?? '';
  const [raw, setRaw] = useState(false);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [newFolder, setNewFolder] = useState(false);
  const [folderList, setFolderList] = useState<NoteFolder[]>([]);
  const [noteTags, setNoteTags] = useState<TagModel[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [bodyFocused, setBodyFocused] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);
  const [linkQuery, setLinkQuery] = useState<LinkQuery | null>(null);
  const [colors, setColors] = useState(false);
  const [picked, setPicked] = useState<Record<string, string>>({});
  /** Texto com que o editor nasceu: até ele montar, acompanha a nota; depois, o de fora só entra por `replaceAll`. */
  const [startBody, setStartBody] = useState<string | null>(null);
  const ready = startBody !== null;

  const editorRef = useRef<NoteBodyEditorHandle>(null);
  const scrollRef = useRef<ComponentRef<typeof KeyboardAwareScrollView>>(null);
  // Onde o editor está na rolagem e o que está à vista: para o cursor nunca ficar atrás do teclado.
  const geometry = useRef({ scrollY: 0, viewHeight: 0, columnY: 0, paneY: 0 });
  /** O último texto que o editor mandou (ou recebeu): o que vier diferente é de fora (sync). */
  const lastBody = useRef<string | null>(null);
  /** Última posição do cursor (o foco chega antes do teclado subir: refaz a conta quando ele sobe). */
  const lastCaret = useRef<{ top: number; bottom: number } | null>(null);
  /** Já trocou o texto da lista pelo gravado (feito uma vez, mesmo com o campo focado). */
  const syncedAfterLoad = useRef(false);

  const linkTitles = useLinkTitles(body);
  const titles = useMemo(() => ({ ...picked, ...linkTitles }), [picked, linkTitles]);
  const suggestions = useLinkSuggestions(linkQuery?.query ?? null, id);

  useFocusEffect(useCallback(() => () => {
    editorRef.current?.blur();
    setRaw(false);
    void flush();
  }, [flush]));

  useEffect(() => tags.watchForEntity({ type: 'note', id }, setNoteTags), [tags, id]);
  useEffect(() => {
    void folders.list().then(setFolderList);
  }, [folders, sheet]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
      setColors(false);
      // Fechar o teclado (botão voltar do Android) encerra a edição, como no editor antigo.
      editorRef.current?.blur();
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Texto que mudou fora do editor (sync, leitura gravada depois da nota da lista): entra se ninguém está digitando.
  // A primeira troca, do texto da lista pelo gravado, entra mesmo com o campo focado: o que foi digitado antes
  // de carregar não é gravado, e gravar a próxima tecla por cima do corpo real perderia o texto dele.
  useEffect(() => {
    if (!ready || !loaded()) return;
    const first = !syncedAfterLoad.current;
    syncedAfterLoad.current = true;
    if (body === lastBody.current || (bodyFocused && !first)) return;
    lastBody.current = body;
    editorRef.current?.replaceAll(body, first);
  }, [body, ready, bodyFocused, loaded]);

  const saveNow = (patch: NotePatch) => {
    schedule(patch);
    return flush();
  };

  const onBodyChange = async (markdown: string) => {
    // A nota da lista só desenha; gravar espera a leitura do aparelho (senão salvaria por cima de um corpo parcial).
    if (!loaded() || markdown.length > NOTE_BODY_MAX) return;
    lastBody.current = markdown;
    schedule({ body_md: markdown });
  };

  const onCaret = async (top: number, bottom: number) => {
    lastCaret.current = { top, bottom };
    scrollToCaret();
  };

  const scrollToCaret = () => {
    const caret = lastCaret.current;
    if (!caret) return;
    const { top, bottom } = caret;
    const g = geometry.current;
    const base = g.columnY + g.paneY;
    const margin = t.space[6];
    const visible = g.viewHeight - keyboardHeight - footerHeight;
    if (visible <= 0) return;
    if (base + bottom + margin > g.scrollY + visible) scrollRef.current?.scrollTo({ y: base + bottom + margin - visible, animated: !reduceMotion });
    else if (base + top - margin < g.scrollY) scrollRef.current?.scrollTo({ y: Math.max(0, base + top - margin), animated: !reduceMotion });
  };
  const redoCaretScroll = useEffectEvent(scrollToCaret);

  // O teclado subiu (ou mudou de altura) com o corpo focado: refaz a conta com a altura nova.
  useEffect(() => {
    if (keyboardHeight > 0 && bodyFocused) redoCaretScroll();
  }, [keyboardHeight, bodyFocused]);

  const insertLink = (type: string, ref: string, label: string) => {
    if (!linkQuery) return;
    setPicked((prev) => ({ ...prev, [`${type}:${ref}`]: label }));
    editorRef.current?.insertLink(linkQuery.from, linkQuery.to, `[[${type}:${ref}]]`);
    setLinkQuery(null);
  };

  const pickSuggestion = (sug: LinkSuggestion) => insertLink(sug.type, sug.ref, sug.title);

  const createAndLink = async (newTitle: string) => {
    const created = await notes.create({ title: newTitle });
    insertLink('note', created.id, created.title || newTitle);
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
    else toast({ message: `Nenhuma nota chamada "${link.target.title}".` });
  }, [notes, openNote, openAddress, openTarget, toast]);

  const run = (command: EditorCommand) => {
    editorRef.current?.run(command);
    setColors(false);
  };

  const finishEditing = () => {
    editorRef.current?.blur();
    Keyboard.dismiss();
    setColors(false);
  };

  const toggleRaw = () => {
    finishEditing();
    setRaw(!raw);
    void flush();
  };

  const openSheet = (kind: SheetKind) => {
    finishEditing();
    setSheet(kind);
  };

  const copy = async (markdown: boolean) => {
    const text = markdown ? body : markdownToPlain(body, (type, ref) => titles[`${type}:${ref}`] ?? undefined);
    await Clipboard.setStringAsync(text);
    setSheet(null);
    toast({ message: markdown ? 'Copiado com markdown.' : 'Texto copiado.' });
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
    leave();
    await moveToTrash(id);
  };

  const showInWidget = () => {
    setSheet(null);
    void widgetStore.choose({ note: id }).then(
      () => toast({ message: 'Esta nota aparece no widget Nota fixada.', icon: LayoutGrid }),
      (e: unknown) => toast({ message: errorText(e) }),
    );
  };

  // ---------- render ----------
  if (readError) return <SafeAreaView style={[s.root, flat && s.rootPane]}><EmptyState message="Não foi possível carregar a nota deste aparelho." actionLabel="Tentar novamente" onAction={retryRead} /></SafeAreaView>;
  if (note === undefined) return <SafeAreaView style={[s.root, flat && s.rootPane]} />;
  if (note === null) {
    return (
      <SafeAreaView style={[s.root, flat && s.rootPane]}>
        <View style={[s.column, flat && s.columnPane]}>
          <EmptyState message="Esta nota não existe mais neste aparelho." actionLabel="Voltar" onAction={leave} />
        </View>
      </SafeAreaView>
    );
  }

  const folderName = note.folder_id ? folderPath(folderList, note.folder_id) || 'Sem pasta' : 'Sem pasta';
  const showFormatBar = Platform.OS === 'android' && keyboardHeight > 0 && bodyFocused && !raw;
  const fadeIn = reduceMotion ? undefined : FadeIn.duration(t.motion.standard);
  const fadeOut = reduceMotion ? undefined : FadeOut.duration(t.motion.tap);
  const Footer = Platform.OS === 'web' ? View : KeyboardStickyView;
  const typed = linkQuery?.query.replace(/^[a-z_]+:/, '').trim() ?? '';
  const canCreate = canSuggest(typed) && !suggestions.some((n) => n.type === 'note' && n.title.toLowerCase() === typed.toLowerCase());

  return (
    <SafeAreaView style={[s.root, flat && s.rootPane]} edges={flat ? [] : ['top', 'left', 'right', 'bottom']}>
      <View style={s.flex}>
        {/* Barra (TopBar do Cobalto): voltar, estado de salvamento (ou o título ao rolar), fixar e mais ações */}
        <View style={[s.barWrap, scrolled && s.barLine]}>
          <View style={[s.column, s.bar, flat && s.barPane]}>
            {!beside && <IconButton icon={ChevronLeft} label="Voltar" onPress={() => goBack()} />}
            <View style={[s.barMiddle, flat && s.barStart]}>
              {scrolled && state !== 'error' ? (
                <Animated.View key="title" entering={fadeIn} exiting={fadeOut} style={s.barTitle}>
                  <Text variant="emphasis" align={flat ? undefined : 'center'} numberOfLines={1}>
                    {title || 'Sem título'}
                  </Text>
                </Animated.View>
              ) : (
                <Animated.View key="save" entering={fadeIn} exiting={fadeOut}>
                  <SaveStatus state={state} online={online} retry={() => void flush()} />
                </Animated.View>
              )}
            </View>
            {bodyFocused && <IconButton icon={Check} label="Concluir edição" variant="ghost" onPress={finishEditing} />}
            <IconButton icon={Code} label={raw ? 'Fechar Markdown integral' : 'Editar Markdown integral'} variant={raw ? 'tonal' : 'ghost'} onPress={toggleRaw} />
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
          ref={scrollRef}
          style={s.flex}
          contentContainerStyle={[
            s.scroll,
            flat && s.scrollPane,
            // O corpo é uma webview: o KeyboardAwareScrollView não o vê como campo, então reservamos o espaço do teclado.
            (!!footerHeight || (bodyFocused && keyboardHeight > 0)) && { paddingBottom: footerHeight + (bodyFocused ? keyboardHeight : 0) + t.space[6] },
          ]}
          bottomOffset={footerHeight + t.space[4]}
          disableScrollOnKeyboardHide
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onLayout={(e) => { geometry.current.viewHeight = e.nativeEvent.layout.height; }}
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            geometry.current.scrollY = y;
            const past = y > BAR_TITLE_AFTER;
            if (past !== scrolled) setScrolled(past);
          }}
        >
          <View style={[s.column, flat && s.columnPane]} onLayout={(e) => { geometry.current.columnY = e.nativeEvent.layout.y; }}>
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
              onSubmitEditing={() => editorRef.current?.focus()}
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

            <View style={s.pane} onLayout={(e) => { geometry.current.paneY = e.nativeEvent.layout.y; }}>
              <NoteBodyEditor
                ref={editorRef}
                initial={startBody ?? body}
                raw={raw}
                titles={titles}
                palette={look.palette}
                type={look.type}
                placeholder="Comece a escrever."
                maxLength={NOTE_BODY_MAX}
                onReady={async (markdown) => {
                  lastBody.current = markdown;
                  setStartBody(markdown);
                }}
                onChange={onBodyChange}
                onFocusChange={async (focused) => setBodyFocused(focused)}
                onLinkQuery={async (q) => setLinkQuery(q)}
                onOpenLink={async (type, ref) => {
                  finishEditing();
                  await openWikilink(type === 'note_title' ? ref : `${type}:${ref}`);
                }}
                onCaret={onCaret}
                dom={look.dom}
              />
              {/* Fim da nota, fora da primeira dobra: consultas e seções só depois do deslize. */}
              {settled && <NoteLinks noteId={id} version={linkVersion} />}
            </View>
          </View>
        </KeyboardAwareScrollView>

        <Footer style={s.footer} onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
          {linkQuery && (
            <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(t.motion.tap)} style={s.suggestWrap}>
              <View style={s.suggest}>
                <Text variant="label" tone="tertiary" style={s.suggestLabel}>
                  Ligar a
                </Text>
                {suggestions.map((sug, i) => (
                  <Pressable
                    key={`${sug.type}:${sug.ref}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${sug.kind}: ${sug.title}`}
                    onPress={() => pickSuggestion(sug)}
                    style={({ pressed }) => [s.suggestRow, (i === 0 || pressed) && s.soft]}
                  >
                    <Icon icon={KIND_ICONS[sug.type] ?? FileText} size={t.icon.small} color="textSecondary" />
                    <Text variant="body" numberOfLines={1} style={s.suggestTitle}>
                      {sug.title}
                    </Text>
                    <Text variant="caption" tone="tertiary" numberOfLines={1}>
                      {sug.kind}
                    </Text>
                  </Pressable>
                ))}
                {canCreate && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void createAndLink(typed)}
                    style={({ pressed }) => [s.suggestRow, s.suggestCreate, pressed && s.soft]}
                  >
                    <Icon icon={Plus} size={t.icon.small} color="accentInk" />
                    <Text variant="body" tone="accent" numberOfLines={1} style={s.suggestTitle}>
                      {`Nova nota: “${typed}”`}
                    </Text>
                  </Pressable>
                )}
                {!suggestions.length && !canCreate && (
                  <Text variant="small" tone="tertiary" style={s.suggestLabel}>
                    Digite o nome de uma nota, evento, lançamento ou uma passagem (Jo 3:16).
                  </Text>
                )}
              </View>
            </Animated.View>
          )}

          {showFormatBar && (
            <View style={s.formatBar}>
              {/* Rola na horizontal: em 360 dp os botões não cabem todos; "fechar teclado" fica sempre à vista. */}
              <ScrollView horizontal style={s.flex} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={s.formatScroll}>
                {colors ? (
                  <>
                    <IconButton icon={ChevronLeft} label="Voltar à formatação" variant="ghost" size={t.touch.minTarget} onPress={() => setColors(false)} />
                    {HIGHLIGHT_COLORS.map((c) => (
                      <Pressable
                        key={c}
                        accessibilityRole="button"
                        accessibilityLabel={`Marca-texto ${COLOR_NAMES[c]}`}
                        onPress={() => run(`highlight:${c}`)}
                        style={s.swatchHit}
                      >
                        <View style={[s.swatch, { backgroundColor: t.colors.highlightSwatch[c], borderColor: t.colors.highlightSwatchLine[c] }]} />
                      </Pressable>
                    ))}
                    <IconButton icon={X} label="Tirar marca-texto" variant="ghost" size={t.touch.minTarget} onPress={() => run('unhighlight')} />
                  </>
                ) : (
                  <>
                    {FORMAT_ACTIONS.map((a) => (
                      <IconButton key={a.label} icon={a.icon} label={a.label} variant="ghost" size={t.touch.minTarget} onPress={() => run(a.command)} />
                    ))}
                    <IconButton icon={Highlighter} label="Marca-texto" variant="ghost" size={t.touch.minTarget} onPress={() => setColors(true)} />
                    <IconButton icon={List} label="Lista" variant="ghost" size={t.touch.minTarget} onPress={() => run('list')} />
                    <IconButton icon={TextQuote} label="Citação" variant="ghost" size={t.touch.minTarget} onPress={() => run('quote')} />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ligar a uma nota ou outro item"
                      onPress={() => editorRef.current?.insertText('[[')}
                      style={({ pressed }) => [s.linkButton, linkQuery && s.linkButtonActive, pressed && s.soft]}
                    >
                      <Text variant="chip" tone={linkQuery ? 'accent' : 'primary'}>
                        {'[[ ]]'}
                      </Text>
                    </Pressable>
                  </>
                )}
              </ScrollView>
              <IconButton icon={KeyboardOff} label="Fechar teclado" variant="ghost" size={t.touch.minTarget} onPress={finishEditing} />
            </View>
          )}
        </Footer>
      </View>

      {/* Folhas */}
      <Sheet visible={sheet === 'mais'} onClose={() => setSheet(null)}>
        <ListGroup>
          <NavRow icon={Copy} label="Copiar texto" onPress={() => void copy(false)} />
          <NavRow icon={ClipboardCopy} label="Copiar com markdown" onPress={() => void copy(true)} />
          <NavRow icon={FolderInput} label="Mover para pasta" meta={folderName} onPress={() => setSheet('pasta')} />
          {widgetsSupported && <NavRow icon={LayoutGrid} label="Mostrar no widget" onPress={showInWidget} />}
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

/** Botões da barra, na ordem: tamanhos de texto, estilos de trecho e código (marca-texto, lista e citação vêm depois). */
const FORMAT_ACTIONS: { label: string; icon: LucideIcon; command: EditorCommand }[] = [
  { label: 'Título', icon: Heading1, command: 'h1' },
  { label: 'Subtítulo', icon: Heading2, command: 'h2' },
  { label: 'Seção', icon: Heading3, command: 'h3' },
  { label: 'Negrito', icon: Bold, command: 'bold' },
  { label: 'Itálico', icon: Italic, command: 'italic' },
  { label: 'Sublinhado', icon: Underline, command: 'underline' },
  { label: 'Tachado', icon: Strikethrough, command: 'strike' },
  { label: 'Código', icon: SquareCode, command: 'code' },
];

const useStyles = makeStyles((t) => {
  return {
    root: { flex: 1, backgroundColor: t.colors.bg },
    rootPane: { backgroundColor: t.colors.card },
    columnPane: { maxWidth: '100%', paddingHorizontal: t.pane.gutter },
    barPane: { height: t.pane.headerHeight + t.pane.headerTop, paddingTop: t.pane.headerTop, paddingRight: t.pane.headerRight },
    barStart: { alignItems: 'flex-start' },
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
    scrollPane: { flexGrow: 1, paddingBottom: t.space[8] },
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
      paddingVertical: t.space[2],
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
    swatchHit: { width: t.touch.minTarget, height: t.touch.minTarget, alignItems: 'center', justifyContent: 'center' },
    swatch: { width: t.size.markLine + t.space[2], height: t.size.markLine + t.space[2], borderRadius: t.radius.full, borderWidth: t.hairline * 2 },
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
